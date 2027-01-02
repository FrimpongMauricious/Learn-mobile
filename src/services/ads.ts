import AsyncStorage from '@react-native-async-storage/async-storage';
import { ADS_ENABLED } from '../config/features';
import { loadMobileAds } from './nativeModules';

/**
 * Google Mobile Ads for free users: SDK start-up (consent, then initialize), the interstitial after
 * every 3rd solo quiz, and the rewarded ad behind the quota limit sheet. The banner is AdBanner.
 *
 * Ads never block the app: every call is wrapped, failures are logged in __DEV__ only, nothing here
 * is awaited on a navigation path, and everything stops at once if the user becomes Premium.
 */

type AdsModule = NonNullable<ReturnType<typeof loadMobileAds>>;
type InterstitialAdInstance = ReturnType<AdsModule['InterstitialAd']['createForAdRequest']>;

export type AdKind = 'banner' | 'interstitial' | 'rewarded';

/** An interstitial after every Nth completed solo quiz... */
const INTERSTITIAL_EVERY_QUIZZES = 3;
/** ...and at most one this often. */
const INTERSTITIAL_MIN_GAP_MS = 3 * 60 * 1000;
/** Shown a moment after leaving the results screen, so it isn't over the score. */
const INTERSTITIAL_SHOW_DELAY_MS = 400;
/** A rewarded ad that hasn't loaded by then counts as failed. */
const REWARDED_LOAD_TIMEOUT_MS = 15_000;

function log(message: string, err?: unknown) {
  if (__DEV__) {
    console.log(`[ads] ${message}`, err instanceof Error ? err.message : err ?? '');
  }
}

// ---- who is signed in, and whether ads may run ----

let currentUserId: string | null = null;
let currentIsPremium = true;
let initPromise: Promise<boolean> | null = null;
let sdkReady = false;
const readyListeners = new Set<() => void>();

function setReady(value: boolean) {
  if (sdkReady !== value) {
    sdkReady = value;
    readyListeners.forEach((listener) => listener());
  }
}

/** The ads module when ads are switched on and the native module is in this build (not Expo Go). */
function adsModule(): AdsModule | null {
  return ADS_ENABLED ? loadMobileAds() : null;
}

/** Ads can run in this build at all (switched on, native module present). */
export function adsSupported(): boolean {
  return adsModule() !== null;
}

/** True when an ad may be requested now: SDK ready, a signed-in free user. */
export function adsAllowed(): boolean {
  return sdkReady && !!currentUserId && !currentIsPremium && adsModule() !== null;
}

/** For useSyncExternalStore: the SDK has started (and consent allows ads). */
export function subscribeAdsReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}
export const isAdsReady = (): boolean => sdkReady;

/**
 * Called whenever the signed-in user or their Premium status changes. Free users start the SDK
 * (once per app session); Premium users or signing out stop interstitials at once.
 */
export function setAdsUser(userId: string | null, isPremium: boolean): void {
  currentUserId = userId;
  currentIsPremium = isPremium;
  if (!userId || isPremium) {
    interstitialDue = false;
    dropInterstitial();
    return;
  }
  startAds().catch((err) => log('start-up failed', err));
}

/**
 * Request configuration (content rated G; not child-directed: the audience is 13+), Google's UMP
 * consent flow (the form only if required), then initialize. Resolves whether ads may be requested.
 * A failed attempt is forgotten so the next sign-in tries again.
 */
function startAds(): Promise<boolean> {
  if (!initPromise) {
    initPromise = (async () => {
      const mod = adsModule();
      if (!mod) {
        return false;
      }
      try {
        await mod.default().setRequestConfiguration({
          maxAdContentRating: mod.MaxAdContentRating.G,
          tagForChildDirectedTreatment: false,
          tagForUnderAgeOfConsent: false,
        });
      } catch (err) {
        log('setRequestConfiguration failed', err);
      }

      let canRequestAds = false;
      try {
        // Requests consent info and shows the form only if it's required (e.g. EEA/UK).
        canRequestAds = (await mod.AdsConsent.gatherConsent()).canRequestAds;
      } catch (err) {
        log('consent flow failed; using the last known consent', err);
        try {
          canRequestAds = (await mod.AdsConsent.getConsentInfo()).canRequestAds;
        } catch (infoErr) {
          log('no consent info', infoErr);
        }
      }
      if (!canRequestAds) {
        return false;
      }

      await mod.default().initialize();
      setReady(true);
      return true;
    })().catch((err) => {
      log('initialize failed', err);
      return false;
    });
    initPromise.then((ok) => {
      if (!ok) {
        initPromise = null;
      }
    });
  }
  return initPromise;
}

/** Ad unit ids: Google's test ids in development, otherwise EXPO_PUBLIC_ADMOB_* (test ids as fallback). */
export function adUnitId(kind: AdKind): string | null {
  const mod = adsModule();
  if (!mod) {
    return null;
  }
  const testId =
    kind === 'banner' ? mod.TestIds.BANNER : kind === 'interstitial' ? mod.TestIds.INTERSTITIAL : mod.TestIds.REWARDED;
  if (__DEV__) {
    return testId;
  }
  // Static property access: Expo only inlines EXPO_PUBLIC_* variables written this way.
  const configured =
    kind === 'banner'
      ? process.env.EXPO_PUBLIC_ADMOB_BANNER_ID
      : kind === 'interstitial'
        ? process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID
        : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ID;
  return configured?.trim() || testId;
}

// ---- interstitial: after every 3rd completed solo quiz ----

let interstitial: InterstitialAdInstance | null = null;
let interstitialLoaded = false;
/** Set when the 3rd (6th, …) quiz completes; used when the user leaves the results screen. */
let interstitialDue = false;
let lastInterstitialAt = 0;

const quizCountKey = (userId: string) => `learn.ads.completedQuizzes.${userId}`;

async function readQuizCount(userId: string): Promise<number> {
  try {
    const value = Number(await AsyncStorage.getItem(quizCountKey(userId)));
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

function dropInterstitial(): void {
  try {
    interstitial?.removeAllListeners();
  } catch (err) {
    log('could not remove interstitial listeners', err);
  }
  interstitial = null;
  interstitialLoaded = false;
}

function preloadInterstitial(): void {
  const mod = adsModule();
  const unitId = adUnitId('interstitial');
  if (!mod || !unitId || !adsAllowed() || interstitial) {
    return;
  }
  try {
    const ad = mod.InterstitialAd.createForAdRequest(unitId);
    interstitial = ad;
    interstitialLoaded = false;
    ad.addAdEventListener(mod.AdEventType.LOADED, () => {
      if (interstitial === ad) {
        interstitialLoaded = true;
      }
    });
    ad.addAdEventListener(mod.AdEventType.ERROR, (err) => {
      log('interstitial error', err);
      if (interstitial === ad) {
        dropInterstitial();
      }
    });
    // Each ad shows once; the next one is loaded when it's about to be due.
    ad.addAdEventListener(mod.AdEventType.CLOSED, () => {
      if (interstitial === ad) {
        dropInterstitial();
      }
    });
    ad.load();
  } catch (err) {
    log('could not load an interstitial', err);
    dropInterstitial();
  }
}

/** A solo quiz starts: if finishing it will make an interstitial due, start loading one now. */
export function prepareInterstitialForQuiz(): void {
  const userId = currentUserId;
  if (!userId || !adsAllowed()) {
    return;
  }
  readQuizCount(userId)
    .then((count) => {
      if ((count + 1) % INTERSTITIAL_EVERY_QUIZZES === 0) {
        preloadInterstitial();
      }
    })
    .catch((err) => log('could not read the quiz count', err));
}

/** A solo quiz was completed (results screen opened): count it, per user, in storage. */
export function recordCompletedQuiz(): void {
  const userId = currentUserId;
  if (!userId || currentIsPremium) {
    return;
  }
  readQuizCount(userId)
    .then(async (previous) => {
      const count = previous + 1;
      await AsyncStorage.setItem(quizCountKey(userId), String(count));
      if (count % INTERSTITIAL_EVERY_QUIZZES === 0 && adsAllowed()) {
        interstitialDue = true;
        preloadInterstitial(); // No-op if it's already loading or loaded.
      }
    })
    .catch((err) => log('could not count the quiz', err));
}

/**
 * The user is leaving the results screen (not to a retake): show the interstitial if one is due,
 * loaded, and none was shown in the last 3 minutes. Never waits: navigation goes ahead regardless.
 */
export function showInterstitialIfDue(): void {
  if (!interstitialDue) {
    return;
  }
  if (!adsAllowed() || Date.now() - lastInterstitialAt < INTERSTITIAL_MIN_GAP_MS) {
    interstitialDue = false;
    return;
  }
  if (!interstitial || !interstitialLoaded) {
    // Not ready in time: skip this one rather than make the user wait.
    interstitialDue = false;
    return;
  }
  interstitialDue = false;
  const ad = interstitial;
  setTimeout(() => {
    // Premium (or signed out) in the meantime, or the ad was dropped: don't show it.
    if (!adsAllowed() || interstitial !== ad || !interstitialLoaded) {
      return;
    }
    lastInterstitialAt = Date.now();
    ad.show().catch((err) => {
      log('could not show the interstitial', err);
      dropInterstitial();
    });
  }, INTERSTITIAL_SHOW_DELAY_MS);
}

// ---- rewarded: one extra quiz from the limit sheet ----

export type RewardedOutcome = 'earned' | 'dismissed' | 'failed';

/**
 * Loads a rewarded ad on demand and shows it. Server-side verification carries our user id (as
 * userId and customData). onEarned runs once when the reward is earned (the ad may still be open).
 * Resolves when the ad closes: 'earned', 'dismissed' (closed early) or 'failed' (didn't load or show).
 */
export async function showRewardedAd(onEarned: () => void): Promise<RewardedOutcome> {
  const mod = adsModule();
  const unitId = adUnitId('rewarded');
  const userId = currentUserId;
  if (!mod || !unitId || !userId || currentIsPremium) {
    return 'failed';
  }
  // The SDK may still be starting (or start-up failed earlier): give it one go, then check.
  if (!sdkReady && !(await startAds().catch(() => false))) {
    return 'failed';
  }
  if (!adsAllowed()) {
    return 'failed';
  }

  return new Promise<RewardedOutcome>((resolve) => {
    let settled = false;
    let earned = false;
    let shown = false;
    let ad: ReturnType<AdsModule['RewardedAd']['createForAdRequest']> | null = null;

    const finish = (outcome: RewardedOutcome) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      try {
        ad?.removeAllListeners();
      } catch (err) {
        log('could not remove rewarded listeners', err);
      }
      resolve(outcome);
    };
    const timer = setTimeout(() => {
      if (!shown) {
        log('rewarded ad took too long to load');
        finish('failed');
      }
    }, REWARDED_LOAD_TIMEOUT_MS);

    try {
      const rewarded = mod.RewardedAd.createForAdRequest(unitId, {
        serverSideVerificationOptions: { userId, customData: userId },
      });
      ad = rewarded;
      rewarded.addAdEventListener(mod.RewardedAdEventType.LOADED, () => {
        if (settled) {
          return;
        }
        if (!adsAllowed()) {
          finish('failed'); // Became Premium while it loaded.
          return;
        }
        shown = true;
        clearTimeout(timer);
        rewarded.show().catch((err) => {
          log('could not show the rewarded ad', err);
          finish('failed');
        });
      });
      rewarded.addAdEventListener(mod.RewardedAdEventType.EARNED_REWARD, () => {
        if (earned) {
          return;
        }
        earned = true;
        try {
          onEarned();
        } catch (err) {
          log('onEarned threw', err);
        }
      });
      rewarded.addAdEventListener(mod.AdEventType.CLOSED, () => finish(earned ? 'earned' : 'dismissed'));
      rewarded.addAdEventListener(mod.AdEventType.ERROR, (err) => {
        log('rewarded ad error', err);
        finish(earned ? 'earned' : 'failed');
      });
      rewarded.load();
    } catch (err) {
      log('could not load a rewarded ad', err);
      finish('failed');
    }
  });
}

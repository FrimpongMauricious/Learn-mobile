/**
 * Guarded access to native modules that exist only in a development or store build, not in
 * Expo Go. Never import these packages at the top of a file: `import mobileAds from
 * 'react-native-google-mobile-ads'` crashes Expo Go as soon as the file loads. Call the loaders
 * below instead; they return null when the feature is off or the module isn't in this binary.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { ADS_ENABLED, PURCHASES_ENABLED } from '../config/features';

type MobileAdsModule = typeof import('react-native-google-mobile-ads');
type PurchasesModule = typeof import('react-native-purchases');
type PurchasesUIModule = typeof import('react-native-purchases-ui');

/** True inside the Expo Go app, which doesn't contain these native modules. */
export const IS_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let loggedUnavailable = false;

function logUnavailableOnce(reason: string): void {
  if (!__DEV__ || loggedUnavailable) return;
  loggedUnavailable = true;
  console.log(`[nativeModules] Ads and purchases are unavailable: ${reason}`);
}

if (IS_EXPO_GO) {
  logUnavailableOnce('running in Expo Go (they need a development build).');
}

function load<T>(enabled: boolean, requireModule: () => T): T | null {
  if (!enabled || IS_EXPO_GO) return null;
  try {
    return requireModule();
  } catch (error) {
    logUnavailableOnce(`native module missing from this build (${String(error)}).`);
    return null;
  }
}

// require() stays inside each function so the module is only evaluated when actually needed.
export const loadMobileAds = (): MobileAdsModule | null =>
  load(ADS_ENABLED, () => require('react-native-google-mobile-ads') as MobileAdsModule);

export const loadPurchases = (): PurchasesModule | null =>
  load(PURCHASES_ENABLED, () => require('react-native-purchases') as PurchasesModule);

export const loadPurchasesUI = (): PurchasesUIModule | null =>
  load(PURCHASES_ENABLED, () => require('react-native-purchases-ui') as PurchasesUIModule);

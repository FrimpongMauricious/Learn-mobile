import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getQuota } from '../api/backendApi';
import { usePremium } from '../hooks/usePremium';
import { releaseLeftoverTickets } from '../services/generationTickets';
import { Quota } from '../types';
import { useAuth } from './AuthContext';

interface QuotaContextValue {
  /** Today's free-plan quota; null for Premium, before the first load, or when it couldn't load. */
  quota: Quota | null;
  /** Premium (from the user, or the quota says so): no limits, no quota to fetch. */
  unlimited: boolean;
  /** True when a free user has nothing left today (a known quota with remaining 0). */
  limitReached: boolean;
  /** Re-fetches GET /api/quota (free users only). Resolves with the new quota, or null. Never throws. */
  refresh: () => Promise<Quota | null>;
  /** A quota the server sent with another response (ticket, reward claim, QUOTA_EXCEEDED). */
  applyQuota: (quota: Quota) => void;
}

const QuotaContext = createContext<QuotaContextValue | null>(null);

function log(message: string, err?: unknown) {
  if (__DEV__) {
    console.log(`[quota] ${message}`, err instanceof Error ? err.message : '');
  }
}

/**
 * The free plan's daily generation quota. Loaded on sign-in (app start and login); screens refresh
 * it when Upload gains focus, after a generation ends and after a rewarded ad. Premium users never
 * fetch it. Also releases generation tickets a previous session left behind.
 */
export function QuotaProvider({ children }: PropsWithChildren) {
  const { userId } = useAuth();
  const { isPremium } = usePremium();
  const [quota, setQuota] = useState<Quota | null>(null);
  const userIdRef = useRef(userId);
  userIdRef.current = userId;
  const premiumRef = useRef(isPremium);
  premiumRef.current = isPremium;

  const applyQuota = useCallback((next: Quota) => {
    if (userIdRef.current && !premiumRef.current) {
      setQuota(next);
    }
  }, []);

  const refresh = useCallback(async (): Promise<Quota | null> => {
    const requestedFor = userIdRef.current;
    if (!requestedFor || premiumRef.current) {
      return null;
    }
    try {
      const next = await getQuota();
      // Signed out, switched account or became Premium meanwhile: drop it.
      if (userIdRef.current !== requestedFor || premiumRef.current) {
        return null;
      }
      setQuota(next);
      return next;
    } catch (err) {
      log('could not load the quota', err);
      return null;
    }
  }, []);

  // Sign-in (app start with a saved session, or login): load the quota and release leftover tickets.
  useEffect(() => {
    setQuota(null);
    if (!userId) {
      return;
    }
    releaseLeftoverTickets(userId).catch((err) => log('could not release leftover tickets', err));
    if (!isPremium) {
      refresh();
    }
  }, [userId, isPremium, refresh]);

  // The daily reset: reload once resetsAt has passed (timers this long are fine while the app runs).
  const resetsAt = quota ? Date.parse(quota.resetsAt) : NaN;
  useEffect(() => {
    if (!Number.isFinite(resetsAt)) {
      return;
    }
    const delay = Math.max(0, resetsAt - Date.now()) + 2_000;
    if (delay > 24 * 60 * 60 * 1000) {
      return;
    }
    const timer = setTimeout(() => refresh(), delay);
    return () => clearTimeout(timer);
  }, [resetsAt, refresh]);

  const unlimited = isPremium || quota?.premium === true;
  const value = useMemo<QuotaContextValue>(
    () => ({
      quota: unlimited ? null : quota,
      unlimited,
      limitReached: !unlimited && quota !== null && quota.remaining <= 0,
      refresh,
      applyQuota,
    }),
    [quota, unlimited, refresh, applyQuota]
  );

  return <QuotaContext.Provider value={value}>{children}</QuotaContext.Provider>;
}

export function useQuota(): QuotaContextValue {
  const value = useContext(QuotaContext);
  if (!value) {
    throw new Error('useQuota must be used inside QuotaProvider');
  }
  return value;
}

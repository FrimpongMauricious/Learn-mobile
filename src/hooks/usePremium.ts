import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { PremiumSource } from '../types';

export interface PremiumStatus {
  isPremium: boolean;
  /** How Premium was obtained; null when not Premium or when the backend doesn't say yet. */
  source: PremiumSource | null;
}

const PREMIUM_SOURCES: readonly PremiumSource[] = ['store', 'granted'];

/**
 * The signed-in user's Premium status, from GET /api/users/me. The single place to read it:
 * every screen or feature that depends on Premium (badges, ads, limits) must use this hook.
 * AuthProvider keeps the user fresh (app start, login, back to foreground); call
 * useAuth().refreshUser() to re-check right away, e.g. after a purchase.
 */
export function usePremium(): PremiumStatus {
  const { user } = useAuth();
  const isPremium = user?.isPremium === true;
  const rawSource = user?.premiumSource;

  return useMemo(() => {
    const source = isPremium && rawSource && PREMIUM_SOURCES.includes(rawSource) ? rawSource : null;
    return { isPremium, source };
  }, [isPremium, rawSource]);
}

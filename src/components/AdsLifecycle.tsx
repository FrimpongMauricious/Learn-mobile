import { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePremium } from '../hooks/usePremium';
import { setAdsUser } from '../services/ads';

/**
 * Keeps the ads service in step with the signed-in user: starts the SDK once for a free user after
 * sign-in, and stops ads at once on Premium or sign-out. Renders nothing.
 */
export function AdsLifecycle() {
  const { userId } = useAuth();
  const { isPremium } = usePremium();
  useEffect(() => {
    setAdsUser(userId, isPremium);
  }, [userId, isPremium]);
  return null;
}

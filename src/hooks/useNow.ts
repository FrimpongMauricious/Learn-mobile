import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { serverNow } from '../services/serverClock';

/** The server-corrected clock (serverNow), re-read every intervalMs while active. */
export function useNow(intervalMs = 250, active = true): number {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) {
      return;
    }
    setNow(serverNow());
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return now;
}

/** Whole seconds left until endsAt (rounded up, never below 0); 0 when endsAt is null. */
export function useSecondsLeft(endsAt: number | null, intervalMs = 200): number {
  const now = useNow(intervalMs, endsAt !== null);
  if (endsAt === null) {
    return 0;
  }
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** The OS "Reduce motion" setting, kept up to date. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (mounted) {
          setReduce(value);
        }
      })
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

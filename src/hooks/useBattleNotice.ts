import { useEffect, useState } from 'react';
import { BattleNotice } from '../types';

const NOTICE_MS = 2500;

/** The battle's latest notice as toast text, shown for 2.5 s each time a new one arrives. */
export function useBattleNotice(notice: BattleNotice | null): string | null {
  const [message, setMessage] = useState<string | null>(null);
  const id = notice?.id ?? null;
  const text = notice?.message ?? null;
  useEffect(() => {
    if (id === null || text === null) {
      return;
    }
    setMessage(text);
    const timer = setTimeout(() => setMessage(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [id, text]);
  return message;
}

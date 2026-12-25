import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getDecksByUser, getQuizAttemptsByUser } from '../api/backendApi';
import { describeBackendError } from '../api/errors';
import { readDeckCache, writeDeckCache } from '../storage/deckCache';
import { Deck, QuizAttempt } from '../types';
import { useAuth } from './AuthContext';

/** Library refetches on focus only when its data is older than this. */
const STALE_AFTER_MS = 60_000;

export interface BestScore {
  score: number;
  total: number;
}

/** Number of answers recorded in an attempt, or null if answersJson can't be read. */
function attemptTotal(attempt: QuizAttempt): number | null {
  try {
    const parsed: unknown = JSON.parse(attempt.answersJson);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed.length : null;
  } catch {
    return null;
  }
}

/** Best attempt per deck id: highest score ratio, ties broken by the higher raw score. */
function computeBestScores(attempts: QuizAttempt[], decks: Deck[] | null): Record<string, BestScore> {
  const questionCounts = new Map((decks ?? []).map((d) => [d.id, d.questionCount]));
  const best: Record<string, BestScore> = {};
  for (const attempt of attempts) {
    const total = attemptTotal(attempt) ?? questionCounts.get(attempt.deckId) ?? 0;
    if (total <= 0) {
      continue;
    }
    const score = Math.max(0, Math.min(attempt.score, total));
    const current = best[attempt.deckId];
    const ratio = score / total;
    const currentRatio = current ? current.score / current.total : -1;
    if (!current || ratio > currentRatio || (ratio === currentRatio && score > current.score)) {
      best[attempt.deckId] = { score, total };
    }
  }
  return best;
}

interface DecksContextValue {
  /** The user's decks, newest first; null until something is cached or fetched (first ever load). */
  decks: Deck[] | null;
  /** True while a fetch of the deck list is in flight. */
  isRefreshing: boolean;
  /** Set when the very first load fails and there's nothing cached to show. */
  initialError: string | null;
  /** Set when a background refresh fails while cached decks are still shown. */
  refreshError: string | null;
  /** Fetches the deck list now, superseding any fetch already in flight. */
  refresh: () => Promise<void>;
  /** Fetches only if the data is older than 60 seconds (or missing) and no fetch is in flight. */
  refreshIfStale: () => void;
  /** Adds a deck to the top of the list (or replaces it), then refreshes in the background. */
  upsertDeck: (deck: Deck) => void;
  /** Merges changes into one deck, then refreshes in the background. */
  updateDeck: (deckId: Deck['id'], changes: Partial<Deck>) => void;
  /** Removes a deck, then refreshes in the background. */
  removeDeck: (deckId: Deck['id']) => void;
  /** The user's quiz attempts, fetched and cached alongside the decks. */
  attempts: QuizAttempt[];
  /** Best score per deck id; a deck with no attempts has no entry. */
  bestScores: Record<string, BestScore>;
  /** Adds a just-saved attempt so best scores update immediately, then refreshes in the background. */
  recordAttempt: (attempt: QuizAttempt) => void;
}

const DecksContext = createContext<DecksContextValue | undefined>(undefined);

export function DecksProvider({ children }: PropsWithChildren) {
  const { userId } = useAuth();

  const [decks, setDecks] = useState<Deck[] | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [initialError, setInitialError] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);

  // Refs mirror state so async callbacks see current values.
  const userIdRef = useRef<string | null>(userId);
  const decksRef = useRef<Deck[] | null>(null);
  const attemptsRef = useRef<QuizAttempt[]>([]);
  const fetchedAtRef = useRef<number | null>(null);
  // Every fetch gets a number; only the newest one may apply its result.
  const requestSeqRef = useRef(0);
  const inFlightRef = useRef(false);

  const applyDecks = useCallback((next: Deck[] | null) => {
    decksRef.current = next;
    setDecks(next);
  }, []);

  const applyAttempts = useCallback((next: QuizAttempt[]) => {
    attemptsRef.current = next;
    setAttempts(next);
  }, []);

  const persist = useCallback((forUser: string, next: Deck[]) => {
    writeDeckCache(forUser, {
      decks: next,
      attempts: attemptsRef.current,
      fetchedAt: fetchedAtRef.current ?? 0,
    }).catch((err) => {
      if (__DEV__) {
        console.log('[decks] could not save cache', err);
      }
    });
  }, []);

  const refresh = useCallback(async () => {
    const forUser = userIdRef.current;
    if (forUser === null) {
      return;
    }
    const seq = ++requestSeqRef.current;
    inFlightRef.current = true;
    setIsRefreshing(true);
    try {
      // Attempts are fetched alongside; if only they fail, the previous attempts are kept.
      const [fetched, attemptsResult] = await Promise.all([
        getDecksByUser(forUser),
        getQuizAttemptsByUser(forUser).then(
          (value) => ({ ok: true as const, value }),
          (error: unknown) => ({ ok: false as const, error })
        ),
      ]);
      if (seq !== requestSeqRef.current || userIdRef.current !== forUser) {
        return; // A newer fetch started, or the user logged out.
      }
      fetchedAtRef.current = Date.now();
      if (attemptsResult.ok) {
        applyAttempts(attemptsResult.value);
      } else if (__DEV__) {
        console.log('[decks] could not fetch quiz attempts', attemptsResult.error);
      }
      applyDecks(fetched);
      setInitialError(null);
      setRefreshError(null);
      persist(forUser, fetched);
    } catch (err) {
      if (seq !== requestSeqRef.current || userIdRef.current !== forUser) {
        return;
      }
      const message = describeBackendError(err);
      if (decksRef.current === null) {
        setInitialError(message);
      } else {
        setRefreshError(message);
      }
    } finally {
      if (seq === requestSeqRef.current) {
        inFlightRef.current = false;
        setIsRefreshing(false);
      }
    }
  }, [applyDecks, applyAttempts, persist]);

  const refreshIfStale = useCallback(() => {
    if (inFlightRef.current) {
      return;
    }
    const fetchedAt = fetchedAtRef.current;
    if (fetchedAt === null || Date.now() - fetchedAt > STALE_AFTER_MS) {
      refresh();
    }
  }, [refresh]);

  // New user (login, logout, app start): drop the old user's data, show this user's cache, then refresh if stale.
  useEffect(() => {
    userIdRef.current = userId;
    requestSeqRef.current += 1; // Any fetch for the previous user is ignored.
    inFlightRef.current = false;
    fetchedAtRef.current = null;
    applyDecks(null);
    applyAttempts([]);
    setIsRefreshing(false);
    setInitialError(null);
    setRefreshError(null);
    if (userId === null) {
      return;
    }

    let cancelled = false;
    readDeckCache(userId)
      .then((entry) => {
        // Only use the cache if no fetch has finished in the meantime.
        if (cancelled || entry === null || fetchedAtRef.current !== null) {
          return;
        }
        fetchedAtRef.current = entry.fetchedAt;
        applyAttempts(entry.attempts);
        applyDecks(entry.decks);
      })
      .catch((err) => {
        if (__DEV__) {
          console.log('[decks] could not read cache', err);
        }
      })
      .finally(() => {
        if (!cancelled) {
          refreshIfStale();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId, applyDecks, applyAttempts, refreshIfStale]);

  /** Applies a local change to the list, saves it, then refetches in the background. */
  const mutate = useCallback(
    (change: (current: Deck[]) => Deck[]) => {
      const forUser = userIdRef.current;
      if (forUser === null) {
        return;
      }
      const next = change(decksRef.current ?? []);
      applyDecks(next);
      persist(forUser, next);
      refresh();
    },
    [applyDecks, persist, refresh]
  );

  const upsertDeck = useCallback(
    (deck: Deck) => mutate((current) => [deck, ...current.filter((d) => d.id !== deck.id)]),
    [mutate]
  );

  const updateDeck = useCallback(
    (deckId: Deck['id'], changes: Partial<Deck>) =>
      mutate((current) => current.map((d) => (d.id === deckId ? { ...d, ...changes } : d))),
    [mutate]
  );

  const removeDeck = useCallback(
    (deckId: Deck['id']) => mutate((current) => current.filter((d) => d.id !== deckId)),
    [mutate]
  );

  const recordAttempt = useCallback(
    (attempt: QuizAttempt) => {
      const forUser = userIdRef.current;
      if (forUser === null) {
        return;
      }
      applyAttempts([attempt, ...attemptsRef.current.filter((a) => a.id !== attempt.id)]);
      if (decksRef.current !== null) {
        persist(forUser, decksRef.current);
      }
      refresh();
    },
    [applyAttempts, persist, refresh]
  );

  const bestScores = useMemo(() => computeBestScores(attempts, decks), [attempts, decks]);

  const value = useMemo<DecksContextValue>(
    () => ({
      decks,
      isRefreshing,
      initialError,
      refreshError,
      refresh,
      refreshIfStale,
      upsertDeck,
      updateDeck,
      removeDeck,
      attempts,
      bestScores,
      recordAttempt,
    }),
    [
      decks,
      isRefreshing,
      initialError,
      refreshError,
      refresh,
      refreshIfStale,
      upsertDeck,
      updateDeck,
      removeDeck,
      attempts,
      bestScores,
      recordAttempt,
    ]
  );

  return <DecksContext.Provider value={value}>{children}</DecksContext.Provider>;
}

export function useDecks(): DecksContextValue {
  const ctx = useContext(DecksContext);
  if (!ctx) {
    throw new Error('useDecks must be used within a DecksProvider');
  }
  return ctx;
}

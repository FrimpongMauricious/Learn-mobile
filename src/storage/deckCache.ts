import AsyncStorage from '@react-native-async-storage/async-storage';
import { Deck, QuizAttempt } from '../types';

/** Per-user AsyncStorage copy of the Library's deck list, so it can be shown instantly on launch. */
const KEY_PREFIX = '@learn/decks/';

export interface DeckCacheEntry {
  decks: Deck[];
  /** The user's quiz attempts (for best scores); missing in caches written before it was added. */
  attempts: QuizAttempt[];
  /** Date.now() of the last successful fetch from the backend. */
  fetchedAt: number;
}

function keyFor(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

function isDeckLike(value: unknown): value is Deck {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const deck = value as Record<string, unknown>;
  return (
    typeof deck.id === 'string' &&
    typeof deck.title === 'string' &&
    typeof deck.questionCount === 'number'
  );
}

function isAttemptLike(value: unknown): value is QuizAttempt {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const attempt = value as Record<string, unknown>;
  return typeof attempt.deckId === 'string' && typeof attempt.score === 'number';
}

/** The stored entry, or null if there is none or it's unreadable (an unreadable one is removed). */
export async function readDeckCache(userId: string): Promise<DeckCacheEntry | null> {
  const raw = await AsyncStorage.getItem(keyFor(userId));
  if (raw === null) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const entry = parsed as Partial<DeckCacheEntry> | null;
    if (
      entry &&
      typeof entry.fetchedAt === 'number' &&
      Array.isArray(entry.decks) &&
      entry.decks.every(isDeckLike)
    ) {
      const attempts =
        Array.isArray(entry.attempts) && entry.attempts.every(isAttemptLike) ? entry.attempts : [];
      return { decks: entry.decks, attempts, fetchedAt: entry.fetchedAt };
    }
  } catch {
    // Fall through: corrupt JSON.
  }
  await AsyncStorage.removeItem(keyFor(userId));
  return null;
}

export async function writeDeckCache(userId: string, entry: DeckCacheEntry): Promise<void> {
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(entry));
}

/** Removes every user's cached deck list (used on logout). */
export async function clearAllDeckCaches(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const deckKeys = keys.filter((key) => key.startsWith(KEY_PREFIX));
  if (deckKeys.length > 0) {
    await AsyncStorage.multiRemove(deckKeys);
  }
}

import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The battle this device is in, saved so the app can resume it after a restart or a crash.
 * Saved on create/join, cleared on finish, cancel or leave.
 */

const KEY = 'learn.activeBattle';

export interface SavedBattle {
  battleId: string;
  /** Who joined it: a different user logging in on this phone must not resume it. */
  userId: string;
  /** Host only (the backend sends deckId to the host alone): tile colour and Rematch. Null otherwise. */
  deckId: string | null;
}

export async function saveActiveBattle(battle: SavedBattle): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(battle)).catch(() => undefined);
}

export async function readActiveBattle(): Promise<SavedBattle | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<SavedBattle>;
    if (typeof parsed.battleId !== 'string' || typeof parsed.userId !== 'string') {
      return null;
    }
    return { battleId: parsed.battleId, userId: parsed.userId, deckId: parsed.deckId ?? null };
  } catch {
    return null;
  }
}

export async function clearActiveBattle(battleId?: string): Promise<void> {
  try {
    if (battleId) {
      // Only clear it if it's still this battle (a newer one may have been saved since).
      const current = await readActiveBattle();
      if (current && current.battleId !== battleId) {
        return;
      }
    }
    await AsyncStorage.removeItem(KEY);
  } catch {
    // Nothing to do: at worst the next resume finds the battle over and clears it then.
  }
}

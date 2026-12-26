import AsyncStorage from '@react-native-async-storage/async-storage';
import { BattleSettings } from '../types';
import { DEFAULT_BATTLE_SETTINGS } from '../utils/battleSettings';

const STORAGE_KEY = 'learn.lastBattleSettings';

function isSettings(value: unknown): value is BattleSettings {
  const v = value as Partial<BattleSettings> | null;
  return (
    !!v &&
    typeof v.questionCount === 'number' &&
    Number.isFinite(v.questionCount) &&
    typeof v.secondsPerQuestion === 'number' &&
    Number.isFinite(v.secondsPerQuestion)
  );
}

/** The host's last chosen battle settings, or the defaults (10 questions, 15 s). Not clamped to a deck. */
export async function loadLastBattleSettings(): Promise<BattleSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isSettings(parsed)) {
      return { questionCount: parsed.questionCount, secondsPerQuestion: parsed.secondsPerQuestion };
    }
  } catch (err) {
    if (__DEV__) {
      console.log('[battle] could not read last settings', err);
    }
  }
  return DEFAULT_BATTLE_SETTINGS;
}

/** Remembers the host's choice for the next battle setup. */
export function saveLastBattleSettings(settings: BattleSettings): void {
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings)).catch((err) => {
    if (__DEV__) {
      console.log('[battle] could not save last settings', err);
    }
  });
}

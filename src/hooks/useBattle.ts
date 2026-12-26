import { mockBattleService, useMockBattle } from '../mocks/battleMock';
import { realBattleService, useRealBattle } from '../services/battleService';
import { assertFirebaseConfig } from '../services/firebase';
import { BattleService, UseBattleResult } from '../types';

/**
 * The single entry point Battle screens use. The real service (backend + Firebase RTDB) unless
 * EXPO_PUBLIC_BATTLE_MOCK=true, which swaps in the timer-driven mock so the flow can be demoed
 * without a backend. Screens depend only on the UseBattleResult / BattleService interfaces.
 */
export const BATTLE_MOCK = process.env.EXPO_PUBLIC_BATTLE_MOCK === 'true';

if (!BATTLE_MOCK) {
  // Throws a clear error at startup (in __DEV__) if any EXPO_PUBLIC_FIREBASE_* value is missing.
  assertFirebaseConfig();
}

// Chosen once at startup, so the hook order never changes between renders.
const useBattleImpl: (battleId: string) => UseBattleResult = BATTLE_MOCK ? useMockBattle : useRealBattle;

export function useBattle(battleId: string): UseBattleResult {
  return useBattleImpl(battleId);
}

export const battleService: BattleService = BATTLE_MOCK ? mockBattleService : realBattleService;

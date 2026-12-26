import { mockBattleService, useMockBattle } from '../mocks/battleMock';
import { BattleService, UseBattleResult } from '../types';

/**
 * The single entry point Battle screens use.
 * MOCK: replace with real battle service — swap these two for the Firebase implementation;
 * screens depend only on the UseBattleResult / BattleService interfaces.
 */
export function useBattle(battleId: string): UseBattleResult {
  return useMockBattle(battleId);
}

export const battleService: BattleService = mockBattleService;

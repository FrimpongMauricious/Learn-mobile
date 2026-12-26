import { BattleSettings } from '../types';
import { questionsLabel } from './format';

/** What a new battle starts with (and what Battle home's "How it works" shows). */
export const DEFAULT_BATTLE_SETTINGS: BattleSettings = { questionCount: 10, secondsPerQuestion: 15 };

export const BATTLE_QUESTION_PRESETS = [5, 10, 15, 20];
export const BATTLE_SECONDS_PRESETS = [10, 15, 20, 30];
/** The fewest questions a battle can have; decks with fewer can't host one. */
export const MIN_BATTLE_QUESTIONS = 3;
export const DECK_TOO_SMALL_MESSAGE = `This deck needs at least ${MIN_BATTLE_QUESTIONS} questions to battle.`;

/** The backend's limits (BattleRules): at most 20 questions, 10–30 seconds each. */
export const MAX_BATTLE_QUESTIONS = 20;
export const MIN_BATTLE_SECONDS = 10;
export const MAX_BATTLE_SECONDS = 30;

/** The most questions a battle on this deck can have. */
export function maxBattleQuestions(deckQuestionCount: number): number {
  return Math.min(Math.max(MIN_BATTLE_QUESTIONS, deckQuestionCount), MAX_BATTLE_QUESTIONS);
}

/** Whether a deck has enough questions to host a battle. */
export function canBattleWithDeck(deckQuestionCount: number): boolean {
  return deckQuestionCount >= MIN_BATTLE_QUESTIONS;
}

/** Keeps the count between 3 and min(deck size, 20), and the timer between 10 and 30 seconds. */
export function clampBattleSettings(settings: BattleSettings, deckQuestionCount: number): BattleSettings {
  const max = maxBattleQuestions(deckQuestionCount);
  return {
    questionCount: Math.min(Math.max(Math.round(settings.questionCount), MIN_BATTLE_QUESTIONS), max),
    secondsPerQuestion: Math.min(
      Math.max(Math.round(settings.secondsPerQuestion), MIN_BATTLE_SECONDS),
      MAX_BATTLE_SECONDS
    ),
  };
}

/** "10 questions · 15s each" */
export function battleSettingsLabel({ questionCount, secondsPerQuestion }: BattleSettings): string {
  return `${questionsLabel(questionCount)} · ${secondsPerQuestion}s each`;
}

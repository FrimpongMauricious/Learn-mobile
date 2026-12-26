import { BattleSettings } from '../types';
import { questionsLabel } from './format';

/** What a new battle starts with (and what Battle home's "How it works" shows). */
export const DEFAULT_BATTLE_SETTINGS: BattleSettings = { questionCount: 10, secondsPerQuestion: 15 };

export const BATTLE_QUESTION_PRESETS = [5, 10, 15, 20];
export const BATTLE_SECONDS_PRESETS = [10, 15, 20, 30];
/** The fewest questions a battle can have; decks with fewer can't host one. */
export const MIN_BATTLE_QUESTIONS = 3;
export const DECK_TOO_SMALL_MESSAGE = `This deck needs at least ${MIN_BATTLE_QUESTIONS} questions to battle.`;

/** Whether a deck has enough questions to host a battle. */
export function canBattleWithDeck(deckQuestionCount: number): boolean {
  return deckQuestionCount >= MIN_BATTLE_QUESTIONS;
}

/** Keeps the count between MIN_BATTLE_QUESTIONS and the deck's question count, and the timer positive. */
export function clampBattleSettings(settings: BattleSettings, deckQuestionCount: number): BattleSettings {
  const max = Math.max(MIN_BATTLE_QUESTIONS, deckQuestionCount);
  return {
    questionCount: Math.min(Math.max(Math.round(settings.questionCount), MIN_BATTLE_QUESTIONS), max),
    secondsPerQuestion: Math.max(1, Math.round(settings.secondsPerQuestion)),
  };
}

/** "10 questions · 15s each" */
export function battleSettingsLabel({ questionCount, secondsPerQuestion }: BattleSettings): string {
  return `${questionsLabel(questionCount)} · ${secondsPerQuestion}s each`;
}

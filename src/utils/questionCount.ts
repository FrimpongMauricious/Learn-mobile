export const QUESTION_COUNT_PRESETS = [5, 10, 20, 30, 40] as const;
export const DEFAULT_QUESTION_COUNT = 20;
export const MIN_QUESTION_COUNT = 1;
export const MAX_QUESTION_COUNT = 50;

/** A preset count, or 'custom' when the user types their own number. */
export type QuestionCountChoice = number | 'custom';

export interface QuestionCountValue {
  choice: QuestionCountChoice;
  customText: string;
}

/** A whole number from 1 to 50, or null if the text isn't one. */
export function parseQuestionCount(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number(trimmed);
  return value >= MIN_QUESTION_COUNT && value <= MAX_QUESTION_COUNT ? value : null;
}

export function isPresetCount(value: number): boolean {
  return (QUESTION_COUNT_PRESETS as readonly number[]).includes(value);
}

/** The picker value that shows `count`: its preset chip, or Custom with the number filled in. */
export function questionCountValueFor(count: number): QuestionCountValue {
  return isPresetCount(count)
    ? { choice: count, customText: '' }
    : { choice: 'custom', customText: String(count) };
}

/** The selected count, or null while Custom holds an invalid or empty number. */
export function resolveQuestionCount(value: QuestionCountValue): number | null {
  return value.choice === 'custom' ? parseQuestionCount(value.customText) : value.choice;
}

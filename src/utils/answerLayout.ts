/**
 * How a question's answer options are laid out. Option text is never truncated: short options
 * fit a 2×2 grid; anything longer gets full-width rows that wrap.
 */

/** Every option at most this long (characters) → 2×2 grid. */
export const GRID_OPTION_MAX_CHARS = 32;
/** Options longer than this use the smaller (but never below 15) font. */
export const LONG_OPTION_CHARS = 90;

export const OPTION_FONT_SIZE = 16;
export const LONG_OPTION_FONT_SIZE = 15;

export type AnswerLayout = 'grid' | 'list';

export function answerLayoutFor(options: string[]): AnswerLayout {
  return options.length > 0 && options.every((option) => option.trim().length <= GRID_OPTION_MAX_CHARS)
    ? 'grid'
    : 'list';
}

/** 16, or 15 for a very long option. */
export function optionFontSize(text: string): number {
  return text.trim().length > LONG_OPTION_CHARS ? LONG_OPTION_FONT_SIZE : OPTION_FONT_SIZE;
}

/** A matching line height for the option font. */
export function optionLineHeight(fontSize: number): number {
  return fontSize === LONG_OPTION_FONT_SIZE ? 20 : 21;
}

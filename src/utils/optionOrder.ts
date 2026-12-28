/**
 * Answer-option order for the solo quiz: shuffled once per attempt so old decks don't always put
 * the correct answer in the same position. Same exceptions as the backend:
 * - options that refer to other options ("all of the above", "none of the above",
 *   "both … and …", "… and … only") keep the stored order;
 * - all-numeric options are sorted ascending.
 * Marking stays text-based, so the order never affects the score.
 */

const REFERS_TO_OTHER_OPTIONS: RegExp[] = [
  /\b(all|none)\s+of\s+the\s+above\b/i,
  /\bboth\b[\s\S]*\band\b/i,
  /\band\b[\s\S]*\bonly\b/i,
];

const NUMERIC = /^[-+]?(\d+(\.\d+)?|\.\d+)$/;

function refersToOtherOptions(option: string): boolean {
  return REFERS_TO_OTHER_OPTIONS.some((pattern) => pattern.test(option));
}

function isNumeric(option: string): boolean {
  return NUMERIC.test(option.trim().replace(/,/g, ''));
}

function shuffled<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A new order for one attempt (a new array; the input isn't changed). */
export function arrangeOptions(options: string[]): string[] {
  if (options.some(refersToOtherOptions)) {
    return [...options];
  }
  if (options.length > 0 && options.every(isNumeric)) {
    const value = (option: string) => Number(option.trim().replace(/,/g, ''));
    return [...options].sort((a, b) => value(a) - value(b));
  }
  return shuffled(options);
}

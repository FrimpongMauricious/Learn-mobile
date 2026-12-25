import { Level } from '../types';

/** "SECONDARY" → "Secondary". */
export function levelLabel(level: Level | string): string {
  const lower = level.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** "1 question" / "12 questions". */
export function questionsLabel(count: number): string {
  return count === 1 ? '1 question' : `${count} questions`;
}

/** "Good morning" / "Good afternoon" / "Good evening" by the device's local time. */
export function greetingForNow(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) {
    return 'Good morning';
  }
  if (hour < 18) {
    return 'Good afternoon';
  }
  return 'Good evening';
}

/** Up to two initials from a name, e.g. "ama owusu" → "AO", "kwame" → "KW". */
export function nameInitials(name: string): string {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (words.length === 0) {
    return '?';
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

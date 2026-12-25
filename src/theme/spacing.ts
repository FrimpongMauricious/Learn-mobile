export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

/** Side padding for screens (Login and Register use auth). */
export const screenPadding = {
  default: 20,
  auth: 24,
} as const;

export const radius = {
  input: 14,
  iconSquare: 12,
  tile: 14,
  option: 18,
  card: 20,
  hero: 24,
  sheet: 28,
  pill: 999,
} as const;

/** Minimum touch target (width and height). */
export const MIN_TOUCH = 44;

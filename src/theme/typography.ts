import { TextStyle } from 'react-native';

/**
 * Font family names as registered by useFonts in App.tsx.
 * Weights come from the font file itself, so text styles set fontFamily, never fontWeight
 * (Android ignores fontWeight with custom fonts or falls back to the system font).
 */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  displaySemibold: 'SpaceGrotesk_600SemiBold',
  displayBold: 'SpaceGrotesk_700Bold',
} as const;

export const typography = {
  /** Space Grotesk: screen titles, scores, prices, big numbers. */
  screenTitle: { fontFamily: fonts.displayBold, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  heroTitle: { fontFamily: fonts.displayBold, fontSize: 36, lineHeight: 40, letterSpacing: -0.5 },
  question: { fontFamily: fonts.displaySemibold, fontSize: 25, lineHeight: 32 },
  sectionTitle: { fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 28 },
  score: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, letterSpacing: -0.5 },
  bigNumber: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 32 },
  price: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 30 },
  ringValue: { fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 32 },
  tileInitials: { fontFamily: fonts.displayBold, fontSize: 17, lineHeight: 20 },

  /** Inter: everything else. */
  cardTitle: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21 },
  body: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21 },
  bodyRegular: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16 },
  badge: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, letterSpacing: 0.5 },
  button: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22 },
  input: { fontFamily: fonts.medium, fontSize: 16 },
} satisfies Record<string, TextStyle>;

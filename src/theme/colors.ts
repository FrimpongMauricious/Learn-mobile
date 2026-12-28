import { Platform, ViewStyle } from 'react-native';

/** Every colour the UI uses. Both palettes have exactly these keys. */
export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  segmentBg: string;
  segmentOn: string;
  border: string;
  borderStrong: string;
  text: string;
  textSoft: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  onAccent: string;
  accentText: string;
  progress: string;
  ring: string;
  selectedBg: string;
  selectedBorder: string;
  violet: string;
  onViolet: string;
  premiumBg: string;
  premiumBorder: string;
  fileIconBg: string;
  fileIcon: string;
  easy: string;
  medium: string;
  mediumBg: string;
  hard: string;
  successBg: string;
  errorBg: string;
  errorText: string;
  errorBorder: string;
  tabBg: string;
  tabBorder: string;
  scrim: string;
  handle: string;
  placeholder: string;
  /** Battle podium blocks for 2nd and 3rd place (1st uses accent). */
  podiumSilver: string;
  podiumBronze: string;
  /** Battle question timer ring (amber; the last 5 seconds use hard). */
  timer: string;
}

export const lightColors: Palette = {
  bg: '#F4F4EF',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F1EB',
  segmentBg: '#ECECE5',
  segmentOn: '#FFFFFF',
  border: '#E3E3DA',
  borderStrong: '#C9CABE',
  text: '#15161F',
  textSoft: '#3A3C4C',
  textMuted: '#5D6075',
  textFaint: '#6B6E82',
  accent: '#C8F169',
  onAccent: '#15161F',
  accentText: '#4A6A00',
  progress: '#7FAE14',
  ring: '#86B520',
  selectedBg: '#F3FADF',
  selectedBorder: '#86B520',
  violet: '#6A57E8',
  onViolet: '#FFFFFF',
  premiumBg: '#F1EEFF',
  premiumBorder: '#DCD5FF',
  fileIconBg: '#EFEBFF',
  fileIcon: '#5B49D6',
  easy: '#13704F',
  medium: '#875400',
  mediumBg: '#FFF1D6',
  hard: '#A8372A',
  successBg: '#DFF5EC',
  errorBg: '#FDECEA',
  errorText: '#A8372A',
  errorBorder: '#F0C6BF',
  tabBg: '#FFFFFF',
  tabBorder: '#E7E7E0',
  scrim: 'rgba(21,22,31,0.42)',
  handle: '#D3D3CA',
  placeholder: '#7E8197',
  podiumSilver: '#E6E6EE',
  podiumBronze: '#F5E3CF',
  timer: '#E0990A',
};

export const darkColors: Palette = {
  bg: '#0E0F1A',
  surface: '#181A2B',
  surfaceAlt: '#22253A',
  segmentBg: '#181A2B',
  segmentOn: '#2E3150',
  border: '#2C2F48',
  borderStrong: '#3A3D58',
  text: '#F4F4F8',
  textSoft: '#C9CBDD',
  textMuted: '#A3A6BF',
  textFaint: '#8C8FA8',
  accent: '#C8F169',
  onAccent: '#15161F',
  accentText: '#C8F169',
  progress: '#C8F169',
  ring: '#C8F169',
  selectedBg: '#1F2414',
  selectedBorder: '#C8F169',
  violet: '#9C8CFF',
  onViolet: '#15161F',
  premiumBg: '#22203A',
  premiumBorder: '#3B3664',
  fileIconBg: '#2E2850',
  fileIcon: '#B9AEFF',
  easy: '#5EE0B5',
  medium: '#FFC560',
  mediumBg: '#3A2F14',
  hard: '#FF9C8F',
  successBg: '#1E3329',
  errorBg: '#2A1C22',
  errorText: '#FF9C8F',
  errorBorder: '#4A2A30',
  tabBg: '#12131F',
  tabBorder: '#23253A',
  scrim: 'rgba(6,7,14,0.72)',
  handle: '#3A3D58',
  placeholder: '#7E8197',
  podiumSilver: '#2C2F48',
  podiumBronze: '#3A2F22',
  timer: '#FFC560',
};

/** Colours that are the same in both modes. */
export const fixedColors = {
  /** The upload hero card is always lime with dark ink, in both modes. */
  heroBg: '#C8F169',
  heroInk: '#15161F',
  heroButtonText: '#FFFFFF',
  /** Deck tile tints; text on them is always tintInk. */
  deckTints: ['#9C8CFF', '#5EE0B5', '#FFC560', '#FF9C8F', '#7FD3FF'] as readonly string[],
  tintInk: '#15161F',
  /** Battle "Host a battle" card and the lobby code card: always dark, in both modes. */
  darkCard: '#15161F',
  darkCardText: '#F4F4F8',
  darkCardTextMuted: '#C9CBDD',
  darkCardTile: '#22253A',
  darkCardBorder: '#3A3D58',
  /** Soft decorative circles on the dark card (lime and violet, low opacity). */
  darkCardCircleLime: 'rgba(200,241,105,0.18)',
  darkCardCircleViolet: 'rgba(156,140,255,0.28)',
  /** Battle answer letter squares: A violet, B teal, C amber, D coral, E sky, F pink (text is tintInk). */
  answerTints: ['#9C8CFF', '#5EE0B5', '#FFC560', '#FF9C8F', '#7FD3FF', '#F2A7DD'] as readonly string[],
  /** The winner's crown on the battle podium (amber, both modes). */
  crown: '#FFC560',
  /** Podium confetti: lime, violet, teal, amber, coral. */
  confetti: ['#C8F169', '#9C8CFF', '#5EE0B5', '#FFC560', '#FF9C8F'] as readonly string[],
} as const;


/** A deck's tile colour, chosen deterministically from a hash of its title. */
export function deckTint(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const tints = fixedColors.deckTints;
  return tints[Math.abs(hash) % tints.length];
}

/** The subtle card shadow: light mode only (dark mode has none). */
export function cardShadow(scheme: 'light' | 'dark'): ViewStyle {
  if (scheme === 'dark') {
    return {};
  }
  return Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#15161F',
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    default: { elevation: 2 },
  });
}

import { useMemo } from 'react';
import { ColorScheme, useTheme } from '../context/ThemeContext';
import { Palette } from './colors';

/**
 * Returns styles built from the active palette, rebuilt only when the theme changes.
 * The factory should return StyleSheet.create({...}) and be defined at module level
 * so its identity is stable.
 */
export function useThemedStyles<T>(factory: (colors: Palette, scheme: ColorScheme) => T): T {
  const { colors, scheme } = useTheme();
  return useMemo(() => factory(colors, scheme), [factory, colors, scheme]);
}

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { cardShadow, Palette } from '../theme/colors';
import { ColorScheme } from '../context/ThemeContext';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

interface ToastProps {
  message: string | null;
  /** 'warning' for something that didn't work (e.g. "Too late"); default is a success tick. */
  tone?: 'success' | 'warning';
}

/** A short confirmation pinned near the bottom of the screen; renders nothing when message is null. */
export function Toast({ message, tone = 'success' }: ToastProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (!message) {
    return null;
  }
  return (
    <View style={styles.toast} pointerEvents="none" accessibilityLiveRegion="polite">
      <Ionicons
        name={tone === 'warning' ? 'alert-circle' : 'checkmark-circle'}
        size={20}
        color={tone === 'warning' ? colors.hard : colors.easy}
      />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      left: spacing.xl,
      right: spacing.xl,
      bottom: spacing.xl,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: radius.pill,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.xl,
      ...cardShadow(scheme),
    },
    text: {
      ...typography.body,
      flex: 1,
      color: colors.text,
    },
  });

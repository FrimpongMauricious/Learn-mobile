import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { cardShadow, Palette } from '../theme/colors';
import { ColorScheme } from '../context/ThemeContext';
import { MIN_TOUCH, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

interface ToastProps {
  message: string | null;
  /** 'warning' for something that didn't work (e.g. "Too late"); default is a success tick. */
  tone?: 'success' | 'warning';
  /** A text button at the end, e.g. "Open". Without one the toast ignores touches. */
  action?: { label: string; onPress: () => void };
  /** Distance from the bottom of the parent (default spacing.xl), e.g. to sit above the tab bar. */
  bottomOffset?: number;
}

/** A short confirmation pinned near the bottom of the screen; renders nothing when message is null. */
export function Toast({ message, tone = 'success', action, bottomOffset }: ToastProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (!message) {
    return null;
  }
  return (
    <View
      style={[styles.toast, bottomOffset !== undefined && { bottom: bottomOffset }, action && styles.toastWithAction]}
      pointerEvents={action ? 'box-none' : 'none'}
      accessibilityLiveRegion="polite"
    >
      <Ionicons
        name={tone === 'warning' ? 'alert-circle' : 'checkmark-circle'}
        size={20}
        color={tone === 'warning' ? colors.hard : colors.easy}
      />
      <Text style={styles.text}>{message}</Text>
      {action && (
        <Pressable
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          accessibilityRole="button"
          hitSlop={4}
        >
          <Text style={styles.actionText}>{action.label}</Text>
        </Pressable>
      )}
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
    toastWithAction: {
      paddingVertical: spacing.xs,
      paddingRight: spacing.xs,
    },
    text: {
      ...typography.body,
      flex: 1,
      color: colors.text,
    },
    action: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
    },
    actionPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    actionText: {
      ...typography.cardTitle,
      color: colors.accentText,
    },
  });

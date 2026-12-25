import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Button } from './Button';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
  /** Label for the retry button (default "Retry"). */
  retryLabel?: string;
  /** 'inline' is the compact form used inside forms (no icon, no button). */
  variant?: 'block' | 'inline';
  style?: StyleProp<ViewStyle>;
}

/** errorBg panel with errorText message and an optional Retry button. */
export function ErrorBanner({ message, onRetry, retryLabel = 'Retry', variant = 'block', style }: ErrorBannerProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  if (variant === 'inline') {
    return (
      <View style={[styles.inline, style]} accessibilityRole="alert">
        <Text style={styles.text}>{message}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.block, style]} accessibilityRole="alert">
      <View style={styles.row}>
        <Ionicons name="alert-circle" size={22} color={colors.errorText} />
        <Text style={[styles.text, styles.flexText]}>{message}</Text>
      </View>
      {!!onRetry && (
        <Button
          title={retryLabel}
          onPress={onRetry}
          variant="secondary"
          size="compact"
          icon="refresh"
          style={styles.retryButton}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    block: {
      backgroundColor: colors.errorBg,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      borderRadius: radius.card,
      padding: spacing.lg,
      gap: spacing.md,
    },
    inline: {
      backgroundColor: colors.errorBg,
      borderRadius: radius.input,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      marginBottom: spacing.lg,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    text: {
      ...typography.body,
      color: colors.errorText,
    },
    flexText: {
      flex: 1,
    },
    retryButton: {
      alignSelf: 'flex-start',
    },
  });

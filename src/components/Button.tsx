import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

export type ButtonVariant = 'primary' | 'secondary' | 'violet' | 'danger-outline' | 'danger';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Icon shown before the title. */
  icon?: IoniconName;
  /** Icon shown after the title (e.g. an arrow). */
  trailingIcon?: IoniconName;
  /** 'compact' is a shorter pill (44 high) for inline actions such as Retry. */
  size?: 'regular' | 'compact';
  style?: StyleProp<ViewStyle>;
}

function variantColors(variant: ButtonVariant, colors: Palette) {
  switch (variant) {
    case 'primary':
      return { bg: colors.accent, text: colors.onAccent, border: colors.accent };
    case 'secondary':
      return { bg: colors.surface, text: colors.text, border: colors.borderStrong };
    case 'violet':
      return { bg: colors.violet, text: colors.onViolet, border: colors.violet };
    case 'danger-outline':
      return { bg: 'transparent', text: colors.errorText, border: colors.errorBorder };
    case 'danger':
      return { bg: colors.errorBg, text: colors.errorText, border: colors.errorBorder };
  }
}

/** Pill button. Primary = lime accent; see ButtonVariant for the rest. */
export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  trailingIcon,
  size = 'regular',
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const isDisabled = disabled || loading;
  const palette = variantColors(variant, colors);

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'compact' && styles.compact,
        { backgroundColor: palette.bg, borderColor: palette.border },
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        <View style={styles.content}>
          {!!icon && <Ionicons name={icon} size={20} color={palette.text} />}
          <Text
            style={[styles.text, size === 'compact' && styles.compactText, { color: palette.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {!!trailingIcon && <Ionicons name={trailingIcon} size={20} color={palette.text} />}
        </View>
      )}
    </Pressable>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    minHeight: 44,
    paddingHorizontal: spacing.xl,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  text: {
    ...typography.button,
  },
  compactText: {
    ...typography.label,
    fontFamily: typography.cardTitle.fontFamily,
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.45,
  },
});

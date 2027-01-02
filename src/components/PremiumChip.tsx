import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

interface PremiumChipProps {
  /** "small" for quieter places such as a header line. */
  size?: 'default' | 'small';
  style?: StyleProp<ViewStyle>;
}

/** "PRO" pill for Premium users: lime with dark ink in both modes. Render it only when Premium. */
export function PremiumChip({ size = 'default', style }: PremiumChipProps) {
  const styles = useThemedStyles(makeStyles);
  const small = size === 'small';
  return (
    <View
      style={[styles.chip, small && styles.chipSmall, style]}
      accessible
      accessibilityRole="text"
      accessibilityLabel="Premium member"
    >
      <Text style={[styles.text, small && styles.textSmall]}>PRO</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    chip: {
      alignSelf: 'center',
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    chipSmall: {
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 1,
    },
    text: {
      ...typography.badge,
      color: colors.onAccent,
    },
    textSmall: {
      fontSize: 10,
      lineHeight: 14,
    },
  });

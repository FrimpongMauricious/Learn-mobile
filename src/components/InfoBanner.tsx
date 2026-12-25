import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

interface InfoBannerProps {
  message: string;
  style?: StyleProp<ViewStyle>;
}

/** A neutral notice (not an error): selectedBg panel with an info icon. */
export function InfoBanner({ message, style }: InfoBannerProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.container, style]}>
      <Ionicons name="information-circle" size={22} color={colors.accentText} />
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
      backgroundColor: colors.selectedBg,
      borderWidth: 1,
      borderColor: colors.selectedBorder,
      borderRadius: radius.card,
      padding: spacing.lg,
    },
    text: {
      ...typography.body,
      flex: 1,
      color: colors.text,
    },
  });

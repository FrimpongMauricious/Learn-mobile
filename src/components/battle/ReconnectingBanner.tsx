import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { Palette } from '../../theme/colors';
import { screenPadding, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { BattleConnection } from '../../types';

/** A slim "Reconnecting…" strip while the live connection is down; nothing when online. */
export function ReconnectingBanner({ connection }: { connection: BattleConnection }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  if (connection !== 'reconnecting') {
    return null;
  }
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <ActivityIndicator size="small" color={colors.textSoft} />
      <Text style={styles.text}>Reconnecting…</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: screenPadding.default,
      backgroundColor: colors.surfaceAlt,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    text: {
      ...typography.caption,
      color: colors.textSoft,
    },
  });

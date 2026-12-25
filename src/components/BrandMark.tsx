import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { fonts } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

/** The 40×40 lime logo mark with a graduation cap, followed by the "Learn" wordmark. */
export function BrandMark() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row} accessibilityRole="header" accessibilityLabel="Learn">
      <View style={styles.mark}>
        <Ionicons name="school" size={22} color={colors.onAccent} />
      </View>
      <Text style={styles.wordmark}>Learn</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    mark: {
      width: 40,
      height: 40,
      borderRadius: radius.iconSquare,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    wordmark: {
      fontFamily: fonts.displayBold,
      fontSize: 24,
      lineHeight: 30,
      color: colors.text,
    },
  });

import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

interface InfoBannerProps {
  message: string;
  style?: ViewStyle;
}

/** A neutral notice (not an error), styled like ErrorBanner but in the primary color. */
export function InfoBanner({ message, style }: InfoBannerProps) {
  return (
    <View style={[styles.container, style]}>
      <Text style={styles.text}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    padding: spacing.lg,
  },
  text: {
    color: colors.text,
    fontSize: 14,
  },
});

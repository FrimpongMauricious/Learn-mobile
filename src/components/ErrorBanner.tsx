import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Button } from './Button';

interface ErrorBannerProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>{message}</Text>
      {!!onRetry && (
        <Button title="Retry" onPress={onRetry} variant="secondary" style={styles.retryButton} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: 10,
    padding: spacing.lg,
    margin: spacing.lg,
  },
  text: {
    color: colors.error,
    fontSize: 14,
    marginBottom: spacing.sm,
  },
  retryButton: {
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingVertical: spacing.sm,
  },
});

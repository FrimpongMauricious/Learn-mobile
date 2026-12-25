import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

interface LoadingOverlayProps {
  message?: string;
  fullScreen?: boolean;
}

export function LoadingOverlay({ message, fullScreen = true }: LoadingOverlayProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.container, fullScreen && styles.fullScreen]} accessibilityRole="progressbar">
      <ActivityIndicator size="large" color={colors.progress} />
      {!!message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xxl,
    },
    fullScreen: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    message: {
      ...typography.body,
      marginTop: spacing.lg,
      color: colors.textMuted,
      textAlign: 'center',
      maxWidth: 320,
    },
  });

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Button } from './Button';

interface EmptyStateProps {
  message: string;
  title?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ message, title, icon = 'albums-outline', actionLabel, onAction }: EmptyStateProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.container}>
      <View style={styles.iconSquare}>
        <Ionicons name={icon} size={28} color={colors.textMuted} />
      </View>
      {!!title && <Text style={styles.title}>{title}</Text>}
      <Text style={styles.text}>{message}</Text>
      {!!actionLabel && !!onAction && (
        <Button title={actionLabel} onPress={onAction} icon="add" style={styles.button} />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xxl,
      paddingVertical: spacing.xxxl,
      gap: spacing.md,
    },
    iconSquare: {
      width: 56,
      height: 56,
      borderRadius: radius.option,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      ...typography.sectionTitle,
      color: colors.text,
      textAlign: 'center',
    },
    text: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      textAlign: 'center',
    },
    button: {
      marginTop: spacing.sm,
      minWidth: 200,
    },
  });

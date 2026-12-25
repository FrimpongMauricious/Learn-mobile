import React, { PropsWithChildren } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ColorScheme } from '../context/ThemeContext';
import { cardShadow, Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { useThemedStyles } from '../theme/useThemedStyles';

interface CardProps {
  style?: StyleProp<ViewStyle>;
}

/** Surface card: 1px border, radius 20, subtle shadow in light mode. */
export function Card({ children, style }: PropsWithChildren<CardProps>) {
  const styles = useThemedStyles(makeStyles);
  return <View style={[styles.card, style]}>{children}</View>;
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      ...cardShadow(scheme),
    },
  });

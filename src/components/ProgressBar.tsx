import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Palette } from '../theme/colors';
import { radius } from '../theme/spacing';
import { useThemedStyles } from '../theme/useThemedStyles';

interface ProgressBarProps {
  /** 0 to 1. */
  progress: number;
  style?: StyleProp<ViewStyle>;
}

/** 8-high rounded bar: progress colour on a surfaceAlt track. */
export function ProgressBar({ progress, style }: ProgressBarProps) {
  const styles = useThemedStyles(makeStyles);
  const clamped = Math.min(Math.max(progress, 0), 1);
  return (
    <View
      style={[styles.track, style]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <View style={[styles.fill, { width: `${clamped * 100}%` }]} />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    track: {
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: colors.progress,
    },
  });

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { typography } from '../theme/typography';

interface ScoreRingProps {
  /** 0 to 100. */
  percent: number;
  size?: number;
  strokeWidth?: number;
}

/** A ring that fills clockwise from 12 o'clock, with the percentage in the middle. */
export function ScoreRing({ percent, size = 116, strokeWidth = 12 }: ScoreRingProps) {
  const { colors } = useTheme();
  const clamped = Math.min(Math.max(percent, 0), 100);
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={`${clamped}% correct`}
    >
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={r} stroke={colors.surfaceAlt} strokeWidth={strokeWidth} fill="none" />
        {clamped > 0 && (
          <Circle
            cx={center}
            cy={center}
            r={r}
            stroke={colors.ring}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - clamped / 100)}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={[typography.ringValue, { color: colors.text }]}>{clamped}%</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

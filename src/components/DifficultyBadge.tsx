import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { Difficulty } from '../types';

interface DifficultyBadgeProps {
  difficulty: Difficulty;
}

const badgeColors: Record<Difficulty, string> = {
  EASY: colors.success,
  MEDIUM: colors.primary,
  HARD: colors.error,
};

export function DifficultyBadge({ difficulty }: DifficultyBadgeProps) {
  const color = badgeColors[difficulty];

  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.text, { color }]}>{difficulty}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});

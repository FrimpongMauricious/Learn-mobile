import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Difficulty } from '../types';
import { Badge } from './Badge';

interface DifficultyBadgeProps {
  difficulty: Difficulty;
}

/** EASY / MEDIUM / HARD in the palette's difficulty colours. */
export function DifficultyBadge({ difficulty }: DifficultyBadgeProps) {
  const { colors } = useTheme();
  const palettes: Record<Difficulty, { color: string; bg: string }> = {
    EASY: { color: colors.easy, bg: colors.successBg },
    MEDIUM: { color: colors.medium, bg: colors.mediumBg },
    HARD: { color: colors.hard, bg: colors.errorBg },
  };
  // Unknown values (e.g. old data) fall back to the neutral medium colours instead of crashing.
  const palette = palettes[difficulty] ?? palettes.MEDIUM;

  return <Badge label={difficulty} color={palette.color} backgroundColor={palette.bg} />;
}

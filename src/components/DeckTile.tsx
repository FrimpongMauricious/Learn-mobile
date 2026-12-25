import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { deckTint, fixedColors } from '../theme/colors';
import { radius } from '../theme/spacing';
import { typography } from '../theme/typography';

interface DeckTileProps {
  deckId: string;
  title: string;
  size?: number;
}

/** Up to two initials from the title, e.g. "CPU Scheduling" → "CS". */
export function deckInitials(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter((word) => /[A-Za-z0-9]/.test(word));
  if (words.length === 0) {
    return '?';
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** The coloured square with a deck's initials; the tint is fixed per deck id. */
export function DeckTile({ deckId, title, size = 48 }: DeckTileProps) {
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, backgroundColor: deckTint(deckId) },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={styles.initials}>{deckInitials(title)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: radius.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    ...typography.tileInitials,
    color: fixedColors.tintInk,
  },
});

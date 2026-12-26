import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { fixedColors, Palette } from '../../theme/colors';
import { spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { LeaderboardEntry } from '../../types';
import { PlayerAvatar } from './PlayerAvatar';

interface PodiumProps {
  /** Final standings, best first; only the top three are drawn. */
  standings: LeaderboardEntry[];
}

type Place = 1 | 2 | 3;

const BLOCK_HEIGHTS: Record<Place, number> = { 1: 150, 2: 110, 3: 84 };

/** 2nd · 1st · 3rd blocks with avatars on top; the winner gets a crown and a lime ring. */
export function Podium({ standings }: PodiumProps) {
  const styles = useThemedStyles(makeStyles);
  const order: Place[] = [2, 1, 3];
  return (
    <View style={styles.row}>
      {order.map((place) => (
        <PodiumColumn key={place} place={place} entry={standings[place - 1] ?? null} />
      ))}
    </View>
  );
}

function PodiumColumn({ place, entry }: { place: Place; entry: LeaderboardEntry | null }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const blockColor = place === 1 ? colors.accent : place === 2 ? colors.podiumSilver : colors.podiumBronze;
  const rankInk = place === 1 ? colors.onAccent : colors.text;
  const scoreInk = place === 1 ? colors.onAccent : colors.textSoft;

  return (
    <View style={styles.column}>
      {entry && (
        <View style={styles.person}>
          {place === 1 && <MaterialCommunityIcons name="crown" size={34} color={fixedColors.crown} />}
          <PlayerAvatar
            seat={entry.seat}
            initials={entry.initials}
            size={place === 1 ? 68 : 52}
            ringColor={place === 1 ? colors.accent : undefined}
            ringWidth={3}
          />
          <Text style={styles.name} numberOfLines={1}>
            {entry.name}
          </Text>
        </View>
      )}
      <View
        style={[styles.block, { height: BLOCK_HEIGHTS[place], backgroundColor: blockColor }]}
        accessibilityLabel={entry ? `${place}: ${entry.name}, ${entry.score} points` : undefined}
      >
        <Text style={[styles.rank, { color: rankInk }]}>{place}</Text>
        {entry && <Text style={[styles.score, { color: scoreInk }]}>{entry.score.toLocaleString()}</Text>}
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.md,
    },
    column: {
      flex: 1,
    },
    person: {
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    name: {
      ...typography.cardTitle,
      color: colors.text,
      marginTop: spacing.sm,
      maxWidth: '100%',
    },
    block: {
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rank: {
      fontFamily: fonts.displayBold,
      fontSize: 38,
      lineHeight: 42,
    },
    score: {
      ...typography.caption,
      fontSize: 13,
      marginTop: 2,
    },
  });

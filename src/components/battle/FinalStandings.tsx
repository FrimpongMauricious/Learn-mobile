import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { LeaderboardEntry } from '../../types';
import { Card } from '../Card';
import { PlayerAvatar } from './PlayerAvatar';

interface FinalStandingsProps {
  /** Everyone, best first. */
  standings: LeaderboardEntry[];
  /** Questions in the battle, for the "correct" column. */
  total: number;
}

/** Host-only card under the podium: every player in rank order; the user's own row is highlighted. */
export function FinalStandings({ standings, total }: FinalStandingsProps) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Full standings</Text>
      {standings.map((entry) => (
        <View key={entry.playerId} style={[styles.row, entry.isMe && styles.rowMe]}>
          <Text style={[styles.rank, entry.isMe && styles.rankMe]}>{entry.rank}</Text>
          <PlayerAvatar seat={entry.seat} initials={entry.initials} size={32} />
          <Text style={styles.name} numberOfLines={1}>
            {entry.name}
          </Text>
          <Text style={styles.score}>{entry.score.toLocaleString()}</Text>
          <Text style={styles.correct}>
            {entry.correct ?? 0}/{total}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.md,
      gap: spacing.xs,
    },
    title: {
      ...typography.cardTitle,
      color: colors.text,
      paddingHorizontal: spacing.sm,
      marginBottom: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 48,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.tile,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    rowMe: {
      backgroundColor: colors.selectedBg,
      borderColor: colors.selectedBorder,
    },
    rank: {
      fontFamily: fonts.displayBold,
      fontSize: 16,
      lineHeight: 20,
      color: colors.textMuted,
      width: 20,
      textAlign: 'center',
    },
    rankMe: {
      color: colors.accentText,
    },
    name: {
      ...typography.body,
      flex: 1,
      color: colors.text,
    },
    score: {
      fontFamily: fonts.displayBold,
      fontSize: 16,
      lineHeight: 20,
      color: colors.text,
    },
    correct: {
      ...typography.small,
      color: colors.textMuted,
      minWidth: 40,
      textAlign: 'right',
    },
  });

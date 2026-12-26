import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ColorScheme } from '../../context/ThemeContext';
import { cardShadow, Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { LeaderboardEntry } from '../../types';
import { PlayerAvatar } from './PlayerAvatar';

type DeltaTone = 'up' | 'down' | 'neutral';

function deltaLine(entry: LeaderboardEntry): { text: string; tone: DeltaTone } {
  if (entry.result === 'missed') {
    return { text: 'Missed this one · +0', tone: 'neutral' };
  }
  const points = `+${entry.pointsThisRound}`;
  if (entry.previousRank !== null && entry.previousRank > entry.rank) {
    return { text: `▲ up ${entry.previousRank - entry.rank} · ${points}`, tone: 'up' };
  }
  if (entry.previousRank !== null && entry.previousRank < entry.rank) {
    return { text: `▼ down ${entry.rank - entry.previousRank} · ${points}`, tone: 'down' };
  }
  return { text: entry.result === 'wrong' ? `Not this time · ${points}` : points, tone: entry.pointsThisRound > 0 ? 'up' : 'neutral' };
}

export function LeaderboardRow({ entry }: { entry: LeaderboardEntry }) {
  const styles = useThemedStyles(makeStyles);
  const delta = deltaLine(entry);
  return (
    <View style={[styles.row, entry.isMe && styles.rowMe]}>
      <Text style={[styles.rank, entry.isMe && styles.rankMe]}>{entry.rank}</Text>
      <PlayerAvatar seat={entry.seat} initials={entry.initials} size={40} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {entry.name}
        </Text>
        <Text
          style={[
            styles.delta,
            delta.tone === 'up' && styles.deltaUp,
            delta.tone === 'down' && styles.deltaDown,
          ]}
          numberOfLines={1}
        >
          {delta.text}
        </Text>
      </View>
      <Text style={styles.score}>{entry.score.toLocaleString()}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 68,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.option,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...cardShadow(scheme),
    },
    rowMe: {
      backgroundColor: colors.selectedBg,
      borderWidth: 2,
      borderColor: colors.selectedBorder,
    },
    rank: {
      fontFamily: fonts.displayBold,
      fontSize: 18,
      lineHeight: 22,
      color: colors.textMuted,
      width: 28,
    },
    rankMe: {
      color: colors.accentText,
    },
    text: {
      flex: 1,
    },
    name: {
      ...typography.cardTitle,
      color: colors.text,
    },
    delta: {
      ...typography.caption,
      fontSize: 13,
      color: colors.textMuted,
      marginTop: 2,
    },
    deltaUp: {
      color: colors.easy,
    },
    deltaDown: {
      color: colors.hard,
    },
    score: {
      fontFamily: fonts.displayBold,
      fontSize: 19,
      lineHeight: 24,
      color: colors.text,
    },
  });

import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ColorScheme, useTheme } from '../../context/ThemeContext';
import { cardShadow, Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { BattlePlayer } from '../../types';
import { PlayerAvatar } from './PlayerAvatar';

/** A lobby slot for a player who has joined. */
export function PlayerTile({ player }: { player: BattlePlayer }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.tile, styles.filled]}>
      <PlayerAvatar seat={player.seat} initials={player.initials} size={38} shape="square" />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {player.name}
        </Text>
        {player.isHost ? (
          <Text style={styles.hostTag}>Host</Text>
        ) : (
          <Text style={styles.readyTag}>{player.isReady ? 'Ready' : 'Joining…'}</Text>
        )}
      </View>
    </View>
  );
}

/** A dashed slot waiting for someone to join. */
export function EmptyPlayerTile() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={[styles.tile, styles.empty]}>
      <View style={styles.emptySquare}>
        <Ionicons name="add" size={22} color={colors.textMuted} />
      </View>
      <Text style={styles.waiting} numberOfLines={1}>
        Waiting…
      </Text>
    </View>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      borderRadius: radius.option,
    },
    filled: {
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      ...cardShadow(scheme),
    },
    text: {
      flex: 1,
    },
    name: {
      ...typography.cardTitle,
      color: colors.text,
    },
    hostTag: {
      ...typography.caption,
      fontSize: 13,
      color: colors.accentText,
    },
    readyTag: {
      ...typography.label,
      fontSize: 13,
      color: colors.textMuted,
    },
    empty: {
      borderStyle: 'dashed',
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
    },
    emptySquare: {
      width: 38,
      height: 38,
      borderRadius: 11,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    waiting: {
      ...typography.bodyRegular,
      flex: 1,
      color: colors.textMuted,
    },
  });

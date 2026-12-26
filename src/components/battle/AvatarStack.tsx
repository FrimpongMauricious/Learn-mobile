import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { BattlePlayer } from '../../types';
import { PlayerAvatar } from './PlayerAvatar';

interface AvatarStackProps {
  players: BattlePlayer[];
  /** Players in this list are drawn normally; everyone else gets the dimmed "pending" style. */
  doneIds?: string[];
  size?: number;
}

/** Overlapping avatars, each with a ring in the screen background colour. */
export function AvatarStack({ players, doneIds, size = 32 }: AvatarStackProps) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.row}
      accessibilityLabel={`${players.length} ${players.length === 1 ? 'player' : 'players'}`}
    >
      {players.map((player, i) => (
        <PlayerAvatar
          key={player.id}
          seat={player.seat}
          initials={player.initials}
          size={size}
          ringColor={colors.bg}
          ringWidth={2}
          pending={doneIds ? !doneIds.includes(player.id) : false}
          style={i > 0 ? { marginLeft: -Math.round(size * 0.12) } : undefined}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

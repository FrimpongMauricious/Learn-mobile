import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { fixedColors } from '../../theme/colors';
import { fonts } from '../../theme/typography';

interface PlayerAvatarProps {
  /** Join order; picks the tint (violet, teal, amber, coral, sky…). */
  seat: number;
  initials: string;
  size?: number;
  /** 'square' is the rounded square used in the lobby tiles. */
  shape?: 'circle' | 'square';
  /** Optional ring around the avatar (e.g. the background colour in a stack, lime for the winner). */
  ringColor?: string;
  ringWidth?: number;
  /** Greyed out (surfaceAlt with muted initials), for players who haven't answered yet. */
  pending?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The player's initials on the tint for their seat. */
export function PlayerAvatar({
  seat,
  initials,
  size = 44,
  shape = 'circle',
  ringColor,
  ringWidth = 2,
  pending = false,
  style,
}: PlayerAvatarProps) {
  const { colors } = useTheme();
  const tint = fixedColors.deckTints[seat % fixedColors.deckTints.length];
  return (
    <View
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: shape === 'circle' ? size / 2 : Math.round(size * 0.3),
          backgroundColor: pending ? colors.surfaceAlt : tint,
        },
        ringColor ? { borderWidth: ringWidth, borderColor: ringColor } : null,
        style,
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text
        style={[
          styles.initials,
          { fontSize: Math.round(size * 0.36), color: pending ? colors.textMuted : fixedColors.tintInk },
        ]}
      >
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontFamily: fonts.bold,
  },
});

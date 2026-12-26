import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { fixedColors } from '../../theme/colors';
import { MIN_TOUCH, radius, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';

interface CodeDisplayProps {
  code: string;
  deckTitle: string;
  /** Called after the code is copied, so the screen can show its "Code copied" toast. */
  onCopied: () => void;
}

/** The always-dark lobby card: the code in lime tiles, with Copy and Share invite. */
export function CodeDisplay({ code, deckTitle, onCopied }: CodeDisplayProps) {
  const handleCopy = async () => {
    try {
      await Clipboard.setStringAsync(code);
      onCopied();
    } catch (err) {
      if (__DEV__) {
        console.log('[battle] copy failed', err);
      }
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Join my "${deckTitle}" battle on Learn! Code: ${code}`,
      });
    } catch (err) {
      if (__DEV__) {
        console.log('[battle] share failed', err);
      }
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Share this code with your friends</Text>
      <View style={styles.tiles} accessibilityLabel={`Battle code ${code.split('').join(' ')}`}>
        {code.split('').map((char, i) => (
          <View key={i} style={styles.tile}>
            <Text style={styles.char}>{char}</Text>
          </View>
        ))}
      </View>
      <View style={styles.buttons}>
        <Pressable
          onPress={handleCopy}
          style={({ pressed }) => [styles.button, styles.copyButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Copy code"
        >
          <Ionicons name="copy-outline" size={18} color={fixedColors.darkCardText} />
          <Text style={[styles.buttonText, { color: fixedColors.darkCardText }]}>Copy</Text>
        </Pressable>
        <Pressable
          onPress={handleShare}
          style={({ pressed }) => [styles.button, styles.shareButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="share-social-outline" size={18} color={fixedColors.heroInk} />
          <Text style={[styles.buttonText, { color: fixedColors.heroInk }]}>Share invite</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: fixedColors.darkCard,
    borderRadius: radius.hero,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.lg,
  },
  label: {
    ...typography.label,
    fontSize: 15,
    color: fixedColors.darkCardTextMuted,
    textAlign: 'center',
  },
  tiles: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  tile: {
    width: 48,
    height: 56,
    borderRadius: radius.iconSquare,
    backgroundColor: fixedColors.darkCardTile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  char: {
    fontFamily: fonts.displayBold,
    fontSize: 30,
    lineHeight: 36,
    color: fixedColors.heroBg,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  button: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  copyButton: {
    borderWidth: 1,
    borderColor: fixedColors.darkCardBorder,
  },
  shareButton: {
    backgroundColor: fixedColors.heroBg,
  },
  buttonText: {
    ...typography.button,
    fontSize: 16,
  },
  pressed: {
    opacity: 0.8,
  },
});

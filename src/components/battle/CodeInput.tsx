import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputInstance, View } from 'react-native';
import { Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fonts } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { useRevealFocusedInput } from '../FormScrollView';

export const BATTLE_CODE_LENGTH = 5;

/** Uppercases and keeps only A–Z and 2–9 (0/1 are left out so they can't be confused with O/I). */
export function sanitizeBattleCode(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, '')
    .slice(0, BATTLE_CODE_LENGTH);
}

interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  onSubmit?: () => void;
}

/** Five boxes driven by one hidden TextInput; typing or pasting fills them in order. */
export function CodeInput({ value, onChange, onSubmit }: CodeInputProps) {
  const styles = useThemedStyles(makeStyles);
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const revealFocusedInput = useRevealFocusedInput();

  // The box the next character goes into (the last box when full).
  const activeIndex = Math.min(value.length, BATTLE_CODE_LENGTH - 1);

  return (
    <Pressable
      onPress={() => inputRef.current?.focus()}
      accessibilityRole="none"
      accessibilityLabel={`Battle code, ${value.length} of ${BATTLE_CODE_LENGTH} characters entered`}
    >
      <View style={styles.row} pointerEvents="none">
        {Array.from({ length: BATTLE_CODE_LENGTH }, (_, i) => (
          <View key={i} style={[styles.box, focused && i === activeIndex && styles.boxFocused]}>
            <Text style={styles.char}>{value[i] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => onChange(sanitizeBattleCode(text))}
        onFocus={() => {
          setFocused(true);
          revealFocusedInput();
        }}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        keyboardType="default"
        returnKeyType="go"
        maxLength={BATTLE_CODE_LENGTH + 10 /* room for a pasted code with spaces */}
        caretHidden
        style={styles.hiddenInput}
        accessibilityLabel="Battle code"
      />
    </Pressable>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    box: {
      flex: 1,
      height: 56,
      borderRadius: radius.input,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boxFocused: {
      borderWidth: 2,
      borderColor: colors.selectedBorder,
    },
    char: {
      fontFamily: fonts.displayBold,
      fontSize: 24,
      lineHeight: 30,
      color: colors.text,
    },
    // Covers the boxes invisibly so taps and long-press paste reach it.
    hiddenInput: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      opacity: 0,
      color: 'transparent',
    },
  });

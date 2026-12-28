import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ColorScheme, useTheme } from '../../context/ThemeContext';
import { cardShadow, fixedColors, Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { AnswerLayout, optionFontSize, optionLineHeight } from '../../utils/answerLayout';

export type AnswerTileState = 'default' | 'selected' | 'faded' | 'correct' | 'wrong';

/** Questions have 2–6 options. */
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

interface AnswerTileProps {
  index: number;
  text: string;
  state: AnswerTileState;
  disabled: boolean;
  onPress: () => void;
  /** A short line under the answer, e.g. "Answer not sent". */
  note?: string;
  /** 'grid' = one cell of the two-column grid; 'list' = a full-width row (letter left, text wrapping right). */
  layout?: AnswerLayout;
}

/** One answer option. The text is never truncated, in either layout. */
export function AnswerTile({ index, text, state, disabled, onPress, note, layout = 'grid' }: AnswerTileProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const letter = LETTERS[index] ?? String(index + 1);
  const tint = fixedColors.answerTints[index % fixedColors.answerTints.length];

  const letterBg = state === 'selected' ? colors.accent : tint;
  const letterInk = state === 'selected' ? colors.onAccent : fixedColors.tintInk;

  const fontSize = optionFontSize(text);
  const letterSquare = (
    <View style={[styles.letter, { backgroundColor: letterBg }]}>
      <Text style={[styles.letterText, { color: letterInk }]}>{letter}</Text>
    </View>
  );
  const mark =
    state === 'correct' ? (
      <View style={[styles.mark, { backgroundColor: colors.successBg }]}>
        <Ionicons name="checkmark" size={16} color={colors.easy} />
      </View>
    ) : state === 'wrong' ? (
      <View style={[styles.mark, { backgroundColor: colors.errorBg }]}>
        <Ionicons name="close" size={16} color={colors.hard} />
      </View>
    ) : null;
  // No numberOfLines: answers always show in full.
  const answerText = (
    <Text style={[styles.text, { fontSize, lineHeight: optionLineHeight(fontSize) }]}>{text}</Text>
  );
  const noteRow = note ? (
    <View style={styles.noteRow}>
      <Ionicons name="cloud-offline-outline" size={14} color={colors.hard} />
      <Text style={styles.note} accessibilityLiveRegion="polite">
        {note}
      </Text>
    </View>
  ) : null;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.tile,
        layout === 'list' && styles.tileList,
        state === 'selected' && styles.selected,
        state === 'faded' && styles.faded,
        state === 'correct' && styles.correct,
        state === 'wrong' && styles.wrong,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${letter}: ${text}`}
      accessibilityState={{ selected: state === 'selected', disabled }}
    >
      {layout === 'list' ? (
        <View style={styles.listRow}>
          {letterSquare}
          <View style={styles.listText}>
            {answerText}
            {noteRow}
          </View>
          {mark}
        </View>
      ) : (
        <>
          <View style={styles.topRow}>
            {letterSquare}
            {mark}
          </View>
          {answerText}
          {noteRow}
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    tile: {
      flex: 1,
      minHeight: 120,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: spacing.md + 2,
      gap: spacing.md,
      // Letter square at the top, answer text at the bottom.
      justifyContent: 'space-between',
      ...cardShadow(scheme),
    },
    // Full-width row, like the solo Quiz options.
    tileList: {
      flex: 0,
      minHeight: 64,
      borderRadius: radius.option,
      justifyContent: 'center',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    listRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    listText: {
      flex: 1,
      gap: spacing.xs,
    },
    selected: {
      backgroundColor: colors.selectedBg,
      borderWidth: 2.5,
      borderColor: colors.selectedBorder,
    },
    faded: {
      opacity: 0.4,
    },
    correct: {
      borderWidth: 2.5,
      borderColor: colors.easy,
    },
    wrong: {
      borderWidth: 2.5,
      borderColor: colors.hard,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    letter: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterText: {
      fontFamily: fonts.displayBold,
      fontSize: 16,
      lineHeight: 20,
    },
    mark: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
    text: {
      ...typography.cardTitle,
      lineHeight: 20,
      color: colors.text,
    },
    noteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: -spacing.xs,
    },
    note: {
      ...typography.caption,
      color: colors.hard,
    },
  });

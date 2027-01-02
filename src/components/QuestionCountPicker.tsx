import React from 'react';
import { Pressable, StyleSheet, Text, TextInputInstance, View } from 'react-native';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import {
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  QUESTION_COUNT_PRESETS,
  QuestionCountValue,
  resolveQuestionCount,
} from '../utils/questionCount';
import { TextField } from './TextField';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}

/** Pill chip: surface + border when off, accent fill when on. */
export function Chip({ label, selected, onPress, disabled = false }: ChipProps) {
  const styles = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && !selected && styles.chipPressed,
        disabled && styles.chipDisabled,
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

interface QuestionCountPickerProps {
  value: QuestionCountValue;
  onChange: (value: QuestionCountValue) => void;
  /** The Custom number input (shown only while Custom is selected), e.g. to focus it. */
  inputRef?: React.Ref<TextInputInstance>;
  /** The keyboard's "done" key on the Custom number input, e.g. to submit the form. */
  onSubmitEditing?: () => void;
}

/** "Number of questions": chips for 5–40 plus Custom, which opens a 1–50 numeric input. */
export function QuestionCountPicker({ value, onChange, inputRef, onSubmitEditing }: QuestionCountPickerProps) {
  const styles = useThemedStyles(makeStyles);
  const isCustom = value.choice === 'custom';
  const customError =
    isCustom && value.customText.trim().length > 0 && resolveQuestionCount(value) === null
      ? `Enter a whole number from ${MIN_QUESTION_COUNT} to ${MAX_QUESTION_COUNT}.`
      : undefined;

  return (
    <View>
      <Text style={styles.label}>Number of questions</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {QUESTION_COUNT_PRESETS.map((count) => (
          <Chip
            key={count}
            label={String(count)}
            selected={value.choice === count}
            onPress={() => onChange({ ...value, choice: count })}
          />
        ))}
        <Chip label="Custom" selected={isCustom} onPress={() => onChange({ ...value, choice: 'custom' })} />
      </View>

      {isCustom && (
        <TextField
          ref={inputRef}
          label={`Custom number (${MIN_QUESTION_COUNT}–${MAX_QUESTION_COUNT})`}
          value={value.customText}
          onChangeText={(text) => onChange({ ...value, customText: text.replace(/[^0-9]/g, '') })}
          placeholder="e.g. 15"
          keyboardType="number-pad"
          maxLength={2}
          returnKeyType="done"
          onSubmitEditing={onSubmitEditing}
          error={customError}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    label: {
      ...typography.label,
      color: colors.textSoft,
      marginBottom: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      marginBottom: spacing.lg,
    },
    chip: {
      minWidth: 46,
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    chipPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    chipDisabled: {
      opacity: 0.4,
    },
    chipText: {
      ...typography.body,
      fontFamily: typography.cardTitle.fontFamily,
      fontSize: 16,
      color: colors.textSoft,
    },
    chipTextSelected: {
      fontFamily: typography.button.fontFamily,
      color: colors.onAccent,
    },
  });

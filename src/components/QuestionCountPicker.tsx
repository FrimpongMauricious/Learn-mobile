import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import {
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  QUESTION_COUNT_PRESETS,
  QuestionCountValue,
  resolveQuestionCount,
} from '../utils/questionCount';
import { TextField } from './TextField';

interface QuestionCountPickerProps {
  value: QuestionCountValue;
  onChange: (value: QuestionCountValue) => void;
}

/** "Number of questions": chips for 5–40 plus Custom, which opens a 1–50 numeric input. */
export function QuestionCountPicker({ value, onChange }: QuestionCountPickerProps) {
  const isCustom = value.choice === 'custom';
  const customError =
    isCustom && value.customText.trim().length > 0 && resolveQuestionCount(value) === null
      ? `Enter a whole number from ${MIN_QUESTION_COUNT} to ${MAX_QUESTION_COUNT}.`
      : undefined;

  return (
    <View>
      <Text style={styles.label}>Number of questions</Text>
      <View style={styles.row}>
        {QUESTION_COUNT_PRESETS.map((count) => {
          const isSelected = value.choice === count;
          return (
            <Pressable
              key={count}
              onPress={() => onChange({ ...value, choice: count })}
              style={[styles.chip, isSelected && styles.chipSelected]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{count}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => onChange({ ...value, choice: 'custom' })}
          style={[styles.chip, isCustom && styles.chipSelected]}
        >
          <Text style={[styles.chipText, isCustom && styles.chipTextSelected]}>Custom</Text>
        </Pressable>
      </View>

      {isCustom && (
        <TextField
          label={`Custom number (${MIN_QUESTION_COUNT}–${MAX_QUESTION_COUNT})`}
          value={value.customText}
          onChangeText={(text) => onChange({ ...value, customText: text.replace(/[^0-9]/g, '') })}
          placeholder="e.g. 15"
          keyboardType="number-pad"
          maxLength={2}
          error={customError}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  chip: {
    minWidth: 56,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  chipSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: colors.primary,
  },
});

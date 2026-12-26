import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BottomSheet, Chip, DeckTile, IconButton } from '../../components';
import { Palette } from '../../theme/colors';
import { radius, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { BattleSettings } from '../../types';
import {
  BATTLE_QUESTION_PRESETS,
  BATTLE_SECONDS_PRESETS,
  clampBattleSettings,
  MAX_BATTLE_QUESTIONS,
  maxBattleQuestions,
  MIN_BATTLE_QUESTIONS,
} from '../../utils/battleSettings';
import { questionsLabel } from '../../utils/format';

interface BattleSettingsSheetProps {
  visible: boolean;
  settings: BattleSettings;
  /** The deck's question count: the most the host can pick. */
  deckQuestionCount: number;
  onSave: (settings: BattleSettings) => void;
  onClose: () => void;
  /**
   * 'setup': the "Battle setup" step after picking a deck (deck summary, "Create battle", "Back").
   * 'edit' (default): the lobby's "Battle settings" with "Save" and "Cancel".
   */
  mode?: 'setup' | 'edit';
  /** Setup mode: the chosen deck's title, shown with its tile. */
  deckTitle?: string;
  /** Setup mode: goes back to the deck picker. */
  onBack?: () => void;
}

/** Host-only sheet: number of questions (presets + Custom stepper) and seconds per question. */
export function BattleSettingsSheet({
  visible,
  settings,
  deckQuestionCount,
  onSave,
  onClose,
  mode = 'edit',
  deckTitle,
  onBack,
}: BattleSettingsSheetProps) {
  const isSetup = mode === 'setup';
  const styles = useThemedStyles(makeStyles);
  const max = maxBattleQuestions(deckQuestionCount);
  const [draft, setDraft] = useState<BattleSettings>(settings);
  const [isCustom, setIsCustom] = useState(false);

  // Each time the sheet opens, start from the battle's current settings.
  const { questionCount, secondsPerQuestion } = settings;
  useEffect(() => {
    if (visible) {
      const start = clampBattleSettings({ questionCount, secondsPerQuestion }, max);
      setDraft(start);
      setIsCustom(!BATTLE_QUESTION_PRESETS.includes(start.questionCount));
    }
  }, [visible, questionCount, secondsPerQuestion, max]);

  const setCount = (questionCount: number) =>
    setDraft((d) => ({ ...d, questionCount: Math.min(Math.max(questionCount, MIN_BATTLE_QUESTIONS), max) }));

  const someDisabled = BATTLE_QUESTION_PRESETS.some((n) => n > max);

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      header={<Text style={styles.title}>{isSetup ? 'Battle setup' : 'Battle settings'}</Text>}
      confirm={{ title: isSetup ? 'Create battle' : 'Save', onPress: () => onSave(clampBattleSettings(draft, max)) }}
      cancelTitle={isSetup ? 'Back' : 'Cancel'}
      onCancel={isSetup ? onBack : undefined}
    >
      {isSetup && deckTitle ? (
        <View style={styles.deckRow}>
          <DeckTile title={deckTitle} size={44} />
          <View style={styles.deckText}>
            <Text style={styles.deckTitle} numberOfLines={2}>
              {deckTitle}
            </Text>
            <Text style={styles.deckMeta}>{questionsLabel(deckQuestionCount)} in this deck</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.label}>Number of questions</Text>
        <View style={styles.row} accessibilityRole="radiogroup">
          {BATTLE_QUESTION_PRESETS.map((count) => (
            <Chip
              key={count}
              label={String(count)}
              selected={!isCustom && draft.questionCount === count}
              disabled={count > max}
              onPress={() => {
                setIsCustom(false);
                setCount(count);
              }}
            />
          ))}
          <Chip label="Custom" selected={isCustom} onPress={() => setIsCustom(true)} />
        </View>

        {isCustom && (
          <View style={styles.stepper}>
            <IconButton
              icon="remove"
              variant="outlined"
              onPress={() => setCount(draft.questionCount - 1)}
              disabled={draft.questionCount <= MIN_BATTLE_QUESTIONS}
              accessibilityLabel="Fewer questions"
            />
            <Text style={styles.stepperValue} accessibilityLiveRegion="polite">
              {questionsLabel(draft.questionCount)}
            </Text>
            <IconButton
              icon="add"
              variant="outlined"
              onPress={() => setCount(draft.questionCount + 1)}
              disabled={draft.questionCount >= max}
              accessibilityLabel="More questions"
            />
          </View>
        )}

        {(someDisabled || isCustom) && (
          <Text style={styles.hint}>
            {deckQuestionCount > MAX_BATTLE_QUESTIONS
              ? `Up to ${MAX_BATTLE_QUESTIONS} questions per battle`
              : `This deck has ${questionsLabel(deckQuestionCount)}`}
          </Text>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.label}>Seconds per question</Text>
        <View style={styles.row} accessibilityRole="radiogroup">
          {BATTLE_SECONDS_PRESETS.map((seconds) => (
            <Chip
              key={seconds}
              label={`${seconds}s`}
              selected={draft.secondsPerQuestion === seconds}
              onPress={() => setDraft((d) => ({ ...d, secondsPerQuestion: seconds }))}
            />
          ))}
        </View>
      </View>
    </BottomSheet>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    title: {
      fontFamily: fonts.displayBold,
      fontSize: 22,
      lineHeight: 28,
      color: colors.text,
    },
    deckRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.input,
      backgroundColor: colors.surfaceAlt,
    },
    deckText: {
      flex: 1,
    },
    deckTitle: {
      ...typography.cardTitle,
      color: colors.text,
    },
    deckMeta: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    section: {
      paddingHorizontal: spacing.xs,
      paddingTop: spacing.md,
      gap: spacing.sm,
    },
    label: {
      ...typography.label,
      color: colors.textSoft,
    },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      padding: spacing.sm,
      borderRadius: radius.input,
      backgroundColor: colors.surfaceAlt,
    },
    stepperValue: {
      ...typography.cardTitle,
      color: colors.text,
      flex: 1,
      textAlign: 'center',
    },
    hint: {
      ...typography.small,
      color: colors.textMuted,
    },
  });

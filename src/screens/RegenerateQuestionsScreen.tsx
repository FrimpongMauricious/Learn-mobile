import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  Button,
  Card,
  DeckTile,
  FormScrollView,
  InfoBanner,
  QuestionCountPicker,
  QuizBuildProgress,
} from '../components';
import { useDecks } from '../context/DecksContext';
import { useQuizBuildState } from '../context/UploadJobContext';
import { LibraryStackParamList } from '../navigation/types';
import { useTheme } from '../context/ThemeContext';
import { BuildResult, QuizBuildJob } from '../services/quizBuildJob';
import { Palette } from '../theme/colors';
import { radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { levelLabel, questionsLabel } from '../utils/format';
import {
  DEFAULT_QUESTION_COUNT,
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  QuestionCountValue,
  questionCountValueFor,
  resolveQuestionCount,
} from '../utils/questionCount';

type Props = NativeStackScreenProps<LibraryStackParamList, 'RegenerateQuestions'>;

export function RegenerateQuestionsScreen({ route, navigation }: Props) {
  const { deck } = route.params;
  const currentQuestionCount = deck.questionCount;
  const { updateDeck } = useDecks();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const defaultCount =
    currentQuestionCount >= MIN_QUESTION_COUNT &&
    currentQuestionCount <= MAX_QUESTION_COUNT
      ? currentQuestionCount
      : DEFAULT_QUESTION_COUNT;

  const [questionCount, setQuestionCount] = useState<QuestionCountValue>(
    questionCountValueFor(defaultCount)
  );
  const targetCount = resolveQuestionCount(questionCount);

  // The same step-by-step job as Upload, without the "Reading your file" step. This screen stays
  // mounted while the user switches tabs, so the job keeps running; leaving the screen cancels it.
  const [job, setJob] = useState<QuizBuildJob | null>(null);
  const state = useQuizBuildState(job);
  const jobRef = useRef<QuizBuildJob | null>(null);
  jobRef.current = job;
  useEffect(() => () => jobRef.current?.cancel(), []);

  const handleRegenerate = () => {
    if (targetCount === null || state?.status === 'running') {
      return;
    }
    const next = new QuizBuildJob({ kind: 'regenerate', deck, targetCount }, (result: BuildResult) => {
      // Update the cached Library list now; it also refreshes in the background.
      updateDeck(deck.id, { questionCount: result.totalQuestions });
    });
    setJob(next);
    next.start();
  };

  const backToForm = () => {
    job?.cancel();
    setJob(null);
  };

  if (state && state.status === 'done' && state.result) {
    const result = state.result;
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={36} color={colors.onAccent} />
          </View>
          <Text style={styles.successTitle}>Questions regenerated</Text>
          <Text style={styles.successSubtitle}>{result.totalQuestions} new questions.</Text>
          {!!result.contentNotice && <InfoBanner message={result.contentNotice} style={styles.fullWidth} />}
          {/* Library reloads its decks when it regains focus. */}
          <Button title="Back to library" onPress={() => navigation.goBack()} style={styles.fullWidth} />
        </View>
      </SafeAreaView>
    );
  }

  if (state && (state.status === 'running' || state.status === 'failed')) {
    return (
      <QuizBuildProgress
        state={state}
        onRetry={() => job?.retry()}
        onReset={backToForm}
        resetLabel="Back"
        onCancel={backToForm}
        cancelMessage="Your deck keeps its current questions."
        edges={['bottom']}
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <FormScrollView
        contentContainerStyle={styles.content}
        footer={
          <View style={styles.footer}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={() => navigation.goBack()}
              style={styles.footerButton}
            />
            <Button
              title="Regenerate"
              icon="refresh"
              onPress={handleRegenerate}
              disabled={targetCount === null}
              style={styles.footerButton}
            />
          </View>
        }
      >
        <Card style={styles.deckCard}>
          <DeckTile title={deck.title} />
          <View style={styles.flexText}>
            <Text style={styles.deckTitle} numberOfLines={1}>
              {deck.title}
            </Text>
            <Text style={styles.deckMeta} numberOfLines={1}>
              {questionsLabel(currentQuestionCount)} · {levelLabel(deck.level)}
            </Text>
          </View>
        </Card>

        <Text style={styles.description}>
          {`New questions replace the deck's current ${currentQuestionCount} questions.`}{' '}
          Your quiz history is kept.
        </Text>

        <QuestionCountPicker value={questionCount} onChange={setQuestionCount} onSubmitEditing={handleRegenerate} />
      </FormScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xxl,
    },
    deckCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginBottom: spacing.lg,
    },
    flexText: {
      flex: 1,
    },
    deckTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
    },
    deckMeta: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    description: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginBottom: spacing.xl,
    },
    footer: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingHorizontal: screenPadding.default,
      paddingVertical: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerButton: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
    successContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: screenPadding.default,
      gap: spacing.md,
    },
    successIcon: {
      width: 72,
      height: 72,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    successTitle: {
      ...typography.sectionTitle,
      color: colors.text,
      textAlign: 'center',
    },
    successSubtitle: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginBottom: spacing.lg,
    },
    fullWidth: {
      width: '100%',
    },
  });

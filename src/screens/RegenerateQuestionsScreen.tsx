import axios from 'axios';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDeckParsedContent, getDeckQuestions, replaceDeckQuestions } from '../api/backendApi';
import { describeBackendError } from '../api/errors';
import { FRIENDLY_ERROR_MESSAGE } from '../api/interceptors';
import {
  checkParserHealth,
  PARSER_WAKING_MESSAGE,
  generateQuestions,
  getParserClientError,
  isAiUnavailableError,
  isParserUnreachableError,
  PARSER_UNREACHABLE_MESSAGE,
  isParserRateLimited,
  PARSER_RATE_LIMIT_MESSAGE,
} from '../api/parserApi';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, DeckTile, ErrorBanner, InfoBanner, LoadingOverlay, QuestionCountPicker } from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { LibraryStackParamList } from '../navigation/types';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { levelLabel, questionsLabel } from '../utils/format';
import { GenerateQuestionsResponse, ParsedSlideFile } from '../types';
import { contentLimitedNotice, usableQuestionPayloads } from '../utils/questionConversion';
import {
  DEFAULT_QUESTION_COUNT,
  MAX_QUESTION_COUNT,
  MIN_QUESTION_COUNT,
  QuestionCountValue,
  questionCountValueFor,
  resolveQuestionCount,
} from '../utils/questionCount';

type Props = NativeStackScreenProps<LibraryStackParamList, 'RegenerateQuestions'>;

const STEPS = ['fetching_content', 'fetching_questions', 'generating', 'saving'] as const;
type StepName = (typeof STEPS)[number];

/** Short step names for error banners; the long labels are only for the in-progress spinner. */
const STEP_ERROR_NAMES: Record<StepName, string> = {
  fetching_content: 'Loading saved content failed',
  fetching_questions: 'Loading current questions failed',
  generating: 'Generating questions failed',
  saving: 'Saving questions failed',
};

function getStepLabel(step: StepName, targetCount: number): string {
  switch (step) {
    case 'fetching_content':
      return 'Loading the deck’s saved content…';
    case 'fetching_questions':
      return 'Loading the current questions…';
    case 'generating':
      return `Generating ${targetCount} questions with AI… this can take up to a minute.`;
    case 'saving':
      return 'Saving the new questions…';
  }
}

const NO_SAVED_CONTENT_MESSAGE =
  "This deck has no saved content to regenerate from. Re-upload the file to regenerate questions.";
const UNREADABLE_CONTENT_MESSAGE =
  "This deck's saved content couldn't be read. Re-upload the file to regenerate questions.";

class UnreadableContentError extends Error {}

/** The stored /parse JSON string, parsed back into an object. */
function parseStoredContent(raw: string): ParsedSlideFile {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new UnreadableContentError(UNREADABLE_CONTENT_MESSAGE);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new UnreadableContentError(UNREADABLE_CONTENT_MESSAGE);
  }
  return value as ParsedSlideFile;
}

type UiState =
  | { phase: 'form' }
  /** notice: shown instead of the step label, e.g. while the parser wakes up. */
  | { phase: 'running'; step: StepName; notice?: string }
  | { phase: 'no_questions' }
  | { phase: 'ai_unavailable' }
  | { phase: 'parser_unreachable' }
  /** PUT /questions returned 400: the backend kept the deck's old questions. */
  | { phase: 'save_rejected' }
  | { phase: 'error'; step: StepName; message: string }
  | { phase: 'success'; totalQuestions: number; contentNotice: string | null };

export function RegenerateQuestionsScreen({ route, navigation }: Props) {
  const { deck } = route.params;
  const currentQuestionCount = deck.questionCount;
  const { userId } = useAuth();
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
  const [uiState, setUiState] = useState<UiState>({ phase: 'form' });

  const parsedRef = useRef<ParsedSlideFile | null>(null);
  const avoidQuestionsRef = useRef<string[]>([]);
  const generatedRef = useRef<GenerateQuestionsResponse | null>(null);
  // Fixed when Regenerate is pressed, so Retry of any step uses the same count.
  const targetCountRef = useRef<number>(defaultCount);
  // Blocks a second run starting before the first has re-rendered.
  const inFlightRef = useRef(false);

  const targetCount = resolveQuestionCount(questionCount);

  /** While the health check waits on a sleeping parser: show the "waking up" notice instead of the step label. */
  const showWakingNotice = (step: StepName) =>
    setUiState((s) => (s.phase === 'running' && s.step === step ? { ...s, notice: PARSER_WAKING_MESSAGE } : s));

  const runFlow = async (resumeFrom: StepName) => {
    if (inFlightRef.current || userId === null) {
      return;
    }
    inFlightRef.current = true;
    const startIndex = STEPS.indexOf(resumeFrom);
    let currentStep: StepName = resumeFrom;

    try {
      if (startIndex <= 0) {
        currentStep = 'fetching_content';
        setUiState({ phase: 'running', step: currentStep });
        parsedRef.current = parseStoredContent(await getDeckParsedContent(deck.id));
      }

      if (startIndex <= 1) {
        currentStep = 'fetching_questions';
        setUiState({ phase: 'running', step: currentStep });
        const current = await getDeckQuestions(deck.id);
        avoidQuestionsRef.current = current.map((question) => question.questionText);
      }

      if (startIndex <= 2) {
        currentStep = 'generating';
        setUiState({ phase: 'running', step: currentStep });
        // The parser may be asleep (free tier): wait up to 75 s for it, with a notice after 3 s.
        await checkParserHealth({ onSlow: () => showWakingNotice('generating') });
        setUiState({ phase: 'running', step: currentStep });
        const generated = await generateQuestions(
          parsedRef.current as ParsedSlideFile,
          targetCountRef.current,
          avoidQuestionsRef.current
        );
        if (generated.total_questions_generated === 0 || generated.questions.length === 0) {
          // Nothing to save: keep the deck's old questions.
          setUiState({ phase: 'no_questions' });
          return;
        }
        generatedRef.current = generated;
      }

      currentStep = 'saving';
      setUiState({ phase: 'running', step: currentStep });
      const generated = generatedRef.current as GenerateQuestionsResponse;
      // Drop questions the backend would reject (answer not exactly one of the options, etc.).
      const usable = usableQuestionPayloads(generated.questions);
      if (usable.length === 0) {
        // Nothing usable to save: keep the deck's old questions.
        setUiState({ phase: 'no_questions' });
        return;
      }
      const saved = await replaceDeckQuestions(deck.id, { questions: usable });

      // Update the cached Library list now; it also refreshes in the background.
      updateDeck(deck.id, { questionCount: saved.length });
      setUiState({
        phase: 'success',
        totalQuestions: saved.length,
        contentNotice: contentLimitedNotice(generated, targetCountRef.current),
      });
    } catch (err) {
      setUiState(describeFailure(currentStep, err));
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleRegenerate = () => {
    if (targetCount === null) {
      return;
    }
    targetCountRef.current = targetCount;
    parsedRef.current = null;
    avoidQuestionsRef.current = [];
    generatedRef.current = null;
    runFlow('fetching_content');
  };

  if (uiState.phase === 'running') {
    return <LoadingOverlay message={uiState.notice ?? getStepLabel(uiState.step, targetCountRef.current)} />;
  }

  const errorScreen = (message: string, onRetry: () => void) => (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.centered}>
        <ErrorBanner message={message} onRetry={onRetry} />
        <Button title="Back to library" variant="secondary" onPress={() => navigation.goBack()} />
      </View>
    </SafeAreaView>
  );

  if (uiState.phase === 'ai_unavailable') {
    return errorScreen('AI question generation is temporarily unavailable. Please try again later.', () =>
      runFlow('generating')
    );
  }

  if (uiState.phase === 'no_questions') {
    return errorScreen("Couldn't generate new questions from this content.", () => setUiState({ phase: 'form' }));
  }

  if (uiState.phase === 'save_rejected') {
    // Retry generates a new set (the same set would be rejected again).
    return errorScreen("The new questions couldn't be saved. Your old questions are unchanged.", () =>
      runFlow('generating')
    );
  }

  if (uiState.phase === 'parser_unreachable') {
    // Retry starts again at the health check and the generate step (the fetched content is kept).
    return errorScreen(PARSER_UNREACHABLE_MESSAGE, () => runFlow('generating'));
  }

  if (uiState.phase === 'error') {
    const step = uiState.step;
    return errorScreen(`${STEP_ERROR_NAMES[step]}: ${uiState.message}`, () => runFlow(step));
  }

  if (uiState.phase === 'success') {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={36} color={colors.onAccent} />
          </View>
          <Text style={styles.successTitle}>Questions regenerated</Text>
          <Text style={styles.successSubtitle}>{uiState.totalQuestions} new questions.</Text>
          {!!uiState.contentNotice && <InfoBanner message={uiState.contentNotice} style={styles.fullWidth} />}
          {/* Library reloads its decks when it regains focus. */}
          <Button title="Back to library" onPress={() => navigation.goBack()} style={styles.fullWidth} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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

        <QuestionCountPicker value={questionCount} onChange={setQuestionCount} />
      </ScrollView>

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
    </SafeAreaView>
  );
}

function describeFailure(step: StepName, err: unknown): UiState {
  if (step === 'saving' && axios.isAxiosError(err) && err.response?.status === 400) {
    return { phase: 'save_rejected' };
  }
  if (isParserUnreachableError(err)) {
    return { phase: 'parser_unreachable' };
  }
  if (step === 'generating' && isAiUnavailableError(err)) {
    return { phase: 'ai_unavailable' };
  }
  if (err instanceof UnreadableContentError) {
    return { phase: 'error', step, message: err.message };
  }
  if (step === 'generating' && isParserRateLimited(err)) {
    return { phase: 'error', step, message: PARSER_RATE_LIMIT_MESSAGE };
  }
  if (step === 'generating') {
    // Parser errors: a 4xx detail if it sent one; network and 5xx errors already carry the friendly message.
    const detail = getParserClientError(err)?.detail;
    const message = detail ?? (err instanceof Error ? err.message : FRIENDLY_ERROR_MESSAGE);
    return { phase: 'error', step, message };
  }
  const message = describeBackendError(
    err,
    step === 'fetching_content' ? { 409: NO_SAVED_CONTENT_MESSAGE } : {}
  );
  return { phase: 'error', step, message };
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    centered: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: screenPadding.default,
      gap: spacing.md,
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

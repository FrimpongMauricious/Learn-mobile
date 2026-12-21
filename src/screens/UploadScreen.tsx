import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as DocumentPicker from 'expo-document-picker';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bulkCreateQuestions, createDeck } from '../api/backendApi';
import { FRIENDLY_ERROR_MESSAGE } from '../api/interceptors';
import {
  generateQuestions,
  getParserClientError,
  isAiUnavailableError,
  parseFile,
} from '../api/parserApi';
import {
  Button,
  Card,
  ErrorBanner,
  InfoBanner,
  LoadingOverlay,
  QuestionCountPicker,
  TextField,
} from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { AppTabParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import {
  Deck,
  GenerateQuestionsResponse,
  Level,
  ParsedSlideFile,
  PickedFile,
  Question,
  QuestionBulkCreatePayload,
} from '../types';
import { contentLimitedNotice, toQuestionCreatePayload } from '../utils/questionConversion';
import {
  DEFAULT_QUESTION_COUNT,
  parseQuestionCount,
  QuestionCountValue,
  questionCountValueFor,
  resolveQuestionCount,
} from '../utils/questionCount';

type Props = BottomTabScreenProps<AppTabParamList, 'Upload'>;

const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
];

const STEPS = ['parsing', 'generating', 'creating_deck', 'saving_questions'] as const;
type StepName = (typeof STEPS)[number];

/** Short step names for error banners; the long STEP_LABELS are only for the in-progress spinner. */
const STEP_ERROR_NAMES: Record<StepName, string> = {
  parsing: 'Reading file failed',
  generating: 'Generating questions failed',
  creating_deck: 'Saving deck failed',
  saving_questions: 'Saving questions failed',
};

function getStepLabel(step: StepName, targetCount: number): string {
  switch (step) {
    case 'parsing':
      return 'Reading your file… this can take up to a minute for files with many images.';
    case 'generating':
      return `Generating ${targetCount} questions with AI… this can take up to a minute.`;
    case 'creating_deck':
      return 'Saving your deck…';
    case 'saving_questions':
      return 'Saving your questions…';
  }
}

const QUESTION_COUNT_STORAGE_KEY = 'upload.questionCount';

type UiState =
  | { phase: 'form' }
  | { phase: 'running'; step: StepName }
  | { phase: 'no_questions' }
  | { phase: 'ai_unavailable'; step: 'parsing' | 'generating' }
  | { phase: 'parse_rejected'; message: string }
  | { phase: 'error'; step: StepName; message: string }
  | {
      phase: 'success';
      totalQuestions: number;
      deck: Deck;
      questions: Question[];
      /** Set when the file didn't have enough content for the requested number of questions. */
      contentNotice: string | null;
    };

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadScreen({ navigation }: Props) {
  const { userId } = useAuth();
  const { upsertDeck } = useDecks();

  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState<Level | null>(null);
  const [uiState, setUiState] = useState<UiState>({ phase: 'form' });
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [questionCount, setQuestionCount] = useState<QuestionCountValue>(
    questionCountValueFor(DEFAULT_QUESTION_COUNT)
  );

  const parsedFileRef = useRef<ParsedSlideFile | null>(null);
  const generatedRef = useRef<GenerateQuestionsResponse | null>(null);
  const deckRef = useRef<Deck | null>(null);
  const questionsRef = useRef<Question[] | null>(null);
  // Fixed when Generate is pressed, so Retry of any step uses the same count.
  const targetCountRef = useRef<number>(DEFAULT_QUESTION_COUNT);

  const targetCount = resolveQuestionCount(questionCount);

  // Restore the last question count the user chose.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(QUESTION_COUNT_STORAGE_KEY)
      .then((stored) => {
        const value = stored === null ? null : parseQuestionCount(stored);
        if (!cancelled && value !== null) {
          setQuestionCount(questionCountValueFor(value));
        }
      })
      .catch((err) => {
        if (__DEV__) {
          console.log('[Upload] could not read saved question count', err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuestionCountChange = (value: QuestionCountValue) => {
    setQuestionCount(value);
    const count = resolveQuestionCount(value);
    if (count !== null) {
      AsyncStorage.setItem(QUESTION_COUNT_STORAGE_KEY, String(count)).catch((err) => {
        if (__DEV__) {
          console.log('[Upload] could not save question count', err);
        }
      });
    }
  };

  const isFormValid =
    !!pickedFile &&
    title.trim().length > 0 &&
    title.trim().length <= 200 &&
    subject.trim().length > 0 &&
    subject.trim().length <= 100 &&
    level !== null &&
    targetCount !== null;

  const handlePickFile = async () => {
    setPickerError(null);
    if (__DEV__) {
      console.log('[Upload] calling DocumentPicker.getDocumentAsync()');
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ACCEPTED_MIME_TYPES,
        copyToCacheDirectory: true,
      });
      if (__DEV__) {
        console.log('[Upload] DocumentPicker.getDocumentAsync() returned', {
          canceled: result.canceled,
        });
      }

      if (result.canceled) {
        if (__DEV__) {
          console.log('[Upload] picker canceled by user');
        }
        return;
      }
      if (!result.assets || result.assets.length === 0) {
        if (__DEV__) {
          console.log('[Upload] picker returned no assets');
        }
        return;
      }

      const asset = result.assets[0];
      if (__DEV__) {
        console.log('[Upload] picked asset', {
          name: asset.name,
          size: asset.size,
          mimeType: asset.mimeType,
        });
      }

      setPickedFile({
        uri: asset.uri,
        name: asset.name,
        size: asset.size ?? 0,
        mimeType: asset.mimeType ?? null,
      });
      if (__DEV__) {
        console.log('[Upload] pickedFile state updated');
      }
    } catch (err) {
      if (__DEV__) {
        console.log('[Upload] DocumentPicker threw', err);
      }
      setPickerError(err instanceof Error ? err.message : "Couldn't open the file picker. Try again.");
    }
  };

  const resetToForm = () => {
    setUiState({ phase: 'form' });
  };

  const runFlow = async (resumeFrom: StepName) => {
    const startIndex = STEPS.indexOf(resumeFrom);
    let currentStep: StepName = resumeFrom;

    try {
      if (startIndex <= 0) {
        currentStep = 'parsing';
        setUiState({ phase: 'running', step: 'parsing' });
        parsedFileRef.current = await parseFile(pickedFile as PickedFile);
      }

      if (startIndex <= 1) {
        currentStep = 'generating';
        setUiState({ phase: 'running', step: 'generating' });
        const generated = await generateQuestions(
          parsedFileRef.current as ParsedSlideFile,
          targetCountRef.current
        );
        if (generated.total_questions_generated === 0) {
          setUiState({ phase: 'no_questions' });
          return;
        }
        generatedRef.current = generated;
      }

      if (startIndex <= 2) {
        currentStep = 'creating_deck';
        setUiState({ phase: 'running', step: 'creating_deck' });
        deckRef.current = await createDeck({
          title: title.trim(),
          subject: subject.trim(),
          level: level as Level,
          sourceFileRef: (pickedFile as PickedFile).name,
          ownerId: userId as string,
          // Stored so the deck's questions can be regenerated later.
          parsedContent: JSON.stringify(parsedFileRef.current),
        });
      }

      if (startIndex <= 3) {
        currentStep = 'saving_questions';
        setUiState({ phase: 'running', step: 'saving_questions' });
        const generated = generatedRef.current as GenerateQuestionsResponse;
        const deck = deckRef.current as Deck;
        const payload: QuestionBulkCreatePayload = {
          questions: generated.questions.map(toQuestionCreatePayload),
        };
        questionsRef.current = await bulkCreateQuestions(deck.id, payload);
      }

      const generated = generatedRef.current as GenerateQuestionsResponse;
      const savedQuestions = questionsRef.current as Question[];
      // Add the new deck to the cached Library list now; it also refreshes in the background.
      upsertDeck({ ...(deckRef.current as Deck), questionCount: savedQuestions.length });
      setUiState({
        phase: 'success',
        totalQuestions: generated.total_questions_generated,
        deck: deckRef.current as Deck,
        questions: questionsRef.current as Question[],
        contentNotice: contentLimitedNotice(generated, targetCountRef.current),
      });
    } catch (err) {
      // Checked first, so an AI_UNAVAILABLE body is never shown as a "couldn't read this file" rejection.
      if (isAiUnavailableError(err)) {
        if (currentStep === 'parsing' || currentStep === 'generating') {
          setUiState({ phase: 'ai_unavailable', step: currentStep });
          return;
        }
        // Only parser steps can return this; anywhere else it gets the usual 5xx message.
        setUiState({ phase: 'error', step: currentStep, message: FRIENDLY_ERROR_MESSAGE });
        return;
      }
      // The parser rejected this file (4xx): show its reason; Retry goes back to the form to pick another file.
      const rejection = currentStep === 'parsing' ? getParserClientError(err) : null;
      if (rejection) {
        setUiState({
          phase: 'parse_rejected',
          message: rejection.detail
            ? `Couldn't read this file: ${rejection.detail}`
            : "Couldn't read this file. Try a different file.",
        });
        return;
      }
      setUiState({
        phase: 'error',
        step: currentStep,
        message: err instanceof Error ? err.message : FRIENDLY_ERROR_MESSAGE,
      });
    }
  };

  const handleGenerate = () => {
    if (targetCount === null) {
      return;
    }
    targetCountRef.current = targetCount;
    parsedFileRef.current = null;
    generatedRef.current = null;
    deckRef.current = null;
    questionsRef.current = null;
    runFlow('parsing');
  };

  if (uiState.phase === 'running') {
    return <LoadingOverlay message={getStepLabel(uiState.step, targetCountRef.current)} />;
  }

  if (uiState.phase === 'no_questions') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorBanner
          message="Couldn't generate questions from this file. Try one with more text content."
          onRetry={resetToForm}
        />
      </SafeAreaView>
    );
  }

  if (uiState.phase === 'parse_rejected') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorBanner message={uiState.message} onRetry={resetToForm} />
      </SafeAreaView>
    );
  }

  if (uiState.phase === 'ai_unavailable') {
    // Retry re-runs only the generate step, reusing parsedFileRef from the earlier parse.
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorBanner
          message="AI question generation is temporarily unavailable. Please try again later."
          onRetry={() => runFlow(uiState.step)}
        />
      </SafeAreaView>
    );
  }

  if (uiState.phase === 'error') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorBanner message={`${STEP_ERROR_NAMES[uiState.step]}: ${uiState.message}`} onRetry={() => runFlow(uiState.step)} />
      </SafeAreaView>
    );
  }

  if (uiState.phase === 'success') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.successContainer}>
          <Text style={styles.successTitle}>Deck ready!</Text>
          <Text style={styles.successSubtitle}>{uiState.totalQuestions} questions generated.</Text>

          {!!uiState.contentNotice && (
            <InfoBanner message={uiState.contentNotice} style={styles.successNotice} />
          )}

          <Button
            title="Take Quiz Now"
            onPress={() =>
              navigation.navigate('LibraryTab', {
                screen: 'Quiz',
                params: { deckId: uiState.deck.id, questions: uiState.questions },
              })
            }
            style={styles.successButton}
          />
          <Button
            title="Back to Library"
            variant="secondary"
            onPress={() => {
              setUiState({ phase: 'form' });
              setPickedFile(null);
              setTitle('');
              setSubject('');
              setLevel(null);
              navigation.navigate('LibraryTab', { screen: 'Library' });
            }}
            style={styles.successButton}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.heading}>Upload lecture slides</Text>

        <Pressable onPress={handlePickFile}>
          <Card style={styles.filePickerCard}>
            {pickedFile ? (
              <>
                <Text style={styles.fileName} numberOfLines={1} ellipsizeMode="middle">
                  {pickedFile.name}
                </Text>
                <Text style={styles.fileSize}>{formatFileSize(pickedFile.size)}</Text>
              </>
            ) : (
              <Text style={styles.filePickerLabel}>Choose file</Text>
            )}
          </Card>
        </Pressable>

        {!!pickerError && <Text style={styles.pickerErrorText}>{pickerError}</Text>}

        <TextField label="Deck title" value={title} onChangeText={setTitle} placeholder="e.g. Cell Biology Ch. 4" maxLength={200} />
        <TextField label="Subject" value={subject} onChangeText={setSubject} placeholder="e.g. Biology" maxLength={100} />

        <Text style={styles.levelLabel}>Level</Text>
        <View style={styles.levelRow}>
          {(['SECONDARY', 'TERTIARY'] as const).map((option) => (
            <Pressable
              key={option}
              onPress={() => setLevel(option)}
              style={[styles.levelOption, level === option && styles.levelOptionSelected]}
            >
              <Text style={[styles.levelOptionText, level === option && styles.levelOptionTextSelected]}>
                {option}
              </Text>
            </Pressable>
          ))}
        </View>

        <QuestionCountPicker value={questionCount} onChange={handleQuestionCountChange} />

        <Button
          title="Generate Quiz"
          onPress={handleGenerate}
          disabled={!isFormValid}
          style={styles.generateButton}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    padding: spacing.lg,
  },
  heading: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
    marginBottom: spacing.lg,
  },
  filePickerCard: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    paddingVertical: spacing.xl,
  },
  filePickerLabel: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  fileName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
    maxWidth: '100%',
  },
  fileSize: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: spacing.xs,
  },
  pickerErrorText: {
    color: colors.error,
    fontSize: 13,
    marginBottom: spacing.md,
  },
  levelLabel: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: spacing.xs,
  },
  levelRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  levelOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  levelOptionSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  levelOptionText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  levelOptionTextSelected: {
    color: colors.primary,
  },
  successNotice: {
    width: '100%',
  },
  generateButton: {
    marginTop: spacing.sm,
  },
  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  successTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  successSubtitle: {
    color: colors.textMuted,
    fontSize: 15,
    marginBottom: spacing.lg,
  },
  successButton: {
    width: '100%',
  },
});

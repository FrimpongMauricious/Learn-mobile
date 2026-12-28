import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { bulkCreateQuestions, createDeck, deleteDeck } from '../api/backendApi';
import { FRIENDLY_ERROR_MESSAGE } from '../api/interceptors';
import {
  generateQuestions,
  checkParserHealth,
  PARSER_WAKING_MESSAGE,
  wakeParser,
  getParserClientError,
  isAiUnavailableError,
  isParserUnreachableError,
  PARSER_UNREACHABLE_MESSAGE,
  isParserRateLimited,
  PARSER_RATE_LIMIT_MESSAGE,
  parseFile,
} from '../api/parserApi';
import {
  Button,
  ErrorBanner,
  InfoBanner,
  LoadingOverlay,
  QuestionCountPicker,
  SegmentedControl,
  SegmentOption,
  TextField,
} from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { AppTabParamList } from '../navigation/types';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import {
  Deck,
  GenerateQuestionsResponse,
  Level,
  ParsedSlideFile,
  PickedFile,
  Question,
  QuestionBulkCreatePayload,
  QuestionCreatePayload,
} from '../types';
import { contentLimitedNotice, usableQuestionPayloads } from '../utils/questionConversion';
import {
  DEFAULT_QUESTION_COUNT,
  parseQuestionCount,
  QuestionCountValue,
  questionCountValueFor,
  resolveQuestionCount,
} from '../utils/questionCount';

type Props = BottomTabScreenProps<AppTabParamList, 'Upload'>;

const LEGACY_PPT_MIME = 'application/vnd.ms-powerpoint';
const LEGACY_DOC_MIME = 'application/msword';

const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  // Older Office formats: selectable only so we can explain how to convert them (they're never uploaded).
  LEGACY_PPT_MIME,
  LEGACY_DOC_MIME,
];

const LEGACY_OFFICE_MESSAGE =
  'This is an older Office format. Open it in PowerPoint/Word (or Google Slides/Docs) and save it as .pptx or .docx, then upload that.';

/** True for .ppt / .doc (the parser only reads .pptx / .docx), by extension or MIME type. */
function isLegacyOfficeFile(name: string, mimeType: string | null | undefined): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return ext === 'ppt' || ext === 'doc' || mimeType === LEGACY_PPT_MIME || mimeType === LEGACY_DOC_MIME;
}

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
  /** notice: shown instead of the step label, e.g. while the parser wakes up. */
  | { phase: 'running'; step: StepName; notice?: string }
  | { phase: 'no_questions' }
  /** The parser's questions all failed the backend's rules (answer must be one of the options, etc.). */
  | { phase: 'no_usable_questions' }
  /** The bulk save failed; the just-created deck was deleted again. */
  | { phase: 'save_failed' }
  | { phase: 'ai_unavailable'; step: 'parsing' | 'generating' }
  | { phase: 'parse_rejected'; message: string }
  | { phase: 'parser_unreachable' }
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

const LEVEL_OPTIONS: SegmentOption<Level>[] = [
  { value: 'SECONDARY', label: 'Secondary' },
  { value: 'TERTIARY', label: 'Tertiary' },
];

/** "PDF" / "PowerPoint" / "Word" / "Image", from the MIME type or the file extension. */
function fileTypeLabel(file: PickedFile): string {
  const mime = file.mimeType ?? '';
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'PDF';
  }
  if (mime.includes('presentation') || ext === 'pptx') {
    return 'PowerPoint';
  }
  if (mime.includes('wordprocessing') || ext === 'docx') {
    return 'Word';
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg'].includes(ext)) {
    return 'Image';
  }
  return ext ? ext.toUpperCase() : 'File';
}

function fileIconFor(file: PickedFile): React.ComponentProps<typeof Ionicons>['name'] {
  return fileTypeLabel(file) === 'Image' ? 'image-outline' : 'document-text-outline';
}

export function UploadScreen({ navigation }: Props) {
  const { userId } = useAuth();
  const { upsertDeck } = useDecks();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState<Level | null>(null);
  const [uiState, setUiState] = useState<UiState>({ phase: 'form' });
  const [pickerError, setPickerError] = useState<string | null>(null);

  // The deployed parser sleeps when idle: start waking it as soon as Upload opens (no await, errors ignored).
  useFocusEffect(
    useCallback(() => {
      wakeParser();
    }, [])
  );
  const [questionCount, setQuestionCount] = useState<QuestionCountValue>(
    questionCountValueFor(DEFAULT_QUESTION_COUNT)
  );

  const parsedFileRef = useRef<ParsedSlideFile | null>(null);
  const generatedRef = useRef<GenerateQuestionsResponse | null>(null);
  const deckRef = useRef<Deck | null>(null);
  const questionsRef = useRef<Question[] | null>(null);
  /** The generated questions that pass the backend's rules, ready to save. */
  const payloadsRef = useRef<QuestionCreatePayload[] | null>(null);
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

      if (isLegacyOfficeFile(asset.name, asset.mimeType)) {
        setPickedFile(null);
        setPickerError(LEGACY_OFFICE_MESSAGE);
        return;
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

  /** While the health check waits on a sleeping parser: show the "waking up" notice instead of the step label. */
  const showWakingNotice = (step: StepName) =>
    setUiState((s) => (s.phase === 'running' && s.step === step ? { ...s, notice: PARSER_WAKING_MESSAGE } : s));

  const runFlow = async (resumeFrom: StepName) => {
    const startIndex = STEPS.indexOf(resumeFrom);
    let currentStep: StepName = resumeFrom;

    try {
      if (startIndex <= 0) {
        currentStep = 'parsing';
        setUiState({ phase: 'running', step: 'parsing' });
        // The parser may be asleep (free tier): wait up to 75 s for it, with a notice after 3 s.
        await checkParserHealth({ onSlow: () => showWakingNotice('parsing') });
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
        // Drop questions the backend would reject (answer not exactly one of the options, etc.).
        const usable = usableQuestionPayloads(generated.questions);
        if (usable.length === 0) {
          setUiState({ phase: 'no_usable_questions' });
          return;
        }
        payloadsRef.current = usable;
      }

      if (startIndex <= 2) {
        currentStep = 'creating_deck';
        setUiState({ phase: 'running', step: 'creating_deck' });
        deckRef.current = await createDeck({
          title: title.trim(),
          subject: subject.trim(),
          level: level as Level,
          sourceFileRef: (pickedFile as PickedFile).name,
          // Stored so the deck's questions can be regenerated later.
          parsedContent: JSON.stringify(parsedFileRef.current),
        });
      }

      if (startIndex <= 3) {
        currentStep = 'saving_questions';
        setUiState({ phase: 'running', step: 'saving_questions' });
        const deck = deckRef.current as Deck;
        const payload: QuestionBulkCreatePayload = {
          questions: payloadsRef.current as QuestionCreatePayload[],
        };
        try {
          questionsRef.current = await bulkCreateQuestions(deck.id, payload);
        } catch (saveErr) {
          if (__DEV__) {
            const message = saveErr instanceof Error ? saveErr.message : '';
            console.log('[Upload] saving questions failed; deleting the new deck', message);
          }
          // Don't leave an empty deck behind; Retry creates it again.
          await deleteDeck(deck.id).catch(() => undefined);
          deckRef.current = null;
          setUiState({ phase: 'save_failed' });
          return;
        }
      }

      const generated = generatedRef.current as GenerateQuestionsResponse;
      const savedQuestions = questionsRef.current as Question[];
      // Add the new deck to the cached Library list now; it also refreshes in the background.
      upsertDeck({ ...(deckRef.current as Deck), questionCount: savedQuestions.length });
      setUiState({
        phase: 'success',
        totalQuestions: savedQuestions.length,
        deck: deckRef.current as Deck,
        questions: questionsRef.current as Question[],
        contentNotice: contentLimitedNotice(generated, targetCountRef.current),
      });
    } catch (err) {
      if (isParserUnreachableError(err)) {
        setUiState({ phase: 'parser_unreachable' });
        return;
      }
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
      if (isParserRateLimited(err)) {
        setUiState({ phase: 'error', step: currentStep, message: PARSER_RATE_LIMIT_MESSAGE });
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
    payloadsRef.current = null;
    runFlow('parsing');
  };

  if (uiState.phase === 'running') {
    return <LoadingOverlay message={uiState.notice ?? getStepLabel(uiState.step, targetCountRef.current)} />;
  }

  const errorScreen = (message: string, onRetry: () => void) => (
    <SafeAreaView style={[styles.container, styles.centered]} edges={['top']}>
      <ErrorBanner message={message} onRetry={onRetry} />
    </SafeAreaView>
  );

  if (uiState.phase === 'no_usable_questions') {
    // Retry generates again from the file already read.
    return errorScreen(
      "We couldn't make usable questions from this file. Try again or use a different file.",
      () => runFlow('generating')
    );
  }

  if (uiState.phase === 'save_failed') {
    // The deck was deleted again: Retry creates it and saves the same questions.
    return errorScreen('Saving the questions failed. Please try again.', () => runFlow('creating_deck'));
  }

  if (uiState.phase === 'no_questions') {
    return errorScreen(
      "Couldn't generate questions from this file. Try one with more text content.",
      resetToForm
    );
  }

  if (uiState.phase === 'parse_rejected') {
    return errorScreen(uiState.message, resetToForm);
  }

  if (uiState.phase === 'parser_unreachable') {
    // Retry starts again at the health check and the parse.
    return errorScreen(PARSER_UNREACHABLE_MESSAGE, () => runFlow('parsing'));
  }

  if (uiState.phase === 'ai_unavailable') {
    // Retry re-runs only the generate step, reusing parsedFileRef from the earlier parse.
    const step = uiState.step;
    return errorScreen('AI question generation is temporarily unavailable. Please try again later.', () =>
      runFlow(step)
    );
  }

  if (uiState.phase === 'error') {
    const step = uiState.step;
    return errorScreen(`${STEP_ERROR_NAMES[step]}: ${uiState.message}`, () => runFlow(step));
  }

  if (uiState.phase === 'success') {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={36} color={colors.onAccent} />
          </View>
          <Text style={styles.successTitle}>Deck ready!</Text>
          <Text style={styles.successSubtitle}>{uiState.totalQuestions} questions generated.</Text>

          {!!uiState.contentNotice && (
            <InfoBanner message={uiState.contentNotice} style={styles.successNotice} />
          )}

          <Button
            title="Take quiz now"
            trailingIcon="arrow-forward"
            onPress={() =>
              navigation.navigate('LibraryTab', {
                screen: 'Quiz',
                params: { deckId: uiState.deck.id, questions: uiState.questions },
              })
            }
            style={styles.successButton}
          />
          <Button
            title="Back to library"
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
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.heading}>New deck</Text>
        <Text style={styles.subheading}>Upload a file and we'll turn it into a quiz.</Text>

        {pickedFile ? (
          <View style={styles.fileCard}>
            <View style={styles.fileIconSquare}>
              <Ionicons name={fileIconFor(pickedFile)} size={24} color={colors.fileIcon} />
            </View>
            <View style={styles.flexText}>
              <Text style={styles.fileName} numberOfLines={1} ellipsizeMode="middle">
                {pickedFile.name}
              </Text>
              <Text style={styles.fileMeta} numberOfLines={1}>
                {fileTypeLabel(pickedFile)} · {formatFileSize(pickedFile.size)}
              </Text>
            </View>
            <Pressable
              onPress={handlePickFile}
              hitSlop={8}
              style={styles.changeButton}
              accessibilityRole="button"
              accessibilityLabel="Change file"
            >
              <Text style={styles.changeText}>Change</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={handlePickFile}
            style={({ pressed }) => [styles.dropZone, pressed && styles.dropZonePressed]}
            accessibilityRole="button"
          >
            <View style={styles.dropIconSquare}>
              <Ionicons name="cloud-upload-outline" size={28} color={colors.accentText} />
            </View>
            <Text style={styles.dropTitle}>Choose a file</Text>
            <Text style={styles.dropBody}>PDF, PowerPoint, Word, PNG or JPG</Text>
          </Pressable>
        )}

        {!!pickerError && <ErrorBanner variant="inline" message={pickerError} style={styles.pickerError} />}

        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="e.g. Cell Biology Ch. 4" maxLength={200} />
        <TextField label="Subject" value={subject} onChangeText={setSubject} placeholder="e.g. Biology" maxLength={100} />

        <Text style={styles.fieldLabel}>Level</Text>
        <SegmentedControl options={LEVEL_OPTIONS} value={level} onChange={setLevel} style={styles.levelControl} />

        <QuestionCountPicker value={questionCount} onChange={handleQuestionCountChange} />
      </ScrollView>

      <View style={styles.bottomBar}>
        <Button
          title={targetCount !== null ? `Generate ${targetCount} questions` : 'Generate questions'}
          icon="sparkles"
          onPress={handleGenerate}
          disabled={!isFormValid}
        />
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    centered: {
      justifyContent: 'center',
      paddingHorizontal: screenPadding.default,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    heading: {
      ...typography.screenTitle,
      color: colors.text,
    },
    subheading: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: spacing.xs,
      marginBottom: spacing.xl,
    },
    dropZone: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xxxl,
      paddingHorizontal: spacing.xl,
      borderRadius: radius.card,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      marginBottom: spacing.xl,
      gap: spacing.sm,
    },
    dropZonePressed: {
      backgroundColor: colors.surfaceAlt,
    },
    dropIconSquare: {
      width: 56,
      height: 56,
      borderRadius: radius.option,
      backgroundColor: colors.selectedBg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    dropTitle: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    dropBody: {
      ...typography.small,
      color: colors.textMuted,
      textAlign: 'center',
    },
    fileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.lg,
      borderRadius: radius.card,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      marginBottom: spacing.xl,
    },
    fileIconSquare: {
      width: 48,
      height: 48,
      borderRadius: radius.tile,
      backgroundColor: colors.fileIconBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    flexText: {
      flex: 1,
    },
    fileName: {
      ...typography.cardTitle,
      color: colors.text,
    },
    fileMeta: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    changeButton: {
      minHeight: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
    },
    changeText: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.accentText,
    },
    pickerError: {
      marginTop: -spacing.sm,
    },
    fieldLabel: {
      ...typography.label,
      color: colors.textSoft,
      marginBottom: spacing.sm,
    },
    levelControl: {
      marginBottom: spacing.xl,
    },
    bottomBar: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
      backgroundColor: colors.bg,
      borderTopWidth: 1,
      borderTopColor: colors.border,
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
      ...typography.screenTitle,
      color: colors.text,
    },
    successSubtitle: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginBottom: spacing.lg,
    },
    successNotice: {
      width: '100%',
    },
    successButton: {
      width: '100%',
    },
  });

import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as DocumentPicker from 'expo-document-picker';
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, TextInputInstance, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { wakeParser } from '../api/parserApi';
import {
  Button,
  ErrorBanner,
  FormScrollView,
  InfoBanner,
  QuestionCountPicker,
  QuizBuildProgress,
  QuotaLimitSheet,
  SegmentedControl,
  SegmentOption,
  TextField,
  Toast,
} from '../components';
import { useQuota } from '../context/QuotaContext';
import { useUploadJob } from '../context/UploadJobContext';
import { AppTabParamList } from '../navigation/types';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Level, PickedFile } from '../types';
import { fileTypeLabel, formatFileSize } from '../utils/files';
import { quotaSummary } from '../utils/format';
import {
  DEFAULT_QUESTION_COUNT,
  parseQuestionCount,
  QuestionCountValue,
  questionCountValueFor,
  resolveQuestionCount,
} from '../utils/questionCount';

type Props = BottomTabScreenProps<AppTabParamList, 'Upload'>;

const TOAST_DURATION_MS = 2500;
/** Above the Generate bar. */
const TOAST_BOTTOM_OFFSET = 120;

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

const QUESTION_COUNT_STORAGE_KEY = 'upload.questionCount';

const LEVEL_OPTIONS: SegmentOption<Level>[] = [
  { value: 'SECONDARY', label: 'Secondary' },
  { value: 'TERTIARY', label: 'Tertiary' },
];

function fileIconFor(file: PickedFile): React.ComponentProps<typeof Ionicons>['name'] {
  return fileTypeLabel(file) === 'Image' ? 'image-outline' : 'document-text-outline';
}

export function UploadScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  // The upload itself lives in UploadJobProvider, so it keeps running when the user switches tabs.
  const upload = useUploadJob();
  const { setUploadFocused, hideReadyToast } = upload;
  // Free plan: today's quota (null for Premium, who have no limit).
  const { quota, unlimited, limitReached, refresh: refreshQuota } = useQuota();
  const [limitSheetOpen, setLimitSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    },
    []
  );
  const showToast = (message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
  };

  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState<Level | null>(null);
  const [pickerError, setPickerError] = useState<string | null>(null);
  const subjectRef = useRef<TextInputInstance>(null);
  const customCountRef = useRef<TextInputInstance>(null);

  useFocusEffect(
    useCallback(() => {
      // The deployed parser sleeps when idle: start waking it as soon as Upload opens (no await, errors ignored).
      wakeParser();
      // The "Your quiz is ready" toast is only for other tabs.
      setUploadFocused(true);
      hideReadyToast();
      refreshQuota();
      return () => setUploadFocused(false);
    }, [setUploadFocused, hideReadyToast, refreshQuota])
  );
  const [questionCount, setQuestionCount] = useState<QuestionCountValue>(
    questionCountValueFor(DEFAULT_QUESTION_COUNT)
  );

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

  const handleGenerate = () => {
    // Nothing left today: offer a rewarded ad or Premium instead.
    if (limitReached) {
      setLimitSheetOpen(true);
      return;
    }
    if (!isFormValid || !pickedFile || level === null || targetCount === null) {
      return;
    }
    upload.start({
      kind: 'upload',
      file: pickedFile,
      title: title.trim(),
      subject: subject.trim(),
      level,
      targetCount,
    });
  };

  const clearForm = () => {
    setPickedFile(null);
    setTitle('');
    setSubject('');
    setLevel(null);
  };

  const job = upload.state;

  // The server refused a ticket (QUOTA_EXCEEDED): back to the form, fields kept, and the limit sheet.
  const quotaFailed = job?.status === 'failed' && job.failure?.action.type === 'quota';
  const { dismiss: dismissUpload } = upload;
  useEffect(() => {
    if (quotaFailed) {
      dismissUpload();
      setLimitSheetOpen(true);
    }
  }, [quotaFailed, dismissUpload]);

  if (job && job.status === 'done' && job.result) {
    const result = job.result;
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.successContainer}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={36} color={colors.onAccent} />
          </View>
          <Text style={styles.successTitle}>Deck ready!</Text>
          <Text style={styles.successSubtitle}>{result.totalQuestions} questions generated.</Text>

          {!!result.contentNotice && <InfoBanner message={result.contentNotice} style={styles.successNotice} />}

          <Button
            title="Take quiz now"
            trailingIcon="arrow-forward"
            onPress={() => {
              upload.dismiss();
              clearForm();
              navigation.navigate('LibraryTab', {
                screen: 'Quiz',
                params: { deckId: result.deck.id, questions: result.questions },
              });
            }}
            style={styles.successButton}
          />
          <Button
            title="Back to library"
            variant="secondary"
            onPress={() => {
              upload.dismiss();
              clearForm();
              navigation.navigate('LibraryTab', { screen: 'Library' });
            }}
            style={styles.successButton}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (job && (job.status === 'running' || job.status === 'failed')) {
    return (
      <QuizBuildProgress
        state={job}
        title="Making your quiz"
        onRetry={upload.retry}
        onReset={() => {
          // The file was refused (or had nothing to ask about): pick another one, keeping the other fields.
          upload.dismiss();
          setPickedFile(null);
        }}
        resetLabel="Choose another file"
        // Back to the form as it was, so the same file can be sent again.
        onCancel={upload.cancel}
        cancelMessage="Nothing will be saved and no deck will be created."
      />
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FormScrollView
        contentContainerStyle={styles.content}
        footer={
          <View style={styles.bottomBar}>
            {!!quota && (
              <Text style={[styles.quotaLine, limitReached && styles.quotaLineEmpty]} accessibilityLiveRegion="polite">
                {quotaSummary(quota)}
              </Text>
            )}
            <Button
              title={targetCount !== null ? `Generate ${targetCount} questions` : 'Generate questions'}
              icon="sparkles"
              onPress={handleGenerate}
              // With nothing left it stays tappable: it opens the limit sheet.
              disabled={(!isFormValid && !limitReached) || upload.isRunning}
            />
          </View>
        }
      >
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

        <TextField
          label="Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. Cell Biology Ch. 4"
          maxLength={200}
          returnKeyType="next"
          onSubmitEditing={() => subjectRef.current?.focus()}
        />
        {/* Level and the count chips come next; only the Custom number is another text field. */}
        <TextField
          ref={subjectRef}
          label="Subject"
          value={subject}
          onChangeText={setSubject}
          placeholder="e.g. Biology"
          maxLength={100}
          returnKeyType={questionCount.choice === 'custom' ? 'next' : 'done'}
          onSubmitEditing={() => customCountRef.current?.focus()}
        />

        <Text style={styles.fieldLabel}>Level</Text>
        <SegmentedControl options={LEVEL_OPTIONS} value={level} onChange={setLevel} style={styles.levelControl} />

        <QuestionCountPicker
          value={questionCount}
          onChange={handleQuestionCountChange}
          inputRef={customCountRef}
          onSubmitEditing={handleGenerate}
        />
      </FormScrollView>

      <QuotaLimitSheet
        visible={limitSheetOpen && !unlimited}
        onClose={() => setLimitSheetOpen(false)}
        onRewarded={() => showToast('1 extra quiz unlocked')}
      />
      <Toast message={toast} bottomOffset={TOAST_BOTTOM_OFFSET} />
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
    quotaLine: {
      ...typography.small,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    quotaLineEmpty: {
      color: colors.errorText,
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

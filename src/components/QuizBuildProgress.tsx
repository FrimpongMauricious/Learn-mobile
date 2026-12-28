import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { STUDY_TIPS } from '../config/studyTips';
import { useTheme } from '../context/ThemeContext';
import { useReduceMotion } from '../hooks/useNow';
import { BuildState, BuildStep, BuildStepId } from '../services/quizBuildJob';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { fileTypeIcon, fileTypeLabel, formatFileSize } from '../utils/files';
import { questionsLabel } from '../utils/format';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Card } from './Card';
import { DeckTile } from './DeckTile';

const STEP_TITLES: Record<BuildStepId, string> = {
  connecting: 'Connecting',
  reading: 'Reading your file',
  writing: 'Writing questions',
  checking: 'Checking quality',
  saving: 'Saving',
};

const ANIMATION_MS = 250;
const TIP_INTERVAL_MS = 8_000;
const SPIN_MS = 900;

/** "1:12" */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "8 s" under a minute, else "1:05". */
function formatStepDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  return seconds < 60 ? `${seconds} s` : formatClock(seconds * 1000);
}

/** Spoken form of a step duration: "8 seconds" / "1 minute 5 seconds". */
function spokenDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  const secondsText = `${rest} second${rest === 1 ? '' : 's'}`;
  if (minutes === 0) {
    return secondsText;
  }
  const minutesText = `${minutes} minute${minutes === 1 ? '' : 's'}`;
  return rest === 0 ? minutesText : `${minutesText} ${secondsText}`;
}

/** "Writing questions, in progress, 14 of 20 questions" */
function stepAccessibilityLabel(step: BuildStep, message: string | null): string {
  const title = STEP_TITLES[step.id];
  switch (step.status) {
    case 'pending':
      return `${title}, not started`;
    case 'active':
      return step.liveText ? `${title}, in progress, ${step.liveText}` : `${title}, in progress`;
    case 'done':
      return step.durationMs !== null ? `${title}, done, took ${spokenDuration(step.durationMs)}` : `${title}, done`;
    case 'failed':
      return message ? `${title}, failed, ${message}` : `${title}, failed`;
  }
}

/** Fades its children in when it mounts (key it on what changed); instant with reduce motion. */
function FadeIn({ children, style }: { children: React.ReactNode; style?: object }) {
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(1);
      return;
    }
    Animated.timing(opacity, { toValue: 1, duration: ANIMATION_MS, useNativeDriver: true }).start();
  }, [opacity, reduceMotion]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}

/** Lime ring with a gap, spinning (a full static ring with reduce motion). */
function SpinnerRing() {
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReduceMotion();
  const rotation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) {
      rotation.stopAnimation();
      return;
    }
    const loop = Animated.loop(
      Animated.timing(rotation, { toValue: 1, duration: SPIN_MS, easing: Easing.linear, useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [rotation, reduceMotion]);
  const rotate = rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <Animated.View
      style={[styles.spinner, reduceMotion ? styles.spinnerStatic : { transform: [{ rotate }] }]}
    />
  );
}

function StepIndicator({ status }: { status: BuildStep['status'] }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <FadeIn key={status} style={styles.indicator}>
      {status === 'pending' && <View style={styles.pendingDot} />}
      {status === 'active' && <SpinnerRing />}
      {status === 'done' && (
        <View style={styles.doneCircle}>
          <Ionicons name="checkmark" size={16} color={colors.onAccent} />
        </View>
      )}
      {status === 'failed' && (
        <View style={styles.failedCircle}>
          <Ionicons name="close" size={16} color={colors.errorText} />
        </View>
      )}
    </FadeIn>
  );
}

/** Thin bar whose width eases to each new value (never backwards; the job enforces that). */
function ThinProgressBar({ value }: { value: number }) {
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReduceMotion();
  const width = useRef(new Animated.Value(value)).current;
  useEffect(() => {
    if (reduceMotion) {
      width.setValue(value);
      return;
    }
    Animated.timing(width, {
      toValue: value,
      duration: ANIMATION_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [value, width, reduceMotion]);
  return (
    <View
      style={styles.barTrack}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    >
      <Animated.View
        style={[styles.barFill, { width: width.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
      />
    </View>
  );
}

interface StepRowProps {
  step: BuildStep;
  isLast: boolean;
  progress: number | null;
  reconnecting: boolean;
  failureMessage: string | null;
  failureButton: { label: string; onPress: () => void; isRetry: boolean } | null;
}

function StepRow({ step, isLast, progress, reconnecting, failureMessage, failureButton }: StepRowProps) {
  const styles = useThemedStyles(makeStyles);
  const active = step.status === 'active';
  const failed = step.status === 'failed';
  const showBar = active && progress !== null && step.id !== 'connecting' && step.id !== 'saving';

  return (
    <View style={styles.stepRow}>
      <View style={styles.rail}>
        <StepIndicator status={step.status} />
        {!isLast && <View style={[styles.connector, step.status === 'done' && styles.connectorDone]} />}
      </View>

      <View style={[styles.stepBody, isLast && styles.stepBodyLast]}>
        {/* One accessible element per step, labelled with its state. */}
        <View accessible accessibilityLabel={stepAccessibilityLabel(step, failureMessage)}>
          <View style={styles.stepTitleRow}>
            <Text
              style={[
                styles.stepTitle,
                step.status === 'pending' && styles.stepTitlePending,
                failed && styles.stepTitleFailed,
              ]}
            >
              {STEP_TITLES[step.id]}
            </Text>
            {step.status === 'done' && step.durationMs !== null && (
              <Text style={styles.duration}>{formatStepDuration(step.durationMs)}</Text>
            )}
          </View>
          {active && !!step.liveText && (
            <FadeIn key={step.liveText.replace(/\d+/g, '#')}>
              <Text style={styles.liveText}>{step.liveText}</Text>
            </FadeIn>
          )}
          {showBar && <ThinProgressBar value={progress as number} />}
          {active && reconnecting && <Text style={styles.reconnecting}>Reconnecting…</Text>}
          {failed && !!failureMessage && <Text style={styles.failureText}>{failureMessage}</Text>}
        </View>
        {failed && failureButton && (
          <Button
            title={failureButton.label}
            onPress={failureButton.onPress}
            variant="secondary"
            size="compact"
            icon={failureButton.isRetry ? 'refresh' : undefined}
            style={styles.retryButton}
          />
        )}
      </View>
    </View>
  );
}

/** Elapsed time since the build started (only running stretches count), ticking every second. */
function Elapsed({ state }: { state: BuildState }) {
  const styles = useThemedStyles(makeStyles);
  const [now, setNow] = useState(() => Date.now());
  const running = state.runningSince !== null;
  useEffect(() => {
    if (!running) {
      return;
    }
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  const ms = state.elapsedBeforeMs + (state.runningSince !== null ? Math.max(0, now - state.runningSince) : 0);
  const clock = formatClock(ms);
  return (
    <Text style={styles.elapsed} accessibilityLabel={`Time so far ${clock}`}>
      {clock}
    </Text>
  );
}

/** One study tip, changing every 8 s with a fade (no fade with reduce motion). */
function RotatingTip() {
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReduceMotion();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * STUDY_TIPS.length));
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const id = setInterval(() => {
      const next = () => setIndex((i) => (i + 1) % STUDY_TIPS.length);
      if (reduceMotion) {
        next();
        return;
      }
      Animated.timing(opacity, { toValue: 0, duration: ANIMATION_MS, useNativeDriver: true }).start(() => {
        next();
        Animated.timing(opacity, { toValue: 1, duration: ANIMATION_MS, useNativeDriver: true }).start();
      });
    }, TIP_INTERVAL_MS);
    return () => clearInterval(id);
  }, [opacity, reduceMotion]);

  return (
    <Animated.Text style={[styles.tip, { opacity }]} accessibilityLabel={`Study tip: ${STUDY_TIPS[index]}`}>
      {STUDY_TIPS[index]}
    </Animated.Text>
  );
}

function SourceCard({ state }: { state: BuildState }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const source = state.source;
  const requested = questionsLabel(source.targetCount);

  if (source.kind === 'regenerate') {
    return (
      <Card style={styles.sourceCard}>
        <DeckTile title={source.deck.title} />
        <View style={styles.flexText}>
          <Text style={styles.sourceTitle} numberOfLines={1}>
            {source.deck.title}
          </Text>
          <Text style={styles.sourceMeta} numberOfLines={1}>
            {requested} requested
          </Text>
        </View>
      </Card>
    );
  }

  const { file } = source;
  return (
    <Card style={styles.sourceCard}>
      <View style={styles.fileIconSquare} accessibilityLabel={`${fileTypeLabel(file)} file`}>
        <MaterialCommunityIcons name={fileTypeIcon(file)} size={28} color={colors.fileIcon} />
      </View>
      <View style={styles.flexText}>
        {/* Middle ellipsis keeps the extension visible. */}
        <Text style={styles.sourceTitle} numberOfLines={1} ellipsizeMode="middle">
          {file.name}
        </Text>
        <Text style={styles.sourceMeta} numberOfLines={1}>
          {formatFileSize(file.size)} · {requested}
        </Text>
      </View>
    </Card>
  );
}

/** The active or failed step, spoken when it changes (counts aren't included, so it isn't chatty). */
function stepAnnouncement(state: BuildState): string {
  const failed = state.steps.find((s) => s.status === 'failed');
  if (failed) {
    return `${STEP_TITLES[failed.id]}, failed. ${state.failure?.message ?? ''}`.trim();
  }
  const active = state.steps.find((s) => s.status === 'active');
  return active ? `${STEP_TITLES[active.id]}, in progress` : '';
}

interface QuizBuildProgressProps {
  state: BuildState;
  /** Heading above the card (Upload has no header bar). */
  title?: string;
  onRetry: () => void;
  /** For a failure that can't be retried (e.g. the file was refused): back to the form. */
  onReset: () => void;
  resetLabel: string;
  /** Called after the user confirms in the "Stop making this quiz?" sheet. */
  onCancel: () => void;
  /** Second line of the confirm sheet. */
  cancelMessage: string;
  /** Edges for the SafeAreaView (Upload needs the top; Regenerate has a header). */
  edges?: ('top' | 'bottom')[];
}

/** The step-by-step progress screen for making a quiz (Upload) or regenerating one (Regenerate). */
export function QuizBuildProgress({
  state,
  title,
  onRetry,
  onReset,
  resetLabel,
  onCancel,
  cancelMessage,
  edges = ['top'],
}: QuizBuildProgressProps) {
  const styles = useThemedStyles(makeStyles);
  const [confirmVisible, setConfirmVisible] = useState(false);

  // iOS has no live regions: announce step changes directly. Android uses the live region below.
  const announcement = stepAnnouncement(state);
  useEffect(() => {
    if (Platform.OS === 'ios' && announcement) {
      AccessibilityInfo.announceForAccessibility(announcement);
    }
  }, [announcement]);

  // A cancel confirm left open when Cancel stops being possible (e.g. regenerate's save started).
  useEffect(() => {
    if (!state.canCancel) {
      setConfirmVisible(false);
    }
  }, [state.canCancel]);

  const failure = state.failure;
  const failureButton = failure
    ? failure.action.type === 'retry'
      ? { label: 'Retry', onPress: onRetry, isRetry: true }
      : { label: resetLabel, onPress: onReset, isRetry: false }
    : null;

  return (
    <SafeAreaView style={styles.container} edges={edges}>
      <ScrollView contentContainerStyle={styles.content}>
        {!!title && <Text style={styles.heading}>{title}</Text>}
        <SourceCard state={state} />

        <Card style={styles.stepper}>
          {state.steps.map((step, index) => (
            <FadeIn key={step.id}>
              <StepRow
                step={step}
                isLast={index === state.steps.length - 1}
                progress={state.progress}
                reconnecting={state.reconnecting}
                failureMessage={step.status === 'failed' ? failure?.message ?? null : null}
                failureButton={step.status === 'failed' ? failureButton : null}
              />
            </FadeIn>
          ))}
        </Card>

        <Text style={styles.srOnly} accessibilityLiveRegion="polite">
          {announcement}
        </Text>

        <Elapsed state={state} />
        <RotatingTip />
      </ScrollView>

      {state.canCancel && (
        <View style={styles.footer}>
          <Pressable
            onPress={() => setConfirmVisible(true)}
            style={({ pressed }) => [styles.cancelButton, pressed && styles.cancelPressed]}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      )}

      <BottomSheet
        visible={confirmVisible}
        onClose={() => setConfirmVisible(false)}
        cancelTitle="Keep going"
        header={
          <View>
            <Text style={styles.sheetTitle}>Stop making this quiz?</Text>
            <Text style={styles.sheetBody}>{cancelMessage}</Text>
          </View>
        }
        actions={[
          {
            label: 'Stop',
            icon: 'stop-circle-outline',
            destructive: true,
            onPress: () => {
              setConfirmVisible(false);
              onCancel();
            },
          },
        ]}
      />
    </SafeAreaView>
  );
}

const INDICATOR = 24;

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
      marginBottom: spacing.xl,
    },
    sourceCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginBottom: spacing.lg,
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
    sourceTitle: {
      ...typography.cardTitle,
      color: colors.text,
    },
    sourceMeta: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    stepper: {
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
    },
    stepRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    rail: {
      width: INDICATOR,
      alignItems: 'center',
    },
    indicator: {
      width: INDICATOR,
      height: INDICATOR,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pendingDot: {
      width: 10,
      height: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.borderStrong,
    },
    spinner: {
      width: 22,
      height: 22,
      borderRadius: radius.pill,
      borderWidth: 2.5,
      borderColor: colors.border,
      borderTopColor: colors.ring,
      borderRightColor: colors.ring,
    },
    spinnerStatic: {
      borderColor: colors.ring,
    },
    doneCircle: {
      width: INDICATOR,
      height: INDICATOR,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    failedCircle: {
      width: INDICATOR,
      height: INDICATOR,
      borderRadius: radius.pill,
      backgroundColor: colors.errorBg,
      borderWidth: 1,
      borderColor: colors.errorBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    connector: {
      flex: 1,
      width: 2,
      minHeight: spacing.md,
      marginVertical: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: colors.border,
    },
    connectorDone: {
      backgroundColor: colors.ring,
    },
    stepBody: {
      flex: 1,
      paddingBottom: spacing.xl,
    },
    stepBodyLast: {
      paddingBottom: 0,
    },
    stepTitleRow: {
      minHeight: INDICATOR,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    stepTitle: {
      ...typography.cardTitle,
      flex: 1,
      color: colors.text,
    },
    stepTitlePending: {
      color: colors.textFaint,
    },
    stepTitleFailed: {
      color: colors.errorText,
    },
    duration: {
      ...typography.caption,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    liveText: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    barTrack: {
      height: 4,
      marginTop: spacing.sm,
      borderRadius: radius.pill,
      backgroundColor: colors.surfaceAlt,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: radius.pill,
      backgroundColor: colors.progress,
    },
    reconnecting: {
      ...typography.caption,
      color: colors.textFaint,
      marginTop: spacing.xs,
    },
    failureText: {
      ...typography.small,
      color: colors.errorText,
      marginTop: 2,
    },
    retryButton: {
      alignSelf: 'flex-start',
      marginTop: spacing.md,
    },
    // Kept on screen (1×1) so the live region is announced; not visible.
    srOnly: {
      position: 'absolute',
      width: 1,
      height: 1,
      overflow: 'hidden',
      color: colors.bg,
    },
    elapsed: {
      ...typography.label,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.xl,
      fontVariant: ['tabular-nums'],
    },
    tip: {
      ...typography.small,
      color: colors.textFaint,
      textAlign: 'center',
      marginTop: spacing.md,
      paddingHorizontal: spacing.lg,
      minHeight: 54,
    },
    footer: {
      alignItems: 'center',
      paddingVertical: spacing.sm,
    },
    cancelButton: {
      minHeight: MIN_TOUCH,
      minWidth: 120,
      paddingHorizontal: spacing.xl,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    cancelPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    cancelText: {
      ...typography.cardTitle,
      color: colors.textMuted,
    },
    sheetTitle: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    sheetBody: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
  });

import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DifficultyBadge, IconButton, Toast } from '../../components';
import { AnswerTile, AnswerTileState, AvatarStack, ReconnectingBanner, TimerRing } from '../../components/battle';
import { useTheme } from '../../context/ThemeContext';
import { useFeedback } from '../../feedback';
import { useBattle } from '../../hooks/useBattle';
import { useBattleNotice } from '../../hooks/useBattleNotice';
import { useSecondsLeft } from '../../hooks/useNow';
import { BattleStackParamList } from '../../navigation/types';
import { Palette } from '../../theme/colors';
import { radius, screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { answerLayoutFor, gridRows } from '../../utils/answerLayout';
import { useConfirmLeave, usePhaseRoute } from './battleNavigation';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleQuestion'>;

/** Ticks play once a second over the last this-many seconds. */
const TICK_FROM_SECONDS = 5;

export function BattleQuestionScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const battle = useBattle(battleId);
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  usePhaseRoute(navigation, 'BattleQuestion', battleId, battle.phase, battle.actions.leave);
  const leave = useCallback(() => {
    battle.actions.leave();
    navigation.popToTop();
  }, [battle.actions, navigation]);
  const confirmLeave = useConfirmLeave(leave);

  const { meta, currentQuestion: question, myAnswer, reveal, players, answeredPlayerIds, me } = battle;
  // e.g. "Too late" when the server turned the answer down.
  const toast = useBattleNotice(battle.notice);

  // Sound + haptics: a bright tone when the question appears, ticks near the end, the result at reveal.
  const { playGo, playTick, playCorrect, playWrong, hapticWrong, tap } = useFeedback();
  const questionIndex = question?.index ?? null;
  const isOpen = battle.phase === 'question' && question !== null && reveal === null;
  const secondsLeft = useSecondsLeft(isOpen ? battle.phaseEndsAt : null);
  const goPlayedFor = useRef<number | null>(null);
  const revealPlayedFor = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen && questionIndex !== null && goPlayedFor.current !== questionIndex) {
      goPlayedFor.current = questionIndex;
      playGo();
    }
  }, [isOpen, questionIndex, playGo]);

  useEffect(() => {
    if (isOpen && secondsLeft > 0 && secondsLeft <= TICK_FROM_SECONDS) {
      playTick();
    }
  }, [isOpen, secondsLeft, playTick]);

  // Played here (the reveal always shows on this screen first), so Round results don't repeat it.
  useEffect(() => {
    if (!reveal || revealPlayedFor.current === reveal.questionIndex) {
      return;
    }
    revealPlayedFor.current = reveal.questionIndex;
    if (reveal.myResult === 'correct') {
      playCorrect();
    } else if (reveal.myResult === 'wrong') {
      playWrong();
    } else {
      hapticWrong(); // Time's up: just the buzz.
    }
  }, [reveal, playCorrect, playWrong, hapticWrong]);
  if (!meta || !question) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  const locked = myAnswer !== null;
  const closed = reveal !== null;

  const tileState = (index: number): AnswerTileState => {
    if (closed) {
      if (index === reveal.correctOptionIndex) {
        return 'correct';
      }
      return index === myAnswer ? 'wrong' : 'faded';
    }
    if (!locked) {
      return 'default';
    }
    return index === myAnswer ? 'selected' : 'faded';
  };

  // Two columns only when every option is short; otherwise full-width rows, so no option is ever
  // cut off. Works for 2–6 options: rows of two, an odd last option stays half width.
  const layout = answerLayoutFor(question.options);
  const rows = layout === 'grid' ? gridRows(question.options) : question.options.map((option) => [option]);

  let status: React.ReactNode = null;
  if (closed && myAnswer === null) {
    status = (
      <View style={[styles.statusCard, styles.statusTimeUp]}>
        <Ionicons name="time-outline" size={20} color={colors.hard} />
        <Text style={[styles.statusText, { color: colors.hard }]}>Time's up</Text>
      </View>
    );
  } else if (locked && !closed) {
    status = (
      <View style={styles.statusCard}>
        <Ionicons name="lock-closed" size={18} color={colors.accentText} />
        <Text style={styles.statusText}>Answer locked in. Waiting for the others…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ReconnectingBanner connection={battle.connection} />
      <View style={styles.header}>
        <View style={[styles.headerSide, styles.headerLeft]}>
          <IconButton icon="close" variant="outlined" onPress={confirmLeave} accessibilityLabel="Leave battle" />
          <View>
            <Text style={styles.headerLabel}>Question</Text>
            <Text style={styles.headerValue}>
              {question.index + 1}
              <Text style={styles.headerValueMuted}> / {meta.questionCount}</Text>
            </Text>
          </View>
        </View>
        <TimerRing secondsPerQuestion={meta.secondsPerQuestion} endsAt={closed ? null : battle.phaseEndsAt} />
        <View style={[styles.headerSide, styles.headerRight]}>
          <Text style={styles.headerLabel}>Score</Text>
          <Text style={styles.headerValue}>{(me?.score ?? 0).toLocaleString()}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <DifficultyBadge difficulty={question.difficulty} />
        <Text style={styles.question}>{question.text}</Text>

        <View style={styles.grid}>
          {rows.map((row, r) => (
            <View key={r} style={layout === 'grid' ? styles.gridRow : undefined}>
              {row.map((option, c) => {
                const index = layout === 'grid' ? r * 2 + c : r;
                return (
                  <AnswerTile
                    key={`${question.id}-${index}`}
                    index={index}
                    text={option}
                    layout={layout}
                    state={tileState(index)}
                    // Locked the moment it's tapped: no changing the answer.
                    disabled={locked || closed}
                    note={battle.answerFailed && index === myAnswer && !closed ? 'Answer not sent' : undefined}
                    onPress={() => {
                      tap();
                      battle.actions.answer(index);
                    }}
                  />
                );
              })}
              {/* Keeps a lone last option at half width, aligned with the column above. */}
              {layout === 'grid' && row.length === 1 && <View style={styles.gridSpacer} />}
            </View>
          ))}
        </View>

        {status}
      </ScrollView>

      <View style={styles.footer}>
        <AvatarStack players={players} doneIds={answeredPlayerIds} size={34} />
        <Text style={styles.footerText}>
          {answeredPlayerIds.length} of {players.length} answered
        </Text>
      </View>
      <Toast message={toast} tone="warning" />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.sm,
    },
    headerSide: {
      flex: 1,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    headerRight: {
      alignItems: 'flex-end',
    },
    headerLabel: {
      ...typography.bodyRegular,
      fontSize: 14,
      lineHeight: 18,
      color: colors.textMuted,
    },
    headerValue: {
      fontFamily: fonts.displayBold,
      fontSize: 22,
      lineHeight: 28,
      color: colors.text,
    },
    headerValueMuted: {
      color: colors.textMuted,
    },
    body: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.xxl,
      paddingBottom: spacing.xl,
      gap: spacing.lg,
    },
    question: {
      ...typography.question,
      color: colors.text,
    },
    grid: {
      gap: spacing.md,
      marginTop: spacing.xs,
    },
    gridRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    gridSpacer: {
      flex: 1,
    },
    statusCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.lg,
      borderRadius: radius.option,
      backgroundColor: colors.selectedBg,
    },
    statusTimeUp: {
      backgroundColor: colors.errorBg,
    },
    statusText: {
      ...typography.body,
      flex: 1,
      color: colors.text,
    },
    // A card pinned at the bottom: who has answered, and how many.
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      marginHorizontal: screenPadding.default,
      marginBottom: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    footerText: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.textSoft,
    },
  });

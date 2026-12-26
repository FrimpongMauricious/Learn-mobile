import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, ProgressBar } from '../../components';
import { LeaderboardRow, ReconnectingBanner } from '../../components/battle';
import { useTheme } from '../../context/ThemeContext';
import { useSecondsLeft } from '../../hooks/useNow';
import { useBattle } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { Palette } from '../../theme/colors';
import { radius, screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { useConfirmLeave, usePhaseRoute } from './battleNavigation';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleRound'>;

export function BattleRoundScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const battle = useBattle(battleId);
  const { colors, scheme } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const secondsLeft = useSecondsLeft(battle.phase === 'round' ? battle.phaseEndsAt : null);

  usePhaseRoute(navigation, 'BattleRound', battleId, battle.phase, battle.actions.leave);
  const leave = useCallback(() => {
    battle.actions.leave();
    navigation.popToTop();
  }, [battle.actions, navigation]);
  const confirmLeave = useConfirmLeave(leave);

  const { meta, reveal } = battle;
  if (!meta || !reveal) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  const questionNumber = reveal.questionIndex + 1;
  const remaining = meta.questionCount - questionNumber;
  const seconds = reveal.myAnswerSeconds === null ? null : reveal.myAnswerSeconds.toFixed(1);

  type ResultLook = {
    cardStyle: object;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    iconBg: string;
    iconColor: string;
    title: string;
    titleColor: string;
    body: string;
    bodyColor: string;
  };
  const result: ResultLook =
    reveal.myResult === 'correct'
      ? {
          cardStyle: styles.resultCorrect,
          icon: 'checkmark',
          iconBg: colors.onAccent,
          iconColor: colors.accent,
          title: `Correct! +${reveal.myPoints}`,
          titleColor: colors.onAccent,
          body: `${reveal.correctAnswer}. You answered in ${seconds}s${reveal.fastestCorrect ? ', faster than everyone.' : '.'}`,
          bodyColor: colors.onAccent,
        }
      : reveal.myResult === 'wrong'
        ? {
            cardStyle: styles.resultWrong,
            icon: 'close',
            iconBg: colors.hard,
            iconColor: colors.errorBg,
            title: 'Not quite',
            titleColor: colors.errorText,
            body: `Correct answer: ${reveal.correctAnswer}.`,
            bodyColor: colors.textSoft,
          }
        : {
            cardStyle: styles.resultMissed,
            icon: 'time-outline',
            iconBg: colors.surfaceAlt,
            iconColor: colors.textMuted,
            title: "Time's up",
            titleColor: colors.text,
            body: `The answer was ${reveal.correctAnswer}.`,
            bodyColor: colors.textMuted,
          };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ReconnectingBanner connection={battle.connection} />
      <View style={styles.header}>
        <IconButton icon="close" variant="outlined" onPress={confirmLeave} accessibilityLabel="Leave battle" />
        <Text style={styles.headerTitle} numberOfLines={1}>
          After question {questionNumber} of {meta.questionCount}
        </Text>
        <Text style={styles.nextIn}>{remaining > 0 ? `Next in ${secondsLeft}s` : `Results in ${secondsLeft}s`}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={[styles.resultCard, result.cardStyle]}>
          <View style={styles.resultTitleRow}>
            <View style={[styles.resultIcon, { backgroundColor: result.iconBg }]}>
              <Ionicons name={result.icon} size={20} color={result.iconColor} />
            </View>
            <Text style={[styles.resultTitle, { color: result.titleColor }]} numberOfLines={1}>
              {result.title}
            </Text>
          </View>
          <Text style={[styles.resultBody, { color: result.bodyColor }]}>{result.body}</Text>
        </View>

        <Text style={styles.sectionTitle}>Leaderboard</Text>
        <View style={styles.list}>
          {reveal.leaderboard.map((entry) => (
            <LeaderboardRow key={entry.playerId} entry={entry} />
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <ProgressBar
          progress={questionNumber / meta.questionCount}
          trackColor={scheme === 'dark' ? colors.surfaceAlt : colors.border}
          style={styles.progress}
        />
        <Text style={styles.footerText}>
          {remaining === 0
            ? 'Final results next'
            : remaining === 1
              ? '1 question to go'
              : `${remaining} questions to go`}
        </Text>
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.sm,
    },
    headerTitle: {
      ...typography.cardTitle,
      flex: 1,
      color: colors.textMuted,
    },
    nextIn: {
      ...typography.bodyRegular,
      fontSize: 14,
      color: colors.textMuted,
    },
    body: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xl,
      gap: spacing.md,
    },
    resultCard: {
      padding: spacing.xl,
      borderRadius: radius.hero,
      gap: spacing.md,
      marginBottom: spacing.md,
    },
    resultCorrect: {
      backgroundColor: colors.accent,
    },
    resultWrong: {
      backgroundColor: colors.errorBg,
      borderWidth: 1,
      borderColor: colors.errorBorder,
    },
    resultMissed: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resultTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    resultIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    resultTitle: {
      fontFamily: fonts.displayBold,
      fontSize: 23,
      lineHeight: 28,
      flexShrink: 1,
    },
    resultBody: {
      ...typography.bodyRegular,
      fontSize: 14,
      lineHeight: 20,
    },
    sectionTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
    },
    list: {
      gap: spacing.sm,
    },
    footer: {
      paddingHorizontal: screenPadding.default,
      paddingVertical: spacing.md,
      gap: spacing.sm,
      alignItems: 'center',
    },
    progress: {
      height: 6,
      alignSelf: 'stretch',
    },
    footerText: {
      ...typography.bodyRegular,
      fontSize: 14,
      color: colors.textMuted,
    },
  });

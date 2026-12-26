import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card } from '../../components';
import { Podium } from '../../components/battle';
import { useFeedback } from '../../feedback';
import { useBattle } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { ColorScheme } from '../../context/ThemeContext';
import { cardShadow, Palette } from '../../theme/colors';
import { screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { useConfirmLeave, usePhaseRoute } from './battleNavigation';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattlePodium'>;

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

function headline(rank: number): string {
  if (rank === 1) {
    return 'You won!';
  }
  if (rank === 2 || rank === 3) {
    return `${ordinal(rank)} place!`;
  }
  return `You finished ${ordinal(rank)}`;
}

export function BattlePodiumScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const battle = useBattle(battleId);
  const styles = useThemedStyles(makeStyles);

  usePhaseRoute(navigation, 'BattlePodium', battleId, battle.phase);
  const done = useCallback(() => {
    battle.actions.leave();
    navigation.popToTop();
  }, [battle.actions, navigation]);
  useConfirmLeave(done);

  const { meta, summary } = battle;

  // The win flourish, once, only for 1st place.
  const { playWin } = useFeedback();
  const wonPlayed = useRef(false);
  const isWinner = summary?.myRank === 1;
  useEffect(() => {
    if (isWinner && !wonPlayed.current) {
      wonPlayed.current = true;
      playWin();
    }
  }, [isWinner, playWin]);

  if (!meta || !summary) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  const stats = [
    { label: 'Correct', value: `${summary.correct}/${summary.total}` },
    { label: 'Avg answer', value: summary.avgAnswerSeconds === null ? '—' : `${summary.avgAnswerSeconds.toFixed(1)}s` },
    { label: 'Best streak', value: String(summary.bestStreak) },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.deckLine} numberOfLines={1}>
          {meta.deck.title} battle
        </Text>
        <Text style={styles.headline}>{headline(summary.myRank)}</Text>

        <View style={styles.podium}>
          <Podium standings={summary.standings} />
        </View>

        <View style={styles.statsRow}>
          {stats.map((stat) => (
            <Card key={stat.label} style={styles.statCard}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                {stat.label}
              </Text>
            </Card>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Rematch" icon="refresh" onPress={battle.actions.rematch} />
        <View style={styles.footerRow}>
          <Button
            title="Review answers"
            variant="secondary"
            onPress={() => navigation.navigate('BattleReview', { battleId })}
            style={styles.footerButton}
          />
          <Button title="Done" variant="secondary" onPress={done} style={styles.footerButton} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.xxxl + spacing.lg,
      paddingBottom: spacing.xl,
    },
    deckLine: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.textMuted,
      textAlign: 'center',
    },
    headline: {
      fontFamily: fonts.displayBold,
      fontSize: 34,
      lineHeight: 40,
      color: colors.text,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    podium: {
      marginTop: spacing.xxl,
      marginBottom: spacing.xl,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statCard: {
      flex: 1,
      paddingHorizontal: spacing.md,
      ...cardShadow(scheme),
    },
    statValue: {
      fontFamily: fonts.displayBold,
      fontSize: 24,
      lineHeight: 30,
      color: colors.text,
    },
    statLabel: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    footer: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
      gap: spacing.md,
    },
    footerRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    footerButton: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
  });

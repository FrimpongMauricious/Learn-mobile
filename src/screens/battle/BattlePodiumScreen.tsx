import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Toast } from '../../components';
import { FinalStandings, Podium, PodiumConfetti } from '../../components/battle';
import { useDecks } from '../../context/DecksContext';
import { useFeedback } from '../../feedback';
import { useBattle } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { ColorScheme } from '../../context/ThemeContext';
import { cardShadow, Palette } from '../../theme/colors';
import { screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { describeBattleError } from '../../services/battleErrors';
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

  usePhaseRoute(navigation, 'BattlePodium', battleId, battle.phase, battle.actions.leave);
  const done = useCallback(() => {
    battle.actions.leave();
    navigation.popToTop();
  }, [battle.actions, navigation]);
  useConfirmLeave(done);

  const { meta, summary } = battle;

  // Battle results can count towards best scores: refresh the decks/attempts cache once.
  const { refresh } = useDecks();
  const refreshed = useRef(false);
  useEffect(() => {
    if (summary && !refreshed.current) {
      refreshed.current = true;
      refresh().catch(() => undefined);
    }
  }, [summary, refresh]);

  const [rematchBusy, setRematchBusy] = useState(false);
  const [rematchError, setRematchError] = useState<string | null>(null);
  const handleRematch = async () => {
    if (rematchBusy) {
      return;
    }
    setRematchBusy(true);
    setRematchError(null);
    try {
      const result = await battle.actions.rematch();
      if (result.kind === 'hosting') {
        // Same id (demo mock): the phase routing moves this screen to the lobby by itself.
        if (result.battleId !== battleId) {
          navigation.replace('BattleLobby', { battleId: result.battleId });
        }
      } else {
        navigation.popTo('BattleHome', { notice: "Ask the host for the new code, then join it below." });
      }
    } catch (err) {
      setRematchError(describeBattleError(err));
      setRematchBusy(false);
    }
  };

  // The flourish, once: the win sound for 1st place, the correct chime for 2nd or 3rd.
  const { playWin, playCorrect } = useFeedback();
  const flourishPlayed = useRef(false);
  const myRank = summary?.myRank ?? 0;
  useEffect(() => {
    if (flourishPlayed.current || myRank < 1 || myRank > 3) {
      return;
    }
    flourishPlayed.current = true;
    if (myRank === 1) {
      playWin();
    } else {
      playCorrect();
    }
  }, [myRank, playWin, playCorrect]);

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
        {!battle.isHost && summary.myRank > 3 ? (
          <Text style={styles.subline}>
            {`${(summary.standings.find((e) => e.isMe)?.score ?? 0).toLocaleString()} points · ${summary.correct}/${summary.total} correct`}
          </Text>
        ) : null}

        <View style={styles.podium}>
          <Podium standings={summary.standings} />
        </View>

        {battle.isHost ? (
          <View style={styles.standings}>
            <FinalStandings standings={summary.standings} total={summary.total} />
          </View>
        ) : null}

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
        <Button title="Rematch" icon="refresh" onPress={handleRematch} loading={rematchBusy} />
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
      <Toast message={rematchError} tone="warning" />
      <PodiumConfetti rank={summary.myRank} />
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
    subline: {
      ...typography.small,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    standings: {
      marginBottom: spacing.xl,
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

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDeckQuestions } from '../api/backendApi';
import { Button, Card, DeckTile, DifficultyBadge, ErrorBanner, LoadingOverlay } from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { ColorScheme } from '../context/ThemeContext';
import { LibraryStackParamList } from '../navigation/types';
import { cardShadow, Palette } from '../theme/colors';
import { screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Difficulty, Question } from '../types';
import { levelLabel, questionsLabel } from '../utils/format';

const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];

type Props = NativeStackScreenProps<LibraryStackParamList, 'DeckDetail'>;

type ScreenState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; questions: Question[] };

export function DeckDetailScreen({ route, navigation }: Props) {
  const { deck } = route.params;
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const { bestScores } = useDecks();
  const { userId } = useAuth();
  const styles = useThemedStyles(makeStyles);
  const best = bestScores[deck.id];

  const load = useCallback(async () => {
    if (userId === null) {
      setState({ status: 'error', message: 'Log in again to load this deck.' });
      return;
    }
    setState({ status: 'loading' });
    try {
      const questions = await getDeckQuestions(deck.id, userId);
      setState({ status: 'ready', questions });
    } catch (err) {
      setState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not load this deck.',
      });
    }
  }, [deck.id, userId]);

  useEffect(() => {
    load();
  }, [load]);

  const questionTotal = state.status === 'ready' ? state.questions.length : deck.questionCount;

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.headerCard}>
          <DeckTile title={deck.title} size={64} />
          <View style={styles.flexText}>
            <Text style={styles.title} numberOfLines={1}>
              {deck.title}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {deck.subject} · {levelLabel(deck.level)}
            </Text>
          </View>
        </Card>

        <View style={styles.statsRow}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{questionTotal}</Text>
            <Text style={styles.statLabel}>{questionTotal === 1 ? 'Question' : 'Questions'}</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, best ? styles.statAccent : styles.statFaint]}>
              {best ? `${best.score}/${best.total}` : '—'}
            </Text>
            <Text style={styles.statLabel}>{best ? 'Best score' : 'Not taken yet'}</Text>
          </Card>
        </View>

        {state.status === 'loading' && <LoadingOverlay fullScreen={false} message="Loading questions…" />}

        {state.status === 'error' && <ErrorBanner message={state.message} onRetry={load} />}

        {state.status === 'ready' && state.questions.length > 0 && (
          <Card style={styles.breakdownCard}>
            <Text style={styles.sectionTitle}>By difficulty</Text>
            {DIFFICULTIES.map((difficulty) => {
              const count = state.questions.filter((q) => q.difficulty === difficulty).length;
              return (
                <View key={difficulty} style={styles.breakdownRow}>
                  <DifficultyBadge difficulty={difficulty} />
                  <Text style={styles.breakdownCount}>{questionsLabel(count)}</Text>
                </View>
              );
            })}
          </Card>
        )}
      </ScrollView>

      {state.status === 'ready' && (
        <View style={styles.footer}>
          <Button
            title="Start quiz"
            icon="play"
            onPress={() => navigation.navigate('Quiz', { deckId: deck.id, questions: state.questions })}
            disabled={state.questions.length === 0}
          />
        </View>
      )}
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
      paddingTop: spacing.sm,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    headerCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      ...cardShadow(scheme),
    },
    flexText: {
      flex: 1,
    },
    title: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    meta: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: 2,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    statCard: {
      flex: 1,
    },
    statValue: {
      ...typography.bigNumber,
      color: colors.text,
    },
    statAccent: {
      color: colors.accentText,
    },
    statFaint: {
      color: colors.textFaint,
    },
    statLabel: {
      ...typography.label,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    breakdownCard: {
      gap: spacing.md,
    },
    sectionTitle: {
      ...typography.cardTitle,
      color: colors.text,
    },
    breakdownRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    breakdownCount: {
      ...typography.body,
      color: colors.textMuted,
    },
    footer: {
      paddingHorizontal: screenPadding.default,
      paddingVertical: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
  });

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDeckQuestions } from '../api/backendApi';
import { Button, Card, ErrorBanner, LoadingOverlay } from '../components';
import { LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Question } from '../types';

type Props = NativeStackScreenProps<LibraryStackParamList, 'DeckDetail'>;

type ScreenState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; questions: Question[] };

export function DeckDetailScreen({ route, navigation }: Props) {
  const { deck } = route.params;
  const [state, setState] = useState<ScreenState>({ status: 'loading' });

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const questions = await getDeckQuestions(deck.id);
      setState({ status: 'ready', questions });
    } catch (err) {
      setState({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not load this deck.',
      });
    }
  }, [deck.id]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>{deck.title}</Text>
        <Text style={styles.subject}>{deck.subject}</Text>
        <View style={styles.levelBadge}>
          <Text style={styles.levelText}>{deck.level}</Text>
        </View>
      </View>

      {state.status === 'loading' && <LoadingOverlay fullScreen={false} message="Loading questions…" />}

      {state.status === 'error' && <ErrorBanner message={state.message} onRetry={load} />}

      {state.status === 'ready' && (
        <View style={styles.body}>
          <Card>
            <Text style={styles.questionCount}>{state.questions.length} questions</Text>
          </Card>
          <Button
            title="Start Quiz"
            onPress={() => navigation.navigate('Quiz', { deckId: deck.id, questions: state.questions })}
            disabled={state.questions.length === 0}
            style={styles.startButton}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    padding: spacing.lg,
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  subject: {
    color: colors.textMuted,
    fontSize: 15,
  },
  levelBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  levelText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  body: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  questionCount: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  startButton: {
    marginTop: spacing.sm,
  },
});

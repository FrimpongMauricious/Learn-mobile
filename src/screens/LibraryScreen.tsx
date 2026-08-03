import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDecksByUser, getDeckQuestions } from '../api/backendApi';
import { Card, EmptyState, ErrorBanner, LoadingOverlay } from '../components';
import { useAuth } from '../context/AuthContext';
import { AppTabParamList, LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Deck } from '../types';

type Props = CompositeScreenProps<
  NativeStackScreenProps<LibraryStackParamList, 'Library'>,
  BottomTabScreenProps<AppTabParamList>
>;

interface DeckRow extends Deck {
  questionCount: number | null;
}

type ScreenState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; decks: DeckRow[] };

export function LibraryScreen({ navigation }: Props) {
  const { userId } = useAuth();
  const [state, setState] = useState<ScreenState>({ status: 'loading' });
  const [isRefreshing, setIsRefreshing] = useState(false);

  const load = useCallback(
    async (isRefresh: boolean) => {
      if (userId === null) {
        return;
      }
      if (isRefresh) {
        setIsRefreshing(true);
      } else {
        setState({ status: 'loading' });
      }
      try {
        const decks = await getDecksByUser(userId);
        const rows: DeckRow[] = await Promise.all(
          decks.map(async (deck) => {
            try {
              const questions = await getDeckQuestions(deck.id);
              return { ...deck, questionCount: questions.length };
            } catch {
              return { ...deck, questionCount: null };
            }
          })
        );
        setState({ status: 'ready', decks: rows });
      } catch (err) {
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong loading your decks.',
        });
      } finally {
        setIsRefreshing(false);
      }
    },
    [userId]
  );

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  if (state.status === 'loading') {
    return <LoadingOverlay message="Loading your decks…" />;
  }

  if (state.status === 'error') {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <ErrorBanner message={state.message} onRetry={() => load(false)} />
      </SafeAreaView>
    );
  }

  if (state.decks.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <EmptyState
          message="No decks yet. Upload your first slides to get started."
          actionLabel="Upload slides"
          onAction={() => navigation.navigate('Upload')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <FlatList
        data={state.decks}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={() => load(true)} tintColor={colors.primary} />
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => navigation.navigate('DeckDetail', { deck: item })}>
            <Card style={styles.card}>
              <Text style={styles.deckTitle}>{item.title}</Text>
              <Text style={styles.deckSubject}>{item.subject}</Text>
              <View style={styles.metaRow}>
                <View style={styles.levelBadge}>
                  <Text style={styles.levelText}>{item.level}</Text>
                </View>
                <Text style={styles.questionCount}>
                  {item.questionCount === null ? '—' : `${item.questionCount} questions`}
                </Text>
              </View>
            </Card>
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.lg,
  },
  card: {
    gap: spacing.xs,
  },
  deckTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  deckSubject: {
    color: colors.textMuted,
    fontSize: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  levelBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  levelText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  questionCount: {
    color: colors.textMuted,
    fontSize: 13,
  },
});

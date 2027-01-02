import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, QuizReview } from '../components';
import { useDecks } from '../context/DecksContext';
import { LibraryStackParamList } from '../navigation/types';
import { recordCompletedQuiz, showInterstitialIfDue } from '../services/ads';
import { Palette } from '../theme/colors';
import { screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

type Props = NativeStackScreenProps<LibraryStackParamList, 'QuizResult'>;

export function QuizResultScreen({ route, navigation }: Props) {
  const { questions, answers } = route.params;
  const deckId = questions[0]?.deckId;
  const { decks } = useDecks();
  const styles = useThemedStyles(makeStyles);
  const deckTitle = decks?.find((d) => d.id === deckId)?.title ?? 'Quiz';

  // A completed solo quiz: counts toward the interstitial after every 3rd (free users only).
  useEffect(() => {
    recordCompletedQuiz();
  }, []);

  // A due interstitial is shown once the user leaves the results (never over the score), and not
  // when Retake replaces this screen with a new quiz. Navigation is never held up for it.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (event) => {
        if (event.data.action.type !== 'REPLACE') {
          showInterstitialIfDue();
        }
      }),
    [navigation]
  );

  const handleRetake = () => {
    if (deckId === undefined) {
      return;
    }
    // replace mounts a new Quiz screen, which starts with empty answers and a fresh shuffle.
    navigation.replace('Quiz', { deckId, questions });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>Results</Text>
        <QuizReview questions={questions} answers={answers} deckTitle={deckTitle} />
      </ScrollView>
      <View style={styles.footer}>
        <Button title="Retake quiz" variant="secondary" onPress={handleRetake} style={styles.footerButton} />
        <Button title="Back to library" onPress={() => navigation.popToTop()} style={styles.footerButton} />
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
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    screenTitle: {
      ...typography.screenTitle,
      color: colors.text,
    },
    footer: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    footerButton: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
  });

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, ScoreRing } from '../components';
import { useDecks } from '../context/DecksContext';
import { useTheme } from '../context/ThemeContext';
import { LibraryStackParamList } from '../navigation/types';
import { Palette } from '../theme/colors';
import { screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Difficulty } from '../types';
import { answersFromResults, summarizeQuiz } from '../utils/quizScoring';

type Props = NativeStackScreenProps<LibraryStackParamList, 'QuizResult'>;

const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];

const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };

function resultMessage(percent: number): string {
  if (percent >= 80) {
    return 'Great run!';
  }
  if (percent >= 50) {
    return 'Nice work!';
  }
  return 'Keep practising!';
}

export function QuizResultScreen({ route, navigation }: Props) {
  const { questions, answers } = route.params;
  const deckId = questions[0]?.deckId;
  const { decks } = useDecks();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const deckTitle = decks?.find((d) => d.id === deckId)?.title ?? 'Quiz';
  const difficultyColor: Record<Difficulty, string> = {
    EASY: colors.easy,
    MEDIUM: colors.medium,
    HARD: colors.hard,
  };

  // Score, percentage, breakdown and review rows all come from this one per-question summary.
  const { results, score, total, percent, breakdown } = useMemo(
    () => summarizeQuiz(questions, answersFromResults(answers)),
    [questions, answers]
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

        <Card style={styles.summaryCard}>
          <ScoreRing percent={percent} />
          <View style={styles.summaryText}>
            <Text style={styles.deckTitle} numberOfLines={1}>
              {deckTitle}
            </Text>
            <Text style={styles.scoreText}>
              {score} of {total} correct
            </Text>
            <Text style={styles.message}>{resultMessage(percent)}</Text>
          </View>
        </Card>

        <View style={styles.breakdownRow}>
          {DIFFICULTIES.map((difficulty) => (
            <Card key={difficulty} style={styles.breakdownCard}>
              <Text style={[styles.breakdownDifficulty, { color: difficultyColor[difficulty] }]}>
                {DIFFICULTY_LABELS[difficulty]}
              </Text>
              <Text style={styles.breakdownScore}>
                {breakdown[difficulty].correct}/{breakdown[difficulty].total}
              </Text>
            </Card>
          ))}
        </View>

        <Text style={styles.reviewHeading}>Review</Text>
        <View style={styles.reviewList}>
          {questions.map((question, index) => {
            const answer = results[index];
            const isCorrect = answer.isCorrect;
            return (
              <Card key={question.id} style={styles.reviewCard}>
                <View style={[styles.mark, isCorrect ? styles.markCorrect : styles.markWrong]}>
                  <Ionicons
                    name={isCorrect ? 'checkmark' : 'close'}
                    size={15}
                    color={isCorrect ? colors.easy : colors.hard}
                  />
                </View>
                <View style={styles.reviewText}>
                  <Text style={styles.reviewQuestion}>
                    {index + 1}. {question.questionText}
                  </Text>
                  {isCorrect ? (
                    <Text style={styles.answerMuted}>{answer?.selectedOption ?? '(no answer)'}</Text>
                  ) : (
                    <>
                      <Text style={styles.yourAnswer}>Your answer: {answer?.selectedOption ?? '(no answer)'}</Text>
                      <Text style={styles.correctAnswer}>Correct: {question.correctAnswer}</Text>
                    </>
                  )}
                </View>
              </Card>
            );
          })}
        </View>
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
    summaryCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xl,
      padding: spacing.xl,
    },
    summaryText: {
      flex: 1,
      gap: spacing.xs,
    },
    deckTitle: {
      ...typography.label,
      color: colors.textMuted,
    },
    scoreText: {
      ...typography.score,
      color: colors.text,
    },
    message: {
      ...typography.cardTitle,
      color: colors.accentText,
    },
    breakdownRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    breakdownCard: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.sm,
    },
    breakdownDifficulty: {
      ...typography.caption,
      fontSize: 13,
    },
    breakdownScore: {
      ...typography.bigNumber,
      color: colors.text,
      marginTop: spacing.xs,
    },
    reviewHeading: {
      ...typography.sectionTitle,
      color: colors.text,
      marginTop: spacing.sm,
    },
    reviewList: {
      gap: spacing.md,
    },
    reviewCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    mark: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    markCorrect: {
      backgroundColor: colors.successBg,
    },
    markWrong: {
      backgroundColor: colors.errorBg,
    },
    reviewText: {
      flex: 1,
      gap: spacing.xs,
    },
    reviewQuestion: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.text,
    },
    answerMuted: {
      ...typography.small,
      color: colors.textMuted,
    },
    yourAnswer: {
      ...typography.small,
      fontFamily: typography.body.fontFamily,
      color: colors.hard,
    },
    correctAnswer: {
      ...typography.small,
      fontFamily: typography.body.fontFamily,
      color: colors.easy,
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

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card } from '../components';
import { LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Difficulty } from '../types';
import { answersFromResults, summarizeQuiz } from '../utils/quizScoring';

type Props = NativeStackScreenProps<LibraryStackParamList, 'QuizResult'>;

const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];

export function QuizResultScreen({ route, navigation }: Props) {
  const { questions, answers } = route.params;
  const deckId = questions[0]?.deckId;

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
        <View style={styles.scoreBlock}>
          <Text style={styles.scoreText}>
            {score} / {total} correct ({percent}%)
          </Text>
        </View>

        <View style={styles.breakdownRow}>
          {DIFFICULTIES.map((difficulty) => (
            <Card key={difficulty} style={styles.breakdownCard}>
              <Text style={styles.breakdownDifficulty}>{difficulty}</Text>
              <Text style={styles.breakdownScore}>
                {breakdown[difficulty].correct}/{breakdown[difficulty].total}
              </Text>
            </Card>
          ))}
        </View>

        <Text style={styles.reviewHeading}>Review</Text>
        {questions.map((question, index) => {
          const answer = results[index];
          const isCorrect = answer.isCorrect;
          return (
            <Card key={question.id} style={styles.reviewCard}>
              <Text style={styles.reviewQuestion}>
                {index + 1}. {question.questionText}
              </Text>
              <View style={[styles.answerRow, isCorrect ? styles.answerCorrect : styles.answerWrong]}>
                <Text style={styles.answerText}>{answer?.selectedOption ?? '(no answer)'}</Text>
              </View>
              {!isCorrect && (
                <View style={styles.correctAnswerRow}>
                  <Text style={styles.correctAnswerLabel}>Correct answer:</Text>
                  <Text style={styles.correctAnswerText}>{question.correctAnswer}</Text>
                </View>
              )}
            </Card>
          );
        })}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Retake Quiz" variant="secondary" onPress={handleRetake} style={styles.footerButton} />
        <Button title="Back to Library" onPress={() => navigation.popToTop()} style={styles.footerButton} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  scoreBlock: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  scoreText: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '700',
  },
  breakdownRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  breakdownCard: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownDifficulty: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  breakdownScore: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    marginTop: spacing.xs,
  },
  reviewHeading: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  reviewCard: {
    gap: spacing.sm,
  },
  reviewQuestion: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  answerRow: {
    borderRadius: 8,
    padding: spacing.sm,
  },
  answerCorrect: {
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
  },
  answerWrong: {
    backgroundColor: 'rgba(255, 92, 92, 0.15)',
  },
  answerText: {
    color: colors.text,
    fontSize: 14,
  },
  correctAnswerRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  correctAnswerLabel: {
    color: colors.textMuted,
    fontSize: 13,
  },
  correctAnswerText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: '600',
  },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  footerButton: {
    width: '100%',
  },
});

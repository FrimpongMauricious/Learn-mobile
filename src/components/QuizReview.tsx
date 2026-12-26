import { Ionicons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Difficulty, Question, ScoredQuizAnswer } from '../types';
import { answersFromResults, summarizeQuiz } from '../utils/quizScoring';
import { Card } from './Card';
import { ScoreRing } from './ScoreRing';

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

interface QuizReviewProps {
  questions: Question[];
  answers: ScoredQuizAnswer[];
  deckTitle: string;
}

/** Score ring summary, difficulty stat cards and the per-question review list (used by Results and Battle review). */
export function QuizReview({ questions, answers, deckTitle }: QuizReviewProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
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

  return (
    <>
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
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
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
  });

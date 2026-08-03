import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createQuizAttempt } from '../api/backendApi';
import { Button, ErrorBanner } from '../components';
import { useAuth } from '../context/AuthContext';
import { LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Question, QuizAnswer, ScoredQuizAnswer } from '../types';

type Props = NativeStackScreenProps<LibraryStackParamList, 'Quiz'>;

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function QuizScreen({ route, navigation }: Props) {
  const { deckId, questions } = route.params;
  const { userId } = useAuth();

  const [orderedQuestions, setOrderedQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answers, setAnswers] = useState<QuizAnswer[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setOrderedQuestions(shuffle(questions));
    setCurrentIndex(0);
    setSelectedOption(null);
    setAnswers([]);
  }, [questions]);

  if (orderedQuestions.length === 0) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  const currentQuestion = orderedQuestions[currentIndex];
  const isLastQuestion = currentIndex === orderedQuestions.length - 1;

  const finishQuiz = async (finalAnswers: QuizAnswer[]) => {
    const scoredAnswers: ScoredQuizAnswer[] = finalAnswers.map((answer) => {
      const question = orderedQuestions.find((q) => q.id === answer.questionId);
      return {
        ...answer,
        isCorrect: question?.correctAnswer === answer.selectedOption,
      };
    });
    const score = scoredAnswers.filter((a) => a.isCorrect).length;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      if (userId !== null) {
        await createQuizAttempt({
          userId,
          deckId,
          score,
          answersJson: JSON.stringify(scoredAnswers),
        });
      }
      navigation.replace('QuizResult', {
        questions: orderedQuestions,
        answers: scoredAnswers,
        score,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Couldn't save your quiz attempt. Try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = () => {
    if (selectedOption === null) {
      return;
    }
    const nextAnswers = [...answers, { questionId: currentQuestion.id, selectedOption }];
    setAnswers(nextAnswers);

    if (isLastQuestion) {
      finishQuiz(nextAnswers);
      return;
    }

    setCurrentIndex((i) => i + 1);
    setSelectedOption(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.progress}>
          Question {currentIndex + 1} of {orderedQuestions.length}
        </Text>
      </View>

      <View style={styles.body}>
        <Text style={styles.questionText}>{currentQuestion.questionText}</Text>

        {currentQuestion.options.map((option) => {
          const isSelected = option === selectedOption;
          return (
            <Pressable
              key={option}
              onPress={() => setSelectedOption(option)}
              style={[styles.option, isSelected && styles.optionSelected]}
            >
              <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{option}</Text>
            </Pressable>
          );
        })}

        {!!submitError && <ErrorBanner message={submitError} onRetry={() => finishQuiz(answers)} />}
      </View>

      <View style={styles.footer}>
        <Button
          title={isLastQuestion ? 'Finish' : 'Next'}
          onPress={handleNext}
          disabled={selectedOption === null}
          loading={isSubmitting}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  progress: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  body: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  questionText: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: spacing.md,
  },
  option: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: spacing.md,
  },
  optionSelected: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  optionText: {
    color: colors.text,
    fontSize: 15,
  },
  optionTextSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  footer: {
    padding: spacing.lg,
  },
});

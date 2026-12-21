import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createQuizAttempt } from '../api/backendApi';
import { Button, ErrorBanner } from '../components';
import { useAuth } from '../context/AuthContext';
import { LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { AnswersByQuestionId, Question } from '../types';
import { summarizeQuiz } from '../utils/quizScoring';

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
  // One entry per question id: selecting again overwrites, it never adds a second answer.
  const [answers, setAnswers] = useState<AnswersByQuestionId>({});
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Refs block a second tap synchronously, before React has re-rendered the disabled button.
  const transitionLockRef = useRef(false);
  const submitLockRef = useRef(false);

  // Every attempt (including a Retake, which mounts a new Quiz screen) starts empty and reshuffled.
  useEffect(() => {
    setOrderedQuestions(shuffle(questions));
    setCurrentIndex(0);
    setAnswers({});
    setIsTransitioning(false);
    setIsSubmitting(false);
    setSubmitError(null);
    transitionLockRef.current = false;
    submitLockRef.current = false;
  }, [questions]);

  // The move to the next question has rendered: allow Next again.
  useEffect(() => {
    transitionLockRef.current = false;
    setIsTransitioning(false);
  }, [currentIndex]);

  if (orderedQuestions.length === 0) {
    return <SafeAreaView style={styles.container} edges={['top', 'bottom']} />;
  }

  const currentQuestion = orderedQuestions[currentIndex];
  const isLastQuestion = currentIndex === orderedQuestions.length - 1;
  const selectedOption = answers[currentQuestion.id] ?? null;

  const handleSelectOption = (option: string) => {
    if (submitLockRef.current) {
      return;
    }
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: option }));
  };

  const finishQuiz = async () => {
    if (submitLockRef.current) {
      return;
    }
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    const { results, score } = summarizeQuiz(orderedQuestions, answers);
    try {
      if (userId !== null) {
        await createQuizAttempt({
          userId,
          deckId,
          score,
          answersJson: JSON.stringify(results),
        });
      }
      // Lock stays held: this screen is being replaced, so Finish can't fire again.
      navigation.replace('QuizResult', {
        questions: orderedQuestions,
        answers: results,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Couldn't save your quiz attempt. Try again."
      );
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleNext = () => {
    if (selectedOption === null) {
      return;
    }
    if (isLastQuestion) {
      finishQuiz();
      return;
    }
    if (transitionLockRef.current) {
      return;
    }
    transitionLockRef.current = true;
    setIsTransitioning(true);
    setCurrentIndex((i) => Math.min(i + 1, orderedQuestions.length - 1));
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
              onPress={() => handleSelectOption(option)}
              style={[styles.option, isSelected && styles.optionSelected]}
            >
              <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>{option}</Text>
            </Pressable>
          );
        })}

        {!!submitError && <ErrorBanner message={submitError} onRetry={finishQuiz} />}
      </View>

      <View style={styles.footer}>
        <Button
          title={isLastQuestion ? 'Finish' : 'Next'}
          onPress={handleNext}
          disabled={selectedOption === null || isTransitioning}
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

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createQuizAttempt } from '../api/backendApi';
import { Button, DifficultyBadge, ErrorBanner, IconButton, ProgressBar } from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { useTheme } from '../context/ThemeContext';
import { useFeedback } from '../feedback';
import { prepareInterstitialForQuiz } from '../services/ads';
import { LibraryStackParamList } from '../navigation/types';
import { Palette } from '../theme/colors';
import { radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { AnswersByQuestionId, Question } from '../types';
import { arrangeOptions } from '../utils/optionOrder';
import { summarizeQuiz } from '../utils/quizScoring';

type Props = NativeStackScreenProps<LibraryStackParamList, 'Quiz'>;

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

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
  const { decks, recordAttempt } = useDecks();
  const { colors } = useTheme();
  const { playCorrect, playWrong } = useFeedback();
  const styles = useThemedStyles(makeStyles);
  const deckTitle = decks?.find((d) => d.id === deckId)?.title ?? 'Quiz';

  const [orderedQuestions, setOrderedQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  // One entry per question id. An answer is locked once given, so it is never replaced or duplicated.
  const [answers, setAnswers] = useState<AnswersByQuestionId>({});
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Refs block a second tap synchronously, before React has re-rendered the disabled button.
  const transitionLockRef = useRef(false);
  const submitLockRef = useRef(false);
  const answeredRef = useRef(new Set<string>());

  // If finishing this quiz will make an interstitial due, start loading it now (free users only).
  useEffect(() => {
    prepareInterstitialForQuiz();
  }, []);

  // Every attempt (including a Retake, which mounts a new Quiz screen) starts empty and reshuffled:
  // question order and each question's options, once. Kept in state, so the order holds while the
  // attempt runs (also after backgrounding) and is what the results and review receive.
  useEffect(() => {
    setOrderedQuestions(shuffle(questions).map((q) => ({ ...q, options: arrangeOptions(q.options) })));
    setCurrentIndex(0);
    setAnswers({});
    setIsTransitioning(false);
    setIsSubmitting(false);
    setSubmitError(null);
    transitionLockRef.current = false;
    submitLockRef.current = false;
    answeredRef.current = new Set();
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
  const isAnswered = selectedOption !== null;
  const isAnsweredCorrectly = selectedOption === currentQuestion.correctAnswer;
  // Same rule as summarizeQuiz: an answer counts when it equals the question's correct answer.
  const correctCount = orderedQuestions.filter(
    (q) => answers[q.id] != null && answers[q.id] === q.correctAnswer
  ).length;

  const handleSelectOption = (option: string) => {
    // Locked once answered: the ref also blocks a second tap that lands before the re-render.
    const questionId = currentQuestion.id;
    if (submitLockRef.current || answeredRef.current.has(questionId)) {
      return;
    }
    answeredRef.current.add(questionId);
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    if (option === currentQuestion.correctAnswer) {
      playCorrect();
    } else {
      playWrong();
    }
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
        const attempt = await createQuizAttempt({
          deckId,
          score,
          answersJson: JSON.stringify(results),
        });
        // Updates the Library's best score right away (and refreshes in the background).
        recordAttempt(attempt);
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
        <View style={styles.topRow}>
          <IconButton
            icon="close"
            variant="outlined"
            onPress={() => navigation.goBack()}
            accessibilityLabel="Close quiz"
            size={22}
          />
          <Text style={styles.deckTitle} numberOfLines={1}>
            {deckTitle}
          </Text>
          <View style={styles.counterGroup}>
            <Text style={styles.score} accessibilityLabel={`${correctCount} correct so far`}>
              {correctCount} correct
            </Text>
            <Text style={styles.counter}>
              {currentIndex + 1} / {orderedQuestions.length}
            </Text>
          </View>
        </View>
        <ProgressBar progress={(currentIndex + 1) / orderedQuestions.length} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <DifficultyBadge difficulty={currentQuestion.difficulty} />
        <Text style={styles.questionText}>{currentQuestion.questionText}</Text>

        <View style={styles.options} accessibilityRole="radiogroup">
          {currentQuestion.options.map((option, index) => {
            const isSelected = option === selectedOption;
            const isCorrectOption = option === currentQuestion.correctAnswer;
            // After answering: the right option is marked, a wrong pick is marked, the rest fade.
            const state: 'idle' | 'correct' | 'wrong' | 'faded' = !isAnswered
              ? 'idle'
              : isCorrectOption
                ? 'correct'
                : isSelected
                  ? 'wrong'
                  : 'faded';
            return (
              <Pressable
                // Position + text: older decks may repeat an option, so text alone isn't a unique key.
                key={`${index}-${option}`}
                onPress={() => handleSelectOption(option)}
                disabled={isAnswered}
                style={({ pressed }) => [
                  styles.option,
                  state === 'correct' && styles.optionCorrect,
                  state === 'wrong' && styles.optionWrong,
                  state === 'faded' && styles.optionFaded,
                  pressed && state === 'idle' && styles.optionPressed,
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected, disabled: isAnswered }}
                accessibilityHint={
                  state === 'correct' ? 'Correct answer' : state === 'wrong' ? 'Wrong answer' : undefined
                }
              >
                <View
                  style={[
                    styles.letter,
                    state === 'correct' && styles.letterCorrect,
                    state === 'wrong' && styles.letterWrong,
                  ]}
                >
                  <Text
                    style={[
                      styles.letterText,
                      (state === 'correct' || state === 'wrong') && styles.letterTextMarked,
                    ]}
                  >
                    {OPTION_LETTERS[index] ?? String(index + 1)}
                  </Text>
                </View>
                <Text style={styles.optionText}>{option}</Text>
                {state === 'correct' && <Ionicons name="checkmark-circle" size={24} color={colors.easy} />}
                {state === 'wrong' && <Ionicons name="close-circle" size={24} color={colors.hard} />}
              </Pressable>
            );
          })}
        </View>

        {isAnswered && (
          <Text
            style={[styles.verdict, isAnsweredCorrectly ? styles.verdictCorrect : styles.verdictWrong]}
            accessibilityLiveRegion="polite"
          >
            {isAnsweredCorrectly ? 'Correct!' : `Correct answer: ${currentQuestion.correctAnswer}`}
          </Text>
        )}

        {!!submitError && <ErrorBanner message={submitError} onRetry={finishQuiz} />}
      </ScrollView>

      {isAnswered && (
        <View style={styles.footer}>
          <Button
            title={isLastQuestion ? 'See results' : 'Next question'}
            trailingIcon={isLastQuestion ? undefined : 'arrow-forward'}
            onPress={handleNext}
            disabled={isTransitioning}
            loading={isSubmitting}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.sm,
      gap: spacing.md,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    deckTitle: {
      ...typography.cardTitle,
      flex: 1,
      color: colors.text,
    },
    counterGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    score: {
      ...typography.caption,
      color: colors.easy,
      backgroundColor: colors.successBg,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      overflow: 'hidden',
    },
    counter: {
      ...typography.cardTitle,
      color: colors.textMuted,
    },
    body: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.xxl,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    questionText: {
      ...typography.question,
      color: colors.text,
      marginBottom: spacing.sm,
    },
    options: {
      gap: spacing.md,
    },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 64,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: radius.option,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    optionCorrect: {
      backgroundColor: colors.successBg,
      borderColor: colors.easy,
    },
    optionWrong: {
      backgroundColor: colors.errorBg,
      borderColor: colors.hard,
    },
    optionFaded: {
      opacity: 0.5,
    },
    optionPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    letter: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    letterCorrect: {
      backgroundColor: colors.easy,
    },
    letterWrong: {
      backgroundColor: colors.hard,
    },
    letterText: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.textSoft,
    },
    letterTextMarked: {
      color: colors.surface,
    },
    optionText: {
      ...typography.body,
      fontSize: 16,
      lineHeight: 22,
      flex: 1,
      color: colors.text,
    },
    verdict: {
      ...typography.cardTitle,
    },
    verdictCorrect: {
      color: colors.easy,
    },
    verdictWrong: {
      color: colors.hard,
    },
    footer: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.md,
      paddingBottom: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
  });

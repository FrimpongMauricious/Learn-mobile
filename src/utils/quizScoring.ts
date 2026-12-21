import { AnswersByQuestionId, Difficulty, Question, ScoredQuizAnswer } from '../types';

export interface DifficultyStats {
  correct: number;
  total: number;
}

export interface QuizSummary {
  /** One entry per question, in question order. */
  results: ScoredQuizAnswer[];
  /** Always between 0 and total. */
  score: number;
  /** Always questions.length. */
  total: number;
  /** Always between 0 and 100. */
  percent: number;
  breakdown: Record<Difficulty, DifficultyStats>;
}

/**
 * Scores a quiz from the questions, never from the answers: each question is
 * counted exactly once, so the score, percentage and difficulty breakdown
 * always agree and the score can't exceed the number of questions.
 */
export function summarizeQuiz(questions: Question[], answers: AnswersByQuestionId): QuizSummary {
  const breakdown: Record<Difficulty, DifficultyStats> = {
    EASY: { correct: 0, total: 0 },
    MEDIUM: { correct: 0, total: 0 },
    HARD: { correct: 0, total: 0 },
  };

  const results: ScoredQuizAnswer[] = questions.map((question) => {
    const selectedOption = answers[question.id] ?? null;
    const isCorrect = selectedOption !== null && selectedOption === question.correctAnswer;
    breakdown[question.difficulty].total += 1;
    if (isCorrect) {
      breakdown[question.difficulty].correct += 1;
    }
    return { questionId: question.id, selectedOption, isCorrect };
  });

  const total = questions.length;
  const rawScore = results.filter((result) => result.isCorrect).length;
  const score = Math.min(Math.max(rawScore, 0), total);
  const rawPercent = total === 0 ? 0 : Math.round((score / total) * 100);
  const percent = Math.min(Math.max(rawPercent, 0), 100);

  if (__DEV__ && (rawScore !== score || rawPercent !== percent)) {
    console.warn(
      `[quiz] score out of range: ${rawScore}/${total} (${rawPercent}%), clamped to ${score}/${total} (${percent}%)`
    );
  }

  return { results, score, total, percent, breakdown };
}

/** Rebuilds the per-question answer map from scored answers (later entries for the same question win). */
export function answersFromResults(results: ScoredQuizAnswer[]): AnswersByQuestionId {
  const answers: AnswersByQuestionId = {};
  results.forEach((result) => {
    if (result.selectedOption !== null) {
      answers[result.questionId] = result.selectedOption;
    }
  });
  return answers;
}

import { Difficulty, GeneratedQuestion, QuestionCreatePayload } from '../types';

/** The backend's rule (VALIDATION_FAILED otherwise): 2–6 options. */
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

/** Converts a parser question (snake_case, lowercase difficulty) to the backend's create payload, trimmed. */
export function toQuestionCreatePayload(question: GeneratedQuestion): QuestionCreatePayload {
  return {
    questionText: (question.question_text ?? '').trim(),
    options: (question.options ?? []).map((option) => (option ?? '').trim()),
    correctAnswer: (question.correct_answer ?? '').trim(),
    topicTag: (question.topic_tag ?? '').trim(),
    difficulty: (question.difficulty ?? 'medium').toUpperCase() as Difficulty,
  };
}

/**
 * Why the backend would reject this (already trimmed) question, or null if it's fine: the same
 * rules as its bulk/replace validation.
 */
export function questionProblem(question: QuestionCreatePayload): string | null {
  if (!question.questionText) {
    return 'empty question text';
  }
  if (question.options.length < MIN_OPTIONS || question.options.length > MAX_OPTIONS) {
    return `needs ${MIN_OPTIONS}–${MAX_OPTIONS} options`;
  }
  if (question.options.some((option) => !option)) {
    return 'empty option';
  }
  if (new Set(question.options).size !== question.options.length) {
    return 'repeated options';
  }
  if (!question.options.includes(question.correctAnswer)) {
    return 'correctAnswer must be exactly one of the options';
  }
  return null;
}

/**
 * The parser's questions as create payloads, keeping only those the backend accepts (trimmed;
 * the answer exactly equals one option; no repeated options; 2–6 options).
 */
export function usableQuestionPayloads(questions: GeneratedQuestion[]): QuestionCreatePayload[] {
  const usable: QuestionCreatePayload[] = [];
  const problems: string[] = [];
  questions.forEach((generated, index) => {
    const payload = toQuestionCreatePayload(generated);
    const problem = questionProblem(payload);
    if (problem) {
      problems.push(`questions[${index}]: ${problem}`);
    } else {
      usable.push(payload);
    }
  });
  if (__DEV__ && problems.length > 0) {
    console.log(`[questions] dropped ${problems.length} of ${questions.length} unusable question(s)`, problems);
  }
  return usable;
}

/** The success-screen notice when the file couldn't supply as many questions as were asked for. */
export function contentLimitedNotice(
  generated: { content_limited?: boolean; requested_count?: number; total_questions_generated: number },
  sentTargetCount: number
): string | null {
  if (generated.content_limited !== true) {
    return null;
  }
  return (
    `You asked for ${generated.requested_count ?? sentTargetCount} questions, but this ` +
    `file only had enough content for ${generated.total_questions_generated}.`
  );
}

import { Difficulty, GeneratedQuestion, QuestionCreatePayload } from '../types';

/** Converts a parser question (snake_case, lowercase difficulty) to the backend's create payload. */
export function toQuestionCreatePayload(question: GeneratedQuestion): QuestionCreatePayload {
  return {
    questionText: question.question_text,
    options: question.options,
    correctAnswer: question.correct_answer,
    topicTag: question.topic_tag,
    difficulty: question.difficulty.toUpperCase() as Difficulty,
  };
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

export interface QuizAnswer {
  /** UUID — a string, never coerce with Number(). */
  questionId: string;
  /** null only if the question was somehow left unanswered. */
  selectedOption: string | null;
}

/** The user's chosen option per question, keyed by question id. One entry per question, at most. */
export type AnswersByQuestionId = Record<string, string>;

export interface ScoredQuizAnswer extends QuizAnswer {
  isCorrect: boolean;
}

export interface QuizAttemptPayload {
  /** UUID of the user — a string, never coerce with Number(). */
  userId: string;
  /** UUID — a string, never coerce with Number(). */
  deckId: string;
  score: number;
  /** JSON.stringify of ScoredQuizAnswer[] */
  answersJson: string;
}

export interface QuizAttempt {
  /** UUID — a string, never coerce with Number(). */
  id: string;
  userId: string;
  /** UUID — a string, never coerce with Number(). */
  deckId: string;
  score: number;
  answersJson: string;
  createdAt?: string;
  /** ISO timestamp from the backend. */
  completedAt?: string;
}

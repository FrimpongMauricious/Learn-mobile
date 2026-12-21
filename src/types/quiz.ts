export interface QuizAnswer {
  questionId: number;
  /** null only if the question was somehow left unanswered. */
  selectedOption: string | null;
}

/** The user's chosen option per question, keyed by question id. One entry per question, at most. */
export type AnswersByQuestionId = Record<number, string>;

export interface ScoredQuizAnswer extends QuizAnswer {
  isCorrect: boolean;
}

export interface QuizAttemptPayload {
  /** UUID of the user — a string, never coerce with Number(). */
  userId: string;
  deckId: number;
  score: number;
  /** JSON.stringify of ScoredQuizAnswer[] */
  answersJson: string;
}

export interface QuizAttempt {
  id: number;
  userId: string;
  deckId: number;
  score: number;
  answersJson: string;
  createdAt?: string;
}

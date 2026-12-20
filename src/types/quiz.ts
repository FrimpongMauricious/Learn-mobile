export interface QuizAnswer {
  questionId: number;
  selectedOption: string;
}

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

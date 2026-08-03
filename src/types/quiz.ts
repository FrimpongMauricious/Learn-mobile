export interface QuizAnswer {
  questionId: number;
  selectedOption: string;
}

export interface ScoredQuizAnswer extends QuizAnswer {
  isCorrect: boolean;
}

export interface QuizAttemptPayload {
  userId: number;
  deckId: number;
  score: number;
  /** JSON.stringify of ScoredQuizAnswer[] */
  answersJson: string;
}

export interface QuizAttempt {
  id: number;
  userId: number;
  deckId: number;
  score: number;
  answersJson: string;
  createdAt?: string;
}

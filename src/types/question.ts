/** Difficulty as returned by the Python question-generation service (lowercase). */
export type PythonDifficulty = 'easy' | 'medium' | 'hard';

/** Difficulty as stored/returned by the Spring Boot backend (uppercase). */
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

/** A single generated question, in the FastAPI microservice's snake_case shape. */
export interface GeneratedQuestion {
  question_text: string;
  options: string[];
  correct_answer: string;
  topic_tag: string;
  difficulty: PythonDifficulty;
}

/** Response body of POST /generate-questions. */
export interface GenerateQuestionsResponse {
  total_questions_generated: number;
  /** The target_count the parser received. Optional: older parser versions don't send it. */
  requested_count?: number;
  /** True when the file didn't have enough content to reach requested_count. Optional, as above. */
  content_limited?: boolean;
  questions: GeneratedQuestion[];
}

/** A question as stored/returned by the Spring Boot backend, camelCase. */
export interface Question {
  /** UUID — a string, never coerce with Number(). */
  id: string;
  /** UUID — a string, never coerce with Number(). */
  deckId: string;
  questionText: string;
  options: string[];
  correctAnswer: string;
  topicTag: string;
  difficulty: Difficulty;
}

/** A single item sent to POST /api/decks/{deckId}/questions/bulk. */
export interface QuestionCreatePayload {
  questionText: string;
  options: string[];
  correctAnswer: string;
  topicTag: string;
  difficulty: Difficulty;
}

export interface QuestionBulkCreatePayload {
  questions: QuestionCreatePayload[];
}

/** PUT /api/decks/{id}/questions (regenerate): the new set and the ticket it uses up. */
export interface QuestionReplacePayload extends QuestionBulkCreatePayload {
  ticketId?: string;
}

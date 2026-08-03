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
  questions: GeneratedQuestion[];
}

/** A question as stored/returned by the Spring Boot backend, camelCase. */
export interface Question {
  id: number;
  deckId: number;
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

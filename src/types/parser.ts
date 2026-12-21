/**
 * Response body of POST /parse. The parser's exact field set can vary by file
 * type, so this is a permissive record rather than a strict shape — the app
 * only ever forwards it verbatim into POST /generate-questions.
 */
export type ParsedSlideFile = Record<string, unknown>;

/** Request body of POST /generate-questions: the /parse result plus how many questions to aim for. */
export type GenerateQuestionsRequest = ParsedSlideFile & {
  target_count: number;
  /** Question texts the parser should not repeat (used when regenerating a deck). */
  avoid_questions?: string[];
};

/**
 * JSON error body the parser returns on failure, e.g. HTTP 503
 * {"detail": "AI question generation is temporarily unavailable.", "code": "AI_UNAVAILABLE"}.
 * Both fields are optional because other errors (e.g. FastAPI 422) use other shapes.
 */
export interface ParserErrorBody {
  detail?: unknown;
  code?: string;
}

export interface PickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string | null;
}

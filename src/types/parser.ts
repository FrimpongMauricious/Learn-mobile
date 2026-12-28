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

/** 202 body of POST /parse/jobs and POST /generate-questions/jobs. */
export interface ParserJobCreated {
  job_id: string;
}

export type ParserJobStatus = 'running' | 'done' | 'failed' | 'cancelled';

/** Parse stages: reading, reading_images, finishing. Generate stages: writing, checking_quality, topping_up, finishing. */
export type ParserJobStage = string;

/** detail of a parse job. images_total is set once reading_images starts. */
export interface ParseJobDetail {
  unit?: 'page' | 'slide' | 'paragraph' | 'image';
  pages_done?: number;
  pages_total?: number;
  images_done?: number;
  images_total?: number | null;
}

/** detail of a generate job. questions_kept can drop during checking_quality. */
export interface GenerateJobDetail {
  sections_done?: number;
  sections_total?: number;
  questions_kept?: number;
  target?: number;
}

/** Body of GET /jobs/{job_id}. result is the sync endpoint's body and is only set when done. */
export interface ParserJob<Result> {
  status: ParserJobStatus;
  stage: ParserJobStage;
  progress: { current: number; total: number } | null;
  detail: Record<string, unknown> | null;
  questions_so_far: number | null;
  /** ISO timestamp or epoch number, depending on the parser version. */
  started_at: string | number | null;
  updated_at: string | number | null;
  result?: Result;
  error?: { code?: string; message?: string } | null;
}

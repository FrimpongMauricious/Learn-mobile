import axios, { AxiosError } from 'axios';
import {
  GenerateQuestionsRequest,
  GenerateQuestionsResponse,
  ParsedSlideFile,
  ParserErrorBody,
  PickedFile,
} from '../types';
import { getBaseUrl } from './config';
import { attachInterceptors } from './interceptors';

const AI_UNAVAILABLE_STATUS = 503;
const RATE_LIMITED_STATUS = 429;

export const PARSER_RATE_LIMIT_MESSAGE = "You've generated a lot of questions this hour. Try again later.";

/** True when the parser refused the request because of its hourly limit (HTTP 429). */
export function isParserRateLimited(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === RATE_LIMITED_STATUS;
}
const AI_UNAVAILABLE_CODE = 'AI_UNAVAILABLE';

function isAiUnavailableResponse(error: AxiosError): boolean {
  const response = error.response;
  if (!response) {
    return false;
  }
  const body = response.data as ParserErrorBody | null | undefined;
  return response.status === AI_UNAVAILABLE_STATUS || body?.code === AI_UNAVAILABLE_CODE;
}

/**
 * If the parser answered with a 4xx, returns its "detail" string (null when the
 * body has no string detail, e.g. a FastAPI 422 validation list). Returns null
 * for anything that isn't a 4xx parser response (5xx, network errors, etc.).
 */
export function getParserClientError(error: unknown): { detail: string | null } | null {
  if (!axios.isAxiosError(error) || !error.response) {
    return null;
  }
  const { status } = error.response;
  if (status < 400 || status >= 500) {
    return null;
  }
  const body = error.response.data as ParserErrorBody | null | undefined;
  const detail = typeof body?.detail === 'string' && body.detail.trim() ? body.detail.trim() : null;
  return { detail };
}

/**
 * True when the parser rejected the request because the AI provider is
 * unavailable (HTTP 503, or a body with code "AI_UNAVAILABLE").
 */
export function isAiUnavailableError(error: unknown): boolean {
  return axios.isAxiosError(error) && isAiUnavailableResponse(error);
}

const PARSER_URL = getBaseUrl('parser');

const HEALTH_TIMEOUT_MS = 5_000;
const PARSE_TIMEOUT_MS = 120_000;
const GENERATE_QUESTIONS_TIMEOUT_MS = 180_000;

const parserClient = attachInterceptors(
  axios.create({ baseURL: PARSER_URL, timeout: PARSE_TIMEOUT_MS }),
  'parser',
  { passThroughServerError: isAiUnavailableResponse, auth: {} }
);

export const PARSER_UNREACHABLE_MESSAGE = "Can't reach the question service right now. Please try again in a moment.";

/** The parser didn't answer GET /health in time (or answered with an error). */
export class ParserUnreachableError extends Error {
  constructor() {
    super(PARSER_UNREACHABLE_MESSAGE);
    this.name = 'ParserUnreachableError';
  }
}

export function isParserUnreachableError(error: unknown): error is ParserUnreachableError {
  return error instanceof ParserUnreachableError;
}

/**
 * A quick GET /health (5 s) before the long parse/generate calls, so an unreachable parser fails
 * fast instead of after their 2–3 minute timeouts. Throws ParserUnreachableError on any failure.
 * A bare request: no auth header or session refresh is needed for a health check.
 */
export async function checkParserHealth(): Promise<void> {
  try {
    await axios.get(`${PARSER_URL}/health`, { timeout: HEALTH_TIMEOUT_MS });
  } catch (err) {
    if (__DEV__) {
      console.log('[parser] health check failed', err instanceof Error ? err.message : '');
    }
    throw new ParserUnreachableError();
  }
}

export async function parseFile(file: PickedFile): Promise<ParsedSlideFile> {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? 'application/octet-stream',
  } as any);

  const { data } = await parserClient.post<ParsedSlideFile>('/parse', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: PARSE_TIMEOUT_MS,
  });
  return data;
}

export async function generateQuestions(
  parsed: ParsedSlideFile,
  targetCount: number,
  avoidQuestions?: string[]
): Promise<GenerateQuestionsResponse> {
  const body: GenerateQuestionsRequest = { ...parsed, target_count: targetCount };
  if (avoidQuestions && avoidQuestions.length > 0) {
    body.avoid_questions = avoidQuestions;
  }
  const { data } = await parserClient.post<GenerateQuestionsResponse>(
    '/generate-questions',
    body,
    { timeout: GENERATE_QUESTIONS_TIMEOUT_MS }
  );
  return data;
}

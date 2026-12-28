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

/** How long the health check waits for a sleeping parser (free tier) to wake up. */
const HEALTH_WAKE_LIMIT_MS = 75_000;
/** After this long, tell the user the service is waking up. */
const HEALTH_SLOW_NOTICE_MS = 3_000;
/** Pause between health attempts when the parser answers with an error while it boots. */
const HEALTH_RETRY_PAUSE_MS = 2_000;

export const PARSER_WAKING_MESSAGE = 'Waking up the question service… the first upload can take up to a minute.';

/** One GET /health. A bare request: no auth header or session refresh for a health check. */
function pingHealth(timeoutMs: number) {
  return axios.get(`${PARSER_URL}/health`, { timeout: timeoutMs });
}

/**
 * Checks the parser is up before the long parse/generate calls. The deployed parser sleeps when
 * idle and can take up to about a minute to wake, so this keeps trying for up to 75 s; onSlow runs
 * once if it takes longer than 3 s (to show the "waking up" notice). Throws ParserUnreachableError
 * if the parser still isn't answering after 75 s.
 */
export async function checkParserHealth(options: { onSlow?: () => void } = {}): Promise<void> {
  const deadline = Date.now() + HEALTH_WAKE_LIMIT_MS;
  const slowTimer = options.onSlow ? setTimeout(options.onSlow, HEALTH_SLOW_NOTICE_MS) : null;
  try {
    for (;;) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new ParserUnreachableError();
      }
      try {
        await pingHealth(remaining);
        return;
      } catch (err) {
        if (__DEV__) {
          console.log('[parser] health check failed', err instanceof Error ? err.message : '');
        }
        // While it boots the host may answer 502/503 at once: wait a moment and try again.
        const pause = Math.min(HEALTH_RETRY_PAUSE_MS, deadline - Date.now());
        if (pause <= 0) {
          throw new ParserUnreachableError();
        }
        await new Promise((resolve) => setTimeout(resolve, pause));
      }
    }
  } finally {
    if (slowTimer) {
      clearTimeout(slowTimer);
    }
  }
}

/** Starts waking the parser in the background (e.g. when Upload opens). Never throws. */
export function wakeParser(): void {
  pingHealth(HEALTH_WAKE_LIMIT_MS).catch(() => undefined);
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

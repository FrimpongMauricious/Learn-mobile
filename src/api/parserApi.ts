import axios, { AxiosError } from 'axios';
import {
  GenerateQuestionsRequest,
  ParsedSlideFile,
  ParserErrorBody,
  ParserJob,
  ParserJobCreated,
  PickedFile,
} from '../types';
import { getBaseUrl } from './config';
import { attachInterceptors } from './interceptors';

const AI_UNAVAILABLE_STATUS = 503;
const RATE_LIMITED_STATUS = 429;

export const PARSER_RATE_LIMIT_MESSAGE = "You've generated a lot of questions this hour. Try again later.";
export const TOO_MANY_JOBS_MESSAGE = 'You already have uploads in progress. Wait for one to finish.';
export const AI_UNAVAILABLE_MESSAGE = 'AI question generation is temporarily unavailable. Please try again later.';

export const FILE_TOO_LARGE_MESSAGE = 'This file is over 20 MB. Try a smaller file or split it.';
/** Used only if a FILE_TOO_COMPLEX error comes without a message. */
export const FILE_TOO_COMPLEX_FALLBACK_MESSAGE = "This file is too complex to read. Try a smaller file or split it.";

const TOO_MANY_JOBS_CODE = 'TOO_MANY_JOBS';
const FILE_TOO_LARGE_STATUS = 413;

/** The error code in a parser error body: top-level "code", or "detail.code" (FastAPI HTTPException with a dict). */
function parserErrorCode(body: ParserErrorBody | null | undefined): string | null {
  if (typeof body?.code === 'string') {
    return body.code;
  }
  const detail = body?.detail as { code?: unknown } | null | undefined;
  return detail && typeof detail === 'object' && typeof detail.code === 'string' ? detail.code : null;
}

/** The human-readable message in a parser error body: "detail" (string), "detail.message", or "message". */
function parserErrorMessage(body: ParserErrorBody | null | undefined): string | null {
  const detail = body?.detail as { message?: unknown } | string | null | undefined;
  const candidates = [
    typeof detail === 'string' ? detail : null,
    detail && typeof detail === 'object' && typeof detail.message === 'string' ? detail.message : null,
    typeof (body as { message?: unknown } | null | undefined)?.message === 'string'
      ? (body as { message: string }).message
      : null,
  ];
  return candidates.map((text) => text?.trim()).find((text) => !!text) ?? null;
}

/**
 * The message to show when the parser refuses the file itself, so the user has to pick another one:
 * FILE_TOO_LARGE (HTTP 413) or FILE_TOO_COMPLEX. Null for any other error.
 */
export function fileRejectionMessage(code: string | null | undefined, message: string | null | undefined): string | null {
  if (code === 'FILE_TOO_LARGE') {
    return FILE_TOO_LARGE_MESSAGE;
  }
  if (code === 'FILE_TOO_COMPLEX') {
    return message?.trim() || FILE_TOO_COMPLEX_FALLBACK_MESSAGE;
  }
  return null;
}

/** fileRejectionMessage for a failed request (a 413 counts as FILE_TOO_LARGE even without a code). */
export function getFileRejection(error: unknown): string | null {
  if (!axios.isAxiosError(error) || !error.response) {
    return null;
  }
  const body = error.response.data as ParserErrorBody | null | undefined;
  const code = error.response.status === FILE_TOO_LARGE_STATUS ? 'FILE_TOO_LARGE' : parserErrorCode(body);
  return fileRejectionMessage(code, parserErrorMessage(body));
}

/**
 * The parser refused the generation ticket: 403 TICKET_REQUIRED / TICKET_INVALID, or 409 TICKET_USED
 * (a ticket allows one retry of a failed or cancelled step). A new ticket is needed.
 */
export function isParserTicketError(error: unknown): boolean {
  if (!axios.isAxiosError(error) || !error.response) {
    return false;
  }
  const code = parserErrorCode(error.response.data as ParserErrorBody | null | undefined);
  return code === 'TICKET_REQUIRED' || code === 'TICKET_INVALID' || code === 'TICKET_USED';
}

/** The header the parser checks on job creation. */
const TICKET_HEADER = 'X-Generation-Ticket';

/** HTTP 429 with code TOO_MANY_JOBS: this user already has 2 jobs running. */
export function isTooManyJobs(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === RATE_LIMITED_STATUS &&
    parserErrorCode(error.response.data as ParserErrorBody | null | undefined) === TOO_MANY_JOBS_CODE
  );
}

/** True when the parser refused the request because of its hourly limit (HTTP 429, not TOO_MANY_JOBS). */
export function isParserRateLimited(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === RATE_LIMITED_STATUS && !isTooManyJobs(error);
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

const parserClient = attachInterceptors(
  axios.create({ baseURL: PARSER_URL, timeout: 30_000 }),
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

/** One GET /health. A bare request: no auth header or session refresh for a health check. */
function pingHealth(timeoutMs: number) {
  return axios.get(`${PARSER_URL}/health`, { timeout: timeoutMs });
}

/**
 * Checks the parser is up before creating a parse or generate job. The deployed parser sleeps when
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

/** Uploading the file can take a while on a slow connection; the parsing itself runs in the job. */
const JOB_CREATE_TIMEOUT_MS = 120_000;
/** One GET /jobs/{id} poll. */
const JOB_POLL_TIMEOUT_MS = 10_000;
const JOB_CANCEL_TIMEOUT_MS = 10_000;

/** POST /parse/jobs: uploads the file and starts reading it. Returns the job id. */
export async function createParseJob(file: PickedFile, ticket: string, signal?: AbortSignal): Promise<string> {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? 'application/octet-stream',
  } as any);

  const { data } = await parserClient.post<ParserJobCreated>('/parse/jobs', formData, {
    headers: { 'Content-Type': 'multipart/form-data', [TICKET_HEADER]: ticket },
    timeout: JOB_CREATE_TIMEOUT_MS,
    signal,
  });
  return data.job_id;
}

/** POST /generate-questions/jobs: starts writing questions from a parse result. Returns the job id. */
export async function createGenerateJob(
  parsed: ParsedSlideFile,
  targetCount: number,
  avoidQuestions: string[] | undefined,
  ticket: string,
  signal?: AbortSignal
): Promise<string> {
  const body: GenerateQuestionsRequest = { ...parsed, target_count: targetCount };
  if (avoidQuestions && avoidQuestions.length > 0) {
    body.avoid_questions = avoidQuestions;
  }
  const { data } = await parserClient.post<ParserJobCreated>('/generate-questions/jobs', body, {
    headers: { [TICKET_HEADER]: ticket },
    timeout: JOB_CREATE_TIMEOUT_MS,
    signal,
  });
  return data.job_id;
}

/** GET /jobs/{id}. A 404 (unknown, expired or lost on a restart) rejects with the AxiosError; see isJobNotFound. */
export async function getJob<Result>(jobId: string, signal?: AbortSignal): Promise<ParserJob<Result>> {
  const { data } = await parserClient.get<ParserJob<Result>>(`/jobs/${encodeURIComponent(jobId)}`, {
    timeout: JOB_POLL_TIMEOUT_MS,
    signal,
  });
  return data;
}

/** DELETE /jobs/{id}. Best effort: never throws. */
export async function cancelJob(jobId: string): Promise<void> {
  try {
    await parserClient.delete(`/jobs/${encodeURIComponent(jobId)}`, { timeout: JOB_CANCEL_TIMEOUT_MS });
  } catch {
    // The job may already be finished, expired or unreachable: nothing to do.
  }
}

/** GET /jobs/{id} answered 404: the job is unknown, expired, or was lost when the parser restarted. */
export function isJobNotFound(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404;
}

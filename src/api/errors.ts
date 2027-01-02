import axios from 'axios';
import { BackendErrorBody, Quota } from '../types';
import { FRIENDLY_ERROR_MESSAGE } from './interceptors';

type HandledStatus = 400 | 403 | 404 | 409;

const DEFAULT_MESSAGES: Record<HandledStatus, string> = {
  400: "That request wasn't valid. Check your input and try again.",
  403: "You don't have permission to change this deck.",
  404: 'This deck no longer exists. Pull down on your library to refresh it.',
  409: "This change conflicts with the deck's current state. Refresh and try again.",
};

/** The backend error body's "code" (e.g. QUOTA_EXCEEDED), or null. */
export function backendErrorCode(error: unknown): string | null {
  if (!axios.isAxiosError(error) || !error.response) {
    return null;
  }
  const code = (error.response.data as BackendErrorBody | null | undefined)?.code;
  return typeof code === 'string' ? code : null;
}

/** The quota sent with a 403 QUOTA_EXCEEDED (null when the error is something else). */
export function quotaExceededFrom(error: unknown): Quota | null {
  if (backendErrorCode(error) !== 'QUOTA_EXCEEDED' || !axios.isAxiosError(error)) {
    return null;
  }
  const quota = (error.response?.data as { quota?: unknown } | undefined)?.quota;
  return quota && typeof quota === 'object' ? (quota as Quota) : null;
}

export function isQuotaExceeded(error: unknown): boolean {
  return backendErrorCode(error) === 'QUOTA_EXCEEDED';
}

/** Saving refused the ticket: 409 TICKET_NOT_USABLE or 404 TICKET_NOT_FOUND. */
export function isBackendTicketError(error: unknown): boolean {
  const code = backendErrorCode(error);
  return code === 'TICKET_NOT_USABLE' || code === 'TICKET_NOT_FOUND';
}

/** The backend's own "message" string, if the error body has one. */
function serverMessage(body: BackendErrorBody | null | undefined): string | null {
  return typeof body?.message === 'string' && body.message.trim() ? body.message.trim() : null;
}

/**
 * A user-facing message for a failed backend call.
 *
 * - No response (network error, timeout) and 5xx: the interceptor already turned
 *   these into an Error with FRIENDLY_ERROR_MESSAGE, which is returned as-is.
 * - 403 / 404 / 409: a clear fixed message; `overrides` lets a caller word it for its action.
 * - 400: the server's validation message when it has one.
 */
export function describeBackendError(
  error: unknown,
  overrides: Partial<Record<HandledStatus, string>> = {}
): string {
  if (!axios.isAxiosError(error) || !error.response) {
    return error instanceof Error && error.message ? error.message : FRIENDLY_ERROR_MESSAGE;
  }
  const status = error.response.status;
  const body = error.response.data as BackendErrorBody | null | undefined;
  if (status === 400) {
    return overrides[400] ?? serverMessage(body) ?? DEFAULT_MESSAGES[400];
  }
  if (status === 429) {
    return serverMessage(body) ?? 'Too many requests. Try again in a few minutes.';
  }
  if (status === 403 || status === 404 || status === 409) {
    return overrides[status] ?? DEFAULT_MESSAGES[status];
  }
  return serverMessage(body) ?? error.message ?? FRIENDLY_ERROR_MESSAGE;
}

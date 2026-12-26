import axios from 'axios';
import { describeBackendError } from '../api/errors';
import { FRIENDLY_ERROR_MESSAGE } from '../api/interceptors';
import { BackendErrorBody } from '../types';
import { BATTLE_CONNECT_ERROR } from './firebase';

export const BATTLE_UNAVAILABLE_MESSAGE = 'Battle Mode is unavailable right now.';
export { BATTLE_CONNECT_ERROR };

/** 503 "Battles are not configured" from any battle / Firebase endpoint. */
export function isBattleUnavailableError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 503;
}

/** The request never got a response (offline, timeout): the interceptor's friendly Error. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof Error && !axios.isAxiosError(error) && error.message === FRIENDLY_ERROR_MESSAGE;
}

/** The backend's own "message" for a 4xx, e.g. "This battle is full". */
export function serverErrorMessage(error: unknown): string | null {
  if (!axios.isAxiosError(error) || !error.response) {
    return null;
  }
  const body = error.response.data as BackendErrorBody | null | undefined;
  return typeof body?.message === 'string' && body.message.trim() ? body.message.trim() : null;
}

export function errorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? (error.response?.status ?? null) : null;
}

/**
 * One user-facing line for a failed battle call: the unavailable / connect messages first, then
 * the server's own reason (the battle endpoints word them for people), then the generic wording.
 */
export function describeBattleError(error: unknown): string {
  if (isBattleUnavailableError(error)) {
    return BATTLE_UNAVAILABLE_MESSAGE;
  }
  if (error instanceof Error && error.message === BATTLE_CONNECT_ERROR) {
    return BATTLE_CONNECT_ERROR;
  }
  return serverErrorMessage(error) ?? describeBackendError(error);
}

/** Short toast wording for a 409 on answer (keeps the lock; just says why it didn't count). */
export function answerRejectedMessage(error: unknown): string {
  const reason = (serverErrorMessage(error) ?? '').toLowerCase();
  if (reason.includes('time is up') || reason.includes('not being accepted') || reason.includes('not the current')) {
    return 'Too late';
  }
  if (reason.includes('already answered')) {
    return 'Already answered';
  }
  if (reason.includes('left')) {
    return 'You left this battle';
  }
  return serverErrorMessage(error) ?? 'Answer not accepted';
}

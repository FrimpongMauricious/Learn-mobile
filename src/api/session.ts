import axios from 'axios';
import * as SecureStore from 'expo-secure-store';
import { TokenPairResponse } from '../types';
import { getBaseUrl } from './config';

/**
 * The signed-in session: a 15-minute access token kept in memory only, and a 30-day refresh token
 * kept in the device's secure storage. The backend rotates the refresh token on every refresh.
 *
 * Tokens are never logged.
 */

const REFRESH_TOKEN_KEY = 'learn.refreshToken';
const REFRESH_TIMEOUT_MS = 20_000;

export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please log in again.';

/** Thrown when the server rejected the refresh token: the user has to log in again. */
export class SessionExpiredError extends Error {
  constructor() {
    super(SESSION_EXPIRED_MESSAGE);
    this.name = 'SessionExpiredError';
  }
}

export function isSessionExpiredError(error: unknown): error is SessionExpiredError {
  return error instanceof SessionExpiredError;
}

let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshTokenLoaded = false;
let refreshInFlight: Promise<string> | null = null;
const expiredListeners = new Set<() => void>();

// A bare client: refresh must not go through the 401-retry interceptor (it would loop).
const refreshClient = axios.create({ baseURL: getBaseUrl('backend'), timeout: REFRESH_TIMEOUT_MS });

export function getAccessToken(): string | null {
  return accessToken;
}

/** The refresh token from secure storage (read once, then cached in memory). */
export async function getRefreshToken(): Promise<string | null> {
  if (!refreshTokenLoaded) {
    try {
      refreshToken = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    } catch (err) {
      if (__DEV__) {
        console.log('[auth] could not read the saved session', err instanceof Error ? err.message : '');
      }
      refreshToken = null;
    }
    refreshTokenLoaded = true;
  }
  return refreshToken;
}

/** Saves a new token pair (after login, register or refresh). */
export async function setSessionTokens(tokens: TokenPairResponse): Promise<void> {
  accessToken = tokens.accessToken;
  refreshToken = tokens.refreshToken;
  refreshTokenLoaded = true;
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refreshToken);
}

/** Forgets both tokens on this device. */
export async function clearSessionTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  refreshTokenLoaded = true;
  await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY).catch(() => undefined);
}

/**
 * Exchanges the refresh token for a new pair and returns the new access token. Concurrent callers
 * share one request. Rejects with SessionExpiredError when the server refuses the refresh token
 * (the tokens are cleared and the expired listeners run); other failures (network, 5xx) reject with
 * the original error and keep the tokens, so a later call can try again.
 */
export function refreshSession(): Promise<string> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function doRefresh(): Promise<string> {
  const current = await getRefreshToken();
  if (!current) {
    throw new SessionExpiredError();
  }
  try {
    const { data } = await refreshClient.post<TokenPairResponse>('/api/auth/refresh', { refreshToken: current });
    await setSessionTokens(data);
    return data.accessToken;
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined;
    if (status !== undefined && status >= 400 && status < 500) {
      await expireSession();
      throw new SessionExpiredError();
    }
    throw err;
  }
}

/** The refresh token was refused: clear the tokens and tell the app (AuthContext logs out). */
async function expireSession(): Promise<void> {
  await clearSessionTokens();
  expiredListeners.forEach((listener) => listener());
}

/** Called when the session can't be renewed; returns an unsubscribe function. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

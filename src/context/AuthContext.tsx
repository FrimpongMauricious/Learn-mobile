import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import {
  getMe,
  login as loginRequest,
  logout as logoutRequest,
  register as registerRequest,
} from '../api/backendApi';
import {
  clearSessionTokens,
  getRefreshToken,
  isSessionExpiredError,
  onSessionExpired,
  refreshSession,
  SESSION_EXPIRED_MESSAGE,
  setSessionTokens,
} from '../api/session';
import { battleService } from '../hooks/useBattle';
import { clearAllDeckCaches } from '../storage/deckCache';
import { AuthResponse, User } from '../types';

/** Before JWT auth the app kept only the user id here; such sessions are cleared once. */
const LEGACY_USER_ID_KEY = '@learn/userId';
/** The signed-in user's profile (not a secret), so the app can open offline with a saved session. */
const USER_STORAGE_KEY = 'learn.user';

const TOO_MANY_ATTEMPTS_MESSAGE = 'Too many attempts. Try again in a few minutes.';

function log(message: string, err?: unknown) {
  if (__DEV__) {
    // Only the message: errors from auth calls can carry request bodies.
    console.log(`[auth] ${message}`, err instanceof Error ? err.message : '');
  }
}

function statusOf(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined;
}

async function readSavedUser(): Promise<User | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<User>) : null;
    return parsed && typeof parsed.id === 'string' && typeof parsed.username === 'string' ? (parsed as User) : null;
  } catch {
    return null;
  }
}

/** Sessions from before JWT auth (a bare saved user id): forget them so the user logs in again. */
async function clearLegacySession(): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(LEGACY_USER_ID_KEY)) !== null) {
      await AsyncStorage.removeItem(LEGACY_USER_ID_KEY);
      await clearAllDeckCaches();
    }
  } catch (err) {
    log('could not clear the old session', err);
  }
}

interface AuthContextValue {
  userId: string | null;
  user: User | null;
  isLoading: boolean;
  /** Shown on the Login screen, e.g. "Your session expired. Please log in again." */
  sessionNotice: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * Re-fetches the signed-in user (GET /api/users/me), e.g. after a purchase. Also runs on its own
   * after login and whenever the app returns to the foreground. Never throws.
   */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const userRef = useRef<User | null>(null);
  const loggingOutRef = useRef(false);
  const refreshingRef = useRef<Promise<void> | null>(null);

  const applyUser = useCallback((next: User | null) => {
    userRef.current = next;
    setUser(next);
  }, []);

  /** Everything this device keeps for the signed-in user: battle, tokens, cached profile and decks. */
  const clearLocalSession = useCallback(async () => {
    // Leave Battle Mode on this device: detach listeners, sign out of Firebase, forget the saved battle.
    await battleService.endSession().catch(() => undefined);
    await clearSessionTokens();
    await AsyncStorage.removeItem(USER_STORAGE_KEY).catch(() => undefined);
    // The in-memory deck list is dropped by DecksProvider when userId becomes null.
    await clearAllDeckCaches().catch((err) => log('could not clear deck cache', err));
    applyUser(null);
  }, [applyUser]);

  // On start: drop pre-JWT sessions, then restore the session from the saved refresh token.
  useEffect(() => {
    (async () => {
      try {
        await clearLegacySession();
        if (!(await getRefreshToken())) {
          return;
        }
        try {
          await refreshSession();
          const me = await getMe();
          applyUser(me);
          AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me)).catch(() => undefined);
        } catch (err) {
          if (isSessionExpiredError(err)) {
            // The refresh token was refused; tokens are already cleared.
            await AsyncStorage.removeItem(USER_STORAGE_KEY).catch(() => undefined);
            return;
          }
          // Offline or the server is down: open with the saved profile; requests refresh when they can.
          log('could not restore the session now', err);
          applyUser(await readSavedUser());
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, [applyUser]);

  const refreshUser = useCallback((): Promise<void> => {
    if (!userRef.current || loggingOutRef.current) {
      return Promise.resolve();
    }
    // One request at a time: foreground + login can ask at nearly the same moment.
    if (!refreshingRef.current) {
      refreshingRef.current = (async () => {
        try {
          const me = await getMe();
          // Logged out, or another account signed in, while this was in flight: keep what's there.
          if (loggingOutRef.current || userRef.current?.id !== me.id) {
            return;
          }
          // Unchanged: keep the same object so screens using the user don't re-render.
          if (JSON.stringify(me) === JSON.stringify(userRef.current)) {
            return;
          }
          applyUser(me);
          AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me)).catch(() => undefined);
        } catch (err) {
          // Offline or the server is down: keep the current profile. An expired session is
          // handled by onSessionExpired below.
          log('could not refresh the user', err);
        } finally {
          refreshingRef.current = null;
        }
      })();
    }
    return refreshingRef.current;
  }, [applyUser]);

  // Back in the foreground: Premium may have changed meanwhile (bought, granted or expired).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        refreshUser();
      }
    });
    return () => sub.remove();
  }, [refreshUser]);

  // A refresh failed mid-session (refresh token expired or revoked): log out and say why.
  useEffect(
    () =>
      onSessionExpired(() => {
        if (!userRef.current || loggingOutRef.current) {
          return;
        }
        clearLocalSession().finally(() => setSessionNotice(SESSION_EXPIRED_MESSAGE));
      }),
    [clearLocalSession]
  );

  const startSession = useCallback(
    async (auth: AuthResponse) => {
      await setSessionTokens({ accessToken: auth.accessToken, refreshToken: auth.refreshToken });
      AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user)).catch(() => undefined);
      setSessionNotice(null);
      applyUser(auth.user);
      // The login/register response may not carry every field (e.g. premiumSource): fetch the full user.
      refreshUser();
    },
    [applyUser, refreshUser]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        await startSession(await loginRequest({ email, password }));
      } catch (err) {
        const status = statusOf(err);
        if (status === 401) {
          throw new Error('Invalid email or password');
        }
        if (status === 429) {
          throw new Error(TOO_MANY_ATTEMPTS_MESSAGE);
        }
        throw err;
      }
    },
    [startSession]
  );

  const register = useCallback(
    async (email: string, username: string, password: string) => {
      try {
        await startSession(await registerRequest({ email, username, password }));
      } catch (err) {
        const status = statusOf(err);
        if (status === 409 && axios.isAxiosError(err)) {
          const data = err.response?.data as { message?: string } | undefined;
          throw new Error(data?.message ?? 'An account with that email or username already exists');
        }
        if (status === 429) {
          throw new Error(TOO_MANY_ATTEMPTS_MESSAGE);
        }
        throw err;
      }
    },
    [startSession]
  );

  const logout = useCallback(async () => {
    loggingOutRef.current = true;
    try {
      // Battle first: leaving a battle needs the access token.
      await battleService.endSession().catch(() => undefined);
      // Revoke the refresh token on the server; best effort (offline logout still works locally).
      const refreshToken = await getRefreshToken();
      if (refreshToken) {
        try {
          await logoutRequest(refreshToken);
        } catch (err) {
          if (statusOf(err) === 401) {
            // The access token had expired: renew it once, then revoke the new refresh token.
            try {
              await refreshSession();
              const renewed = await getRefreshToken();
              if (renewed) {
                await logoutRequest(renewed);
              }
            } catch (retryErr) {
              log('could not log out on the server', retryErr);
            }
          } else {
            log('could not log out on the server', err);
          }
        }
      }
      await clearLocalSession();
      setSessionNotice(null);
    } finally {
      loggingOutRef.current = false;
    }
  }, [clearLocalSession]);

  const userId = user?.id ?? null;
  const value = useMemo<AuthContextValue>(
    () => ({ userId, user, isLoading, sessionNotice, login, register, logout, refreshUser }),
    [userId, user, isLoading, sessionNotice, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

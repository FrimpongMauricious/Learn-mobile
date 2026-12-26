import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import React, {
  PropsWithChildren,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { getUser, login as loginRequest, register as registerRequest } from '../api/backendApi';
import { clearAllDeckCaches } from '../storage/deckCache';
import { User } from '../types';
import { battleService } from '../hooks/useBattle';

const USER_ID_STORAGE_KEY = '@learn/userId';

// Backend user ids are UUIDs (e.g. "f3f99e47-cb0d-4cae-9525-2fde23466506"), not
// numbers — never run Number()/parseInt()/unary + on a userId. Doing so silently
// produces NaN, which then gets sent to the backend as e.g. GET /api/users/NaN.
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUserId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value !== 'NaN' && UUID_REGEX.test(value);
}

interface AuthContextValue {
  userId: string | null;
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [userId, setUserId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(USER_ID_STORAGE_KEY);
        if (!isValidUserId(stored)) {
          // Covers null/undefined (no stored session) as well as corrupt
          // values (e.g. a leftover "NaN") — either way, clear it and drop
          // to Login instead of calling the API with a broken id.
          if (stored !== null) {
            await AsyncStorage.removeItem(USER_ID_STORAGE_KEY);
          }
          return;
        }
        try {
          const hydratedUser = await getUser(stored);
          setUserId(stored);
          setUser(hydratedUser);
        } catch (err) {
          if (axios.isAxiosError(err) && err.response?.status === 404) {
            await AsyncStorage.removeItem(USER_ID_STORAGE_KEY);
          } else {
            // Transient failure (e.g. backend unreachable at boot) — stay
            // logged in with the stored id rather than bouncing to Login.
            setUserId(stored);
          }
        }
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const loggedInUser = await loginRequest({ email, password });
      if (!isValidUserId(loggedInUser.id)) {
        throw new Error('Received an invalid user id from the server.');
      }
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, loggedInUser.id);
      setUserId(loggedInUser.id);
      setUser(loggedInUser);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        throw new Error('Invalid email or password');
      }
      throw err;
    }
  }, []);

  const register = useCallback(async (email: string, username: string, password: string) => {
    try {
      const newUser = await registerRequest({ email, username, password });
      if (!isValidUserId(newUser.id)) {
        throw new Error('Received an invalid user id from the server.');
      }
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, newUser.id);
      setUserId(newUser.id);
      setUser(newUser);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        const data = err.response.data as { message?: string } | undefined;
        throw new Error(data?.message ?? 'An account with that email or username already exists');
      }
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    // Leave Battle Mode on this device: detach listeners, sign out of Firebase, forget the saved battle.
    await battleService.endSession().catch(() => undefined);
    await AsyncStorage.removeItem(USER_ID_STORAGE_KEY);
    // The in-memory deck list is dropped by DecksProvider when userId becomes null.
    await clearAllDeckCaches().catch((err) => {
      if (__DEV__) {
        console.log('[auth] could not clear deck cache', err);
      }
    });
    setUserId(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ userId, user, isLoading, login, register, logout }),
    [userId, user, isLoading, login, register, logout]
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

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
import { User } from '../types';

const USER_ID_STORAGE_KEY = '@learn/userId';

interface AuthContextValue {
  userId: number | null;
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const [userId, setUserId] = useState<number | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(USER_ID_STORAGE_KEY);
        if (!stored) {
          return;
        }
        const id = Number(stored);
        try {
          const hydratedUser = await getUser(id);
          setUserId(id);
          setUser(hydratedUser);
        } catch (err) {
          if (axios.isAxiosError(err) && err.response?.status === 404) {
            await AsyncStorage.removeItem(USER_ID_STORAGE_KEY);
          } else {
            // Transient failure (e.g. backend unreachable at boot) — stay
            // logged in with the stored id rather than bouncing to Login.
            setUserId(id);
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
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, String(loggedInUser.id));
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
      await AsyncStorage.setItem(USER_ID_STORAGE_KEY, String(newUser.id));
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
    await AsyncStorage.removeItem(USER_ID_STORAGE_KEY);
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

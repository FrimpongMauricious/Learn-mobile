import axios from 'axios';
import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, inMemoryPersistence, initializeAuth, signInWithCustomToken, signOut } from 'firebase/auth';
import { Database, getDatabase } from 'firebase/database';
import { getFirebaseToken } from '../api/backendApi';
import { recordServerTime } from './serverClock';

/**
 * The Firebase client for Battle Mode: one app, Auth (custom tokens from our backend, kept in memory
 * only) and the Realtime Database the backend broadcasts battle state to.
 */

// Static property access: Expo only inlines EXPO_PUBLIC_* variables written this way.
const CONFIG = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  databaseURL: process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
};

const ENV_NAMES: Record<keyof typeof CONFIG, string> = {
  apiKey: 'EXPO_PUBLIC_FIREBASE_API_KEY',
  authDomain: 'EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN',
  projectId: 'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  appId: 'EXPO_PUBLIC_FIREBASE_APP_ID',
  databaseURL: 'EXPO_PUBLIC_FIREBASE_DATABASE_URL',
};

/** Shown when signing in to Firebase fails for any reason. */
export const BATTLE_CONNECT_ERROR = "Couldn't connect to Battle. Try again.";

/** The EXPO_PUBLIC_FIREBASE_* variables that are missing or empty. */
export function missingFirebaseEnv(): string[] {
  return (Object.keys(CONFIG) as (keyof typeof CONFIG)[])
    .filter((key) => !CONFIG[key]?.trim())
    .map((key) => ENV_NAMES[key]);
}

/** In __DEV__, throws a clear error at startup if the Firebase config is incomplete. */
export function assertFirebaseConfig(): void {
  const missing = missingFirebaseEnv();
  if (__DEV__ && missing.length > 0) {
    throw new Error(
      `Battle Mode needs Firebase, but these are missing from .env: ${missing.join(', ')}. ` +
        'Add them (Firebase console > Project settings > Your apps > Web app) and restart Expo with -c. ' +
        'To demo Battle Mode without a backend, set EXPO_PUBLIC_BATTLE_MOCK=true instead.'
    );
  }
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let database: Database | null = null;

function firebaseApp(): FirebaseApp {
  if (!app) {
    app = getApps().length > 0 ? getApp() : initializeApp(CONFIG);
  }
  return app;
}

function firebaseAuth(): Auth {
  if (!auth) {
    // Kept in memory only: we sign in again with a fresh custom token on each app start.
    auth = initializeAuth(firebaseApp(), { persistence: inMemoryPersistence });
  }
  return auth;
}

export function firebaseDb(): Database {
  if (!database) {
    database = getDatabase(firebaseApp());
  }
  return database;
}

let signingIn: { userId: string; promise: Promise<void> } | null = null;

/** Fetches a fresh custom token for the signed-in backend user and signs in with it. */
async function signInWithFreshToken(): Promise<void> {
  const sentAt = Date.now();
  let token: string;
  try {
    const response = await getFirebaseToken();
    recordServerTime(response.serverTime, sentAt, Date.now());
    token = response.token;
  } catch (err) {
    // 503 "Battles are not configured" keeps its own message; anything else is a failed sign-in.
    if (axios.isAxiosError(err) && err.response?.status === 503) {
      throw err;
    }
    throw new Error(BATTLE_CONNECT_ERROR);
  }
  try {
    await signInWithCustomToken(firebaseAuth(), token);
  } catch (err) {
    if (__DEV__) {
      console.log('[firebase] sign-in failed', err instanceof Error ? err.message : '');
    }
    throw new Error(BATTLE_CONNECT_ERROR);
  }
}

/**
 * Signs in to Firebase as this backend user (the custom token's uid is the user id), unless
 * already signed in as them, and checks that auth.currentUser.uid really is that id: if it isn't,
 * signs out, fetches a fresh token and signs in once more. Waits for the ID token, so RTDB
 * listeners attached afterwards are evaluated as this user. Concurrent calls share one sign-in.
 * Also updates the server clock. Throws Error(BATTLE_CONNECT_ERROR) on failure, except a 503 from
 * the token endpoint, which is rethrown so the caller can tell "Battles are not configured" apart.
 */
export async function ensureFirebaseSignIn(userId: string): Promise<void> {
  const authInstance = firebaseAuth();
  if (authInstance.currentUser?.uid === userId) {
    return;
  }
  if (signingIn?.userId === userId) {
    return signingIn.promise;
  }
  const promise = (async () => {
    // Signed in as someone else (e.g. a previous account on this device): start clean.
    if (authInstance.currentUser) {
      await signOut(authInstance).catch(() => undefined);
    }
    await signInWithFreshToken();
    if (authInstance.currentUser?.uid !== userId) {
      if (__DEV__) {
        console.log('[firebase] signed in as the wrong uid; signing in again with a fresh token');
      }
      await signOut(authInstance).catch(() => undefined);
      await signInWithFreshToken();
    }
    const user = authInstance.currentUser;
    if (user?.uid !== userId) {
      throw new Error(BATTLE_CONNECT_ERROR);
    }
    // RTDB picks up the new credentials from the ID token: make sure it exists before listening.
    await user.getIdToken().catch(() => undefined);
  })();
  signingIn = { userId, promise };
  try {
    await promise;
  } finally {
    if (signingIn?.promise === promise) {
      signingIn = null;
    }
  }
}

/** Signs out of Firebase (logout). Never throws. */
export async function signOutOfFirebase(): Promise<void> {
  if (!auth) {
    return;
  }
  await signOut(auth).catch(() => undefined);
}

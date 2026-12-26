import axios from 'axios';
import {
  AnswerAcceptedResponse,
  BattleInfoResponse,
  BattleResultsResponse,
  BattleSettings,
  BattleSnapshotResponse,
  Deck,
  FirebaseTokenResponse,
  DeckCreatePayload,
  DeckParsedContentResponse,
  DeckRenamePayload,
  LoginPayload,
  Question,
  QuestionBulkCreatePayload,
  QuizAttempt,
  QuizAttemptPayload,
  RegisterPayload,
  User,
} from '../types';
import { getBaseUrl } from './config';
import { attachInterceptors } from './interceptors';

const BACKEND_URL = getBaseUrl('backend');

const BACKEND_TIMEOUT_MS = 30_000;

/** Battle / Firebase endpoints whose 503 ("Battles are not configured") screens must recognise. */
const BATTLE_URL = /^\/api\/(battles|firebase)(\/|$)/;

const backendClient = attachInterceptors(
  axios.create({ baseURL: BACKEND_URL, timeout: BACKEND_TIMEOUT_MS }),
  'backend',
  { passThroughServerError: (error) => error.response?.status === 503 && BATTLE_URL.test(error.config?.url ?? '') }
);

export async function login(payload: LoginPayload): Promise<User> {
  const { data } = await backendClient.post<User>('/api/users/login', payload);
  return data;
}

export async function register(payload: RegisterPayload): Promise<User> {
  const { data } = await backendClient.post<User>('/api/users', payload);
  return data;
}

export async function getUser(userId: string): Promise<User> {
  const { data } = await backendClient.get<User>(`/api/users/${userId}`);
  return data;
}

/** The backend checks ?userId= against the path (400 without it). */
export async function getDecksByUser(userId: string): Promise<Deck[]> {
  const { data } = await backendClient.get<Deck[]>(`/api/decks/user/${userId}`, { params: { userId } });
  return data;
}

/** Owner only: 403 if userId doesn't own the deck. */
export async function getDeckQuestions(deckId: Deck['id'], userId: string): Promise<Question[]> {
  const { data } = await backendClient.get<Question[]>(`/api/decks/${deckId}/questions`, {
    params: { userId },
  });
  return data;
}

export async function createDeck(payload: DeckCreatePayload): Promise<Deck> {
  const { data } = await backendClient.post<Deck>('/api/decks', payload);
  return data;
}

/** The /parse JSON the deck was created from, as a string. 409 if the deck has none stored. */
export async function getDeckParsedContent(deckId: Deck['id'], userId: string): Promise<string> {
  const { data } = await backendClient.get<DeckParsedContentResponse>(
    `/api/decks/${deckId}/parsed-content`,
    { params: { userId } }
  );
  return data.parsedContent;
}

/** Deletes the deck's questions and saves the given ones instead, in one transaction. */
export async function replaceDeckQuestions(
  deckId: Deck['id'],
  userId: string,
  payload: QuestionBulkCreatePayload
): Promise<Question[]> {
  const { data } = await backendClient.put<Question[]>(`/api/decks/${deckId}/questions`, payload, {
    params: { userId },
  });
  return data;
}

export async function renameDeck(
  deckId: Deck['id'],
  userId: string,
  payload: DeckRenamePayload
): Promise<Deck> {
  const { data } = await backendClient.patch<Deck>(`/api/decks/${deckId}`, payload, {
    params: { userId },
  });
  return data;
}

/** Deletes the deck with its questions and quiz history. */
export async function deleteDeck(deckId: Deck['id'], userId: string): Promise<void> {
  await backendClient.delete(`/api/decks/${deckId}`, { params: { userId } });
}

/** userId must be the deck's owner (400 without it). */
export async function bulkCreateQuestions(
  deckId: Deck['id'],
  userId: string,
  payload: QuestionBulkCreatePayload
): Promise<Question[]> {
  const { data } = await backendClient.post<Question[]>(
    `/api/decks/${deckId}/questions/bulk`,
    payload,
    { params: { userId } }
  );
  return data;
}

export async function getQuizAttemptsByUser(userId: string): Promise<QuizAttempt[]> {
  const { data } = await backendClient.get<QuizAttempt[]>(`/api/quiz-attempts/user/${userId}`);
  return data;
}

export async function createQuizAttempt(payload: QuizAttemptPayload): Promise<QuizAttempt> {
  const { data } = await backendClient.post<QuizAttempt>('/api/quiz-attempts', payload);
  return data;
}

// ---- Battle Mode ------------------------------------------------------------------------------
// TEMPORARY: userId is a query param on every call, like the other endpoints, until JWT auth.

/** A Firebase custom token for this user, plus the server's clock. */
export async function getFirebaseToken(userId: string): Promise<FirebaseTokenResponse> {
  const { data } = await backendClient.get<FirebaseTokenResponse>('/api/firebase/token', { params: { userId } });
  return data;
}

export async function createBattle(
  userId: string,
  payload: { deckId: string } & BattleSettings
): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>('/api/battles', payload, { params: { userId } });
  return data;
}

export async function joinBattle(userId: string, code: string): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>('/api/battles/join', { code }, { params: { userId } });
  return data;
}

export async function updateBattleSettings(
  battleId: string,
  userId: string,
  settings: BattleSettings
): Promise<BattleInfoResponse> {
  const { data } = await backendClient.patch<BattleInfoResponse>(`/api/battles/${battleId}/settings`, settings, {
    params: { userId },
  });
  return data;
}

export async function startBattle(battleId: string, userId: string): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>(`/api/battles/${battleId}/start`, null, {
    params: { userId },
  });
  return data;
}

export async function leaveBattle(battleId: string, userId: string): Promise<void> {
  await backendClient.post(`/api/battles/${battleId}/leave`, null, { params: { userId } });
}

/** option is the chosen option's exact text, as published in questions/{index}.options. */
export async function answerBattleQuestion(
  battleId: string,
  userId: string,
  questionIndex: number,
  option: string
): Promise<AnswerAcceptedResponse> {
  const { data } = await backendClient.post<AnswerAcceptedResponse>(
    `/api/battles/${battleId}/answer`,
    { questionIndex, option },
    { params: { userId } }
  );
  return data;
}

/** Current state (meta + players + serverTime), for recovering after a reconnect or restart. */
export async function getBattleSnapshot(battleId: string, userId: string): Promise<BattleSnapshotResponse> {
  const { data } = await backendClient.get<BattleSnapshotResponse>(`/api/battles/${battleId}`, {
    params: { userId },
  });
  return data;
}

export async function getBattleResults(battleId: string, userId: string): Promise<BattleResultsResponse> {
  const { data } = await backendClient.get<BattleResultsResponse>(`/api/battles/${battleId}/results`, {
    params: { userId },
  });
  return data;
}

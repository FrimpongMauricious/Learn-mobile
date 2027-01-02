import axios from 'axios';
import {
  AnswerAcceptedResponse,
  AuthResponse,
  BattleInfoResponse,
  BattleResultsResponse,
  BattleSettings,
  BattleSnapshotResponse,
  Deck,
  FirebaseTokenResponse,
  DeckCreatePayload,
  GenerationKind,
  GenerationTicketResponse,
  DeckParsedContentResponse,
  DeckRenamePayload,
  LoginPayload,
  Question,
  QuestionBulkCreatePayload,
  QuestionReplacePayload,
  Quota,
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

/** Auth calls that must not trigger a token refresh when they return 401 (bad credentials, etc.). */
const NO_REFRESH_URL = /^\/api\/auth\/(login|register|refresh|logout)$/;

const backendClient = attachInterceptors(
  axios.create({ baseURL: BACKEND_URL, timeout: BACKEND_TIMEOUT_MS }),
  'backend',
  {
    passThroughServerError: (error) => error.response?.status === 503 && BATTLE_URL.test(error.config?.url ?? ''),
    auth: { skipRefresh: (url) => NO_REFRESH_URL.test(url) },
  }
);

// ---- Auth -------------------------------------------------------------------------------------

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await backendClient.post<AuthResponse>('/api/auth/login', payload);
  return data;
}

export async function register(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await backendClient.post<AuthResponse>('/api/auth/register', payload);
  return data;
}

/** Revokes the refresh token on the server (needs a valid access token). */
export async function logout(refreshToken: string): Promise<void> {
  await backendClient.post('/api/auth/logout', { refreshToken });
}

export async function getMe(): Promise<User> {
  const { data } = await backendClient.get<User>('/api/users/me');
  return data;
}

// ---- Decks, questions, quiz attempts (the signed-in user comes from the access token) ----------

export async function getMyDecks(): Promise<Deck[]> {
  const { data } = await backendClient.get<Deck[]>('/api/decks/mine');
  return data;
}

/** Owner only: 403 for someone else's deck. */
export async function getDeckQuestions(deckId: Deck['id']): Promise<Question[]> {
  const { data } = await backendClient.get<Question[]>(`/api/decks/${deckId}/questions`);
  return data;
}

export async function createDeck(payload: DeckCreatePayload): Promise<Deck> {
  const { data } = await backendClient.post<Deck>('/api/decks', payload);
  return data;
}

/** The /parse JSON the deck was created from, as a string. 409 if the deck has none stored. */
export async function getDeckParsedContent(deckId: Deck['id']): Promise<string> {
  const { data } = await backendClient.get<DeckParsedContentResponse>(`/api/decks/${deckId}/parsed-content`);
  return data.parsedContent;
}

/** Deletes the deck's questions and saves the given ones instead, in one transaction. */
export async function replaceDeckQuestions(
  deckId: Deck['id'],
  payload: QuestionReplacePayload
): Promise<Question[]> {
  const { data } = await backendClient.put<Question[]>(`/api/decks/${deckId}/questions`, payload);
  return data;
}

export async function renameDeck(deckId: Deck['id'], payload: DeckRenamePayload): Promise<Deck> {
  const { data } = await backendClient.patch<Deck>(`/api/decks/${deckId}`, payload);
  return data;
}

/** Deletes the deck with its questions and quiz history. */
export async function deleteDeck(deckId: Deck['id']): Promise<void> {
  await backendClient.delete(`/api/decks/${deckId}`);
}

/** Owner only: 403 for someone else's deck. */
export async function bulkCreateQuestions(
  deckId: Deck['id'],
  payload: QuestionBulkCreatePayload
): Promise<Question[]> {
  const { data } = await backendClient.post<Question[]>(`/api/decks/${deckId}/questions/bulk`, payload);
  return data;
}

export async function getMyQuizAttempts(): Promise<QuizAttempt[]> {
  const { data } = await backendClient.get<QuizAttempt[]>('/api/quiz-attempts/mine');
  return data;
}

export async function createQuizAttempt(payload: QuizAttemptPayload): Promise<QuizAttempt> {
  const { data } = await backendClient.post<QuizAttempt>('/api/quiz-attempts', payload);
  return data;
}

// ---- Free-plan quota, generation tickets and rewards -----------------------------------------

export async function getQuota(): Promise<Quota> {
  const { data } = await backendClient.get<Quota>('/api/quota');
  return data;
}

/**
 * Reserves one generation (upload or regenerate) before the parser is called.
 * 403 {code: "QUOTA_EXCEEDED", quota} when the free allowance is used up (see quotaExceededFrom).
 */
export async function requestGenerationTicket(kind: GenerationKind, deckId?: string): Promise<GenerationTicketResponse> {
  const { data } = await backendClient.post<GenerationTicketResponse>('/api/generations/tickets', {
    kind,
    ...(deckId ? { deckId } : {}),
  });
  return data;
}

/** Gives an unused ticket back (idempotent). */
export async function releaseGenerationTicket(ticketId: string): Promise<void> {
  await backendClient.post(`/api/generations/tickets/${encodeURIComponent(ticketId)}/release`, null);
}

/** Client-side reward claim after a rewarded ad (only when EXPO_PUBLIC_REWARD_CLIENT_CLAIM is "true"). */
export async function claimReward(): Promise<Quota> {
  const { data } = await backendClient.post<Quota>('/api/rewards/claim', null);
  return data;
}

// ---- Battle Mode ------------------------------------------------------------------------------

/** A Firebase custom token for the signed-in user, plus the server's clock. */
export async function getFirebaseToken(): Promise<FirebaseTokenResponse> {
  const { data } = await backendClient.get<FirebaseTokenResponse>('/api/firebase/token');
  return data;
}

export async function createBattle(payload: { deckId: string } & BattleSettings): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>('/api/battles', payload);
  return data;
}

export async function joinBattle(code: string): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>('/api/battles/join', { code });
  return data;
}

export async function updateBattleSettings(battleId: string, settings: BattleSettings): Promise<BattleInfoResponse> {
  const { data } = await backendClient.patch<BattleInfoResponse>(`/api/battles/${battleId}/settings`, settings);
  return data;
}

export async function startBattle(battleId: string): Promise<BattleInfoResponse> {
  const { data } = await backendClient.post<BattleInfoResponse>(`/api/battles/${battleId}/start`, null);
  return data;
}

export async function leaveBattle(battleId: string): Promise<void> {
  await backendClient.post(`/api/battles/${battleId}/leave`, null);
}

/** option is the chosen option's exact text, as published in questions/{index}.options. */
export async function answerBattleQuestion(
  battleId: string,
  questionIndex: number,
  option: string
): Promise<AnswerAcceptedResponse> {
  const { data } = await backendClient.post<AnswerAcceptedResponse>(`/api/battles/${battleId}/answer`, {
    questionIndex,
    option,
  });
  return data;
}

/** Current state (meta + players + serverTime), for recovering after a reconnect or restart. */
export async function getBattleSnapshot(battleId: string): Promise<BattleSnapshotResponse> {
  const { data } = await backendClient.get<BattleSnapshotResponse>(`/api/battles/${battleId}`);
  return data;
}

export async function getBattleResults(battleId: string): Promise<BattleResultsResponse> {
  const { data } = await backendClient.get<BattleResultsResponse>(`/api/battles/${battleId}/results`);
  return data;
}

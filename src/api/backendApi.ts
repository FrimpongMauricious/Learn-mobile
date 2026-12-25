import axios from 'axios';
import {
  Deck,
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

const backendClient = attachInterceptors(
  axios.create({ baseURL: BACKEND_URL, timeout: BACKEND_TIMEOUT_MS }),
  'backend'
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

export async function getDecksByUser(userId: string): Promise<Deck[]> {
  const { data } = await backendClient.get<Deck[]>(`/api/decks/user/${userId}`);
  return data;
}

export async function getDeckQuestions(deckId: Deck['id']): Promise<Question[]> {
  const { data } = await backendClient.get<Question[]>(`/api/decks/${deckId}/questions`);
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

export async function bulkCreateQuestions(
  deckId: Deck['id'],
  payload: QuestionBulkCreatePayload
): Promise<Question[]> {
  const { data } = await backendClient.post<Question[]>(
    `/api/decks/${deckId}/questions/bulk`,
    payload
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

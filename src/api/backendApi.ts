import axios from 'axios';
import {
  Deck,
  DeckCreatePayload,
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

export async function getDeckQuestions(deckId: number): Promise<Question[]> {
  const { data } = await backendClient.get<Question[]>(`/api/decks/${deckId}/questions`);
  return data;
}

export async function createDeck(payload: DeckCreatePayload): Promise<Deck> {
  const { data } = await backendClient.post<Deck>('/api/decks', payload);
  return data;
}

export async function bulkCreateQuestions(
  deckId: number,
  payload: QuestionBulkCreatePayload
): Promise<Question[]> {
  const { data } = await backendClient.post<Question[]>(
    `/api/decks/${deckId}/questions/bulk`,
    payload
  );
  return data;
}

export async function createQuizAttempt(payload: QuizAttemptPayload): Promise<QuizAttempt> {
  const { data } = await backendClient.post<QuizAttempt>('/api/quiz-attempts', payload);
  return data;
}

import axios from 'axios';
import { GenerateQuestionsResponse, ParsedSlideFile, PickedFile } from '../types';
import { attachInterceptors } from './interceptors';

const PARSER_URL = process.env.EXPO_PUBLIC_PARSER_URL;

if (!PARSER_URL) {
  throw new Error(
    "Missing EXPO_PUBLIC_PARSER_URL. Copy .env.example to .env and set it to your machine's " +
      'LAN IP, e.g. http://192.168.1.23:8000 — see README.md for how to find it.'
  );
}

const PARSE_TIMEOUT_MS = 60_000;
const GENERATE_QUESTIONS_TIMEOUT_MS = 180_000;

const parserClient = attachInterceptors(
  axios.create({ baseURL: PARSER_URL, timeout: PARSE_TIMEOUT_MS }),
  'parser'
);

export async function parseFile(file: PickedFile): Promise<ParsedSlideFile> {
  const formData = new FormData();
  formData.append('file', {
    uri: file.uri,
    name: file.name,
    type: file.mimeType ?? 'application/octet-stream',
  } as any);

  const { data } = await parserClient.post<ParsedSlideFile>('/parse', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: PARSE_TIMEOUT_MS,
  });
  return data;
}

export async function generateQuestions(
  parsed: ParsedSlideFile
): Promise<GenerateQuestionsResponse> {
  const { data } = await parserClient.post<GenerateQuestionsResponse>(
    '/generate-questions',
    parsed,
    { timeout: GENERATE_QUESTIONS_TIMEOUT_MS }
  );
  return data;
}

/**
 * Battle Mode wire shapes: the backend's REST responses and the RTDB nodes it writes under
 * /battles/{battleId}. All times are server epoch milliseconds. Ids are UUID strings.
 */

export type BattleStatusWire = 'WAITING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

/** POST /api/battles, POST /api/battles/join, PATCH .../settings, POST .../start */
export interface BattleInfoResponse {
  battleId: string;
  joinCode: string;
  status: BattleStatusWire;
  hostId: string;
  /** Sent to the host only; non-hosts get no deckId (use deckTitle). */
  deckId?: string | null;
  deckTitle: string;
  questionCount: number;
  secondsPerQuestion: number;
  playerCount: number;
}

/** GET /api/firebase/token */
export interface FirebaseTokenResponse {
  token: string;
  serverTime: number;
}

/** POST /api/battles/{id}/answer: says nothing about correctness. */
export interface AnswerAcceptedResponse {
  accepted: boolean;
  questionIndex: number;
  answerMs: number;
}

/** meta.status in RTDB and in the snapshot. */
export type RtdbBattleStatus = 'waiting' | 'countdown' | 'question' | 'reveal' | 'finished' | 'cancelled';

/** /battles/{id}/meta */
export interface RtdbBattleMeta {
  code: string;
  hostId: string;
  deckTitle: string;
  deckQuestionCount: number;
  questionCount: number;
  secondsPerQuestion: number;
  status: RtdbBattleStatus;
  currentIndex?: number | null;
  phaseStartedAt?: number | null;
  phaseEndsAt?: number | null;
}

/** /battles/{id}/players/{userId} */
export interface RtdbBattlePlayer {
  name: string;
  initials: string;
  seat: number;
  isHost: boolean;
  score: number;
  correctCount: number;
  streak: number;
  answeredCurrent: boolean;
  lastCorrect: boolean;
  lastPoints: number;
  lastAnswerMs?: number | null;
  fastestCorrect: boolean;
  rank: number;
  connected?: boolean | null;
  left: boolean;
}

/** /battles/{id}/questions/{index}: never includes the answer. */
export interface RtdbBattleQuestion {
  text: string;
  options: string[];
  difficulty: string;
}

/** /battles/{id}/reveal/{index} */
export interface RtdbBattleReveal {
  correctAnswer: string;
}

/** GET /api/battles/{id}: the same shapes as RTDB meta + players. */
export interface BattleSnapshotResponse {
  battleId: string;
  serverTime: number;
  meta: RtdbBattleMeta;
  players: Record<string, RtdbBattlePlayer> | null;
}

/** GET /api/battles/{id}/results */
export interface BattleResultsResponse {
  battleId: string;
  deckTitle: string;
  questionCount: number;
  secondsPerQuestion: number;
  endedAt: string | null;
  ranking: {
    userId: string;
    name: string;
    rank: number;
    score: number;
    correctCount: number;
    bestStreak: number;
    avgAnswerMs: number | null;
    left: boolean;
  }[];
  questions: {
    index: number;
    questionId: string;
    text: string;
    options: string[];
    difficulty: string;
    correctAnswer: string;
    yourAnswer: string | null;
    yourCorrect: boolean;
    yourPoints: number;
    yourAnswerMs: number | null;
  }[];
}

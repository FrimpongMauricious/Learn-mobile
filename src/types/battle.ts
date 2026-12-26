import { Difficulty, Question } from './question';
import { ScoredQuizAnswer } from './quiz';

/**
 * Battle Mode contract. Screens read everything through useBattle(battleId), which returns
 * UseBattleResult. The real service (backend + Firebase RTDB, src/services/battleService.ts)
 * and the demo mock (EXPO_PUBLIC_BATTLE_MOCK=true) both implement it.
 */

/**
 * 'idle' = no active battle with this id (never created, or left).
 * 'cancelled' = the host ended it before it started (or the server lost it).
 */
export type BattlePhase = 'idle' | 'lobby' | 'countdown' | 'question' | 'round' | 'finished' | 'cancelled';

/** 'reconnecting' = the live connection dropped mid-battle; listeners resume on their own. */
export type BattleConnection = 'online' | 'reconnecting';

/** A short message to show as a toast; a new id means a new message (even with the same text). */
export interface BattleNotice {
  id: number;
  message: string;
}

/** What happened after pressing Rematch. */
export type RematchResult =
  /** The host's new battle: go to its lobby. */
  | { kind: 'hosting'; battleId: string }
  /** Not the host: go back to Battle home and join the host's new code. */
  | { kind: 'joinNewCode' };

export interface BattleDeckRef {
  id: string;
  title: string;
  /** Questions in the deck; caps the battle's question count. */
  questionCount?: number;
}

/** The battle's deck as shown on the battle screens. */
export interface BattleDeckInfo {
  /** Known to the host only; null for everyone else (they go by title). */
  id: string | null;
  title: string;
  questionCount?: number;
}

/** What the host can change in the lobby. */
export interface BattleSettings {
  questionCount: number;
  secondsPerQuestion: number;
}

export interface BattleMeta {
  id: string;
  /** 5 characters, A–Z and 2–9. */
  code: string;
  deck: BattleDeckInfo;
  questionCount: number;
  secondsPerQuestion: number;
  /** Questions available in the deck: the most questionCount can be. */
  deckQuestionCount: number;
  maxPlayers: number;
  hostId: string;
}

/** Who the current user is, passed when creating or joining a battle. */
export interface BattleProfile {
  userId: string;
  username: string;
}

export interface BattlePlayer {
  id: string;
  /** Shown name; the current user is "You". */
  name: string;
  /** Avatar initials, from the real name (so "You" still shows e.g. "MF"). */
  initials: string;
  /** Join order, 0-based; picks the avatar colour. */
  seat: number;
  isHost: boolean;
  isReady: boolean;
  isMe: boolean;
  score: number;
}

/** A question as players see it during play: no correct answer. */
export interface BattleQuestionView {
  id: string;
  /** 0-based. */
  index: number;
  text: string;
  options: string[];
  difficulty: Difficulty;
}

export type BattleAnswerResult = 'correct' | 'wrong' | 'missed';

export interface LeaderboardEntry {
  playerId: string;
  name: string;
  initials: string;
  seat: number;
  isMe: boolean;
  /** 1-based rank after this round. */
  rank: number;
  /** Rank before this round; null on the first question. */
  previousRank: number | null;
  score: number;
  pointsThisRound: number;
  result: BattleAnswerResult;
  /** Questions answered correctly so far (final standings show it). */
  correct?: number;
}

/** Set once a question closes (time up or everyone answered). */
export interface BattleReveal {
  questionIndex: number;
  correctOptionIndex: number;
  correctAnswer: string;
  myResult: BattleAnswerResult;
  myPoints: number;
  /** Seconds the user took to answer; null if they didn't. */
  myAnswerSeconds: number | null;
  /** True when the user answered correctly and faster than everyone else who did. */
  fastestCorrect: boolean;
  leaderboard: LeaderboardEntry[];
}

export interface BattleSummary {
  /** 1-based final rank of the current user. */
  myRank: number;
  correct: number;
  total: number;
  /** Mean seconds to answer over the questions the user answered; null if none. */
  avgAnswerSeconds: number | null;
  bestStreak: number;
  /** Everyone, best first. */
  standings: LeaderboardEntry[];
  /** For the Results-style review screen. */
  review: { questions: Question[]; answers: ScoredQuizAnswer[] };
}

export interface BattleActions {
  /** Host only: starts the countdown. */
  start: () => void;
  /** Locks in an answer for the current question; later calls are ignored. */
  answer: (optionIndex: number) => void;
  /** Leaves the battle (stops everything for this client). */
  leave: () => void;
  /** After the battle: the host starts a new one with the same deck and settings. */
  rematch: () => Promise<RematchResult>;
  /** Host only, in the lobby. Only when canChangeDeck is true. */
  changeDeck: (deck: BattleDeckRef) => void;
  /** Host only, in the lobby: number of questions (capped at the deck's count) and timer. */
  updateSettings: (settings: BattleSettings) => void;
}

export interface UseBattleResult {
  meta: BattleMeta | null;
  phase: BattlePhase;
  players: BattlePlayer[];
  me: BattlePlayer | null;
  isHost: boolean;
  /** 0-based index of the current (or just finished) question. */
  questionIndex: number;
  currentQuestion: BattleQuestionView | null;
  /** Epoch ms when the current countdown / question / round ends; null otherwise. */
  phaseEndsAt: number | null;
  /** Option index the user locked in for the current question, or null. */
  myAnswer: number | null;
  /** Players who have answered the current question. */
  answeredPlayerIds: string[];
  /** Set while the current question is closed (shown briefly, then the round results). */
  reveal: BattleReveal | null;
  /** Set once the battle has finished. */
  summary: BattleSummary | null;
  /** The current answer couldn't be sent (after a retry); the tile stays locked. */
  answerFailed: boolean;
  connection: BattleConnection;
  /** Latest toast-worthy message (e.g. "Too late"), or null. */
  notice: BattleNotice | null;
  /** Whether the lobby's deck can be swapped (the backend has no endpoint for it). */
  canChangeDeck: boolean;
  actions: BattleActions;
}

/** A saved battle to go back to, with the phase to open it in. */
export interface ResumableBattle {
  battleId: string;
  phase: BattlePhase;
}

/** Creating, joining and resuming battles; returns the battle id to pass to useBattle. */
export interface BattleService {
  createBattle: (deck: BattleDeckRef, me: BattleProfile, settings?: BattleSettings) => Promise<string>;
  joinBattle: (code: string, me: BattleProfile) => Promise<string>;
  /**
   * The battle saved on this device (from an earlier session), if it's still waiting or running;
   * re-attaches to it. Clears the saved id when it's over. Null when there's nothing to resume.
   */
  resumeSavedBattle: (me: BattleProfile) => Promise<ResumableBattle | null>;
  /** True while this device is attached to a battle (listeners on). */
  isAttached: () => boolean;
  /** Logout: detach everything, sign out of Firebase and forget the saved battle. */
  endSession: () => Promise<void>;
}

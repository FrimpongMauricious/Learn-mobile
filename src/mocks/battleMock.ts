// MOCK: only used when EXPO_PUBLIC_BATTLE_MOCK=true (see src/hooks/useBattle.ts).
// Everything in this file is fake data plus a timer-driven engine so the Battle screens can be
// tapped through without a backend. The real (Firebase) service will implement the same
// UseBattleResult / BattleService interfaces from src/types/battle.ts.

import { useSyncExternalStore } from 'react';
import {
  canBattleWithDeck,
  clampBattleSettings,
  DECK_TOO_SMALL_MESSAGE,
  DEFAULT_BATTLE_SETTINGS,
} from '../utils/battleSettings';
import { nameInitials } from '../utils/format';
import {
  BattleActions,
  BattleAnswerResult,
  BattleDeckRef,
  BattlePhase,
  BattlePlayer,
  BattleProfile,
  BattleReveal,
  BattleService,
  BattleSettings,
  RematchResult,
  BattleSummary,
  LeaderboardEntry,
  Question,
  ScoredQuizAnswer,
  UseBattleResult,
} from '../types';

// ---------------------------------------------------------------------------------------------
// MOCK: replace with real battle service — fake data
// ---------------------------------------------------------------------------------------------

export const MOCK_BATTLE_CODE = 'K7QX9';
export const MOCK_DECK: BattleDeckRef = { id: 'mock-deck-cpu', title: 'CPU Scheduling' };
export const MOCK_MAX_PLAYERS = 6;

/** Same timings as the backend: a 5 s countdown and a 3 s reveal (1.2 s on Question, then Round). */
const COUNTDOWN_MS = 5000;
/** How long the answer reveal stays on the question screen before the round results. */
const REVEAL_MS = 1200;
const ROUND_RESULTS_MS = 3000 - REVEAL_MS;
/** Bots answer correctly this often. */
const BOT_ACCURACY = 0.7;

const ME_ID = 'me';

interface MockPlayer {
  id: string;
  name: string;
  initials: string;
}

function mePlayer(profile: BattleProfile): MockPlayer {
  return { id: ME_ID, name: 'You', initials: nameInitials(profile.username) };
}
const AMA: MockPlayer = { id: 'p-ama', name: 'Ama', initials: 'AO' };
const KOJO: MockPlayer = { id: 'p-kojo', name: 'Kojo', initials: 'KM' };

function q(
  n: number,
  questionText: string,
  options: string[],
  correctIndex: number,
  difficulty: Question['difficulty']
): Question {
  return {
    id: `mock-q${n}`,
    deckId: MOCK_DECK.id,
    questionText,
    options,
    correctAnswer: options[correctIndex],
    topicTag: 'CPU Scheduling',
    difficulty,
  };
}

export const MOCK_QUESTIONS: Question[] = [
  q(1, 'Which scheduling algorithm can cause the convoy effect?', ['First-Come, First-Served', 'Round Robin', 'Shortest Job First', 'Multilevel Queue'], 0, 'EASY'),
  q(2, 'Round Robin scheduling is mainly designed for which kind of system?', ['Batch systems', 'Time-sharing systems', 'Real-time embedded systems', 'Single-task systems'], 1, 'EASY'),
  q(3, 'Which algorithm gives the minimum average waiting time for a given set of processes?', ['FCFS', 'Round Robin', 'Shortest Job First', 'Priority (non-preemptive)'], 2, 'MEDIUM'),
  q(4, 'What problem can priority scheduling cause for low-priority processes?', ['Thrashing', 'Starvation', 'Deadlock', 'Fragmentation'], 1, 'EASY'),
  q(5, 'Which technique fixes starvation in priority scheduling?', ['Paging', 'Aging', 'Swapping', 'Spooling'], 1, 'MEDIUM'),
  q(6, 'What happens if the Round Robin time quantum is very large?', ['It behaves like FCFS', 'It behaves like SJF', 'Context switches increase', 'Starvation increases'], 0, 'MEDIUM'),
  q(7, 'Turnaround time is the time from…', ['Arrival to first run', 'Arrival to completion', 'First run to completion', 'Dispatch to completion'], 1, 'EASY'),
  q(8, 'Preemptive SJF is also known as…', ['Highest Response Ratio Next', 'Shortest Remaining Time First', 'Lottery scheduling', 'Earliest Deadline First'], 1, 'MEDIUM'),
  q(9, 'Which component actually gives the CPU to the process chosen by the scheduler?', ['Loader', 'Dispatcher', 'Linker', 'Interrupt handler'], 1, 'HARD'),
  q(10, 'In a multilevel feedback queue, a process that uses its full time slice usually…', ['Moves to a higher-priority queue', 'Moves to a lower-priority queue', 'Is terminated', 'Stays in the same queue forever'], 1, 'HARD'),
];

// ---------------------------------------------------------------------------------------------
// MOCK: replace with real battle service — engine
// ---------------------------------------------------------------------------------------------

interface RecordedAnswer {
  optionIndex: number;
  elapsedMs: number;
  correct: boolean;
  points: number;
}

interface EngineState {
  id: string;
  code: string;
  deck: BattleDeckRef;
  hostId: string;
  players: MockPlayer[];
  phase: BattlePhase;
  /** MOCK: the host's settings; questions is rebuilt from questionCount when a game starts. */
  questionCount: number;
  secondsPerQuestion: number;
  questions: Question[];
  questionIndex: number;
  phaseEndsAt: number | null;
  questionStartedAt: number;
  /** answers[questionIndex][playerId] */
  answers: Record<number, Record<string, RecordedAnswer>>;
  scores: Record<string, number>;
  reveal: BattleReveal | null;
  summary: BattleSummary | null;
}

let engine: EngineState | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];
let snapshot: UseBattleResult;
const listeners = new Set<() => void>();
let battleCounter = 0;

function schedule(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms));
}

function clearTimers() {
  timers.forEach(clearTimeout);
  timers = [];
}

/** Points for a correct answer: 500 + up to 500 for speed. */
export function pointsFor(correct: boolean, elapsedMs: number, durationMs: number): number {
  if (!correct) {
    return 0;
  }
  const speed = Math.max(0, Math.min(1, 1 - elapsedMs / durationMs));
  return 500 + Math.round(500 * speed);
}

function durationMs() {
  return (engine?.secondsPerQuestion ?? DEFAULT_BATTLE_SETTINGS.secondsPerQuestion) * 1000;
}

/** MOCK: the sample deck's size, unless the picked deck says how many questions it has. */
function deckQuestionCount(deck: BattleDeckRef): number {
  return deck.questionCount ?? MOCK_QUESTIONS.length;
}

/**
 * MOCK: the questions for one game. Real decks aren't loaded here, so the sample questions are
 * repeated (with unique ids) when the host picks more than there are.
 */
function buildQuestions(count: number): Question[] {
  return Array.from({ length: count }, (_, i) => {
    const sample = MOCK_QUESTIONS[i % MOCK_QUESTIONS.length];
    const pass = Math.floor(i / MOCK_QUESTIONS.length);
    return pass === 0 ? sample : { ...sample, id: `${sample.id}-r${pass}` };
  });
}

function ranking(scores: Record<string, number>, players: MockPlayer[]): string[] {
  // Ties keep join order.
  return [...players]
    .map((p, i) => ({ id: p.id, score: scores[p.id] ?? 0, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((p) => p.id);
}

function resultFor(answer: RecordedAnswer | undefined): BattleAnswerResult {
  if (!answer) {
    return 'missed';
  }
  return answer.correct ? 'correct' : 'wrong';
}

function update(mutator: (state: EngineState) => void) {
  if (!engine) {
    return;
  }
  mutator(engine);
  emit();
}

function emit() {
  snapshot = buildSnapshot();
  listeners.forEach((listener) => listener());
}

function startQuestion(index: number) {
  update((s) => {
    s.phase = 'question';
    s.questionIndex = index;
    s.questionStartedAt = Date.now();
    s.phaseEndsAt = s.questionStartedAt + durationMs();
    s.answers[index] = {};
    s.reveal = null;
  });

  const question = engine?.questions[index] ?? MOCK_QUESTIONS[0];
  const correctIndex = question.options.indexOf(question.correctAnswer);

  // MOCK: other players "answer" at random times.
  for (const player of engine?.players ?? []) {
    if (player.id === ME_ID) {
      continue;
    }
    const delay = 2000 + Math.random() * (durationMs() - 3000);
    schedule(() => {
      const correct = Math.random() < BOT_ACCURACY;
      const wrongOptions = question.options.map((_, i) => i).filter((i) => i !== correctIndex);
      const optionIndex = correct ? correctIndex : wrongOptions[Math.floor(Math.random() * wrongOptions.length)];
      recordAnswer(player.id, optionIndex);
    }, delay);
  }

  schedule(() => closeQuestion(), durationMs());
}

function recordAnswer(playerId: string, optionIndex: number) {
  if (!engine || engine.phase !== 'question' || engine.reveal) {
    return;
  }
  const current = engine.answers[engine.questionIndex] ?? {};
  if (current[playerId]) {
    return; // Locked in already.
  }
  const question = engine.questions[engine.questionIndex];
  const correct = question.options[optionIndex] === question.correctAnswer;
  const elapsedMs = Date.now() - engine.questionStartedAt;
  update((s) => {
    s.answers[s.questionIndex] = {
      ...current,
      [playerId]: { optionIndex, elapsedMs, correct, points: pointsFor(correct, elapsedMs, durationMs()) },
    };
  });

  // Everyone has answered: close a moment early.
  const answeredCount = Object.keys(engine.answers[engine.questionIndex]).length;
  if (answeredCount >= engine.players.length) {
    clearTimers();
    schedule(() => closeQuestion(), 500);
  }
}

function closeQuestion() {
  if (!engine || engine.phase !== 'question' || engine.reveal) {
    return;
  }
  clearTimers();
  const s = engine;
  const index = s.questionIndex;
  const question = s.questions[index];
  const answers = s.answers[index] ?? {};

  const before = ranking(s.scores, s.players);
  const scores = { ...s.scores };
  for (const player of s.players) {
    scores[player.id] = (scores[player.id] ?? 0) + (answers[player.id]?.points ?? 0);
  }
  const after = ranking(scores, s.players);

  const leaderboard: LeaderboardEntry[] = after.map((playerId, i) => {
    const player = s.players.find((p) => p.id === playerId) as MockPlayer;
    return {
      playerId,
      name: player.name,
      initials: player.initials,
      seat: s.players.indexOf(player),
      isMe: playerId === ME_ID,
      rank: i + 1,
      previousRank: index === 0 ? null : before.indexOf(playerId) + 1,
      score: scores[playerId],
      pointsThisRound: answers[playerId]?.points ?? 0,
      result: resultFor(answers[playerId]),
    };
  });

  update((state) => {
    state.scores = scores;
    state.phaseEndsAt = null;
    state.reveal = {
      questionIndex: index,
      correctOptionIndex: question.options.indexOf(question.correctAnswer),
      correctAnswer: question.correctAnswer,
      myResult: resultFor(answers[ME_ID]),
      myPoints: answers[ME_ID]?.points ?? 0,
      myAnswerSeconds: answers[ME_ID] ? answers[ME_ID].elapsedMs / 1000 : null,
      fastestCorrect:
        !!answers[ME_ID]?.correct &&
        Object.entries(answers).every(
          ([id, a]) => id === ME_ID || !a.correct || a.elapsedMs > answers[ME_ID].elapsedMs
        ),
      leaderboard,
    };
  });

  schedule(() => {
    update((state) => {
      state.phase = 'round';
      state.phaseEndsAt = Date.now() + ROUND_RESULTS_MS;
    });
    schedule(() => {
      if (index + 1 < (engine?.questions.length ?? 0)) {
        startQuestion(index + 1);
      } else {
        finish();
      }
    }, ROUND_RESULTS_MS);
  }, REVEAL_MS);
}

function finish() {
  update((s) => {
    const order = ranking(s.scores, s.players);
    let correct = 0;
    let streak = 0;
    let bestStreak = 0;
    let answeredMs = 0;
    let answeredCount = 0;
    const reviewAnswers: ScoredQuizAnswer[] = s.questions.map((question, i) => {
      const mine = s.answers[i]?.[ME_ID];
      if (mine) {
        answeredMs += mine.elapsedMs;
        answeredCount += 1;
      }
      if (mine?.correct) {
        correct += 1;
        streak += 1;
        bestStreak = Math.max(bestStreak, streak);
      } else {
        streak = 0;
      }
      return {
        questionId: question.id,
        selectedOption: mine ? question.options[mine.optionIndex] : null,
        isCorrect: !!mine?.correct,
      };
    });

    const lastRound = s.reveal?.leaderboard ?? [];
    s.phase = 'finished';
    s.phaseEndsAt = null;
    s.summary = {
      myRank: order.indexOf(ME_ID) + 1,
      correct,
      total: s.questions.length,
      avgAnswerSeconds: answeredCount > 0 ? answeredMs / answeredCount / 1000 : null,
      bestStreak,
      standings: order.map((playerId, i) => {
        const fromRound = lastRound.find((e) => e.playerId === playerId);
        const player = s.players.find((p) => p.id === playerId) as MockPlayer;
        return {
          playerId,
          name: player.name,
          initials: player.initials,
          seat: s.players.indexOf(player),
          isMe: playerId === ME_ID,
          rank: i + 1,
          previousRank: fromRound?.previousRank ?? null,
          score: s.scores[playerId] ?? 0,
          pointsThisRound: fromRound?.pointsThisRound ?? 0,
          result: fromRound?.result ?? 'missed',
          correct: s.questions.filter((_, qi) => s.answers[qi]?.[playerId]?.correct).length,
        };
      }),
      review: { questions: s.questions, answers: reviewAnswers },
    };
  });
}

function startCountdown() {
  clearTimers();
  update((s) => {
    s.phase = 'countdown';
    s.phaseEndsAt = Date.now() + COUNTDOWN_MS;
    s.questions = buildQuestions(s.questionCount);
    s.questionIndex = 0;
    s.answers = {};
    s.scores = Object.fromEntries(s.players.map((p) => [p.id, 0]));
    s.reveal = null;
    s.summary = null;
  });
  schedule(() => startQuestion(0), COUNTDOWN_MS);
}

/** MOCK: when someone else hosts, they "press Start" a few seconds after everyone is in. */
function scheduleHostAutoStart() {
  if (engine && engine.hostId !== ME_ID) {
    schedule(() => startCountdown(), 5000);
  }
}

function newEngine(deck: BattleDeckRef, hostId: string, players: MockPlayer[]): EngineState {
  battleCounter += 1;
  const settings = clampBattleSettings(DEFAULT_BATTLE_SETTINGS, deckQuestionCount(deck));
  return {
    id: `mock-battle-${battleCounter}`,
    code: MOCK_BATTLE_CODE,
    deck,
    hostId,
    players,
    phase: 'lobby',
    questionCount: settings.questionCount,
    secondsPerQuestion: settings.secondsPerQuestion,
    questions: buildQuestions(settings.questionCount),
    questionIndex: 0,
    phaseEndsAt: null,
    questionStartedAt: 0,
    answers: {},
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    reveal: null,
    summary: null,
  };
}

const actions: BattleActions = {
  start: () => {
    if (engine && engine.phase === 'lobby' && engine.hostId === ME_ID && engine.players.length >= 2) {
      startCountdown();
    }
  },
  answer: (optionIndex: number) => recordAnswer(ME_ID, optionIndex),
  leave: () => {
    clearTimers();
    engine = null;
    emit();
  },
  // MOCK: same players back in the same lobby (the real service creates a new battle).
  rematch: async (): Promise<RematchResult> => {
    if (!engine) {
      return { kind: 'joinNewCode' };
    }
    const battleId = engine.id;
    clearTimers();
    update((s) => {
      s.phase = 'lobby';
      s.questionIndex = 0;
      s.phaseEndsAt = null;
      s.answers = {};
      s.scores = Object.fromEntries(s.players.map((p) => [p.id, 0]));
      s.reveal = null;
      s.summary = null;
    });
    scheduleHostAutoStart();
    return { kind: 'hosting', battleId };
  },
  changeDeck: (deck: BattleDeckRef) => {
    update((s) => {
      // Decks with too few questions can't host (the picker disables them too).
      if (s.phase === 'lobby' && s.hostId === ME_ID && canBattleWithDeck(deckQuestionCount(deck))) {
        s.deck = deck;
        // A smaller deck lowers the question count to fit.
        s.questionCount = clampBattleSettings(s, deckQuestionCount(deck)).questionCount;
      }
    });
  },
  // MOCK: applied to the shared store, so every lobby view updates at once (Firebase later).
  updateSettings: (settings: BattleSettings) => {
    update((s) => {
      if (s.phase === 'lobby' && s.hostId === ME_ID) {
        const next = clampBattleSettings(settings, deckQuestionCount(s.deck));
        s.questionCount = next.questionCount;
        s.secondsPerQuestion = next.secondsPerQuestion;
      }
    });
  },
};

// MOCK: replace with real battle service.
export const mockBattleService: BattleService = {
  createBattle: async (deck, me, settings) => {
    if (!canBattleWithDeck(deckQuestionCount(deck))) {
      throw new Error(DECK_TOO_SMALL_MESSAGE);
    }
    clearTimers();
    engine = newEngine(deck, ME_ID, [mePlayer(me)]);
    if (settings) {
      const next = clampBattleSettings(settings, deckQuestionCount(deck));
      engine.questionCount = next.questionCount;
      engine.secondsPerQuestion = next.secondsPerQuestion;
    }
    emit();
    // MOCK: friends join over the next few seconds.
    schedule(() => update((s) => void s.players.push(AMA)), 1200);
    schedule(() => update((s) => void s.players.push(KOJO)), 2600);
    return engine.id;
  },
  joinBattle: async (code, me) => {
    clearTimers();
    // MOCK: any code joins Ama's CPU Scheduling battle.
    engine = newEngine({ ...MOCK_DECK, questionCount: MOCK_QUESTIONS.length }, AMA.id, [AMA, KOJO, mePlayer(me)]);
    engine.code = code.toUpperCase();
    emit();
    scheduleHostAutoStart();
    return engine.id;
  },
  // MOCK: nothing is saved across app restarts.
  resumeSavedBattle: async () => null,
  isAttached: () => engine !== null,
  endSession: async () => {
    clearTimers();
    engine = null;
    emit();
  },
};

function toPlayer(player: MockPlayer, state: EngineState): BattlePlayer {
  return {
    id: player.id,
    name: player.name,
    initials: player.initials,
    seat: state.players.indexOf(player),
    isHost: player.id === state.hostId,
    isReady: true,
    isMe: player.id === ME_ID,
    score: state.scores[player.id] ?? 0,
  };
}

const IDLE: UseBattleResult = {
  meta: null,
  phase: 'idle',
  players: [],
  me: null,
  isHost: false,
  questionIndex: 0,
  currentQuestion: null,
  phaseEndsAt: null,
  myAnswer: null,
  answeredPlayerIds: [],
  reveal: null,
  summary: null,
  answerFailed: false,
  connection: 'online',
  notice: null,
  canChangeDeck: true,
  actions,
};

function buildSnapshot(): UseBattleResult {
  const s = engine;
  if (!s) {
    return IDLE;
  }
  const players = s.players.map((p) => toPlayer(p, s));
  const question = s.questions[s.questionIndex] ?? MOCK_QUESTIONS[0];
  const answers = s.answers[s.questionIndex] ?? {};
  const showQuestion = s.phase === 'question' || s.phase === 'round';
  return {
    meta: {
      id: s.id,
      code: s.code,
      deck: s.deck,
      questionCount: s.questionCount,
      secondsPerQuestion: s.secondsPerQuestion,
      deckQuestionCount: deckQuestionCount(s.deck),
      maxPlayers: MOCK_MAX_PLAYERS,
      hostId: s.hostId,
    },
    phase: s.phase,
    players,
    me: players.find((p) => p.isMe) ?? null,
    isHost: s.hostId === ME_ID,
    questionIndex: s.questionIndex,
    currentQuestion: showQuestion
      ? {
          id: question.id,
          index: s.questionIndex,
          text: question.questionText,
          options: question.options,
          difficulty: question.difficulty,
        }
      : null,
    phaseEndsAt: s.phaseEndsAt,
    myAnswer: answers[ME_ID]?.optionIndex ?? null,
    answeredPlayerIds: Object.keys(answers),
    reveal: s.reveal,
    summary: s.summary,
    answerFailed: false,
    connection: 'online',
    notice: null,
    canChangeDeck: true,
    actions,
  };
}

snapshot = buildSnapshot();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** MOCK: replace with real battle service. Same interface as the future Firebase hook. */
export function useMockBattle(battleId: string): UseBattleResult {
  const current = useSyncExternalStore(subscribe, () => snapshot);
  return current.meta?.id === battleId ? current : IDLE;
}

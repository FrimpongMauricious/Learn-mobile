import axios from 'axios';
import { AppState, NativeEventSubscription } from 'react-native';
import { useSyncExternalStore } from 'react';
import {
  DatabaseReference,
  onDisconnect,
  onValue,
  ref,
  set,
  Unsubscribe,
} from 'firebase/database';
import {
  answerBattleQuestion,
  createBattle as createBattleRequest,
  getBattleResults,
  getBattleSnapshot,
  joinBattle as joinBattleRequest,
  leaveBattle,
  startBattle,
  updateBattleSettings,
} from '../api/backendApi';
import {
  BattleActions,
  BattleAnswerResult,
  BattleDeckRef,
  BattleNotice,
  BattlePhase,
  BattlePlayer,
  BattleProfile,
  BattleResultsResponse,
  BattleReveal,
  BattleService,
  BattleSettings,
  BattleSnapshotResponse,
  BattleSummary,
  Difficulty,
  LeaderboardEntry,
  Question,
  RematchResult,
  ResumableBattle,
  RtdbBattleMeta,
  RtdbBattlePlayer,
  RtdbBattleQuestion,
  RtdbBattleReveal,
  ScoredQuizAnswer,
  UseBattleResult,
} from '../types';
import { clampBattleSettings, DEFAULT_BATTLE_SETTINGS } from '../utils/battleSettings';
import { nameInitials } from '../utils/format';
import { clearActiveBattle, readActiveBattle, saveActiveBattle } from './activeBattle';
import {
  answerRejectedMessage,
  describeBattleError,
  errorStatus,
  isNetworkError,
} from './battleErrors';
import { ensureFirebaseSignIn, firebaseDb, signOutOfFirebase } from './firebase';
import { recordServerTime, serverNow } from './serverClock';

/**
 * The real Battle Mode service. The backend runs the game and broadcasts it to the Firebase
 * Realtime Database under /battles/{id}; this module listens there, maps the nodes into the
 * UseBattleResult shape the screens read, and sends actions to the backend's REST endpoints.
 *
 * One battle at a time per device, kept in a module-level store read with useSyncExternalStore.
 */

/** How long the reveal shows on the Question screen before switching to Round results. */
const QUESTION_REVEAL_MS = 1200;
const MAX_PLAYERS = 6;
/** After the last screen using a battle unmounts, wait this long before detaching (screens swap with replace). */
const DETACH_GRACE_MS = 1500;
/**
 * Right after creating or joining, RTDB can refuse our listeners (permission_denied) until our
 * player node and Firebase credentials are in place. A refused listener is re-attached after these
 * delays: with the first attempt, 5 tries in all. REST polling keeps the screens current meanwhile.
 */
const ATTACH_RETRY_DELAYS_MS = [500, 1000, 2000, 4000];
/** While the RTDB listeners are down: how often to read the snapshot over REST. */
const POLL_INTERVAL_MS = 2000;
const LIVE_UPDATES_FAILED_MESSAGE = "Live updates aren't connecting. The battle may update slowly.";
/** Results are written just after meta says finished: retry briefly before falling back to RTDB totals. */
const RESULTS_RETRY_DELAYS_MS = [0, 800, 2000, 4000];

type AnswerStatus = 'sending' | 'sent' | 'failed';

interface LocalAnswer {
  questionIndex: number;
  /** -1 when the server says we answered but this device doesn't know which (after a restart). */
  optionIndex: number;
  status: AnswerStatus;
}

interface Session {
  battleId: string;
  userId: string;
  deckId: string | null;
  meta: RtdbBattleMeta | null;
  players: Record<string, RtdbBattlePlayer>;
  /** Only the current question / reveal are listened to. */
  questionIndex: number | null;
  question: RtdbBattleQuestion | null;
  reveal: RtdbBattleReveal | null;
  /** Everyone's rank at the start of question N (for the leaderboard's up/down arrows). */
  ranksAtStart: { questionIndex: number; ranks: Record<string, number> } | null;
  myAnswer: LocalAnswer | null;
  summary: BattleSummary | null;
  resultsRequested: boolean;
  connection: 'online' | 'reconnecting';
  everConnected: boolean;
  notice: BattleNotice | null;
  /** True once we have meta and then lose the node or access to it. */
  lost: boolean;
  /** RTDB itself has delivered a non-null meta (a later null means the node was deleted). */
  rtdbMetaSeen: boolean;
  attachRetries: number;
  attachRetryTimer: ReturnType<typeof setTimeout> | null;
  /** Bumped on every (re)connect and teardown of the RTDB listeners; stale callbacks compare it. */
  rtdbGen: number;
  /** Which RTDB parts work since the last (re)connect; all true → "listeners attached". */
  rtdbHealthy: { meta: boolean; players: boolean; presence: boolean };
  /** All retries failed: the user has been told, and polling carries on. */
  rtdbGaveUp: boolean;
  pollTimer: ReturnType<typeof setInterval> | null;
  /** Listeners attached (false after finish / cancel / leave, or while no screen shows it). */
  attached: boolean;
  unsubscribers: Unsubscribe[];
  questionUnsubscribers: Unsubscribe[];
  presenceRef: DatabaseReference | null;
  revealTimer: ReturnType<typeof setTimeout> | null;
  appStateSub: NativeEventSubscription | null;
}

let session: Session | null = null;
/** Battles this device has left or finished during this run: never resumed, even if still saved. */
const endedBattleIds = new Set<string>();
let snapshot: UseBattleResult;
const listeners = new Set<() => void>();
let noticeCounter = 0;
let emitQueued = false;
let subscriberCount = 0;
let detachTimer: ReturnType<typeof setTimeout> | null = null;

// ---- store -------------------------------------------------------------------------------------

function emitNow() {
  emitQueued = false;
  snapshot = buildSnapshot();
  listeners.forEach((listener) => listener());
}

/**
 * One server update touches several nodes (meta, players, reveal); their listeners fire one after
 * another, so coalesce them into a single snapshot after the current tick.
 */
function emit() {
  if (emitQueued) {
    return;
  }
  emitQueued = true;
  Promise.resolve().then(emitNow);
}

function showNotice(message: string) {
  if (!session) {
    return;
  }
  noticeCounter += 1;
  session.notice = { id: noticeCounter, message };
  emit();
}

// ---- mapping RTDB -> UseBattleResult -----------------------------------------------------------

function toDifficulty(value: string | null | undefined): Difficulty {
  const upper = (value ?? '').toUpperCase();
  return upper === 'EASY' || upper === 'HARD' ? upper : 'MEDIUM';
}

function resultOf(player: RtdbBattlePlayer | undefined): BattleAnswerResult {
  if (!player || player.lastAnswerMs === null || player.lastAnswerMs === undefined) {
    return 'missed';
  }
  return player.lastCorrect ? 'correct' : 'wrong';
}

function sortedPlayerIds(s: Session): string[] {
  return Object.keys(s.players).sort((a, b) => (s.players[a].seat ?? 0) - (s.players[b].seat ?? 0));
}

function toPlayer(s: Session, id: string): BattlePlayer {
  const p = s.players[id];
  const isMe = id === s.userId;
  return {
    id,
    name: isMe ? 'You' : p.name,
    initials: p.initials || nameInitials(p.name),
    seat: p.seat ?? 0,
    isHost: !!p.isHost,
    // Shown as not ready while they're offline or after they left.
    isReady: p.connected !== false && !p.left,
    isMe,
    score: p.score ?? 0,
  };
}

function rankOrder(s: Session): string[] {
  return sortedPlayerIds(s).sort((a, b) => (s.players[a].rank || 99) - (s.players[b].rank || 99));
}

function previousRankFor(s: Session, playerId: string, questionIndex: number): number | null {
  if (questionIndex === 0 || s.ranksAtStart?.questionIndex !== questionIndex) {
    return null;
  }
  return s.ranksAtStart.ranks[playerId] ?? null;
}

function leaderboardEntry(s: Session, playerId: string, questionIndex: number): LeaderboardEntry {
  const p = s.players[playerId];
  const isMe = playerId === s.userId;
  return {
    playerId,
    name: isMe ? 'You' : p.name,
    initials: p.initials || nameInitials(p.name),
    seat: p.seat ?? 0,
    isMe,
    rank: p.rank || 1,
    previousRank: previousRankFor(s, playerId, questionIndex),
    score: p.score ?? 0,
    pointsThisRound: p.lastPoints ?? 0,
    result: resultOf(p),
    correct: p.correctCount ?? 0,
  };
}

function buildReveal(s: Session): BattleReveal | null {
  const meta = s.meta;
  if (!meta || s.questionIndex === null || !s.reveal) {
    return null;
  }
  if (meta.status !== 'reveal' && meta.status !== 'finished') {
    return null;
  }
  const index = s.questionIndex;
  const me = s.players[s.userId];
  const options = s.question?.options ?? [];
  return {
    questionIndex: index,
    correctOptionIndex: options.indexOf(s.reveal.correctAnswer),
    correctAnswer: s.reveal.correctAnswer,
    myResult: resultOf(me),
    myPoints: me?.lastPoints ?? 0,
    myAnswerSeconds: me?.lastAnswerMs === null || me?.lastAnswerMs === undefined ? null : me.lastAnswerMs / 1000,
    fastestCorrect: !!me?.fastestCorrect,
    leaderboard: rankOrder(s).map((id) => leaderboardEntry(s, id, index)),
  };
}

/** The phase the screens should show. The backend's 3 s reveal is split: 1.2 s on Question, then Round for the rest
 * (about 1.8 s); Round's "Next in" counts down to the reveal's phaseEndsAt on the server clock. */
function derivePhase(s: Session): BattlePhase {
  if (s.summary) {
    return 'finished';
  }
  if (s.lost || !s.meta) {
    return s.lost ? 'idle' : 'lobby';
  }
  switch (s.meta.status) {
    case 'waiting':
      return 'lobby';
    case 'countdown':
      return 'countdown';
    case 'question':
      return 'question';
    case 'reveal': {
      const startedAt = s.meta.phaseStartedAt ?? 0;
      return serverNow() < startedAt + QUESTION_REVEAL_MS ? 'question' : 'round';
    }
    case 'finished':
      // Until the results arrive, stay on the last round's results.
      return 'round';
    case 'cancelled':
      return 'cancelled';
    default:
      return 'lobby';
  }
}

function myAnswerIndex(s: Session): number | null {
  const index = s.meta?.currentIndex;
  if (index === null || index === undefined) {
    return null;
  }
  if (s.myAnswer && s.myAnswer.questionIndex === index) {
    return s.myAnswer.optionIndex;
  }
  const status = s.meta?.status;
  // Answered on another launch of the app: locked, but we don't know which tile.
  if ((status === 'question' || status === 'reveal') && s.players[s.userId]?.answeredCurrent) {
    return -1;
  }
  return null;
}

const actions: BattleActions = {
  start: () => void runStart(),
  answer: (optionIndex: number) => void runAnswer(optionIndex),
  leave: () => void runLeave(),
  rematch: () => runRematch(),
  // The backend has no endpoint for swapping a lobby's deck (canChangeDeck is false).
  changeDeck: () => undefined,
  updateSettings: (settings: BattleSettings) => void runUpdateSettings(settings),
};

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
  canChangeDeck: false,
  actions,
};

function buildSnapshot(): UseBattleResult {
  const s = session;
  if (!s || !s.meta) {
    return s ? { ...IDLE, phase: derivePhase(s), notice: s.notice } : IDLE;
  }
  const meta = s.meta;
  const phase = derivePhase(s);
  const players = sortedPlayerIds(s).map((id) => toPlayer(s, id));
  const index = meta.currentIndex ?? 0;
  const inGame = meta.status === 'question' || meta.status === 'reveal';

  let phaseEndsAt: number | null = null;
  if (phase === 'countdown' || (phase === 'question' && meta.status === 'question') || phase === 'round') {
    phaseEndsAt = meta.phaseEndsAt ?? null;
  }

  const showQuestion =
    s.question !== null && s.questionIndex === index && (phase === 'question' || phase === 'round');

  return {
    meta: {
      id: s.battleId,
      code: meta.code,
      // Only the host knows the deck id (RTDB and non-host responses omit it); others tint by title.
      deck: {
        id: meta.hostId === s.userId ? s.deckId : null,
        title: meta.deckTitle,
        questionCount: meta.deckQuestionCount,
      },
      questionCount: meta.questionCount,
      secondsPerQuestion: meta.secondsPerQuestion,
      deckQuestionCount: meta.deckQuestionCount,
      maxPlayers: MAX_PLAYERS,
      hostId: meta.hostId,
    },
    phase,
    players,
    me: players.find((p) => p.isMe) ?? null,
    isHost: meta.hostId === s.userId,
    questionIndex: index,
    currentQuestion:
      showQuestion && s.question
        ? {
            id: `${s.battleId}-${index}`,
            index,
            text: s.question.text,
            options: s.question.options ?? [],
            difficulty: toDifficulty(s.question.difficulty),
          }
        : null,
    phaseEndsAt,
    myAnswer: myAnswerIndex(s),
    answeredPlayerIds: inGame ? Object.keys(s.players).filter((id) => s.players[id].answeredCurrent) : [],
    reveal: buildReveal(s),
    summary: s.summary,
    answerFailed: s.myAnswer?.questionIndex === index && s.myAnswer.status === 'failed',
    connection: s.connection,
    notice: s.notice,
    canChangeDeck: false,
    actions,
  };
}

snapshot = buildSnapshot();

/** Over (or left) on this device: clear the saved id and never resume it this run. */
function forgetBattle(s: Session) {
  endedBattleIds.add(s.battleId);
  clearActiveBattle(s.battleId);
}

// ---- results -----------------------------------------------------------------------------------

function summaryFromResults(s: Session, results: BattleResultsResponse): BattleSummary {
  const lastIndex = Math.max(0, (s.meta?.questionCount ?? results.questionCount) - 1);
  const standings: LeaderboardEntry[] = [...results.ranking]
    .sort((a, b) => a.rank - b.rank)
    .map((r, i) => {
      const live = s.players[r.userId];
      const isMe = r.userId === s.userId;
      return {
        playerId: r.userId,
        name: isMe ? 'You' : r.name,
        initials: live?.initials || nameInitials(r.name),
        seat: live?.seat ?? i,
        isMe,
        rank: r.rank,
        previousRank: previousRankFor(s, r.userId, lastIndex),
        score: r.score,
        pointsThisRound: live?.lastPoints ?? 0,
        result: resultOf(live),
        correct: r.correctCount,
      };
    });
  const mine = results.ranking.find((r) => r.userId === s.userId);
  const questions: Question[] = [...results.questions]
    .sort((a, b) => a.index - b.index)
    .map((q) => ({
      id: q.questionId,
      deckId: s.deckId ?? '',
      questionText: q.text,
      options: q.options,
      correctAnswer: q.correctAnswer,
      topicTag: '',
      difficulty: toDifficulty(q.difficulty),
    }));
  const answers: ScoredQuizAnswer[] = [...results.questions]
    .sort((a, b) => a.index - b.index)
    .map((q) => ({ questionId: q.questionId, selectedOption: q.yourAnswer, isCorrect: q.yourCorrect }));
  return {
    myRank: mine?.rank ?? standings.findIndex((e) => e.isMe) + 1,
    correct: mine?.correctCount ?? 0,
    total: results.questionCount || questions.length,
    avgAnswerSeconds: mine?.avgAnswerMs === null || mine?.avgAnswerMs === undefined ? null : mine.avgAnswerMs / 1000,
    bestStreak: mine?.bestStreak ?? 0,
    standings,
    review: { questions, answers },
  };
}

/** If the results endpoint can't be reached: the podium from the live totals, without a review. */
function summaryFromPlayers(s: Session): BattleSummary {
  const lastIndex = Math.max(0, (s.meta?.questionCount ?? 1) - 1);
  const standings = rankOrder(s).map((id) => leaderboardEntry(s, id, lastIndex));
  const me = s.players[s.userId];
  return {
    myRank: me?.rank || standings.findIndex((e) => e.isMe) + 1,
    correct: me?.correctCount ?? 0,
    total: s.meta?.questionCount ?? 0,
    avgAnswerSeconds: null,
    bestStreak: 0,
    standings,
    review: { questions: [], answers: [] },
  };
}

async function loadResults(s: Session) {
  if (s.resultsRequested) {
    return;
  }
  s.resultsRequested = true;
  for (const delay of RESULTS_RETRY_DELAYS_MS) {
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    if (session !== s) {
      return;
    }
    try {
      const results = await getBattleResults(s.battleId);
      if (session !== s) {
        return;
      }
      s.summary = summaryFromResults(s, results);
      break;
    } catch (err) {
      if (__DEV__) {
        console.log('[battle] results not ready', errorStatus(err) ?? (err as Error)?.message);
      }
    }
  }
  if (session !== s) {
    return;
  }
  if (!s.summary) {
    s.summary = summaryFromPlayers(s);
  }
  // The battle is over: stop listening and forget it; the summary stays for the podium.
  detachListeners(s, { presence: 'cancel' });
  forgetBattle(s);
  emit();
}

// ---- listeners ---------------------------------------------------------------------------------

function scheduleRevealFlip(s: Session) {
  if (s.revealTimer) {
    clearTimeout(s.revealTimer);
    s.revealTimer = null;
  }
  if (s.meta?.status !== 'reveal') {
    return;
  }
  const flipAt = (s.meta.phaseStartedAt ?? 0) + QUESTION_REVEAL_MS;
  const wait = flipAt - serverNow();
  if (wait > 0) {
    s.revealTimer = setTimeout(() => {
      s.revealTimer = null;
      emit();
    }, wait + 20);
  }
}

function watchQuestion(s: Session, index: number) {
  s.questionUnsubscribers.forEach((off) => off());
  s.questionUnsubscribers = [];
  s.questionIndex = index;
  s.question = null;
  s.reveal = null;
  const db = firebaseDb();
  const base = `battles/${s.battleId}`;
  s.questionUnsubscribers.push(
    onValue(
      ref(db, `${base}/questions/${index}`),
      (snap) => {
        if (session === s && s.questionIndex === index) {
          s.question = (snap.val() as RtdbBattleQuestion | null) ?? null;
          emit();
        }
      },
      (err) => listenerFailed(s, 'question', err)
    ),
    onValue(
      ref(db, `${base}/reveal/${index}`),
      (snap) => {
        if (session === s && s.questionIndex === index) {
          s.reveal = (snap.val() as RtdbBattleReveal | null) ?? null;
          emit();
        }
      },
      (err) => listenerFailed(s, 'reveal', err)
    )
  );
}

function onMeta(s: Session, meta: RtdbBattleMeta | null) {
  if (!meta) {
    // The node was deleted (cleanup after the battle) or never existed.
    if (s.meta && !s.summary) {
      s.lost = true;
      detachListeners(s, { presence: 'cancel' });
      forgetBattle(s);
    }
    emit();
    return;
  }
  const previous = s.meta;
  s.meta = meta;

  const index = meta.currentIndex;
  if (index !== null && index !== undefined && index !== s.questionIndex) {
    watchQuestion(s, index);
  }
  // Ranks as the question opens = the ranks after the previous reveal.
  if (
    meta.status === 'question' &&
    index !== null &&
    index !== undefined &&
    s.ranksAtStart?.questionIndex !== index &&
    (previous?.status !== 'question' || previous.currentIndex !== index)
  ) {
    s.ranksAtStart = {
      questionIndex: index,
      ranks: Object.fromEntries(Object.entries(s.players).map(([id, p]) => [id, p.rank || 1])),
    };
  }

  scheduleRevealFlip(s);

  if (meta.status === 'finished') {
    loadResults(s);
  } else if (meta.status === 'cancelled') {
    detachListeners(s, { presence: 'cancel' });
    forgetBattle(s);
  }
  emit();
}

/** We're no longer in this battle (removed, or it was deleted): stop and forget it. */
function markLost(s: Session) {
  s.lost = true;
  detachListeners(s, { presence: 'cancel' });
  forgetBattle(s);
  emit();
}

/**
 * An RTDB listener (or the presence write, or the Firebase sign-in) failed, usually with
 * permission_denied just after create/join. While a battle screen is open: tear the RTDB side
 * down, poll the snapshot over REST, and re-attach everything after 0.5 / 1 / 2 / 4 s. Only when
 * every try has failed is the user told; polling then carries on as the fallback.
 */
function listenerFailed(s: Session, what: string, err: unknown) {
  if (session !== s || !s.attached || s.lost) {
    return;
  }
  if (s.attachRetryTimer) {
    // Several listeners fail together: one retry covers them all.
    return;
  }
  const reason = err instanceof Error ? err.message : String(err);
  disconnectRtdb(s);
  startPolling(s);

  if (s.attachRetries >= ATTACH_RETRY_DELAYS_MS.length) {
    if (!s.rtdbGaveUp) {
      s.rtdbGaveUp = true;
      if (__DEV__) {
        console.log(`[battle] ${what} failed (${reason}); giving up on live updates, polling instead`);
      }
      showNotice(LIVE_UPDATES_FAILED_MESSAGE);
    }
    return;
  }
  const delay = ATTACH_RETRY_DELAYS_MS[s.attachRetries];
  s.attachRetries += 1;
  if (__DEV__) {
    console.log(
      `[battle] ${what} failed (${reason}); retry ${s.attachRetries}/${ATTACH_RETRY_DELAYS_MS.length} in ${delay} ms`
    );
  }
  s.attachRetryTimer = setTimeout(() => {
    s.attachRetryTimer = null;
    if (session === s && s.attached && !s.lost) {
      connectRtdb(s);
    }
  }, delay);
}

function markHealthy(s: Session, gen: number, part: keyof Session['rtdbHealthy']) {
  if (s.rtdbGen !== gen || s.rtdbHealthy[part]) {
    return;
  }
  s.rtdbHealthy[part] = true;
  const { meta, players, presence } = s.rtdbHealthy;
  if (meta && players && presence) {
    if (__DEV__) {
      console.log('[battle] listeners attached');
    }
    s.attachRetries = 0;
    s.rtdbGaveUp = false;
    stopPolling(s);
  }
}

function startPolling(s: Session) {
  if (s.pollTimer) {
    return;
  }
  s.pollTimer = setInterval(() => {
    if (session !== s || !s.attached || s.lost) {
      stopPolling(s);
      return;
    }
    refreshSnapshot(s).catch((err) => {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      // No longer a player here, or the battle is gone.
      if (status === 403 || status === 404) {
        markLost(s);
      }
    });
  }, POLL_INTERVAL_MS);
}

function stopPolling(s: Session) {
  if (s.pollTimer) {
    clearInterval(s.pollTimer);
    s.pollTimer = null;
  }
}

/** Starts listening while a battle screen is open (connectRtdb does the Firebase part). */
function attachListeners(s: Session) {
  if (s.attached) {
    return;
  }
  s.attached = true;
  s.attachRetries = 0;
  s.rtdbGaveUp = false;

  // Back from the background: re-read the snapshot (and the clock); listeners catch up themselves.
  s.appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active' && session === s && s.attached) {
      refreshSnapshot(s).catch(() => undefined);
    }
  });

  connectRtdb(s);
}

/** Signs in to Firebase as this user (checking the uid), then attaches the RTDB listeners. */
function connectRtdb(s: Session) {
  disconnectRtdb(s);
  const gen = s.rtdbGen;
  s.rtdbHealthy = { meta: false, players: false, presence: false };
  ensureFirebaseSignIn(s.userId).then(
    () => {
      if (session === s && s.attached && !s.lost && s.rtdbGen === gen) {
        subscribeRtdb(s, gen);
      }
    },
    (err) => {
      if (s.rtdbGen === gen) {
        listenerFailed(s, 'Firebase sign-in', err);
      }
    }
  );
}

function subscribeRtdb(s: Session, gen: number) {
  const db = firebaseDb();
  const base = `battles/${s.battleId}`;

  s.unsubscribers.push(
    onValue(
      ref(db, `${base}/meta`),
      (snap) => {
        if (session !== s || s.rtdbGen !== gen) {
          return;
        }
        markHealthy(s, gen, 'meta');
        const meta = snap.val() as RtdbBattleMeta | null;
        if (!meta && !s.rtdbMetaSeen) {
          // The backend writes the node just after its transaction: wait for it.
          return;
        }
        s.rtdbMetaSeen = true;
        onMeta(s, meta);
      },
      (err) => listenerFailed(s, 'meta listener', err)
    ),
    onValue(
      ref(db, `${base}/players`),
      (snap) => {
        if (session === s && s.rtdbGen === gen) {
          markHealthy(s, gen, 'players');
          s.players = (snap.val() as Record<string, RtdbBattlePlayer> | null) ?? {};
          emit();
        }
      },
      (err) => listenerFailed(s, 'players listener', err)
    )
  );

  // Presence: connected=true now and whenever the connection comes back; false when it drops.
  const presenceRef = ref(db, `${base}/players/${s.userId}/connected`);
  s.presenceRef = presenceRef;
  s.unsubscribers.push(
    onValue(ref(db, '.info/connected'), (snap) => {
      if (session !== s || s.rtdbGen !== gen) {
        return;
      }
      if (snap.val() === true) {
        s.everConnected = true;
        s.connection = 'online';
        onDisconnect(presenceRef)
          .set(false)
          .then(() => set(presenceRef, true))
          .then(() => markHealthy(s, gen, 'presence'))
          .catch((err) => {
            if (s.rtdbGen === gen) {
              listenerFailed(s, 'presence', err);
            }
          });
      } else if (s.everConnected) {
        s.connection = 'reconnecting';
      }
      emit();
    })
  );

  if (s.questionIndex !== null) {
    const index = s.questionIndex;
    s.questionIndex = null;
    watchQuestion(s, index);
  }
}

/** Removes the RTDB listeners and the presence hook, but keeps the session attached. */
function disconnectRtdb(s: Session) {
  s.rtdbGen += 1;
  s.unsubscribers.forEach((off) => off());
  s.unsubscribers = [];
  s.questionUnsubscribers.forEach((off) => off());
  s.questionUnsubscribers = [];
  if (s.presenceRef) {
    onDisconnect(s.presenceRef).cancel().catch(() => undefined);
    s.presenceRef = null;
  }
}

function detachListeners(s: Session, options: { presence: 'cancel' | 'offline' }) {
  if (s.attachRetryTimer) {
    clearTimeout(s.attachRetryTimer);
    s.attachRetryTimer = null;
  }
  stopPolling(s);
  s.rtdbGen += 1;
  s.unsubscribers.forEach((off) => off());
  s.unsubscribers = [];
  s.questionUnsubscribers.forEach((off) => off());
  s.questionUnsubscribers = [];
  if (s.revealTimer) {
    clearTimeout(s.revealTimer);
    s.revealTimer = null;
  }
  s.appStateSub?.remove();
  s.appStateSub = null;
  if (s.presenceRef) {
    const presenceRef = s.presenceRef;
    onDisconnect(presenceRef).cancel().catch(() => undefined);
    if (options.presence === 'offline') {
      // Still in the battle but not watching it: tell the server not to wait for us.
      set(presenceRef, false).catch(() => undefined);
    }
    s.presenceRef = null;
  }
  s.attached = false;
  s.connection = 'online';
}

function applySnapshot(s: Session, data: BattleSnapshotResponse) {
  s.players = data.players ?? {};
  onMeta(s, data.meta);
}

async function refreshSnapshot(s: Session): Promise<BattleSnapshotResponse> {
  const sentAt = Date.now();
  const data = await getBattleSnapshot(s.battleId);
  recordServerTime(data.serverTime, sentAt, Date.now());
  if (session === s) {
    applySnapshot(s, data);
  }
  return data;
}

function newSession(battleId: string, userId: string, deckId: string | null): Session {
  return {
    battleId,
    userId,
    deckId,
    meta: null,
    players: {},
    questionIndex: null,
    question: null,
    reveal: null,
    ranksAtStart: null,
    myAnswer: null,
    summary: null,
    resultsRequested: false,
    connection: 'online',
    everConnected: false,
    notice: null,
    lost: false,
    rtdbMetaSeen: false,
    attachRetries: 0,
    attachRetryTimer: null,
    rtdbGen: 0,
    rtdbHealthy: { meta: false, players: false, presence: false },
    rtdbGaveUp: false,
    pollTimer: null,
    attached: false,
    unsubscribers: [],
    questionUnsubscribers: [],
    presenceRef: null,
    revealTimer: null,
    appStateSub: null,
  };
}

/** Replaces any current session with this battle, loads its snapshot and starts listening. */
async function enterBattle(
  battleId: string,
  userId: string,
  deckId: string | null,
  prefetched?: BattleSnapshotResponse
): Promise<Session> {
  // Only a live session for this same battle is kept (e.g. resuming after an unmount).
  const reusable =
    session?.battleId === battleId &&
    !session.summary &&
    !session.lost &&
    session.meta?.status !== 'finished' &&
    session.meta?.status !== 'cancelled';
  if (session && !reusable) {
    detachListeners(session, { presence: 'cancel' });
    session = null;
  }
  // Joined again on purpose (e.g. re-entered the code): resumable again.
  endedBattleIds.delete(battleId);
  const s = session ?? newSession(battleId, userId, deckId);
  s.deckId = s.deckId ?? deckId;
  session = s;
  await saveActiveBattle({ battleId, userId, deckId: s.deckId });
  if (prefetched) {
    applySnapshot(s, prefetched);
  } else {
    // Fill the screens before the first RTDB event; listeners keep it current from here.
    await refreshSnapshot(s).catch(() => undefined);
  }
  attachListeners(s);
  emitNow();
  return s;
}

/** Forgets the current battle on this device (listeners off, saved id cleared). */
function endLocally(s: Session) {
  detachListeners(s, { presence: 'cancel' });
  forgetBattle(s);
  if (session === s) {
    session = null;
  }
  emitNow();
}

// ---- actions -----------------------------------------------------------------------------------

async function runStart() {
  const s = session;
  if (!s || s.meta?.status !== 'waiting' || s.meta.hostId !== s.userId) {
    return;
  }
  try {
    await startBattle(s.battleId);
  } catch (err) {
    showNotice(describeBattleError(err));
  }
}

async function runUpdateSettings(settings: BattleSettings) {
  const s = session;
  if (!s || s.meta?.status !== 'waiting' || s.meta.hostId !== s.userId) {
    return;
  }
  try {
    const next = clampBattleSettings(settings, s.meta.deckQuestionCount);
    await updateBattleSettings(s.battleId, next);
    // RTDB meta updates everyone's lobby, including ours.
  } catch (err) {
    showNotice(describeBattleError(err));
  }
}

async function runAnswer(optionIndex: number) {
  const s = session;
  const meta = s?.meta;
  if (!s || !meta || meta.status !== 'question' || meta.currentIndex === null || meta.currentIndex === undefined) {
    return;
  }
  const questionIndex = meta.currentIndex;
  const option = s.question?.options?.[optionIndex];
  if (option === undefined || myAnswerIndex(s) !== null) {
    return; // Locked already, or the question isn't loaded.
  }
  // Optimistic: locked the moment it's tapped.
  const answer: LocalAnswer = { questionIndex, optionIndex, status: 'sending' };
  s.myAnswer = answer;
  emitNow();

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await answerBattleQuestion(s.battleId, questionIndex, option);
      answer.status = 'sent';
      emit();
      return;
    } catch (err) {
      if (errorStatus(err) === 409) {
        // Too late / already answered: the lock stays, the toast says why.
        answer.status = 'sent';
        showNotice(answerRejectedMessage(err));
        return;
      }
      if (!isNetworkError(err) || attempt === 1) {
        answer.status = 'failed';
        emit();
        return;
      }
      // Network failure: one retry.
    }
  }
}

async function runLeave() {
  const s = session;
  if (!s) {
    return;
  }
  const status = s.meta?.status;
  const over = !!s.summary || status === 'finished' || status === 'cancelled' || s.lost;
  endLocally(s);
  if (!over) {
    leaveBattle(s.battleId).catch((err) => {
      if (__DEV__) {
        console.log('[battle] leave failed', errorStatus(err) ?? (err as Error)?.message);
      }
    });
  }
}

async function runRematch(): Promise<RematchResult> {
  const s = session;
  if (!s || !s.meta) {
    return { kind: 'joinNewCode' };
  }
  const isHost = s.meta.hostId === s.userId;
  // Host-only: only the host has the deck id to create the new battle from.
  const deckId = isHost ? s.deckId : null;
  const deck: BattleDeckRef | null = deckId
    ? { id: deckId, title: s.meta.deckTitle, questionCount: s.meta.deckQuestionCount }
    : null;
  const settings: BattleSettings = {
    questionCount: s.meta.questionCount,
    secondsPerQuestion: s.meta.secondsPerQuestion,
  };
  const profile: BattleProfile = { userId: s.userId, username: '' };
  if (!isHost || !deck) {
    endLocally(s);
    return { kind: 'joinNewCode' };
  }
  // The new battle replaces this one; if creating it fails, the podium stays as it was.
  const battleId = await realBattleService.createBattle(deck, profile, settings);
  return { kind: 'hosting', battleId };
}

// ---- service -----------------------------------------------------------------------------------

export const realBattleService: BattleService = {
  createBattle: async (deck, me, settings) => {
    await ensureFirebaseSignIn(me.userId);
    const chosen = clampBattleSettings(
      settings ?? DEFAULT_BATTLE_SETTINGS,
      deck.questionCount ?? DEFAULT_BATTLE_SETTINGS.questionCount
    );
    const info = await createBattleRequest({ deckId: deck.id, ...chosen });
    await enterBattle(info.battleId, me.userId, info.deckId ?? deck.id);
    return info.battleId;
  },

  joinBattle: async (code, me) => {
    await ensureFirebaseSignIn(me.userId);
    const info = await joinBattleRequest(code.trim().toUpperCase());
    await enterBattle(info.battleId, me.userId, info.deckId ?? null);
    return info.battleId;
  },

  resumeSavedBattle: async (me): Promise<ResumableBattle | null> => {
    if (session && session.userId === me.userId && (session.attached || session.summary)) {
      return { battleId: session.battleId, phase: derivePhase(session) };
    }
    const saved = await readActiveBattle();
    if (!saved) {
      return null;
    }
    if (saved.userId !== me.userId || endedBattleIds.has(saved.battleId)) {
      await clearActiveBattle(saved.battleId);
      return null;
    }
    await ensureFirebaseSignIn(me.userId);
    let data: BattleSnapshotResponse;
    try {
      const sentAt = Date.now();
      data = await getBattleSnapshot(saved.battleId);
      recordServerTime(data.serverTime, sentAt, Date.now());
    } catch (err) {
      const status = errorStatus(err);
      if (status === 403 || status === 404) {
        // Gone, or we're no longer in it.
        await clearActiveBattle(saved.battleId);
        return null;
      }
      throw err;
    }
    if (data.meta.status === 'finished' || data.meta.status === 'cancelled') {
      await clearActiveBattle(saved.battleId);
      return null;
    }
    const s = await enterBattle(saved.battleId, me.userId, saved.deckId, data);
    return { battleId: s.battleId, phase: derivePhase(s) };
  },

  isAttached: () => !!session?.attached,

  endSession: async () => {
    if (session) {
      endLocally(session);
    }
    await clearActiveBattle();
    await signOutOfFirebase();
  },
};

// ---- hook --------------------------------------------------------------------------------------

function subscribe(listener: () => void) {
  listeners.add(listener);
  subscriberCount += 1;
  if (detachTimer) {
    clearTimeout(detachTimer);
    detachTimer = null;
  }
  // A screen is showing the battle again after every one unmounted: listen again.
  if (session && !session.attached && !session.summary && !session.lost && session.meta) {
    const status = session.meta.status;
    if (status !== 'finished' && status !== 'cancelled') {
      attachListeners(session);
      refreshSnapshot(session).catch(() => undefined);
    }
  }
  return () => {
    listeners.delete(listener);
    subscriberCount -= 1;
    if (subscriberCount === 0) {
      // Screens swap with replace, so wait a moment before treating it as unmounted.
      detachTimer = setTimeout(() => {
        detachTimer = null;
        if (subscriberCount === 0 && session?.attached) {
          detachListeners(session, { presence: 'offline' });
        }
      }, DETACH_GRACE_MS);
    }
  };
}

function getSnapshot() {
  return snapshot;
}

/** Same interface as the mock: the battle with this id, or IDLE if this device isn't in it. */
export function useRealBattle(battleId: string): UseBattleResult {
  const current = useSyncExternalStore(subscribe, getSnapshot);
  return current.meta?.id === battleId ? current : IDLE;
}

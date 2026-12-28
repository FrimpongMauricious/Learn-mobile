// @ts-check
/**
 * Dev-only battle bot: plays real Battle Mode as extra players against the real backend and
 * Firebase, exactly like a phone (REST for actions, RTDB for state). See README.md.
 *
 *   npm run bot -- <JOIN_CODE> [--bots 3] [--accuracy 0.6] [--min 2] [--max 10]
 *   npm run bot -- --host [deckId] [--bots 2] [--questions 5] [--seconds 15]
 *
 * Uses only the public values the app itself uses (learn-mobile/.env); no secrets.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { deleteApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken } from 'firebase/auth';
import { get, getDatabase, goOffline, onDisconnect, onValue, ref, set } from 'firebase/database';

// ---- constants -----------------------------------------------------------------------------------

/** Dev-only password shared by the bot accounts (bot{i}@learn.dev). Not a secret: local test users. */
const BOT_PASSWORD = 'learn-bot-dev-password';
const BOT_NAMES = ['Ama', 'Kojo', 'Esi', 'Yaw', 'Akosua'];
const DEMO_DECK_TITLE = 'Battle bot demo deck';
const META_RETRY_MS = 1000;
const META_MAX_RETRIES = 8;
/** Answers land this long before the deadline at the latest (the server allows 300 ms grace). */
const DEADLINE_MARGIN_MS = 600;

/**
 * Correct answers by question text, only when a bot legitimately knows them: in --host mode the
 * hosting bot owns the deck and reads its questions (GET /api/decks/{id}/questions is owner-only).
 * When joining someone else's battle it stays null and every bot just guesses.
 * @type {Map<string, string> | null}
 */
let answerKey = null;

// ---- arguments -----------------------------------------------------------------------------------

const USAGE = `Usage:
  npm run bot -- <JOIN_CODE> [--bots 1-5] [--accuracy 0.6] [--min 2] [--max 10]
  npm run bot -- --host [deckId] [--bots 1-5] [--questions 10] [--seconds 15] [--accuracy 0.6] [--min 2] [--max 10]
Options:
  --backend <url>   override the backend URL (default: EXPO_PUBLIC_BACKEND_URL, else http://localhost:8080)`;

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {{ code: string | null, host: boolean, deckId: string | null, bots: number, accuracy: number, min: number, max: number, questions: number | null, seconds: number | null, backend: string | null }} */
  const opts = {
    code: null, host: false, deckId: null, bots: 1, accuracy: 0.6, min: 2, max: 10,
    questions: null, seconds: null, backend: null,
  };
  const num = (/** @type {string} */ flag, /** @type {string | undefined} */ value) => {
    const n = Number(value);
    if (value === undefined || !Number.isFinite(n)) {
      fail(`${flag} needs a number.\n\n${USAGE}`);
    }
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '--bots': opts.bots = num(arg, argv[++i]); break;
      case '--accuracy': opts.accuracy = num(arg, argv[++i]); break;
      case '--min': opts.min = num(arg, argv[++i]); break;
      case '--max': opts.max = num(arg, argv[++i]); break;
      case '--questions': opts.questions = num(arg, argv[++i]); break;
      case '--seconds': opts.seconds = num(arg, argv[++i]); break;
      case '--backend': opts.backend = argv[++i] ?? fail(`--backend needs a URL.\n\n${USAGE}`); break;
      case '--host':
        opts.host = true;
        // Optional deck id right after --host.
        if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
          opts.deckId = argv[++i];
        }
        break;
      case '-h':
      case '--help':
        console.log(USAGE);
        process.exit(0);
        break;
      default:
        if (arg.startsWith('--')) {
          fail(`Unknown option ${arg}.\n\n${USAGE}`);
        }
        opts.code = arg.trim().toUpperCase();
    }
  }
  if (!opts.host && !opts.code) {
    fail(`Give a join code, or --host.\n\n${USAGE}`);
  }
  if (!Number.isInteger(opts.bots) || opts.bots < 1 || opts.bots > 5) {
    fail('--bots must be a whole number from 1 to 5.');
  }
  if (opts.accuracy < 0 || opts.accuracy > 1) {
    fail('--accuracy must be between 0 and 1.');
  }
  if (opts.min < 0 || opts.max < opts.min) {
    fail('--min and --max must be seconds with 0 <= min <= max.');
  }
  return opts;
}

/** @param {string} message @returns {never} */
function fail(message) {
  console.error(message);
  process.exit(1);
}

// ---- config from learn-mobile/.env ---------------------------------------------------------------

const here = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(here, '../../.env');

function readEnv() {
  try {
    return parseEnv(readFileSync(envPath, 'utf8'));
  } catch {
    return fail(`Couldn't read ${envPath}. Copy .env.example to .env and fill it in.`);
  }
}

/** @param {Record<string, string | undefined>} env */
function firebaseConfig(env) {
  const config = {
    apiKey: env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.EXPO_PUBLIC_FIREBASE_APP_ID,
    databaseURL: env.EXPO_PUBLIC_FIREBASE_DATABASE_URL,
  };
  const missing = Object.entries(config).filter(([, v]) => !v?.trim()).map(([k]) => k);
  if (missing.length > 0) {
    fail(`Missing Firebase values in .env: ${missing.join(', ')} (the EXPO_PUBLIC_FIREBASE_* variables).`);
  }
  return config;
}

/** True if anything answers HTTP at this base URL in time. @param {string} base @param {number} [timeoutMs] */
async function reachable(base, timeoutMs = 2500) {
  try {
    await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch {
    return false;
  }
}

/** @param {Record<string, string | undefined>} env @param {string | null} override */
async function pickBackend(env, override) {
  // Same switch as the app: remote (default) uses EXPO_PUBLIC_BACKEND_URL as-is, no localhost fallback.
  const remote = (env.EXPO_PUBLIC_API_MODE ?? '').trim().toLowerCase() !== 'local';
  if (remote && !override) {
    const url = (env.EXPO_PUBLIC_BACKEND_URL ?? '').trim().replace(/\/+$/, '');
    if (!url) {
      return fail('EXPO_PUBLIC_API_MODE is remote but EXPO_PUBLIC_BACKEND_URL is not set in .env.');
    }
    // A sleeping free-tier server can take about a minute to wake: wait for it once, up to 75 s.
    console.log(`Backend (remote): ${url}`);
    const slow = setTimeout(() => console.log('(waking up the backend… this can take up to a minute)'), 3000);
    const up = await reachable(url, 75_000);
    clearTimeout(slow);
    return up ? url : fail(`The backend at ${url} didn't answer within 75 s. Try again in a moment.`);
  }
  const candidates = [override, env.EXPO_PUBLIC_BACKEND_URL, 'http://localhost:8080']
    .filter((u) => !!u)
    .map((u) => /** @type {string} */ (u).replace(/\/+$/, ''));
  for (const url of [...new Set(candidates)]) {
    if (await reachable(url)) {
      return url;
    }
    console.log(`(backend not reachable at ${url})`);
  }
  return fail('No backend reachable. Start it on port 8080, or pass --backend <url>.');
}

// ---- REST ------------------------------------------------------------------------------------------

class ApiError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let BACKEND = '';

/**
 * @param {string} method
 * @param {string} path
 * @param {{ body?: unknown, token?: string }} [options] token: the access token, sent as a Bearer header
 * @returns {Promise<any>}
 */
async function api(method, path, { body, token } = {}) {
  const url = new URL(BACKEND + path);
  /** @type {Record<string, string>} */
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new ApiError(0, `network error (${/** @type {Error} */ (err).message})`);
  }
  const text = await res.text();
  /** @type {any} */
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const message = (data && (data.message || data.error)) || `HTTP ${res.status}`;
    throw new ApiError(res.status, typeof message === 'string' ? message : JSON.stringify(message));
  }
  return data;
}

// ---- saved sessions ------------------------------------------------------------------------------

/**
 * Each bot's latest refresh token, so the next run refreshes instead of logging in again (logins are
 * rate-limited per IP). Keyed by backend URL and bot email. Git-ignored; holds dev bot tokens only.
 */
const SESSIONS_PATH = resolve(here, '.sessions.json');

/** @type {Record<string, string> | null} */
let savedSessions = null;

/** @returns {Record<string, string>} */
function loadSessions() {
  if (savedSessions === null) {
    try {
      const parsed = JSON.parse(readFileSync(SESSIONS_PATH, 'utf8'));
      savedSessions = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      savedSessions = {};
    }
  }
  return /** @type {Record<string, string>} */ (savedSessions);
}

/** @param {string} email */
const sessionKey = (email) => `${BACKEND} ${email}`;

/** @param {string} email @returns {string | null} */
function savedRefreshToken(email) {
  const token = loadSessions()[sessionKey(email)];
  return typeof token === 'string' && token ? token : null;
}

/** Saves (or with null, forgets) a bot's refresh token. @param {string} email @param {string | null} token */
function saveRefreshToken(email, token) {
  const sessions = loadSessions();
  if (token) {
    sessions[sessionKey(email)] = token;
  } else {
    delete sessions[sessionKey(email)];
  }
  try {
    // Synchronous, so bots refreshing at the same moment never interleave partial writes.
    writeFileSync(SESSIONS_PATH, `${JSON.stringify(sessions, null, 2)}\n`, { mode: 0o600 });
  } catch (err) {
    console.log(`(could not save ${SESSIONS_PATH}: ${/** @type {Error} */ (err).message})`);
  }
}

// ---- helpers -----------------------------------------------------------------------------------------

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** @param {number} min @param {number} max */
const randomBetween = (min, max) => min + Math.random() * (max - min);
/** @param {unknown} err */
const reason = (err) => (err instanceof ApiError ? `${err.status} ${err.message}` : String(err));

const SAMPLE_QUESTIONS = [
  ['Which scheduling algorithm gives each process a fixed time slice?', ['Round Robin', 'FCFS', 'SJF', 'Priority'], 'Round Robin', 'EASY'],
  ['What does FCFS stand for?', ['First Come First Served', 'Fast CPU First Slot', 'Fixed Cycle Fair Share', 'First Core First Stop'], 'First Come First Served', 'EASY'],
  ['Which algorithm can starve long jobs?', ['Shortest Job First', 'Round Robin', 'FCFS', 'Lottery'], 'Shortest Job First', 'MEDIUM'],
  ['A context switch saves the state of the…', ['Process', 'Disk', 'Monitor', 'Compiler'], 'Process', 'EASY'],
  ['Turnaround time is completion time minus…', ['Arrival time', 'Burst time', 'Waiting time', 'Quantum'], 'Arrival time', 'MEDIUM'],
  ['Which is non-preemptive by default?', ['FCFS', 'Round Robin', 'SRTF', 'Multilevel feedback'], 'FCFS', 'MEDIUM'],
  ['Aging is used to prevent…', ['Starvation', 'Deadlock', 'Thrashing', 'Paging'], 'Starvation', 'MEDIUM'],
  ['The convoy effect is associated with…', ['FCFS', 'SJF', 'Round Robin', 'EDF'], 'FCFS', 'HARD'],
  ['SRTF is the preemptive version of…', ['SJF', 'FCFS', 'Round Robin', 'Priority'], 'SJF', 'HARD'],
  ['A very small time quantum in Round Robin causes many…', ['Context switches', 'Page faults', 'Deadlocks', 'Interrupt storms'], 'Context switches', 'HARD'],
];

// ---- a bot ---------------------------------------------------------------------------------------------

class Bot {
  /** @param {number} index 1-based @param {ReturnType<typeof firebaseConfig>} config @param {ReturnType<typeof parseArgs>} opts */
  constructor(index, config, opts) {
    this.index = index;
    this.name = BOT_NAMES[index - 1];
    this.label = `[Bot ${this.name}]`;
    this.email = `bot${index}@learn.dev`;
    this.username = `Bot ${this.name}`;
    this.opts = opts;
    this.app = initializeApp(config, `bot-${index}`);
    this.db = getDatabase(this.app);
    /** @type {string} */ this.userId = '';
    /** @type {string} */ this.accessToken = '';
    /** @type {string} */ this.refreshToken = '';
    /** @type {string | null} */ this.battleId = null;
    this.clockOffset = 0;
    /** @type {string | null} */ this.lastPhase = null;
    /** @type {(() => void)[]} */ this.unsubscribers = [];
    /** @type {Map<number, { option: string, options: string[], how: 'aimed right' | 'aimed wrong' | 'guessed' }>} */
    this.answers = new Map();
    /** Log the full request/response of this bot's first answer only. */
    this.loggedAnswerBody = false;
    /** @type {ReturnType<typeof setTimeout> | null} */ this.answerTimer = null;
    /** @type {(status: string, bot: Bot) => void} */ this.onEnd = () => undefined;
    this.ended = false;
  }

  /** @param {string} message */
  log(message) {
    console.log(`${this.label} ${message}`);
  }

  serverNow() {
    return Date.now() + this.clockOffset;
  }

  /**
   * Reuses the saved session when there is one (refresh, then /api/users/me); otherwise logs in,
   * registering the bot account the first time.
   */
  async login() {
    const saved = savedRefreshToken(this.email);
    if (saved) {
      try {
        this.refreshToken = saved;
        await this.refresh();
        const me = await api('GET', '/api/users/me', { token: this.accessToken });
        this.userId = me.id;
        this.log('reused saved session');
        return;
      } catch (err) {
        // Backend unreachable or erroring: keep the saved token for next time and stop here.
        if (!(err instanceof ApiError) || err.status === 0 || err.status >= 500) {
          throw err;
        }
        this.log(`saved session not usable (${reason(err)}); logging in`);
        this.refreshToken = '';
        this.accessToken = '';
        saveRefreshToken(this.email, null);
      }
    }

    /** @type {{ accessToken: string, refreshToken: string, user: { id: string } }} */
    let auth;
    try {
      auth = await api('POST', '/api/auth/login', { body: { email: this.email, password: BOT_PASSWORD } });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        return fail('The backend is rate-limiting logins from this machine (10 per 15 minutes). Wait and try again.');
      }
      if (!(err instanceof ApiError) || err.status !== 401) {
        throw err;
      }
      auth = await api('POST', '/api/auth/register', {
        body: { email: this.email, username: this.username, password: BOT_PASSWORD },
      });
      this.log(`registered ${this.email}`);
    }
    this.userId = auth.user.id;
    this.accessToken = auth.accessToken;
    this.refreshToken = auth.refreshToken;
    saveRefreshToken(this.email, auth.refreshToken);
  }

  /** Swaps the refresh token for a new pair; the backend rotates it, so the new one is saved at once. */
  async refresh() {
    const pair = await api('POST', '/api/auth/refresh', { body: { refreshToken: this.refreshToken } });
    this.accessToken = pair.accessToken;
    this.refreshToken = pair.refreshToken;
    saveRefreshToken(this.email, pair.refreshToken);
  }

  /**
   * An authenticated call. Access tokens last 15 minutes: on a 401, refresh once (the backend
   * rotates the refresh token) and retry.
   * @param {string} method @param {string} path @param {{ body?: unknown }} [options]
   * @returns {Promise<any>}
   */
  async call(method, path, { body } = {}) {
    try {
      return await api(method, path, { body, token: this.accessToken });
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 401 || !this.refreshToken) {
        throw err;
      }
      await this.refresh();
      return api(method, path, { body, token: this.accessToken });
    }
  }

  async signInToFirebase() {
    const sentAt = Date.now();
    const { token, serverTime } = await this.call('GET', '/api/firebase/token');
    const receivedAt = Date.now();
    this.clockOffset = serverTime - receivedAt + (receivedAt - sentAt) / 2;
    await signInWithCustomToken(getAuth(this.app), token);
  }

  /** @param {string} code */
  async join(code) {
    const info = await this.call('POST', '/api/battles/join', { body: { code } });
    this.battleId = info.battleId;
    this.log(`joined ${info.joinCode} (${info.deckTitle}, ${info.questionCount} questions, ${info.secondsPerQuestion}s each)`);
    return info;
  }

  /** Host mode: the given deck (must belong to this bot) or this bot's demo deck. @param {string | null} deckId */
  async ensureDeck(deckId) {
    if (deckId) {
      return deckId;
    }
    /** @type {{ id: string, title: string, questionCount?: number }[]} */
    const decks = await this.call('GET', '/api/decks/mine');
    const existing = decks.find((d) => d.title === DEMO_DECK_TITLE && (d.questionCount ?? 0) >= 3);
    if (existing) {
      return existing.id;
    }
    const deck = await this.call('POST', '/api/decks', {
      body: { title: DEMO_DECK_TITLE, subject: 'CPU Scheduling', level: 'TERTIARY', sourceFileRef: 'battle-bot' },
    });
    await this.call('POST', `/api/decks/${deck.id}/questions/bulk`, {
      body: {
        questions: SAMPLE_QUESTIONS.map(([questionText, options, correctAnswer, difficulty]) => ({
          questionText, options, correctAnswer, difficulty, topicTag: 'scheduling',
        })),
      },
    });
    this.log(`created "${DEMO_DECK_TITLE}" with ${SAMPLE_QUESTIONS.length} questions`);
    return deck.id;
  }

  /** @param {string} deckId */
  async create(deckId) {
    /** @type {Record<string, number>} */
    const settings = {};
    if (this.opts.questions !== null) settings.questionCount = this.opts.questions;
    if (this.opts.seconds !== null) settings.secondsPerQuestion = this.opts.seconds;
    const info = await this.call('POST', '/api/battles', { body: { deckId, ...settings } });
    this.battleId = info.battleId;
    return info;
  }

  async start() {
    try {
      await this.call('POST', `/api/battles/${this.battleId}/start`);
      this.log('started the battle');
    } catch (err) {
      this.log(`couldn't start: ${reason(err)}`);
    }
  }

  /**
   * Presence + meta listener. The player node is written just after join returns, so retry.
   * @param {number} [attempt]
   * @returns {Promise<void>}
   */
  async attach(attempt = 0) {
    const base = `battles/${this.battleId}`;
    try {
      // A read that fails means the rules don't let us in yet.
      await get(ref(this.db, `${base}/meta`));
    } catch (err) {
      if (attempt < META_MAX_RETRIES) {
        await sleep(META_RETRY_MS);
        return this.attach(attempt + 1);
      }
      throw new Error(`couldn't read the battle from Firebase: ${/** @type {Error} */ (err).message}`);
    }

    const presence = ref(this.db, `${base}/players/${this.userId}/connected`);
    this.unsubscribers.push(
      onValue(ref(this.db, '.info/connected'), (snap) => {
        if (snap.val() === true && !this.ended) {
          onDisconnect(presence).set(false).then(() => set(presence, true)).catch(() => undefined);
        }
      })
    );
    this.unsubscribers.push(
      onValue(
        ref(this.db, `${base}/meta`),
        (snap) => this.onMeta(snap.val()),
        (err) => this.log(`meta listener stopped: ${err.message}`)
      )
    );
  }

  /** @param {any} meta */
  onMeta(meta) {
    if (!meta || this.ended) {
      return;
    }
    const index = meta.currentIndex ?? 0;
    const phaseKey = `${meta.status}:${index}`;
    if (phaseKey === this.lastPhase) {
      return;
    }
    this.lastPhase = phaseKey;
    const q = `Q${index + 1}`;
    switch (meta.status) {
      case 'waiting':
        this.log(`in the lobby (${meta.questionCount} questions, ${meta.secondsPerQuestion}s each)`);
        break;
      case 'countdown':
        this.log('countdown…');
        break;
      case 'question':
        this.log(`${q} of ${meta.questionCount} is up`);
        this.planAnswer(index, meta.phaseStartedAt, meta.phaseEndsAt).catch((err) => this.log(`${q} error: ${reason(err)}`));
        break;
      case 'reveal':
        this.reportReveal(index).catch(() => undefined);
        break;
      case 'finished':
        this.log('finished');
        this.onEnd('finished', this);
        break;
      case 'cancelled':
        this.log('the battle was cancelled');
        this.onEnd('cancelled', this);
        break;
      default:
        this.log(`status ${meta.status}`);
    }
  }

  /**
   * Host mode: read the answers of the deck this bot owns, for --accuracy aiming.
   * @param {string} deckId
   * @returns {Promise<Map<string, string> | null>}
   */
  async loadAnswerKey(deckId) {
    try {
      /** @type {{ questionText: string, correctAnswer: string, options: string[] }[]} */
      const questions = await this.call('GET', `/api/decks/${deckId}/questions`);
      const notInOptions = questions.filter((q) => !q.options.includes(q.correctAnswer));
      if (notInOptions.length > 0) {
        this.log(
          `warning: ${notInOptions.length} question(s) in this deck have a correct answer that isn't one of ` +
            `their options, so nobody can score on them (e.g. "${notInOptions[0].questionText}")`
        );
      }
      return new Map(questions.map((q) => [q.questionText, q.correctAnswer]));
    } catch (err) {
      this.log(`can't read the deck's answers (${reason(err)}); bots will guess`);
      return null;
    }
  }

  /** @param {number} index @param {number} startedAt @param {number} endsAt */
  async planAnswer(index, startedAt, endsAt) {
    const question = (await get(ref(this.db, `battles/${this.battleId}/questions/${index}`))).val();
    if (!question?.options?.length) {
      this.log(`Q${index + 1}: question not published yet, skipping`);
      return;
    }
    const wantMs = randomBetween(this.opts.min, this.opts.max) * 1000;
    const latest = endsAt - this.serverNow() - DEADLINE_MARGIN_MS;
    const delay = Math.max(0, Math.min(wantMs, latest));
    /** @type {string[]} */
    const options = question.options;
    const pickFrom = (/** @type {string[]} */ list) => list[Math.floor(Math.random() * list.length)];
    // Aim only when the answer is really known (host mode, own deck); otherwise it's a plain guess.
    const correct = answerKey?.get(question.text);
    /** @type {'aimed right' | 'aimed wrong' | 'guessed'} */
    let how = 'guessed';
    let option = pickFrom(options);
    if (correct !== undefined && options.includes(correct)) {
      const wrong = options.filter((o) => o !== correct);
      if (Math.random() < this.opts.accuracy || wrong.length === 0) {
        how = 'aimed right';
        option = correct;
      } else {
        how = 'aimed wrong';
        option = pickFrom(wrong);
      }
    }
    this.answerTimer = setTimeout(async () => {
      this.answerTimer = null;
      if (this.ended) return;
      try {
        const body = { questionIndex: index, option };
        const response = await this.call('POST', `/api/battles/${this.battleId}/answer`, { body });
        if (!this.loggedAnswerBody) {
          this.loggedAnswerBody = true;
          this.log(`answer request ${JSON.stringify(body)} -> response ${JSON.stringify(response)}`);
        }
        this.answers.set(index, { option, options, how });
        const after = ((this.serverNow() - startedAt) / 1000).toFixed(1);
        this.log(`Q${index + 1} answered '${option}' (${how}) after ${after}s`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          this.log(`Q${index + 1} answer refused (409): ${err.message}`);
        } else {
          this.log(`Q${index + 1} answer failed: ${reason(err)}`);
        }
      }
    }, delay);
  }

  /** @param {number} index */
  async reportReveal(index) {
    const base = `battles/${this.battleId}`;
    const [meSnap, revealSnap] = await Promise.all([
      get(ref(this.db, `${base}/players/${this.userId}`)),
      get(ref(this.db, `${base}/reveal/${index}`)),
    ]);
    const me = meSnap.val();
    /** @type {string | undefined} */
    const correctAnswer = revealSnap.val()?.correctAnswer;
    const answer = this.answers.get(index);
    if (!me) return;
    const how = answer ? ` (${answer.how})` : '';
    const result = !answer || me.lastAnswerMs == null ? 'no answer' : me.lastCorrect ? `correct +${me.lastPoints}` : 'wrong';
    this.log(`reveal Q${index + 1}: ${result}${how}, rank ${me.rank}, score ${me.score}`);
    this.log(`  chose ${JSON.stringify(answer?.option ?? null)}, correct ${JSON.stringify(correctAnswer ?? null)}`);
    if (answer && correctAnswer !== undefined) {
      if (!answer.options.includes(correctAnswer)) {
        this.log('  PROBLEM: the correct answer is not one of the published options; nobody can score on this question');
      } else if ((answer.option === correctAnswer) !== !!me.lastCorrect && me.lastAnswerMs != null) {
        this.log('  PROBLEM: marking disagrees with the reveal (chosen option vs correctAnswer)');
      }
    }
  }

  /** Stop listening; optionally tell the backend we left. @param {{ leave: boolean }} options */
  async shutdown({ leave }) {
    this.ended = true;
    if (this.answerTimer) clearTimeout(this.answerTimer);
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
    if (leave && this.battleId && this.userId) {
      try {
        await this.call('POST', `/api/battles/${this.battleId}/leave`);
        this.log('left the battle');
      } catch (err) {
        this.log(`leave: ${reason(err)}`);
      }
    }
    try {
      goOffline(this.db);
      await deleteApp(this.app);
    } catch {
      // Already closed.
    }
  }
}

// ---- results -------------------------------------------------------------------------------------------

/** @param {Bot} bot */
async function printResults(bot) {
  // Results are saved just after meta says finished: retry briefly.
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const results = await bot.call('GET', `/api/battles/${bot.battleId}/results`);
      console.log(`\nFinal results — ${results.deckTitle} (${results.questionCount} questions)`);
      console.table(
        results.ranking.map((/** @type {any} */ r) => ({
          rank: r.rank,
          name: r.name,
          score: r.score,
          correct: `${r.correctCount}/${results.questionCount}`,
          ...(r.left ? { note: 'left' } : {}),
        }))
      );
      return;
    } catch (err) {
      if (attempt === 5) {
        console.log(`Couldn't load results: ${reason(err)}`);
        return;
      }
      await sleep(800);
    }
  }
}

/**
 * Ends the process without process.exit() racing open sockets (that trips a libuv assertion on
 * Windows): set the code and let Node exit once handles close, with a forced exit as a backstop.
 * @param {number} code
 */
function terminate(code) {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 3000).unref();
}

/** Every bot created, so a crash can still close their Firebase apps. @type {Bot[]} */
const allBots = [];
/** Closed when exiting (host mode reads Enter from stdin). @type {import('node:readline').Interface | null} */
let stdinReader = null;

// ---- main ------------------------------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = readEnv();
  const config = firebaseConfig(env);
  BACKEND = await pickBackend(env, opts.backend);
  console.log(`Backend: ${BACKEND}\nFirebase project: ${config.projectId}\n`);

  const bots = Array.from({ length: opts.bots }, (_, i) => new Bot(i + 1, config, opts));
  allBots.push(...bots);
  let exiting = false;

  /** @param {number} code @param {{ leave: boolean }} options */
  const exit = async (code, options) => {
    if (exiting) return;
    exiting = true;
    stdinReader?.close();
    await Promise.all(bots.map((b) => b.shutdown(options)));
    terminate(code);
  };

  process.on('SIGINT', () => {
    console.log('\nCtrl+C: leaving the battle…');
    exit(0, { leave: true });
  });

  let ended = false;
  for (const bot of bots) {
    bot.onEnd = async (status, who) => {
      if (ended) return;
      ended = true;
      if (status === 'finished') {
        await printResults(who);
      } else {
        console.log('\nThe battle was cancelled.');
      }
      await exit(0, { leave: false });
    };
  }

  // Sign everyone in.
  for (const bot of bots) {
    await bot.login();
    await bot.signInToFirebase();
    bot.log(`signed in as ${bot.username}`);
  }

  let code = opts.code;
  if (opts.host) {
    const host = bots[0];
    const deckId = await host.ensureDeck(opts.deckId);
    answerKey = await host.loadAnswerKey(deckId);
    const info = await host.create(deckId);
    code = info.joinCode;
    console.log(`\n  Join code: ${code}   (${info.deckTitle}, ${info.questionCount} questions, ${info.secondsPerQuestion}s each)\n`);
    await host.attach();
  }

  for (const bot of opts.host ? bots.slice(1) : bots) {
    await bot.join(/** @type {string} */ (code));
    await bot.attach();
  }

  if (opts.host) {
    const host = bots[0];
    const wanted = bots.length + 1;
    console.log(`Waiting for you to join from your phone. Starts when ${wanted} players are in, or press Enter to start now.`);
    let started = false;
    const rl = createInterface({ input: process.stdin });
    stdinReader = rl;
    const startOnce = () => {
      if (!started) {
        started = true;
        rl.close();
        host.start();
      }
    };
    rl.on('line', startOnce);
    const offPlayers = onValue(ref(host.db, `battles/${host.battleId}/players`), (snap) => {
      const count = Object.keys(snap.val() ?? {}).length;
      if (!started && count >= wanted) {
        offPlayers();
        startOnce();
      }
    });
    host.unsubscribers.push(offPlayers);
  } else {
    console.log('\nBots are in. Start the battle from your phone (Ctrl+C makes them leave).');
  }
}

main().catch(async (err) => {
  console.error(`Battle bot stopped: ${reason(err)}`);
  stdinReader?.close();
  // Leave any battle a bot already joined, so it doesn't sit in the lobby as a ghost.
  await Promise.all(allBots.map((b) => b.shutdown({ leave: !!b.battleId })));
  terminate(1);
});

import axios from 'axios';
import { AppState, NativeEventSubscription } from 'react-native';
import {
  bulkCreateQuestions,
  createDeck,
  deleteDeck,
  getDeckParsedContent,
  getDeckQuestions,
  replaceDeckQuestions,
} from '../api/backendApi';
import { describeBackendError, isBackendTicketError, isQuotaExceeded, quotaExceededFrom } from '../api/errors';
import { FRIENDLY_ERROR_MESSAGE } from '../api/interceptors';
import {
  AI_UNAVAILABLE_MESSAGE,
  cancelJob,
  checkParserHealth,
  createGenerateJob,
  createParseJob,
  fileRejectionMessage,
  getFileRejection,
  getJob,
  getParserClientError,
  isAiUnavailableError,
  isJobNotFound,
  isParserRateLimited,
  isParserTicketError,
  isParserUnreachableError,
  isTooManyJobs,
  PARSER_RATE_LIMIT_MESSAGE,
  PARSER_UNREACHABLE_MESSAGE,
  TOO_MANY_JOBS_MESSAGE,
} from '../api/parserApi';
import { isSessionExpiredError } from '../api/session';
import {
  Deck,
  GenerateJobDetail,
  GenerateQuestionsResponse,
  Level,
  ParsedSlideFile,
  ParseJobDetail,
  ParserJob,
  PickedFile,
  Question,
  QuestionCreatePayload,
  Quota,
} from '../types';
import { contentLimitedNotice, usableQuestionPayloads } from '../utils/questionConversion';
import { acquireTicket, forgetTicket, HeldTicket, isTicketExpired, releaseTicket } from './generationTickets';

/**
 * Builds a quiz with the parser's job API and shows each step's progress:
 * health check (shown as "Connecting" only if the parser was asleep) → parse job → generate job →
 * pre-save filtering → backend save. A plain class (no React) so it can live in a provider and keep
 * running while the user switches tabs; screens read it with useQuizBuildState.
 */

export type BuildStepId = 'connecting' | 'reading' | 'writing' | 'checking' | 'saving';
export type BuildStepStatus = 'pending' | 'active' | 'done' | 'failed';

export interface BuildStep {
  id: BuildStepId;
  status: BuildStepStatus;
  /** What the active step is doing now, e.g. "Page 12 of 30". */
  liveText: string | null;
  /** How long the step took; set when done. */
  durationMs: number | null;
}

/**
 * What the failed step's button does: run again from a step, or go back to the form. 'quota': the
 * free allowance is used up (QUOTA_EXCEEDED); the screen goes back to the form and shows the limit sheet.
 */
export type BuildFailureAction = { type: 'retry'; from: BuildStepId } | { type: 'reset' } | { type: 'quota' };

export interface BuildFailure {
  step: BuildStepId;
  message: string;
  action: BuildFailureAction;
}

export interface BuildResult {
  deck: Deck;
  questions: Question[];
  /** The number of questions actually saved. */
  totalQuestions: number;
  /** Set when the content didn't have enough material for the requested count. */
  contentNotice: string | null;
}

export type BuildSource =
  | { kind: 'upload'; file: PickedFile; title: string; subject: string; level: Level; targetCount: number }
  | { kind: 'regenerate'; deck: Deck; targetCount: number };

export interface QuizBuildOptions {
  /** The signed-in user (held tickets are stored per user). */
  userId: string;
  /** A fresh quota from a ticket response or a QUOTA_EXCEEDED error. */
  onQuota?: (quota: Quota) => void;
  /** The job finished, failed or was cancelled: the quota may have changed. */
  onSettled?: () => void;
}

export interface BuildState {
  source: BuildSource;
  status: 'running' | 'failed' | 'done' | 'cancelled';
  /** The visible steps, in order. */
  steps: BuildStep[];
  /** 0–1 for the active step's bar (never goes backwards for a job); null when there's no bar. */
  progress: number | null;
  /** Polls are failing; still retrying quietly. */
  reconnecting: boolean;
  /** Time spent running before the current run (failed stretches don't count). */
  elapsedBeforeMs: number;
  /** When the current run started; null while failed or finished. */
  runningSince: number | null;
  /** False while Cancel can't undo the work (regenerate's save replaces the old questions). */
  canCancel: boolean;
  failure: BuildFailure | null;
  result: BuildResult | null;
}

export const CONNECTING_TEXT = 'Waking up the question service… up to a minute the first time';
const CHECKING_TEXT = "Making sure answers aren't easy to guess";
const JOB_LOST_MESSAGE = 'The question service restarted and lost this upload.';
const JOB_TIMEOUT_MESSAGE = 'This took too long. Please try again.';
const JOB_STOPPED_MESSAGE = 'This upload was stopped. Please try again.';
const GENERIC_FAILURE_MESSAGE = 'Something went wrong. Please try again.';
const NO_SAVED_CONTENT_MESSAGE =
  'This deck has no saved content to regenerate from. Re-upload the file to regenerate questions.';
const QUOTA_EXCEEDED_MESSAGE = "You've used today's free quizzes.";
const TICKET_REFUSED_MESSAGE = "Couldn't start making this quiz. Please try again.";
const UNREADABLE_CONTENT_MESSAGE =
  "This deck's saved content couldn't be read. Re-upload the file to regenerate questions.";

const POLL_INTERVAL_MS = 1_000;
/** After this many polls in a row with no change, poll less often. */
const UNCHANGED_POLLS_BEFORE_SLOWDOWN = 3;
const SLOW_POLL_INTERVAL_MS = 3_000;
/** Network errors while polling are retried quietly for this long before the step fails. */
const RECONNECT_LIMIT_MS = 30_000;

const UNIT_WORDS: Record<string, string> = { page: 'Page', slide: 'Slide', paragraph: 'Paragraph' };

/** Thrown inside a run to fail a specific step with a specific message and button. */
class StepFailure extends Error {
  constructor(
    readonly step: BuildStepId,
    message: string,
    readonly action: BuildFailureAction
  ) {
    super(message);
  }
}

/** Thrown inside a run once it has been cancelled; never shown. */
class RunCancelled extends Error {}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** updated_at as a number to compare (epoch number or ISO string); null if it can't be read. */
function timeValue(value: string | number | null | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
}

/** "12 of 30", or null when either number is missing. */
function countText(done: unknown, total: unknown): string | null {
  if (!isCount(done) || !isCount(total) || total === 0) {
    return null;
  }
  return `${Math.min(done, total)} of ${total}`;
}

function readingText(job: ParserJob<unknown>): string {
  const detail = job.detail as ParseJobDetail | null;
  if (job.stage === 'reading_images') {
    const count = countText(detail?.images_done, detail?.images_total);
    return count ? `Reading images ${count}` : 'Reading images';
  }
  if (job.stage === 'finishing') {
    return 'Finishing up';
  }
  if (detail?.unit === 'image') {
    return 'Reading your image';
  }
  const word = detail?.unit ? UNIT_WORDS[detail.unit] : undefined;
  const count = countText(detail?.pages_done, detail?.pages_total);
  return word && count ? `${word} ${count}` : 'Reading your file';
}

function writingText(job: ParserJob<unknown>): string {
  const detail = job.detail as GenerateJobDetail | null;
  const count = countText(detail?.questions_kept, detail?.target);
  return count ? `${count} questions` : 'Writing questions';
}

/** A failed job's step error: file rejections send the user back to pick another file; the rest retry. */
/** Share of the Reading bar for pages when the file also has images; images fill the rest. */
const PAGES_SHARE_WITH_IMAGES = 0.4;

/** done / total in 0–1, or null when either is missing. */
function ratio(done: unknown, total: unknown): number | null {
  return isCount(done) && isCount(total) && total > 0 ? Math.min(1, done / total) : null;
}

/**
 * The Reading bar from detail, in two phases so it never jumps back: pages fill 0–40% and images
 * 40–100%. The parser sends images_total from the first poll (0 when the file has no images; it may
 * only go down later), so a file with no images fills the whole bar with pages. An older parser
 * leaves images_total out until reading_images starts; then pages use the 40% share, as for a file
 * with images.
 */
function readingProgress(job: ParserJob<unknown>): number | null {
  const detail = job.detail as ParseJobDetail | null;
  if (!detail) {
    return null;
  }
  const pages = ratio(detail.pages_done, detail.pages_total);
  if (detail.images_total === 0) {
    return job.stage === 'finishing' ? 1 : pages;
  }
  if (job.stage === 'reading_images') {
    const images = ratio(detail.images_done, detail.images_total);
    return PAGES_SHARE_WITH_IMAGES + (images ?? 0) * (1 - PAGES_SHARE_WITH_IMAGES);
  }
  if (job.stage === 'finishing') {
    return 1;
  }
  // Reading pages: images still to come (images_total > 0), or not known yet (older parser).
  return pages === null ? null : pages * PAGES_SHARE_WITH_IMAGES;
}

/** The Writing bar: questions_kept / target (writing stage only). */
function writingProgress(job: ParserJob<unknown>): number | null {
  const detail = job.detail as GenerateJobDetail | null;
  return ratio(detail?.questions_kept, detail?.target);
}

function jobFailure(step: BuildStepId, retryFrom: JobStep, error: ParserJob<unknown>['error']): StepFailure {
  const rejection = fileRejectionMessage(error?.code, error?.message);
  if (rejection) {
    return new StepFailure(step, rejection, { type: 'reset' });
  }
  return new StepFailure(step, jobFailureMessage(error), { type: 'retry', from: retryFrom });
}

function jobFailureMessage(error: ParserJob<unknown>['error']): string {
  const code = error?.code;
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  if (code === 'AI_UNAVAILABLE' || code === 'AI_NOT_CONFIGURED') {
    return AI_UNAVAILABLE_MESSAGE;
  }
  if (code === 'JOB_TIMEOUT') {
    return message || JOB_TIMEOUT_MESSAGE;
  }
  return message || GENERIC_FAILURE_MESSAGE;
}

function parseStoredContent(raw: string): ParsedSlideFile {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(UNREADABLE_CONTENT_MESSAGE);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(UNREADABLE_CONTENT_MESSAGE);
  }
  return value as ParsedSlideFile;
}

type JobStep = 'reading' | 'writing';

export class QuizBuildJob {
  private readonly listeners = new Set<() => void>();
  private snapshot: BuildState;

  private status: BuildState['status'] = 'running';
  private steps: Record<BuildStepId, BuildStep & { startedAt: number | null }>;
  private showConnecting = false;
  private progress: number | null = null;
  private reconnecting = false;
  private elapsedBeforeMs = 0;
  private runningSince: number | null = null;
  private failure: BuildFailure | null = null;
  private result: BuildResult | null = null;

  /** Set by cancel(); every await in a run checks it. */
  private cancelled = false;
  private running = false;
  private abort = new AbortController();
  /** The step the health check comes before (Retry of "Connecting" resumes there). */
  private resumeAfterConnecting: BuildStepId;

  // Work kept between steps, so Retry doesn't redo finished steps.
  private parsed: ParsedSlideFile | null = null;
  private avoidQuestions: string[] | null = null;
  private generated: GenerateQuestionsResponse | null = null;
  private payloads: QuestionCreatePayload[] | null = null;
  private deck: Deck | null = null;
  /** Jobs still running on the server (kept after a network failure so Retry resumes polling them). */
  private jobIds: Partial<Record<JobStep, string>> = {};
  /** The highest bar value shown per job id. */
  private highestProgress = new Map<string, number>();
  /**
   * The generation ticket: requested right before the first parser call, reused by Retry, and
   * released if the job ends without saving (forgotten once the save used it up).
   */
  private ticket: HeldTicket | null = null;

  // Polling pauses in the background and polls at once on return.
  private appState: string | null | undefined = AppState.currentState;
  private appStateSub: NativeEventSubscription | null = null;
  private wakeSleeper: (() => void) | null = null;

  constructor(
    readonly source: BuildSource,
    private readonly onSaved: (result: BuildResult) => void,
    private readonly options: QuizBuildOptions
  ) {
    const step = (id: BuildStepId) => ({ id, status: 'pending' as const, liveText: null, durationMs: null, startedAt: null });
    this.steps = {
      connecting: step('connecting'),
      reading: step('reading'),
      writing: step('writing'),
      checking: step('checking'),
      saving: step('saving'),
    };
    this.resumeAfterConnecting = this.firstStep();
    this.snapshot = this.buildSnapshot();
  }

  getState = (): BuildState => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  start(): void {
    this.run(this.firstStep());
  }

  /** Runs the failed step's action again (only for a retry action; a reset is the screen's job). */
  retry(): void {
    if (this.status !== 'failed' || this.failure?.action.type !== 'retry') {
      return;
    }
    const from = this.failure.action.from === 'connecting' ? this.resumeAfterConnecting : this.failure.action.from;
    this.run(from);
  }

  /** Stops everything: aborts requests, deletes running jobs (errors ignored). No deck is left behind. */
  cancel(): void {
    if (this.status === 'done' || this.status === 'cancelled') {
      return;
    }
    this.cancelled = true;
    this.abort.abort();
    this.wakeSleeper?.();
    for (const jobId of Object.values(this.jobIds)) {
      if (jobId) {
        cancelJob(jobId);
      }
    }
    this.jobIds = {};
    // A deck mid-save is deleted by the run itself once its request settles (see save()). A deck
    // kept after a failed question save (see save()) is deleted here.
    if (!this.running && this.deck) {
      deleteDeck(this.deck.id).catch(() => undefined);
      this.deck = null;
    }
    // Nothing was saved: give the ticket back (fire-and-forget).
    this.dropTicket();
    this.stopRunningClock();
    this.status = 'cancelled';
    this.stopWatchingAppState();
    this.emit();
    this.options.onSettled?.();
  }

  // ---- the run ----

  private firstStep(): BuildStepId {
    return this.source.kind === 'upload' ? 'reading' : 'writing';
  }

  private order(): BuildStepId[] {
    const steps: BuildStepId[] = this.source.kind === 'upload' ? ['reading', 'writing', 'checking', 'saving'] : ['writing', 'checking', 'saving'];
    return this.showConnecting ? ['connecting', ...steps] : steps;
  }

  private async run(from: BuildStepId): Promise<void> {
    if (this.running || this.cancelled) {
      return;
    }
    this.running = true;
    this.abort = new AbortController();
    this.status = 'running';
    this.failure = null;
    this.reconnecting = false;
    this.runningSince = Date.now();
    this.resetStepsFrom(from);
    this.watchAppState();
    this.emit();

    try {
      let next = from;
      if (next === 'reading' || next === 'writing') {
        await this.connect(next);
      }
      if (next === 'reading') {
        await this.readFile();
        next = 'writing';
      }
      if (next === 'writing' || next === 'checking') {
        await this.writeQuestions();
      }
      await this.save();
      this.finish();
    } catch (err) {
      if (!this.cancelled) {
        this.fail(err);
      }
    } finally {
      this.running = false;
    }
  }

  /** The health check before creating a job: shows "Connecting" only if the parser is slow to answer. */
  private async connect(next: BuildStepId): Promise<void> {
    this.resumeAfterConnecting = next;
    this.activate(next, 'Getting started');
    let slow = false;
    const showConnecting = () => {
      if (this.cancelled) {
        return;
      }
      slow = true;
      this.showConnecting = true;
      this.setPending(next);
      this.activate('connecting', CONNECTING_TEXT);
    };
    try {
      await checkParserHealth({ onSlow: showConnecting });
    } catch (err) {
      this.throwIfCancelled();
      if (!slow) {
        showConnecting();
      }
      if (isParserUnreachableError(err)) {
        throw new StepFailure('connecting', PARSER_UNREACHABLE_MESSAGE, { type: 'retry', from: 'connecting' });
      }
      throw err;
    }
    this.throwIfCancelled();
    if (slow) {
      this.complete('connecting');
      this.activate(next, 'Getting started');
    }
  }

  private async readFile(): Promise<void> {
    if (this.source.kind !== 'upload') {
      return;
    }
    const file = this.source.file;
    this.activate('reading', 'Uploading your file');
    const jobId =
      this.jobIds.reading ??
      (await this.createJob('reading', (signal) =>
        this.withTicket('reading', isParserTicketError, (ticket) => createParseJob(file, ticket.ticket, signal))
      ));
    this.parsed = await this.pollJob<ParsedSlideFile>('reading', jobId);
    this.complete('reading');
  }

  private async writeQuestions(): Promise<void> {
    const source = this.source;
    this.activate('writing', 'Getting started');

    if (source.kind === 'regenerate') {
      // The deck's stored parse result and current questions (so the new set doesn't repeat them).
      try {
        if (!this.parsed) {
          this.activate('writing', 'Loading your deck');
          this.parsed = parseStoredContent(await getDeckParsedContent(source.deck.id));
          this.throwIfCancelled();
        }
        if (!this.avoidQuestions) {
          const current = await getDeckQuestions(source.deck.id);
          this.throwIfCancelled();
          this.avoidQuestions = current.map((question) => question.questionText);
        }
      } catch (err) {
        this.throwIfCancelled();
        const message =
          err instanceof Error && err.message === UNREADABLE_CONTENT_MESSAGE
            ? UNREADABLE_CONTENT_MESSAGE
            : describeBackendError(err, { 409: NO_SAVED_CONTENT_MESSAGE });
        throw new StepFailure('writing', message, { type: 'retry', from: 'writing' });
      }
    }

    const parsed = this.parsed as ParsedSlideFile;
    const avoid = this.avoidQuestions ?? undefined;
    this.activate('writing', 'Writing questions');
    const jobId =
      this.jobIds.writing ??
      (await this.createJob('writing', (signal) =>
        this.withTicket('writing', isParserTicketError, (ticket) =>
          createGenerateJob(parsed, source.targetCount, avoid, ticket.ticket, signal)
        )
      ));
    const generated = await this.pollJob<GenerateQuestionsResponse>('writing', jobId);

    if (!generated || generated.total_questions_generated === 0 || !generated.questions?.length) {
      throw new StepFailure(
        'writing',
        source.kind === 'upload'
          ? "Couldn't generate questions from this file. Try one with more text content."
          : "Couldn't generate new questions from this content.",
        { type: 'reset' }
      );
    }
    this.moveToChecking();

    // Drop questions the backend would reject (answer not exactly one of the options, etc.).
    const usable = usableQuestionPayloads(generated.questions);
    if (usable.length === 0) {
      throw new StepFailure(
        'checking',
        source.kind === 'upload'
          ? "We couldn't make usable questions from this file. Try again or use a different file."
          : "Couldn't generate new questions from this content.",
        { type: 'retry', from: 'writing' }
      );
    }
    this.generated = generated;
    this.payloads = usable;
    this.complete('checking');
  }

  private async save(): Promise<void> {
    const source = this.source;
    const payloads = this.payloads as QuestionCreatePayload[];
    const generated = this.generated as GenerateQuestionsResponse;

    if (source.kind === 'regenerate') {
      this.activate('saving', 'Saving your questions');
      let saved: Question[];
      try {
        saved = await this.withTicket('saving', isBackendTicketError, (ticket) =>
          replaceDeckQuestions(source.deck.id, { questions: payloads, ticketId: ticket.ticketId })
        );
      } catch (err) {
        this.throwIfCancelled();
        if (err instanceof StepFailure) {
          throw err;
        }
        if (axios.isAxiosError(err) && err.response?.status === 400) {
          // The backend kept the old questions; the same set would be rejected again, so Retry generates a new one.
          throw new StepFailure('saving', "The new questions couldn't be saved. Your old questions are unchanged.", {
            type: 'retry',
            from: 'writing',
          });
        }
        throw new StepFailure('saving', describeBackendError(err), { type: 'retry', from: 'saving' });
      }
      this.result = {
        deck: { ...source.deck, questionCount: saved.length },
        questions: saved,
        totalQuestions: saved.length,
        contentNotice: contentLimitedNotice(generated, source.targetCount),
      };
      return;
    }

    // Backend requests aren't aborted on cancel: they finish, then any deck they made is deleted.
    // Creating the deck uses up the ticket, so a deck kept from a failed question save is reused.
    if (!this.deck) {
      this.activate('saving', 'Saving your deck');
      try {
        this.deck = await this.withTicket('saving', isBackendTicketError, (ticket) =>
          createDeck({
            title: source.title.trim(),
            subject: source.subject.trim(),
            level: source.level,
            sourceFileRef: source.file.name,
            // Stored so the deck's questions can be regenerated later.
            parsedContent: JSON.stringify(this.parsed),
            ticketId: ticket.ticketId,
          })
        );
      } catch (err) {
        this.throwIfCancelled();
        if (err instanceof StepFailure) {
          throw err;
        }
        throw new StepFailure('saving', describeBackendError(err), { type: 'retry', from: 'saving' });
      }
    }
    const deck = this.deck;
    await this.deleteDeckIfCancelled(deck);

    this.activate('saving', 'Saving your questions');
    let saved: Question[];
    try {
      saved = await bulkCreateQuestions(deck.id, { questions: payloads });
    } catch (err) {
      if (__DEV__) {
        console.log('[Upload] saving questions failed; keeping the new deck for Retry', err instanceof Error ? err.message : '');
      }
      // The deck used up the ticket, so Retry saves the questions into it rather than creating
      // another. If the user gives up instead, cancel() deletes it (no empty deck is left behind).
      await this.deleteDeckIfCancelled(deck);
      throw new StepFailure('saving', 'Saving the questions failed. Please try again.', { type: 'retry', from: 'saving' });
    }
    await this.deleteDeckIfCancelled(deck);
    this.result = {
      deck: { ...deck, questionCount: saved.length },
      questions: saved,
      totalQuestions: saved.length,
      contentNotice: contentLimitedNotice(generated, source.targetCount),
    };
  }

  private async deleteDeckIfCancelled(deck: Deck): Promise<void> {
    if (this.cancelled) {
      this.deck = null;
      await deleteDeck(deck.id).catch(() => undefined);
      throw new RunCancelled();
    }
  }

  private finish(): void {
    this.throwIfCancelled();
    this.complete('saving');
    this.stopRunningClock();
    this.status = 'done';
    this.stopWatchingAppState();
    // The save used the ticket up: nothing to release.
    if (this.ticket) {
      forgetTicket(this.options.userId, this.ticket.ticketId);
      this.ticket = null;
    }
    this.emit();
    if (this.result) {
      this.onSaved(this.result);
    }
    this.options.onSettled?.();
  }

  private fail(err: unknown): void {
    let failure: BuildFailure;
    if (err instanceof StepFailure) {
      failure = { step: err.step, message: err.message, action: err.action };
    } else {
      const step = this.activeStep() ?? this.firstStep();
      const message = err instanceof Error && err.message ? err.message : GENERIC_FAILURE_MESSAGE;
      failure = { step, message, action: { type: 'retry', from: this.retryStepFor(step) } };
    }
    if (failure.step === 'connecting') {
      this.showConnecting = true;
    }
    // Only the failed step is marked; an earlier active step (e.g. writing when checking failed) is reset.
    for (const id of this.order()) {
      if (this.steps[id].status === 'active') {
        this.setPending(id);
      }
    }
    this.steps[failure.step].status = 'failed';
    this.steps[failure.step].liveText = null;
    this.failure = failure;
    this.reconnecting = false;
    this.progress = null;
    this.stopRunningClock();
    this.status = 'failed';
    this.stopWatchingAppState();
    this.emit();
    this.options.onSettled?.();
  }

  /** Checking is part of the generate job, so it retries from writing. */
  private retryStepFor(step: BuildStepId): BuildStepId {
    return step === 'checking' ? 'writing' : step;
  }

  // ---- generation ticket ----

  /**
   * Runs a call that needs the ticket. The ticket is requested if there is none yet, and renewed
   * (the old one released) if it has expired or the call is refused with a ticket error; at most
   * one renewal per call, after which the error goes to the caller.
   */
  private async withTicket<T>(
    step: BuildStepId,
    isTicketError: (err: unknown) => boolean,
    call: (ticket: HeldTicket) => Promise<T>
  ): Promise<T> {
    let renewed = false;
    if (this.ticket && isTicketExpired(this.ticket)) {
      await this.renewTicket(step);
      renewed = true;
    } else if (!this.ticket) {
      await this.renewTicket(step);
    }
    try {
      return await call(this.ticket as HeldTicket);
    } catch (err) {
      if (this.cancelled || renewed || !isTicketError(err)) {
        throw err;
      }
      if (__DEV__) {
        console.log('[ticket] refused; requesting a new one', err instanceof Error ? err.message : '');
      }
      await this.renewTicket(step);
      return call(this.ticket as HeldTicket);
    }
  }

  /** Releases the current ticket (if any) and requests a new one. QUOTA_EXCEEDED fails with 'quota'. */
  private async renewTicket(step: BuildStepId): Promise<void> {
    this.dropTicket();
    const source = this.source;
    let ticket: HeldTicket;
    try {
      ticket = await acquireTicket(
        this.options.userId,
        source.kind === 'upload' ? 'UPLOAD' : 'REGENERATE',
        source.kind === 'regenerate' ? source.deck.id : undefined,
        this.options.onQuota
      );
    } catch (err) {
      this.throwIfCancelled();
      if (isQuotaExceeded(err)) {
        const quota = quotaExceededFrom(err);
        if (quota) {
          this.options.onQuota?.(quota);
        }
        throw new StepFailure(step, QUOTA_EXCEEDED_MESSAGE, { type: 'quota' });
      }
      throw new StepFailure(step, describeBackendError(err), { type: 'retry', from: this.retryStepFor(step) });
    }
    if (this.cancelled) {
      // Cancelled while the request was in flight: give it straight back.
      releaseTicket(this.options.userId, ticket.ticketId);
      throw new RunCancelled();
    }
    this.ticket = ticket;
  }

  /** Releases the ticket (fire-and-forget) and forgets it. */
  private dropTicket(): void {
    if (this.ticket) {
      releaseTicket(this.options.userId, this.ticket.ticketId);
      this.ticket = null;
    }
  }

  // ---- jobs ----

  private async createJob(step: JobStep, create: (signal: AbortSignal) => Promise<string>): Promise<string> {
    let jobId: string;
    try {
      jobId = await create(this.abort.signal);
    } catch (err) {
      this.throwIfCancelled();
      throw this.createFailure(step, err);
    }
    if (this.cancelled) {
      // The job started even though we cancelled while the request was in flight.
      cancelJob(jobId);
      throw new RunCancelled();
    }
    this.jobIds[step] = jobId;
    return jobId;
  }

  /** Errors from POST /…/jobs: the request was refused before a job was created. */
  private createFailure(step: JobStep, err: unknown): StepFailure {
    const retry: BuildFailureAction = { type: 'retry', from: step };
    // Already decided (e.g. the quota is used up while renewing the ticket).
    if (err instanceof StepFailure) {
      return err;
    }
    // Still refused after one renewal: checked before the 4xx rejection below ("couldn't read this file").
    if (isParserTicketError(err)) {
      return new StepFailure(step, TICKET_REFUSED_MESSAGE, retry);
    }
    if (isTooManyJobs(err)) {
      return new StepFailure(step, TOO_MANY_JOBS_MESSAGE, retry);
    }
    if (isParserRateLimited(err)) {
      return new StepFailure(step, PARSER_RATE_LIMIT_MESSAGE, retry);
    }
    // Checked before the 4xx rejection, so AI_UNAVAILABLE is never shown as "couldn't read this file".
    if (isAiUnavailableError(err)) {
      return new StepFailure(step, AI_UNAVAILABLE_MESSAGE, retry);
    }
    // FILE_TOO_LARGE (413) / FILE_TOO_COMPLEX: this file can't be used; pick another one.
    const fileRejection = step === 'reading' ? getFileRejection(err) : null;
    if (fileRejection) {
      return new StepFailure(step, fileRejection, { type: 'reset' });
    }
    const rejection = getParserClientError(err);
    if (step === 'reading' && rejection) {
      // The parser refused this file (unsupported, 400 / 422): pick another one.
      return new StepFailure(
        step,
        rejection.detail ? `Couldn't read this file: ${rejection.detail}` : "Couldn't read this file. Try a different file.",
        { type: 'reset' }
      );
    }
    const message = rejection?.detail ?? (err instanceof Error && err.message ? err.message : FRIENDLY_ERROR_MESSAGE);
    return new StepFailure(step, message, retry);
  }

  /**
   * Polls GET /jobs/{id} until the job is done and returns its result. Every 1 s, or every 3 s after
   * 3 polls in a row with no change; paused in the background. Network errors are retried quietly
   * for 30 s (with a "Reconnecting…" line) before the step fails.
   */
  private async pollJob<Result>(step: JobStep, jobId: string): Promise<Result> {
    let lastUpdated: number | null = null;
    let lastSignature = '';
    let unchangedPolls = 0;
    let failingSince: number | null = null;

    for (;;) {
      if (await this.waitForForeground()) {
        // Requests can't succeed in the background; don't count that time against the 30 s.
        failingSince = null;
      }
      this.throwIfCancelled();

      let job: ParserJob<Result>;
      try {
        job = await getJob<Result>(jobId, this.abort.signal);
      } catch (err) {
        this.throwIfCancelled();
        if (isJobNotFound(err)) {
          delete this.jobIds[step];
          throw new StepFailure(this.activeStep() ?? step, JOB_LOST_MESSAGE, { type: 'retry', from: step });
        }
        if (isSessionExpiredError(err)) {
          throw err;
        }
        const now = Date.now();
        failingSince ??= now;
        if (now - failingSince >= RECONNECT_LIMIT_MS) {
          // The job is kept: Retry resumes polling it.
          throw new StepFailure(this.activeStep() ?? step, FRIENDLY_ERROR_MESSAGE, { type: 'retry', from: step });
        }
        this.setReconnecting(true);
        await this.sleep(POLL_INTERVAL_MS);
        continue;
      }
      this.throwIfCancelled();
      failingSince = null;
      this.setReconnecting(false);

      // Ignore a response older than the last one applied (requests can finish out of order).
      const updated = timeValue(job.updated_at);
      if (updated !== null && lastUpdated !== null && updated < lastUpdated) {
        await this.sleep(POLL_INTERVAL_MS);
        continue;
      }
      if (updated !== null) {
        lastUpdated = updated;
      }

      if (job.status === 'done') {
        delete this.jobIds[step];
        return job.result as Result;
      }
      if (job.status === 'failed') {
        delete this.jobIds[step];
        throw jobFailure(this.activeStep() ?? step, step, job.error);
      }
      if (job.status === 'cancelled') {
        delete this.jobIds[step];
        throw new StepFailure(this.activeStep() ?? step, JOB_STOPPED_MESSAGE, { type: 'retry', from: step });
      }

      const signature = JSON.stringify([job.stage, job.progress, job.detail, job.updated_at]);
      unchangedPolls = signature === lastSignature ? unchangedPolls + 1 : 0;
      lastSignature = signature;
      this.applyJob(step, jobId, job);

      await this.sleep(unchangedPolls >= UNCHANGED_POLLS_BEFORE_SLOWDOWN ? SLOW_POLL_INTERVAL_MS : POLL_INTERVAL_MS);
    }
  }

  /** Turns one running job's JSON into step text and the bar. Text comes from detail, the bar from progress. */
  private applyJob(step: JobStep, jobId: string, job: ParserJob<unknown>): void {
    if (step === 'reading') {
      this.steps.reading.liveText = readingText(job);
    } else if (job.stage === 'writing') {
      if (this.steps.writing.status === 'active') {
        this.steps.writing.liveText = writingText(job);
      }
    } else {
      // checking_quality, topping_up, finishing: the kept count can drop here, so no count is shown.
      this.moveToChecking();
      this.steps.checking.liveText = job.stage === 'finishing' ? 'Almost done' : CHECKING_TEXT;
    }

    // The bar comes from detail, not progress (the parser grows progress.total when it finds images).
    const value =
      step === 'reading'
        ? readingProgress(job)
        : job.stage === 'writing' && this.steps.writing.status === 'active'
          ? writingProgress(job)
          : null;
    if (value !== null) {
      // Never backwards on screen: keep the highest value seen for this job.
      const highest = Math.min(1, Math.max(this.highestProgress.get(jobId) ?? 0, value));
      this.highestProgress.set(jobId, highest);
      this.progress = highest;
    }
    this.emit();
  }

  /** Writing is done once the generate job moves past it (steps only move forward). */
  private moveToChecking(): void {
    if (this.steps.checking.status === 'active') {
      return;
    }
    // No bar while checking: the kept count can drop here.
    if (this.steps.writing.status === 'active') {
      this.complete('writing');
    }
    this.activate('checking', CHECKING_TEXT);
  }

  // ---- foreground / sleeping ----

  private watchAppState(): void {
    if (this.appStateSub) {
      return;
    }
    this.appState = AppState.currentState;
    this.appStateSub = AppState.addEventListener('change', (next) => {
      this.appState = next;
      if (next === 'active') {
        // Poll at once on return.
        this.wakeSleeper?.();
      }
    });
  }

  private stopWatchingAppState(): void {
    this.appStateSub?.remove();
    this.appStateSub = null;
  }

  /** Waits until the app is in the foreground (or the run is cancelled). True if it had to wait. */
  private async waitForForeground(): Promise<boolean> {
    let waited = false;
    while (this.appState !== 'active' && !this.cancelled) {
      waited = true;
      await new Promise<void>((resolve) => {
        this.wakeSleeper = resolve;
      });
      this.wakeSleeper = null;
    }
    return waited;
  }

  /** Waits ms, or less if the app returns to the foreground or the run is cancelled. */
  private sleep(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(done, ms);
      const self = this;
      function done() {
        clearTimeout(timer);
        if (self.wakeSleeper === done) {
          self.wakeSleeper = null;
        }
        resolve();
      }
      this.wakeSleeper = done;
    });
  }

  private throwIfCancelled(): void {
    if (this.cancelled) {
      throw new RunCancelled();
    }
  }

  // ---- step bookkeeping ----

  private activeStep(): BuildStepId | null {
    return this.order().find((id) => this.steps[id].status === 'active') ?? null;
  }

  private activate(id: BuildStepId, liveText: string): void {
    const step = this.steps[id];
    if (step.status !== 'active') {
      step.status = 'active';
      step.startedAt = Date.now();
      step.durationMs = null;
      this.progress = null;
    }
    step.liveText = liveText;
    this.emit();
  }

  private complete(id: BuildStepId): void {
    const step = this.steps[id];
    step.durationMs = step.startedAt === null ? 0 : Date.now() - step.startedAt;
    step.status = 'done';
    step.liveText = null;
    this.progress = null;
    this.emit();
  }

  private setPending(id: BuildStepId): void {
    const step = this.steps[id];
    step.status = 'pending';
    step.liveText = null;
    step.startedAt = null;
    step.durationMs = null;
  }

  /** Before a run: from and every later step go back to pending (a failed Connecting too). */
  private resetStepsFrom(from: BuildStepId): void {
    if (this.steps.connecting.status === 'failed') {
      this.setPending('connecting');
    }
    const order: BuildStepId[] = this.order().filter((id) => id !== 'connecting');
    const index = order.indexOf(from);
    order.slice(Math.max(0, index)).forEach((id) => this.setPending(id));
    this.progress = null;
  }

  private setReconnecting(value: boolean): void {
    if (this.reconnecting !== value) {
      this.reconnecting = value;
      this.emit();
    }
  }

  private stopRunningClock(): void {
    if (this.runningSince !== null) {
      this.elapsedBeforeMs += Date.now() - this.runningSince;
      this.runningSince = null;
    }
  }

  private buildSnapshot(): BuildState {
    const savingActive = this.steps.saving.status === 'active';
    return {
      source: this.source,
      status: this.status,
      steps: this.order().map((id) => {
        const { status, liveText, durationMs } = this.steps[id];
        return { id, status, liveText, durationMs };
      }),
      progress: this.progress,
      reconnecting: this.reconnecting,
      elapsedBeforeMs: this.elapsedBeforeMs,
      runningSince: this.runningSince,
      // Regenerate's save replaces the old questions, which Cancel couldn't undo.
      canCancel:
        (this.status === 'running' || this.status === 'failed') && !(this.source.kind === 'regenerate' && savingActive),
      failure: this.failure,
      result: this.result,
    };
  }

  private emit(): void {
    if (this.status === 'cancelled' && this.snapshot.status === 'cancelled') {
      return;
    }
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((listener) => listener());
  }
}

import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { BuildResult, BuildSource, BuildState, QuizBuildJob } from '../services/quizBuildJob';
import { useAuth } from './AuthContext';
import { useDecks } from './DecksContext';
import { useQuota } from './QuotaContext';

/** The live state of a QuizBuildJob (null when there is none). */
export function useQuizBuildState(job: QuizBuildJob | null): BuildState | null {
  const subscribe = useCallback((listener: () => void) => (job ? job.subscribe(listener) : () => undefined), [job]);
  const getSnapshot = useCallback(() => (job ? job.getState() : null), [job]);
  return useSyncExternalStore(subscribe, getSnapshot);
}

type UploadSource = Extract<BuildSource, { kind: 'upload' }>;

interface UploadJobContextValue {
  /** The current upload (running, failed or done), or null when Upload should show the picker. */
  state: BuildState | null;
  /** True while a job is running (the Upload tab shows a dot). */
  isRunning: boolean;
  start: (source: UploadSource) => void;
  retry: () => void;
  /** Cancels the job and goes back to the picker. */
  cancel: () => void;
  /** Clears a finished or failed upload, back to the picker (a failed one gives its ticket back). */
  dismiss: () => void;
  /** Upload reports whether it's focused, so the "ready" toast only shows on other tabs. */
  setUploadFocused: (focused: boolean) => void;
  /** "Your quiz is ready" toast, shown when an upload finishes while the user is on another tab. */
  readyToastVisible: boolean;
  hideReadyToast: () => void;
}

const UploadJobContext = createContext<UploadJobContextValue | null>(null);

const READY_TOAST_MS = 6_000;

/**
 * Holds the one upload the app runs at a time, outside the Upload screen, so it keeps going when the
 * user switches tabs. If the app is closed, the job is abandoned (no deck is created).
 */
export function UploadJobProvider({ children }: PropsWithChildren) {
  const { userId } = useAuth();
  const { upsertDeck } = useDecks();
  const { applyQuota, refresh: refreshQuota } = useQuota();
  const [job, setJob] = useState<QuizBuildJob | null>(null);
  const state = useQuizBuildState(job);
  const uploadFocusedRef = useRef(false);
  const [readyToastVisible, setReadyToastVisible] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideReadyToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    setReadyToastVisible(false);
  }, []);

  const handleSaved = useCallback(
    (result: BuildResult) => {
      // Add the new deck to the cached Library list now; it also refreshes in the background.
      upsertDeck(result.deck);
      if (!uploadFocusedRef.current) {
        setReadyToastVisible(true);
        if (toastTimer.current) {
          clearTimeout(toastTimer.current);
        }
        toastTimer.current = setTimeout(() => setReadyToastVisible(false), READY_TOAST_MS);
      }
    },
    [upsertDeck]
  );

  // The ref is the source of truth for actions; the state re-renders subscribers.
  const jobRef = useRef<QuizBuildJob | null>(null);
  const replaceJob = useCallback((next: QuizBuildJob | null) => {
    jobRef.current = next;
    setJob(next);
  }, []);

  const start = useCallback(
    (source: UploadSource) => {
      if (!userId || jobRef.current?.getState().status === 'running') {
        return; // Only one upload at a time.
      }
      const next = new QuizBuildJob(source, handleSaved, {
        userId,
        onQuota: applyQuota,
        onSettled: () => {
          refreshQuota();
        },
      });
      replaceJob(next);
      next.start();
    },
    [userId, handleSaved, replaceJob, applyQuota, refreshQuota]
  );

  const retry = useCallback(() => jobRef.current?.retry(), []);

  const cancel = useCallback(() => {
    jobRef.current?.cancel();
    replaceJob(null);
  }, [replaceJob]);

  const dismiss = useCallback(() => {
    const current = jobRef.current;
    if (current && current.getState().status !== 'running') {
      // A failed upload the user gives up on: release its ticket (and any half-saved deck).
      if (current.getState().status === 'failed') {
        current.cancel();
      }
      replaceJob(null);
    }
    hideReadyToast();
  }, [replaceJob, hideReadyToast]);

  const setUploadFocused = useCallback((focused: boolean) => {
    uploadFocusedRef.current = focused;
  }, []);

  // Logging out abandons the upload.
  useEffect(() => {
    if (userId === null) {
      jobRef.current?.cancel();
      replaceJob(null);
      hideReadyToast();
    }
  }, [userId, replaceJob, hideReadyToast]);

  useEffect(() => () => hideReadyToast(), [hideReadyToast]);

  const value = useMemo<UploadJobContextValue>(
    () => ({
      state,
      isRunning: state?.status === 'running',
      start,
      retry,
      cancel,
      dismiss,
      setUploadFocused,
      readyToastVisible,
      hideReadyToast,
    }),
    [state, start, retry, cancel, dismiss, setUploadFocused, readyToastVisible, hideReadyToast]
  );

  return <UploadJobContext.Provider value={value}>{children}</UploadJobContext.Provider>;
}

export function useUploadJob(): UploadJobContextValue {
  const value = useContext(UploadJobContext);
  if (!value) {
    throw new Error('useUploadJob must be used inside UploadJobProvider');
  }
  return value;
}

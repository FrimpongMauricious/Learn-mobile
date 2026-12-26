import { useSyncExternalStore } from 'react';
import {
  feedback,
  FeedbackSettings,
  getFeedbackSettings,
  setHapticsEnabled,
  setSoundEnabled,
  subscribeFeedbackSettings,
} from './feedbackService';

export interface UseFeedbackResult {
  playCorrect: () => void;
  playWrong: () => void;
  playTick: () => void;
  playGo: () => void;
  playWin: () => void;
  tap: () => void;
  hapticWrong: () => void;
  settings: FeedbackSettings;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
}

/** Sound + haptic feedback, honouring the "Sound effects" and "Vibration" switches. */
export function useFeedback(): UseFeedbackResult {
  const settings = useSyncExternalStore(subscribeFeedbackSettings, getFeedbackSettings);
  return {
    ...feedback,
    settings,
    setSoundEnabled,
    setHapticsEnabled,
  };
}

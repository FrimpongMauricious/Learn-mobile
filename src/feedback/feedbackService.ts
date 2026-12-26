import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';

/**
 * Sound effects and haptics. Sounds are preloaded once (initFeedback at app start) and every
 * call fails silently: feedback must never break the app.
 */

export type SoundName = 'correct' | 'wrong' | 'tick' | 'go' | 'win';

const SOURCES: Record<SoundName, number> = {
  correct: require('../../assets/sounds/correct.wav'),
  wrong: require('../../assets/sounds/wrong.wav'),
  tick: require('../../assets/sounds/tick.wav'),
  go: require('../../assets/sounds/go.wav'),
  win: require('../../assets/sounds/win.wav'),
};

const SOUND_KEY = 'learn.sound';
const HAPTICS_KEY = 'learn.haptics';

export interface FeedbackSettings {
  sound: boolean;
  haptics: boolean;
}

let settings: FeedbackSettings = { sound: true, haptics: true };
const listeners = new Set<() => void>();
const players: Partial<Record<SoundName, AudioPlayer>> = {};
let initStarted = false;

function log(message: string, err?: unknown) {
  if (__DEV__) {
    console.log(`[feedback] ${message}`, err ?? '');
  }
}

export function getFeedbackSettings(): FeedbackSettings {
  return settings;
}

export function subscribeFeedbackSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setSettings(next: FeedbackSettings) {
  settings = next;
  listeners.forEach((l) => l());
}

export function setSoundEnabled(enabled: boolean) {
  setSettings({ ...settings, sound: enabled });
  AsyncStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off').catch((err) => log('could not save sound setting', err));
}

export function setHapticsEnabled(enabled: boolean) {
  setSettings({ ...settings, haptics: enabled });
  AsyncStorage.setItem(HAPTICS_KEY, enabled ? 'on' : 'off').catch((err) =>
    log('could not save vibration setting', err)
  );
}

/** Reads the saved switches and preloads every sound. Safe to call more than once. */
export async function initFeedback(): Promise<void> {
  if (initStarted) {
    return;
  }
  initStarted = true;

  try {
    const [sound, haptics] = await Promise.all([AsyncStorage.getItem(SOUND_KEY), AsyncStorage.getItem(HAPTICS_KEY)]);
    setSettings({ sound: sound !== 'off', haptics: haptics !== 'off' });
  } catch (err) {
    log('could not read settings', err);
  }

  try {
    // Respect the silent switch (iOS) / ringer mode (Android), and never pause the user's music.
    await setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' });
  } catch (err) {
    log('could not set audio mode', err);
  }

  (Object.keys(SOURCES) as SoundName[]).forEach((name) => {
    try {
      players[name] = createAudioPlayer(SOURCES[name]);
    } catch (err) {
      log(`could not load ${name}`, err);
    }
  });
}

function playSound(name: SoundName) {
  if (!settings.sound) {
    return;
  }
  const player = players[name];
  if (!player) {
    return;
  }
  try {
    // Restart from the beginning so quick repeats (ticks) always play.
    player.seekTo(0).catch(() => undefined);
    player.play();
  } catch (err) {
    log(`could not play ${name}`, err);
  }
}

function haptic(run: () => Promise<void>) {
  if (!settings.haptics) {
    return;
  }
  run().catch(() => undefined);
}

export const feedback = {
  playCorrect() {
    playSound('correct');
    haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  },
  playWrong() {
    playSound('wrong');
    haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
  },
  playTick() {
    playSound('tick');
    haptic(() => Haptics.selectionAsync());
  },
  playGo() {
    playSound('go');
  },
  playWin() {
    playSound('win');
    haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  },
  tap() {
    haptic(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  /** Haptic only: the wrong buzz without a sound (e.g. "Time's up" in a battle). */
  hapticWrong() {
    haptic(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
  },
};

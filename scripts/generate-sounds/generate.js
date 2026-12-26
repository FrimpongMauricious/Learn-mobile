#!/usr/bin/env node
/**
 * Generates the app's sound effects as 16-bit mono 44.1 kHz WAV files in assets/sounds/.
 * No dependencies: plain sine synthesis with soft envelopes, then each file is normalised to a
 * quiet peak so nothing is loud.
 *
 *   node scripts/generate-sounds/generate.js
 */
const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 44100;
/** Peak level after normalising (about -9 dBFS): soft but audible. */
const PEAK = 0.35;
const OUT_DIR = path.join(__dirname, '..', '..', 'assets', 'sounds');

/** A buffer of `seconds` of silence. */
function silence(seconds) {
  return new Float64Array(Math.round(seconds * SAMPLE_RATE));
}

/**
 * Adds one note into `buf`.
 * @param freq start frequency (Hz); `freqEnd` glides to it linearly if given
 * @param start, duration in seconds
 * @param decay seconds for the exponential decay to fall to ~37%
 * @param harmonics [multiple, level] pairs added on top of the fundamental
 */
function addNote(buf, { freq, freqEnd = freq, start, duration, decay, level = 1, attack = 0.005, harmonics = [] }) {
  const s0 = Math.round(start * SAMPLE_RATE);
  const n = Math.round(duration * SAMPLE_RATE);
  const partials = [[1, 1], ...harmonics];
  const phases = partials.map(() => 0);
  for (let i = 0; i < n && s0 + i < buf.length; i++) {
    const t = i / SAMPLE_RATE;
    const f = freq + (freqEnd - freq) * (i / n);
    const env = Math.min(1, t / attack) * Math.exp(-t / decay);
    // Short fade at the very end so notes never click.
    const tail = Math.min(1, (n - i) / (0.01 * SAMPLE_RATE));
    let v = 0;
    partials.forEach(([mult, amp], k) => {
      phases[k] += (2 * Math.PI * f * mult) / SAMPLE_RATE;
      v += Math.sin(phases[k]) * amp;
    });
    buf[s0 + i] += v * env * tail * level;
  }
}

function normalise(buf, peak = PEAK) {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max === 0) return buf;
  const k = peak / max;
  return buf.map((v) => v * k);
}

function writeWav(name, buf) {
  const data = Buffer.alloc(buf.length * 2);
  buf.forEach((v, i) => {
    const s = Math.max(-1, Math.min(1, v));
    data.writeInt16LE(Math.round(s * 32767), i * 2);
  });
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  const file = path.join(OUT_DIR, name);
  fs.writeFileSync(file, Buffer.concat([header, data]));
  console.log(`${name}: ${(buf.length / SAMPLE_RATE).toFixed(2)} s, ${((44 + data.length) / 1024).toFixed(1)} KB`);
}

const SOFT_BELL = [
  [2, 0.25],
  [3, 0.08],
];

const sounds = {
  // Quick rising two-note chime (E5 → A5).
  'correct.wav': () => {
    const b = silence(0.32);
    addNote(b, { freq: 659.25, start: 0, duration: 0.2, decay: 0.08, harmonics: SOFT_BELL });
    addNote(b, { freq: 880.0, start: 0.09, duration: 0.23, decay: 0.1, harmonics: SOFT_BELL });
    return b;
  },
  // Gentle low "bonk": a short downward glide, rounded off, no harsh overtones.
  'wrong.wav': () => {
    const b = silence(0.3);
    addNote(b, {
      freq: 196,
      freqEnd: 130,
      start: 0,
      duration: 0.3,
      decay: 0.1,
      attack: 0.008,
      harmonics: [[2, 0.18]],
    });
    return b;
  },
  // Short soft tick.
  'tick.wav': () => {
    const b = silence(0.06);
    addNote(b, { freq: 1500, start: 0, duration: 0.06, decay: 0.012, attack: 0.001, level: 1 });
    return normalise(b, 0.22);
  },
  // Slightly brighter tone when a question appears (C6 with a fifth above).
  'go.wav': () => {
    const b = silence(0.24);
    addNote(b, { freq: 1046.5, start: 0, duration: 0.24, decay: 0.09, harmonics: [[1.5, 0.3], [2, 0.12]] });
    return b;
  },
  // Happy three-note flourish (C5 · E5 · G5, last note held with an octave shimmer).
  'win.wav': () => {
    const b = silence(0.8);
    addNote(b, { freq: 523.25, start: 0, duration: 0.25, decay: 0.12, harmonics: SOFT_BELL });
    addNote(b, { freq: 659.25, start: 0.12, duration: 0.25, decay: 0.12, harmonics: SOFT_BELL });
    addNote(b, { freq: 783.99, start: 0.24, duration: 0.56, decay: 0.22, harmonics: SOFT_BELL });
    addNote(b, { freq: 1046.5, start: 0.26, duration: 0.54, decay: 0.2, level: 0.35 });
    return b;
  },
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, make] of Object.entries(sounds)) {
  const buf = make();
  writeWav(name, name === 'tick.wav' ? buf : normalise(buf));
}

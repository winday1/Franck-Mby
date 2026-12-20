const MUTE_STORAGE_KEY = 'wescore_christmas_music_muted_v1';

// Public-domain Christmas melody: "Jingle Bells (Vive le Vent)" chorus + verse snippet
// Frequencies in Hz (null = rest), durations in beats
type NoteEvent = [number | null, number];

const N = {
  G3: 196.0,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
};

// Warm music-box melody (~112 BPM)
const MELODY: NoteEvent[] = [
  // Jingle bells, jingle bells
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  // Jingle all the way
  [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3], [null, 1],
  // Oh what fun it is to ride
  [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
  [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
  // In a one-horse open sleigh
  [N.E5, 1], [N.D5, 1], [N.D5, 1], [N.E5, 1], [N.D5, 2], [N.G5, 2],
  // Jingle bells, jingle bells
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  [N.E5, 1], [N.E5, 1], [N.E5, 2],
  // Jingle all the way
  [N.E5, 1], [N.G5, 1], [N.C5, 1.5], [N.D5, 0.5], [N.E5, 3], [null, 1],
  // Oh what fun it is to ride
  [N.F5, 1], [N.F5, 1], [N.F5, 1.5], [N.F5, 0.5],
  [N.F5, 1], [N.E5, 1], [N.E5, 1], [N.E5, 0.5], [N.E5, 0.5],
  // In a one-horse open sleigh
  [N.G5, 1], [N.G5, 1], [N.F5, 1], [N.D5, 1], [N.C5, 3], [null, 1],
];

// Soft bass harmony accompanying each 4-beat bar
const BASS_BARS: Array<number[]> = [
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.F4, N.A4, N.C5], // F
  [N.C4, N.E4, N.G4], // C
  [N.D4, N.F4, N.A4], // Dm
  [N.G3, N.B4, N.D5], // G
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.C4, N.E4, N.G4], // C
  [N.F4, N.A4, N.C5], // F
  [N.C4, N.E4, N.G4], // C
  [N.G3, N.B4, N.D5], // G
  [N.C4, N.E4, N.G4], // C
];

const BEAT_SEC = 0.52; // ~115 BPM cozy tempo

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let loopTimer: ReturnType<typeof setTimeout> | null = null;
let isPlaying = false;
let isMuted = false;
let listeners = new Set<(playing: boolean, muted: boolean) => void>();

function loadMutedPref(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveMutedPref(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

isMuted = false;
try {
  localStorage.removeItem(MUTE_STORAGE_KEY);
} catch {
  // ignore storage errors
}

function notifyListeners(): void {
  listeners.forEach((cb) => cb(isPlaying, isMuted));
}

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.1; // Cozy soft background level
    masterGain.connect(audioCtx.destination);
  }
  return audioCtx;
}

function playMusicBoxNote(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  durationSec: number
): void {
  // Fundamental warm bell
  const osc1 = ctx.createOscillator();
  const g1 = ctx.createGain();
  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, startTime);
  g1.gain.setValueAtTime(0.0001, startTime);
  g1.gain.linearRampToValueAtTime(0.32, startTime + 0.014);
  g1.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.45, durationSec * 1.15));
  osc1.connect(g1);
  g1.connect(dest);
  osc1.start(startTime);
  osc1.stop(startTime + Math.max(0.5, durationSec * 1.2));

  // Soft music-box harmonic overtone
  const osc2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, startTime);
  g2.gain.setValueAtTime(0.0001, startTime);
  g2.gain.linearRampToValueAtTime(0.06, startTime + 0.01);
  g2.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.max(0.28, durationSec * 0.65));
  osc2.connect(g2);
  g2.connect(dest);
  osc2.start(startTime);
  osc2.stop(startTime + Math.max(0.32, durationSec * 0.7));
}

function playWarmChordPad(
  ctx: AudioContext,
  dest: AudioNode,
  freqs: number[],
  startTime: number,
  durationSec: number
): void {
  for (const freq of freqs) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.5, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(0.055, startTime + 0.25);
    g.gain.setValueAtTime(0.055, startTime + Math.max(0.3, durationSec - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);
    osc.connect(g);
    g.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.04);
  }
}

function playSoftSleighBell(ctx: AudioContext, dest: AudioNode, startTime: number): void {
  // Subtle filtered high noise shimmer simulating distant sleigh bells
  const bufferSize = Math.floor(ctx.sampleRate * 0.06);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 6400;
  filter.Q.value = 2.2;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.038, startTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  source.start(startTime);
}

function scheduleLoopCycle(): void {
  if (!isPlaying || isMuted) return;
  const ctx = ensureContext();
  if (!ctx || !masterGain || ctx.state !== 'running') return;

  const startBase = ctx.currentTime + 0.08;
  let cursor = 0;

  for (const [freq, beats] of MELODY) {
    const dur = beats * BEAT_SEC;
    if (freq !== null) {
      playMusicBoxNote(ctx, masterGain, freq, startBase + cursor, dur);
    }
    cursor += dur;
  }

  const totalBeats = Math.round(cursor / BEAT_SEC);
  for (let beat = 0; beat < totalBeats; beat++) {
    if (beat % 2 === 0) {
      playSoftSleighBell(ctx, masterGain, startBase + beat * BEAT_SEC);
    }
    if (beat % 4 === 0) {
      const barIdx = Math.floor(beat / 4);
      const chord = BASS_BARS[barIdx % BASS_BARS.length];
      playWarmChordPad(ctx, masterGain, chord, startBase + beat * BEAT_SEC, BEAT_SEC * 3.9);
    }
  }

  // Schedule next loop seamlessly right before this one ends
  const nextDelayMs = Math.max(1000, Math.floor((cursor - 0.1) * 1000));
  if (loopTimer) clearTimeout(loopTimer);
  loopTimer = setTimeout(() => {
    scheduleLoopCycle();
  }, nextDelayMs);
}

export const christmasMusic = {
  getState(): { isPlaying: boolean; isMuted: boolean } {
    return { isPlaying, isMuted };
  },

  subscribe(listener: (playing: boolean, muted: boolean) => void): () => void {
    listeners.add(listener);
    listener(isPlaying, isMuted);
    return () => {
      listeners.delete(listener);
    };
  },

  start(): void {
    if (isMuted) return;
    const ctx = ensureContext();
    if (!ctx) return;

    const begin = () => {
      if (isMuted || isPlaying) return;
      isPlaying = true;
      notifyListeners();
      scheduleLoopCycle();
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(begin).catch(() => {});
    } else {
      begin();
    }
  },

  stop(): void {
    isPlaying = false;
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
    // Gently suspend so scheduled remaining notes silence cleanly
    if (audioCtx && audioCtx.state === 'running') {
      void audioCtx.suspend().catch(() => {});
    }
    notifyListeners();
  },

  toggle(): void {
    if (isMuted || !isPlaying) {
      isMuted = false;
      saveMutedPref(false);
      isPlaying = false; // reset to let start() re-arm cleanly
      const ctx = ensureContext();
      if (ctx) {
        void ctx
          .resume()
          .then(() => {
            if (!isMuted) {
              isPlaying = true;
              notifyListeners();
              scheduleLoopCycle();
            }
          })
          .catch(() => {});
      }
      notifyListeners();
    } else {
      isMuted = true;
      saveMutedPref(true);
      this.stop();
    }
  },

  installAutoStart(): () => void {
    if (typeof window === 'undefined') return () => {};

    const onGesture = () => {
      if (!isMuted && !isPlaying && document.visibilityState === 'visible') {
        this.start();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        if (loopTimer) {
          clearTimeout(loopTimer);
          loopTimer = null;
        }
        if (isPlaying && audioCtx && audioCtx.state === 'running') {
          void audioCtx.suspend().catch(() => {});
        }
        isPlaying = false;
        notifyListeners();
      } else if (!isMuted && !isPlaying) {
        this.start();
      }
    };

    // Attempt immediate start (succeeds if browser allows autoplay)
    if (!isMuted && document.visibilityState === 'visible') {
      this.start();
    }

    window.addEventListener('pointerdown', onGesture, { passive: true });
    window.addEventListener('touchstart', onGesture, { passive: true });
    window.addEventListener('keydown', onGesture, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('pointerdown', onGesture);
      window.removeEventListener('touchstart', onGesture);
      window.removeEventListener('keydown', onGesture);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  },
};

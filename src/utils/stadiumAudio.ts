// Zero-Lag Stadium Supporters "Lamine Yamal!" Chant & Crowd Ambiance Engine
// Pre-renders a seamless stereo loop once using OfflineAudioContext so playback uses
// only a single looping AudioBufferSourceNode (~0% CPU, zero stuttering, zero UI lag).

const TARGET_VOLUME = 0.24;
const LOOP_DURATION_SEC = 9.6;
const TAIL_WRAP_SEC = 1.4;
const RENDER_SAMPLE_RATE = 24000;

type ChantSyllableKind = 'la' | 'mine' | 'ya' | 'mal' | 'oh' | 'leh';

interface ChantSyllable {
  start: number; // seconds
  duration: number;
  freqStart: number;
  freqEnd: number;
  kind: ChantSyllableKind;
  gain: number;
}

interface FormantCurve {
  f1: [number, number];
  f2: [number, number];
  f3: [number, number];
  nasalStart?: boolean;
}

const SYLLABLE_FORMANTS: Record<ChantSyllableKind, FormantCurve> = {
  // /l/ -> /a/ ("LA")
  la: { f1: [390, 740], f2: [1080, 1240], f3: [2550, 2650] },
  // /m/ -> /i/ -> /n/ ("MINE")
  mine: { f1: [270, 320], f2: [1150, 2220], f3: [2400, 2950], nasalStart: true },
  // /j/ glide -> /a/ ("YA")
  ya: { f1: [330, 750], f2: [2280, 1220], f3: [2950, 2550] },
  // /m/ -> /a/ -> /l/ ("MAL")
  mal: { f1: [280, 730], f2: [1050, 1180], f3: [2350, 2520], nasalStart: true },
  // Crowd cheer filler ("OH" / "LÉ")
  oh: { f1: [390, 420], f2: [790, 840], f3: [2350, 2400] },
  leh: { f1: [480, 520], f2: [1680, 1820], f3: [2550, 2650] },
};

// Rhythm: "LA-MINE YA-MAL! (clap clap) LA-MINE YA-MAL! (Olé!) LA-MINE YA-MAL!"
const LAMINE_YAMAL_CHANT: ChantSyllable[] = [
  // Chant 1: "LA - MINE  YA - MAL!"
  { start: 0.25, duration: 0.22, freqStart: 156, freqEnd: 175, kind: 'la', gain: 0.95 },
  { start: 0.48, duration: 0.28, freqStart: 185, freqEnd: 196, kind: 'mine', gain: 1.05 },
  { start: 0.84, duration: 0.23, freqStart: 185, freqEnd: 196, kind: 'ya', gain: 1.0 },
  { start: 1.08, duration: 0.68, freqStart: 220, freqEnd: 196, kind: 'mal', gain: 1.18 },

  // Clap & roar break (1.85 - 2.95)

  // Chant 2: "LA - MINE  YA - MAL!" (higher crowd energy)
  { start: 3.00, duration: 0.22, freqStart: 165, freqEnd: 185, kind: 'la', gain: 1.0 },
  { start: 3.23, duration: 0.28, freqStart: 196, freqEnd: 220, kind: 'mine', gain: 1.1 },
  { start: 3.59, duration: 0.23, freqStart: 196, freqEnd: 220, kind: 'ya', gain: 1.05 },
  { start: 3.83, duration: 0.72, freqStart: 247, freqEnd: 196, kind: 'mal', gain: 1.22 },

  // Stadium "O-LÉ! O-LÉ!" bridge
  { start: 4.95, duration: 0.18, freqStart: 165, freqEnd: 175, kind: 'oh', gain: 0.85 },
  { start: 5.14, duration: 0.42, freqStart: 196, freqEnd: 220, kind: 'leh', gain: 1.0 },
  { start: 5.75, duration: 0.18, freqStart: 165, freqEnd: 175, kind: 'oh', gain: 0.85 },
  { start: 5.94, duration: 0.48, freqStart: 220, freqEnd: 196, kind: 'leh', gain: 1.05 },

  // Chant 3: "LA - MINE  YA - MAL!" triumphant finish
  { start: 6.85, duration: 0.22, freqStart: 165, freqEnd: 185, kind: 'la', gain: 1.0 },
  { start: 7.08, duration: 0.28, freqStart: 196, freqEnd: 220, kind: 'mine', gain: 1.1 },
  { start: 7.44, duration: 0.24, freqStart: 220, freqEnd: 233, kind: 'ya', gain: 1.08 },
  { start: 7.69, duration: 0.92, freqStart: 247, freqEnd: 196, kind: 'mal', gain: 1.25 },
];

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private cachedLoopBuffer: AudioBuffer | null = null;
  private renderPromise: Promise<AudioBuffer | null> | null = null;
  private isPausedByVisibility = false;

  private createPinkNoiseData(length: number, sampleRate: number, seedOffset = 0): Float32Array {
    const out = new Float32Array(length);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;

      const t = i / sampleRate;
      const mod = 0.84 + 0.1 * Math.sin(t * 1.15 + seedOffset) + 0.06 * Math.sin(t * 2.4);
      out[i] = pink * mod;
    }
    return out;
  }

  private async buildSeamlessChantBuffer(targetCtx: AudioContext): Promise<AudioBuffer | null> {
    if (this.cachedLoopBuffer) return this.cachedLoopBuffer;
    if (this.renderPromise) return this.renderPromise;

    this.renderPromise = (async () => {
      try {
        const OfflineCtx =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;

        const renderLen = Math.floor(RENDER_SAMPLE_RATE * (LOOP_DURATION_SEC + TAIL_WRAP_SEC));
        const loopLen = Math.floor(RENDER_SAMPLE_RATE * LOOP_DURATION_SEC);

        if (!OfflineCtx) {
          const fallback = targetCtx.createBuffer(2, loopLen, targetCtx.sampleRate);
          for (let ch = 0; ch < 2; ch++) {
            fallback
              .getChannelData(ch)
              .set(this.createPinkNoiseData(loopLen, targetCtx.sampleRate, ch * 1.5));
          }
          this.cachedLoopBuffer = fallback;
          return fallback;
        }

        const offline = new OfflineCtx(2, renderLen, RENDER_SAMPLE_RATE);

        const mixBus = offline.createGain();
        mixBus.gain.value = 0.85;
        mixBus.connect(offline.destination);

        // Lightweight 3-tap stereo stadium reflection network
        const echoSpecs = [
          { time: 0.072, gain: 0.28, lp: 2500 },
          { time: 0.160, gain: 0.20, lp: 1700 },
          { time: 0.285, gain: 0.13, lp: 1150 },
        ];
        echoSpecs.forEach((spec, idx) => {
          const d = offline.createDelay(0.5);
          d.delayTime.value = spec.time;
          const lp = offline.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = spec.lp;
          const g = offline.createGain();
          g.gain.value = spec.gain;
          const pan = offline.createStereoPanner();
          pan.pan.value = idx % 2 === 0 ? -0.35 : 0.35;

          mixBus.connect(d);
          d.connect(lp);
          lp.connect(g);
          g.connect(pan);
          pan.connect(offline.destination);
        });

        const noiseBuf = offline.createBuffer(2, renderLen, RENDER_SAMPLE_RATE);
        noiseBuf.getChannelData(0).set(this.createPinkNoiseData(renderLen, RENDER_SAMPLE_RATE, 0));
        noiseBuf.getChannelData(1).set(this.createPinkNoiseData(renderLen, RENDER_SAMPLE_RATE, 2.1));

        // 1. Continuous Stadium Crowd Roar & Cheering Bed
        const crowdSrc = offline.createBufferSource();
        crowdSrc.buffer = noiseBuf;

        const crowdLow = offline.createBiquadFilter();
        crowdLow.type = 'lowpass';
        crowdLow.frequency.value = 340;
        const crowdLowGain = offline.createGain();
        crowdLowGain.gain.value = 0.24;
        crowdSrc.connect(crowdLow);
        crowdLow.connect(crowdLowGain);
        crowdLowGain.connect(mixBus);

        const crowdMid = offline.createBiquadFilter();
        crowdMid.type = 'bandpass';
        crowdMid.frequency.value = 760;
        crowdMid.Q.value = 1.3;
        const crowdMidGain = offline.createGain();
        crowdMidGain.gain.value = 0.22;
        crowdSrc.connect(crowdMid);
        crowdMid.connect(crowdMidGain);
        crowdMidGain.connect(mixBus);

        crowdSrc.start(0);

        // 2. Supporters Shouting & Singing "LA-MINE YA-MAL!" Together
        const choirBus = offline.createGain();
        choirBus.gain.value = 0.60;
        choirBus.connect(mixBus);

        const detunes = [-30, -17, -7, 0, 8, 18, 29];

        LAMINE_YAMAL_CHANT.forEach((syl) => {
          const end = syl.start + syl.duration;
          const curve = SYLLABLE_FORMANTS[syl.kind];
          const transitionPoint = syl.start + Math.min(0.08, syl.duration * 0.35);

          const sylGain = offline.createGain();
          sylGain.gain.setValueAtTime(0.0001, syl.start);
          sylGain.gain.linearRampToValueAtTime(0.32 * syl.gain, syl.start + 0.04);
          sylGain.gain.setValueAtTime(0.29 * syl.gain, Math.max(syl.start + 0.05, end - 0.06));
          sylGain.gain.exponentialRampToValueAtTime(0.0005, end);

          // Tri-formant vocal tract filters (F1, F2, F3) articulating each syllable
          const f1 = offline.createBiquadFilter();
          f1.type = 'bandpass';
          f1.Q.value = 3.6;
          f1.frequency.setValueAtTime(curve.f1[0], syl.start);
          f1.frequency.linearRampToValueAtTime(curve.f1[1], transitionPoint);

          const f2 = offline.createBiquadFilter();
          f2.type = 'bandpass';
          f2.Q.value = 4.2;
          f2.frequency.setValueAtTime(curve.f2[0], syl.start);
          f2.frequency.linearRampToValueAtTime(curve.f2[1], transitionPoint);

          const f3 = offline.createBiquadFilter();
          f3.type = 'bandpass';
          f3.Q.value = 4.5;
          f3.frequency.setValueAtTime(curve.f3[0], syl.start);
          f3.frequency.linearRampToValueAtTime(curve.f3[1], transitionPoint);

          const f1Gain = offline.createGain();
          f1Gain.gain.value = 0.95;
          const f2Gain = offline.createGain();
          f2Gain.gain.value = 0.72;
          const f3Gain = offline.createGain();
          f3Gain.gain.value = 0.35;

          f1.connect(f1Gain);
          f2.connect(f2Gain);
          f3.connect(f3Gain);
          f1Gain.connect(sylGain);
          f2Gain.connect(sylGain);
          f3Gain.connect(sylGain);
          sylGain.connect(choirBus);

          // Optional nasal /m/ murmur onset for "MINE" & "MAL"
          if (curve.nasalStart) {
            const nasalOsc = offline.createOscillator();
            nasalOsc.type = 'sine';
            nasalOsc.frequency.setValueAtTime(syl.freqStart, syl.start);
            const nasalGain = offline.createGain();
            nasalGain.gain.setValueAtTime(0.001, syl.start);
            nasalGain.gain.linearRampToValueAtTime(0.24 * syl.gain, syl.start + 0.02);
            nasalGain.gain.exponentialRampToValueAtTime(0.001, syl.start + 0.065);
            nasalOsc.connect(nasalGain);
            nasalGain.connect(choirBus);
            nasalOsc.start(syl.start);
            nasalOsc.stop(syl.start + 0.07);
          }

          // 7 unison stadium crowd voices (baritone + upper octave shouts)
          detunes.forEach((cents, vIdx) => {
            const osc = offline.createOscillator();
            osc.type = vIdx % 2 === 0 ? 'sawtooth' : 'triangle';
            const octMult = vIdx >= 5 ? 2 : 1;
            osc.frequency.setValueAtTime(syl.freqStart * octMult, syl.start);
            osc.frequency.linearRampToValueAtTime(syl.freqEnd * octMult, end);
            osc.detune.setValueAtTime(cents, syl.start);

            const vGain = offline.createGain();
            vGain.gain.value = vIdx >= 5 ? 0.09 : 0.16;

            osc.connect(vGain);
            vGain.connect(f1);
            vGain.connect(f2);
            vGain.connect(f3);

            osc.start(syl.start);
            osc.stop(end + 0.02);
          });

          // Aspirated crowd shout noise through the same formants
          const breathSrc = offline.createBufferSource();
          breathSrc.buffer = noiseBuf;
          const breathGain = offline.createGain();
          breathGain.gain.setValueAtTime(0.46, syl.start);
          breathSrc.connect(breathGain);
          breathGain.connect(f1);
          breathGain.connect(f2);
          breathGain.connect(f3);
          breathSrc.start(syl.start, Math.random() * 4, syl.duration + 0.02);
        });

        // 3. Steady Stadium Terrace Drum + Supporters Clapping Together (every 0.6s)
        for (let beat = 0.0; beat < LOOP_DURATION_SEC - 0.15; beat += 0.6) {
          const isDownbeat = Math.round(beat / 0.6) % 2 === 0;

          const drum = offline.createOscillator();
          const drumGain = offline.createGain();
          drum.type = 'sine';
          drum.frequency.setValueAtTime(isDownbeat ? 84 : 70, beat);
          drum.frequency.exponentialRampToValueAtTime(38, beat + 0.15);

          drumGain.gain.setValueAtTime(0.001, beat);
          drumGain.gain.linearRampToValueAtTime(isDownbeat ? 0.24 : 0.14, beat + 0.01);
          drumGain.gain.exponentialRampToValueAtTime(0.001, beat + 0.20);

          drum.connect(drumGain);
          drumGain.connect(mixBus);
          drum.start(beat);
          drum.stop(beat + 0.22);

          [0, 0.012, 0.026].forEach((offset) => {
            const clapSrc = offline.createBufferSource();
            clapSrc.buffer = noiseBuf;
            const clapBp = offline.createBiquadFilter();
            clapBp.type = 'bandpass';
            clapBp.frequency.value = 1580;
            clapBp.Q.value = 1.5;

            const clapGain = offline.createGain();
            const t = beat + offset;
            clapGain.gain.setValueAtTime(0.001, t);
            clapGain.gain.linearRampToValueAtTime(isDownbeat ? 0.15 : 0.09, t + 0.008);
            clapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

            clapSrc.connect(clapBp);
            clapBp.connect(clapGain);
            clapGain.connect(mixBus);
            clapSrc.start(t, Math.random() * 5, 0.1);
          });
        }

        const rendered = await offline.startRendering();

        // Circular tail wrap + edge micro-fade -> 100% seamless loop
        const finalBuf = targetCtx.createBuffer(2, loopLen, RENDER_SAMPLE_RATE);
        const tailLen = rendered.length - loopLen;
        const microFade = Math.floor(RENDER_SAMPLE_RATE * 0.02);

        for (let ch = 0; ch < 2; ch++) {
          const src = rendered.getChannelData(ch);
          const dst = finalBuf.getChannelData(ch);
          for (let i = 0; i < loopLen; i++) {
            let sample = src[i];
            if (i < tailLen) {
              sample += src[loopLen + i];
            }
            if (i < microFade) {
              sample *= i / microFade;
            } else if (i > loopLen - microFade) {
              sample *= (loopLen - i) / microFade;
            }
            dst[i] = Math.max(-0.98, Math.min(0.98, sample));
          }
        }

        this.cachedLoopBuffer = finalBuf;
        return finalBuf;
      } catch {
        return null;
      } finally {
        this.renderPromise = null;
      }
    })();

    return this.renderPromise;
  }

  public async unlockAndPlay(): Promise<boolean> {
    if (this.isPausedByVisibility || typeof window === 'undefined') return false;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      if (this.ctx.state !== 'running') {
        return false;
      }

      if (!this.masterGain) {
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0, this.ctx.currentTime);
        master.connect(this.ctx.destination);
        this.masterGain = master;
      }

      if (!this.sourceNode) {
        const loopBuffer = await this.buildSeamlessChantBuffer(this.ctx);
        if (
          !loopBuffer ||
          !this.ctx ||
          !this.masterGain ||
          this.isPausedByVisibility ||
          this.sourceNode
        ) {
          return Boolean(this.sourceNode);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = loopBuffer;
        src.loop = true;
        src.connect(this.masterGain);
        src.start(0);
        this.sourceNode = src;
      }

      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(TARGET_VOLUME, now + 0.9);
      return true;
    } catch {
      return false;
    }
  }

  public pauseForVisibility(): void {
    this.isPausedByVisibility = true;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.15);
    }
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  public resumeFromVisibility(): void {
    this.isPausedByVisibility = false;
    void this.unlockAndPlay();
  }
}

export const stadiumAudio = new StadiumAudioEngine();

// Zero-Lag Stadium Audio Engine:
// - Soft, reduced-volume stadium crowd ambiance on an imperceptible 14s equal-power crossfade loop
// - Realistic acoustic referee pea-whistles (trill FM/AM + air jet + stadium slapback)
// - Realistic layered supporter hand-claps (micro-staggered palm transients + stadium echo)
// - Realistic English live football commentator voice via Web Speech API (best natural en-GB/en-US voice)

const TARGET_VOLUME = 0.22; // Reduced overall crowd & stadium mix volume
const LOOP_DURATION_SEC = 14.0;
const CROSSFADE_SEC = 3.0;
const RENDER_SAMPLE_RATE = 24000;

const COMMENTARY_LINES = [
  'What a brilliant ball through the midfield! Space opens up right down the flank!',
  'Great challenge right on the edge of the box, and the crowd is on its feet!',
  'He has got pace to burn here, looking for support inside the penalty area!',
  'Oh, what a save by the goalkeeper! Fingertips right onto the crossbar!',
  'The referee blows for a free kick in a very dangerous position now!',
  'Quick one-two on the counterattack, this stadium is electric tonight!',
  'Superb first touch under pressure, driving forward toward the goal!',
  'Corner kick coming up here, big moment in the match!',
];

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private cachedLoopBuffer: AudioBuffer | null = null;
  private renderPromise: Promise<AudioBuffer | null> | null = null;
  private isPausedByVisibility = false;

  // English commentator state
  private commentaryTimer: ReturnType<typeof setInterval> | null = null;
  private commentaryLineIndex = 0;
  private speechUnlocked = false;
  private cachedVoice: SpeechSynthesisVoice | null = null;

  private createCrowdNoiseChannel(
    length: number,
    sampleRate: number,
    phaseOffset: number
  ): Float32Array {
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
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.10;
      b6 = white * 0.115926;

      // Exact integer-period harmonic swell for seamless looping
      const t = i / sampleRate;
      const phase1 = (2 * Math.PI * 2 * t) / LOOP_DURATION_SEC + phaseOffset;
      const phase2 = (2 * Math.PI * 3 * t) / LOOP_DURATION_SEC + phaseOffset * 1.6;
      const swell = 0.80 + 0.12 * Math.sin(phase1) + 0.08 * Math.sin(phase2);

      out[i] = pink * swell;
    }
    return out;
  }

  private addRefereeWhistle(
    offline: OfflineAudioContext,
    dest: AudioNode,
    noiseBuf: AudioBuffer,
    startTime: number,
    duration: number,
    baseFreq = 2860
  ): void {
    const endTime = startTime + duration;
    const whistleGain = offline.createGain();
    whistleGain.gain.setValueAtTime(0.0001, startTime);
    whistleGain.gain.linearRampToValueAtTime(0.28, startTime + 0.022);
    whistleGain.gain.setValueAtTime(0.26, Math.max(startTime + 0.03, endTime - 0.04));
    whistleGain.gain.exponentialRampToValueAtTime(0.0005, endTime);

    const pan = offline.createStereoPanner();
    pan.pan.value = 0.1;
    whistleGain.connect(pan);
    pan.connect(dest);

    // Subtle stadium whistle echoes
    [
      { delay: 0.13, gain: 0.32, pan: -0.45 },
      { delay: 0.27, gain: 0.18, pan: 0.45 },
    ].forEach((echo) => {
      const d = offline.createDelay(0.4);
      d.delayTime.value = echo.delay;
      const lp = offline.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      const eg = offline.createGain();
      eg.gain.value = echo.gain;
      const ep = offline.createStereoPanner();
      ep.pan.value = echo.pan;
      whistleGain.connect(d);
      d.connect(lp);
      lp.connect(eg);
      eg.connect(ep);
      ep.connect(dest);
    });

    // Pea-whistle trill LFO (~38 Hz acoustic ball flutter)
    const trillLfo = offline.createOscillator();
    trillLfo.type = 'sine';
    trillLfo.frequency.value = 38;

    const pitchMod = offline.createGain();
    pitchMod.gain.value = 75;
    trillLfo.connect(pitchMod);

    const ampMod = offline.createGain();
    ampMod.gain.value = 0.065;
    trillLfo.connect(ampMod);
    ampMod.connect(whistleGain.gain);

    // Primary whistle resonance + upper overtone
    const tone1 = offline.createOscillator();
    tone1.type = 'sine';
    tone1.frequency.setValueAtTime(baseFreq * 0.96, startTime);
    tone1.frequency.linearRampToValueAtTime(baseFreq, startTime + 0.035);
    tone1.frequency.linearRampToValueAtTime(baseFreq * 0.985, endTime);
    pitchMod.connect(tone1.frequency);

    const tone2 = offline.createOscillator();
    tone2.type = 'sine';
    tone2.frequency.setValueAtTime(baseFreq * 1.48, startTime);
    pitchMod.connect(tone2.frequency);

    const t1Gain = offline.createGain();
    t1Gain.gain.value = 0.72;
    const t2Gain = offline.createGain();
    t2Gain.gain.value = 0.20;

    tone1.connect(t1Gain);
    tone2.connect(t2Gain);
    t1Gain.connect(whistleGain);
    t2Gain.connect(whistleGain);

    // Air-jet hiss inside the whistle mouthpiece
    const jetSrc = offline.createBufferSource();
    jetSrc.buffer = noiseBuf;
    const jetBp = offline.createBiquadFilter();
    jetBp.type = 'bandpass';
    jetBp.frequency.value = baseFreq + 300;
    jetBp.Q.value = 2.2;
    const jetGain = offline.createGain();
    jetGain.gain.value = 0.55;
    jetSrc.connect(jetBp);
    jetBp.connect(jetGain);
    jetGain.connect(whistleGain);

    trillLfo.start(startTime);
    tone1.start(startTime);
    tone2.start(startTime);
    jetSrc.start(startTime, Math.random() * 3, duration + 0.02);

    trillLfo.stop(endTime + 0.02);
    tone1.stop(endTime + 0.02);
    tone2.stop(endTime + 0.02);
  }

  private addHandClap(
    offline: OfflineAudioContext,
    dest: AudioNode,
    noiseBuf: AudioBuffer,
    startTime: number,
    panValue: number,
    intensity = 1.0
  ): void {
    // 5 micro-staggered hand slaps create an authentic organic supporter hand-clap
    [0, 0.008, 0.017, 0.027, 0.036].forEach((offset, idx) => {
      const t0 = startTime + offset;
      const dur = 0.068 + idx * 0.008;

      const src = offline.createBufferSource();
      src.buffer = noiseBuf;

      // Lower palm cup resonance (~1050 Hz) + sharp skin slap (~2200 Hz)
      const palmBp = offline.createBiquadFilter();
      palmBp.type = 'bandpass';
      palmBp.frequency.value = 1020 + (idx % 3) * 140;
      palmBp.Q.value = 1.4;

      const slapBp = offline.createBiquadFilter();
      slapBp.type = 'bandpass';
      slapBp.frequency.value = 2250 + (idx % 2) * 280;
      slapBp.Q.value = 1.3;

      const env = offline.createGain();
      const peak = (idx === 0 ? 0.36 : 0.24) * intensity;
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(peak, t0 + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);

      const pan = offline.createStereoPanner();
      pan.pan.value = Math.max(-0.9, Math.min(0.9, panValue + (idx - 2) * 0.12));

      src.connect(palmBp);
      src.connect(slapBp);
      palmBp.connect(env);
      slapBp.connect(env);
      env.connect(pan);
      pan.connect(dest);

      src.start(t0, Math.random() * 5, dur + 0.02);
    });
  }

  private async buildSeamlessStadiumBuffer(
    sampleRateHint = RENDER_SAMPLE_RATE
  ): Promise<AudioBuffer | null> {
    if (this.cachedLoopBuffer) return this.cachedLoopBuffer;
    if (this.renderPromise) return this.renderPromise;

    this.renderPromise = (async () => {
      try {
        const OfflineCtx =
          window.OfflineAudioContext ||
          (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext })
            .webkitOfflineAudioContext;

        const sr = OfflineCtx ? RENDER_SAMPLE_RATE : sampleRateHint;
        const loopLen = Math.floor(sr * LOOP_DURATION_SEC);
        const fadeLen = Math.floor(sr * CROSSFADE_SEC);
        const renderLen = loopLen + fadeLen;

        if (!OfflineCtx) {
          const fallbackCtx = this.ctx;
          if (!fallbackCtx) return null;
          const fallback = fallbackCtx.createBuffer(2, loopLen, sr);
          fallback.getChannelData(0).set(this.createCrowdNoiseChannel(loopLen, sr, 0));
          fallback.getChannelData(1).set(this.createCrowdNoiseChannel(loopLen, sr, 1.9));
          this.cachedLoopBuffer = fallback;
          return fallback;
        }

        const offline = new OfflineCtx(2, renderLen, sr);

        const mixBus = offline.createGain();
        mixBus.gain.value = 1.0;
        mixBus.connect(offline.destination);

        const leftNoiseBuf = offline.createBuffer(1, renderLen, sr);
        leftNoiseBuf.getChannelData(0).set(this.createCrowdNoiseChannel(renderLen, sr, 0));

        const rightNoiseBuf = offline.createBuffer(1, renderLen, sr);
        rightNoiseBuf.getChannelData(0).set(this.createCrowdNoiseChannel(renderLen, sr, 2.05));

        // 1. Reduced-volume Stadium Crowd Bed (kept soft so commentator, whistles & claps stand out)
        const crowdBus = offline.createGain();
        crowdBus.gain.value = 0.24; // Soft background crowd level
        crowdBus.connect(mixBus);

        const connectCrowdBed = (buf: AudioBuffer, panValue: number) => {
          const src = offline.createBufferSource();
          src.buffer = buf;

          const panner = offline.createStereoPanner();
          panner.pan.value = panValue;
          panner.connect(crowdBus);

          const low = offline.createBiquadFilter();
          low.type = 'lowpass';
          low.frequency.value = 260;
          const lowGain = offline.createGain();
          lowGain.gain.value = 0.45;
          src.connect(low);
          low.connect(lowGain);
          lowGain.connect(panner);

          const mid = offline.createBiquadFilter();
          mid.type = 'bandpass';
          mid.frequency.value = 620;
          mid.Q.value = 0.85;
          const midGain = offline.createGain();
          midGain.gain.value = 0.68;
          src.connect(mid);
          mid.connect(midGain);
          midGain.connect(panner);

          const air = offline.createBiquadFilter();
          air.type = 'bandpass';
          air.frequency.value = 1750;
          air.Q.value = 0.9;
          const airGain = offline.createGain();
          airGain.gain.value = 0.16;
          src.connect(air);
          air.connect(airGain);
          airGain.connect(panner);

          src.start(0);
        };

        connectCrowdBed(leftNoiseBuf, -0.58);
        connectCrowdBed(rightNoiseBuf, 0.58);

        // 2. Subtle distant stadium shouts deep in the background at spaced moments
        const distantShoutBus = offline.createGain();
        distantShoutBus.gain.value = 0.14;
        const distantLp = offline.createBiquadFilter();
        distantLp.type = 'lowpass';
        distantLp.frequency.value = 1350;
        distantShoutBus.connect(distantLp);
        distantLp.connect(mixBus);

        [
          { start: 6.3, dur: 0.9, basePitch: 178, peakPitch: 232, f1: 480, f2: 900, pan: 0.45 },
          { start: 11.4, dur: 0.95, basePitch: 198, peakPitch: 256, f1: 660, f2: 1100, pan: -0.45 },
        ].forEach((moment, mIdx) => {
          const mPan = offline.createStereoPanner();
          mPan.pan.value = moment.pan;
          mPan.connect(distantShoutBus);

          [-0.05, 0.03].forEach((offset, vIdx) => {
            const t0 = moment.start + offset;
            const tEnd = t0 + moment.dur;
            const env = offline.createGain();
            env.gain.setValueAtTime(0.0001, t0);
            env.gain.linearRampToValueAtTime(0.24, t0 + moment.dur * 0.3);
            env.gain.exponentialRampToValueAtTime(0.0005, tEnd);

            const f1 = offline.createBiquadFilter();
            f1.type = 'bandpass';
            f1.frequency.value = moment.f1;
            f1.Q.value = 3.2;

            const f2 = offline.createBiquadFilter();
            f2.type = 'bandpass';
            f2.frequency.value = moment.f2;
            f2.Q.value = 3.6;

            f1.connect(env);
            f2.connect(env);
            env.connect(mPan);

            const osc = offline.createOscillator();
            osc.type = 'sawtooth';
            const scale = 1 + (vIdx - 0.5) * 0.08;
            osc.frequency.setValueAtTime(moment.basePitch * scale, t0);
            osc.frequency.linearRampToValueAtTime(moment.peakPitch * scale, t0 + moment.dur * 0.35);
            osc.frequency.linearRampToValueAtTime(moment.basePitch * 0.9 * scale, tEnd);

            const og = offline.createGain();
            og.gain.value = 0.22;
            osc.connect(og);
            og.connect(f1);
            og.connect(f2);
            osc.start(t0);
            osc.stop(tEnd + 0.02);

            const airSrc = offline.createBufferSource();
            airSrc.buffer = mIdx % 2 === 0 ? leftNoiseBuf : rightNoiseBuf;
            const ag = offline.createGain();
            ag.gain.value = 0.55;
            airSrc.connect(ag);
            ag.connect(f1);
            ag.connect(f2);
            airSrc.start(t0, Math.random() * 4, moment.dur + 0.02);
          });
        });

        // 3. Realistic Referee Whistles ("coups de sifflet") inside [3.5s .. 13.0s]
        // Double whistle (pip! peeeep!) around 3.85s
        this.addRefereeWhistle(offline, mixBus, leftNoiseBuf, 3.85, 0.16, 2890);
        this.addRefereeWhistle(offline, mixBus, leftNoiseBuf, 4.12, 0.48, 2840);
        // Sharp match play whistle around 10.35s
        this.addRefereeWhistle(offline, mixBus, rightNoiseBuf, 10.35, 0.42, 2870);

        // 4. Realistic Supporters Hand Claps ("tape main") inside [3.5s .. 13.2s]
        const clapBus = offline.createGain();
        clapBus.gain.value = 0.92;
        clapBus.connect(mixBus);

        // Stadium echo for hand-claps
        const clapEcho = offline.createDelay(0.4);
        clapEcho.delayTime.value = 0.14;
        const clapEchoLp = offline.createBiquadFilter();
        clapEchoLp.type = 'lowpass';
        clapEchoLp.frequency.value = 1800;
        const clapEchoGain = offline.createGain();
        clapEchoGain.gain.value = 0.26;
        clapBus.connect(clapEcho);
        clapEcho.connect(clapEchoLp);
        clapEchoLp.connect(clapEchoGain);
        clapEchoGain.connect(mixBus);

        // Sequence 1: Rhythmic 4-clap supporter encouragement (5.25s)
        [5.25, 5.68, 6.11, 6.54].forEach((t, i) => {
          this.addHandClap(offline, clapBus, i % 2 === 0 ? leftNoiseBuf : rightNoiseBuf, t, i % 2 === 0 ? -0.35 : 0.35, 0.95);
        });
        // Sequence 2: Enthusiastic quick claps (7.85s)
        [7.85, 8.22, 8.59, 8.82, 9.05].forEach((t, i) => {
          this.addHandClap(offline, clapBus, i % 2 === 0 ? rightNoiseBuf : leftNoiseBuf, t, (i % 3 - 1) * 0.35, 1.05);
        });
        // Sequence 3: Applause clap finish (12.0s)
        [12.0, 12.36, 12.72, 13.08].forEach((t, i) => {
          this.addHandClap(offline, clapBus, i % 2 === 0 ? leftNoiseBuf : rightNoiseBuf, t, (i % 2 === 0 ? -0.28 : 0.28), 0.9);
        });

        const rendered = await offline.startRendering();

        // Equal-power overlap-add crossfade over CROSSFADE_SEC -> imperceptible seamless loop
        const finalBuf = offline.createBuffer(2, loopLen, sr);
        let maxAbs = 0.001;

        for (let ch = 0; ch < 2; ch++) {
          const src = rendered.getChannelData(ch);
          const dst = finalBuf.getChannelData(ch);

          for (let i = 0; i < loopLen; i++) {
            let sample: number;
            if (i < fadeLen) {
              const ratio = i / fadeLen;
              const fadeIn = Math.sin(ratio * Math.PI * 0.5);
              const fadeOut = Math.cos(ratio * Math.PI * 0.5);
              sample = src[i] * fadeIn + src[loopLen + i] * fadeOut;
            } else {
              sample = src[i];
            }
            dst[i] = sample;
            const abs = Math.abs(sample);
            if (abs > maxAbs) maxAbs = abs;
          }
        }

        const normScale = Math.min(2.2, 0.78 / maxAbs);
        for (let ch = 0; ch < 2; ch++) {
          const dst = finalBuf.getChannelData(ch);
          for (let i = 0; i < loopLen; i++) {
            dst[i] = Math.max(-0.95, Math.min(0.95, dst[i] * normScale));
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

  private resolveBestEnglishVoice(): SpeechSynthesisVoice | null {
    if (this.cachedVoice) return this.cachedVoice;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const preferredPatterns = [
      /google uk english male/i,
      /daniel/i,
      /arthur/i,
      /oliver/i,
      /microsoft ryan/i,
      /microsoft george/i,
      /google us english/i,
      /en[-_]gb/i,
      /en[-_]us/i,
    ];

    for (const pattern of preferredPatterns) {
      const found = voices.find(
        (v) => pattern.test(v.name) || (v.lang && pattern.test(v.lang))
      );
      if (found) {
        this.cachedVoice = found;
        return found;
      }
    }

    const anyEnglish = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    if (anyEnglish) {
      this.cachedVoice = anyEnglish;
      return anyEnglish;
    }

    return null;
  }

  private speakCommentaryLine(isInitialPrime = false): void {
    if (
      this.isPausedByVisibility ||
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (!isInitialPrime && (synth.speaking || synth.pending)) {
        return;
      }
      if (isInitialPrime) {
        synth.cancel();
      }

      const line = isInitialPrime
        ? 'Live from the stadium tonight, incredible atmosphere as play gets underway!'
        : COMMENTARY_LINES[this.commentaryLineIndex % COMMENTARY_LINES.length];

      if (!isInitialPrime) {
        this.commentaryLineIndex = (this.commentaryLineIndex + 1) % COMMENTARY_LINES.length;
      }

      const utterance = new SpeechSynthesisUtterance(line);
      const voice = this.resolveBestEnglishVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || 'en-GB';
      } else {
        utterance.lang = 'en-GB';
      }
      utterance.rate = 1.12;
      utterance.pitch = 0.98;
      utterance.volume = 0.88;

      synth.speak(utterance);
      this.speechUnlocked = true;
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  private startCommentaryLoop(): void {
    if (this.commentaryTimer || typeof window === 'undefined') return;

    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        this.cachedVoice = null;
        this.resolveBestEnglishVoice();
      };
    }

    this.commentaryTimer = setInterval(() => {
      if (!this.isPausedByVisibility && this.speechUnlocked) {
        this.speakCommentaryLine(false);
      }
    }, 11500);
  }

  private stopCommentaryLoop(): void {
    if (this.commentaryTimer) {
      clearInterval(this.commentaryTimer);
      this.commentaryTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  public prewarm(): void {
    if (typeof window === 'undefined') return;
    if (!this.cachedLoopBuffer && !this.renderPromise) {
      void this.buildSeamlessStadiumBuffer();
    }
    if ('speechSynthesis' in window) {
      this.resolveBestEnglishVoice();
    }
  }

  public async unlockAndPlay(fromUserGesture = false): Promise<boolean> {
    if (this.isPausedByVisibility || typeof window === 'undefined') return false;

    if (fromUserGesture && !this.speechUnlocked) {
      this.speakCommentaryLine(true);
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      const resumePromise =
        this.ctx.state === 'suspended' ? this.ctx.resume().catch(() => {}) : Promise.resolve();

      const loopBuffer = await this.buildSeamlessStadiumBuffer(this.ctx.sampleRate);
      await resumePromise;

      if (!this.ctx || this.ctx.state !== 'running' || !loopBuffer || this.isPausedByVisibility) {
        return false;
      }

      if (!this.masterGain) {
        const master = this.ctx.createGain();
        master.gain.setValueAtTime(0, this.ctx.currentTime);
        master.connect(this.ctx.destination);
        this.masterGain = master;
      }

      if (!this.sourceNode) {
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
      this.masterGain.gain.linearRampToValueAtTime(TARGET_VOLUME, now + 0.7);

      this.startCommentaryLoop();
      return true;
    } catch {
      return false;
    }
  }

  public pauseForVisibility(): void {
    this.isPausedByVisibility = true;
    this.stopCommentaryLoop();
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
    void this.unlockAndPlay(false);
  }
}

export const stadiumAudio = new StadiumAudioEngine();

"use client";

import type { SceneMode } from "./phenomenaGeometry";

export interface AudioSceneState {
  mode: SceneMode;
  totality: number; // 0..1
  obscuration: number; // 0..1
  playing: boolean; // timeline playback active
}

interface PadVoice {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  gain: GainNode;
  pan: StereoPannerNode;
}

// D Lydian (luminous golden awe for Solar Eclipse) — Hz frequencies
const SOLAR_CHORDS: number[][] = [
  [146.83, 220.0, 329.63, 369.99], // Dmaj9 (D3, A3, E4, F#4)
  [146.83, 220.0, 277.18, 329.63], // Aadd9/D (D3, A3, C#4, E4)
  [123.47, 185.0, 220.0, 293.66],  // Bm7 (B2, F#3, A3, D4)
  [98.0, 146.83, 220.0, 277.18],   // Gmaj7#11 (G2, D3, A3, C#4)
];

const SOLAR_SCALE_BELLS = [587.33, 659.25, 739.99, 880.0, 987.77, 1108.73, 1174.66]; // D5 Lydian

// D Dorian / Aeolian (mysterious nocturnal majesty for Lunar Blood Moon) — Hz frequencies
const LUNAR_CHORDS: number[][] = [
  [146.83, 220.0, 261.63, 349.23], // Dm7 (D3, A3, C4, F4)
  [116.54, 174.61, 220.0, 261.63], // Bbmaj9 (Bb2, F3, A3, C4)
  [98.0, 146.83, 174.61, 233.08],  // Gm7 (G2, D3, F3, Bb3)
  [110.0, 164.81, 196.0, 261.63],  // Am7 (A2, E3, G3, C4)
];

const LUNAR_SCALE_BELLS = [523.25, 587.33, 659.25, 698.46, 880.0, 1046.5, 1174.66]; // D5 Aeolian/Dorian

// C Lydian / Airy Major9 (crystalline lunar phases cycle)
const PHASES_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66], // Cmaj9
  [146.83, 220.0, 261.63, 329.63], // Dm9
  [164.81, 246.94, 293.66, 392.0], // Em7
  [110.0, 164.81, 246.94, 293.66], // Asus2/Am9
];
const PHASES_SCALE_BELLS = [523.25, 587.33, 659.25, 783.99, 987.77, 1046.5, 1174.66];

// F Lydian / Warm pastoral cosmos (Earth Seasons)
const SEASONS_CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [130.81, 196.0, 261.63, 329.63], // Cadd9
  [146.83, 220.0, 261.63, 349.23], // Dm7
  [116.54, 174.61, 220.0, 293.66], // Bbmaj7
];
const SEASONS_SCALE_BELLS = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 1046.5];

// E Dorian / Open sci-fi fifths (Transit of Venus)
const TRANSIT_CHORDS: number[][] = [
  [164.81, 246.94, 293.66, 369.99], // Em9
  [146.83, 220.0, 293.66, 369.99],  // Dmaj9
  [123.47, 185.0, 246.94, 329.63],  // Bsus4
  [130.81, 196.0, 246.94, 329.63],  // Cmaj7
];
const TRANSIT_SCALE_BELLS = [587.33, 659.25, 739.99, 783.99, 987.77, 1174.66, 1318.51];

function chordsForMode(mode: SceneMode): number[][] {
  if (mode === "lunar") return LUNAR_CHORDS;
  if (mode === "phases") return PHASES_CHORDS;
  if (mode === "seasons") return SEASONS_CHORDS;
  if (mode === "transit") return TRANSIT_CHORDS;
  return SOLAR_CHORDS;
}

function bellsForMode(mode: SceneMode): number[] {
  if (mode === "lunar") return LUNAR_SCALE_BELLS;
  if (mode === "phases") return PHASES_SCALE_BELLS;
  if (mode === "seasons") return SEASONS_SCALE_BELLS;
  if (mode === "transit") return TRANSIT_SCALE_BELLS;
  return SOLAR_SCALE_BELLS;
}

/**
 * Studio-grade generative Web Audio cosmic soundtrack engine.
 * Combines warm detuned analog pads, sub-bass totality swell, stereo cathedral
 * convolution reverb, ping-pong starlight chimes, and subtle solar-wind noise.
 */
export class EclipseAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padBus: GainNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private coronaOscA: OscillatorNode | null = null;
  private coronaOscB: OscillatorNode | null = null;
  private coronaGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private fxInput: GainNode | null = null;
  private padVoices: PadVoice[] = [];

  private chordTimer: number | null = null;
  private chimeTimer: number | null = null;
  private chordIndex = 0;
  private running = false;
  private volume = 0.65;
  private state: AudioSceneState = {
    mode: "solar",
    totality: 0,
    obscuration: 0,
    playing: false,
  };

  public isRunning(): boolean {
    return this.running;
  }

  public async start(initialState: AudioSceneState, volume: number): Promise<void> {
    this.state = { ...initialState };
    this.volume = volume;

    if (!this.ctx) {
      this.buildGraph();
    }
    if (!this.ctx || !this.masterGain) return;

    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(this.volume * 0.72, now + 1.4);

    if (!this.running) {
      this.running = true;
      this.applyChord(true);
      this.updateScene(this.state);
      this.startSchedulers();
    }
  }

  public stop(): void {
    if (!this.ctx || !this.masterGain) return;
    this.running = false;
    this.clearSchedulers();

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.85);
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    if (!this.ctx || !this.masterGain || !this.running) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.volume * 0.72, now, 0.12);
  }

  public updateScene(next: AudioSceneState): void {
    const modeChanged = next.mode !== this.state.mode;
    this.state = { ...next };

    if (!this.ctx || !this.running) return;
    const now = this.ctx.currentTime;

    if (modeChanged) {
      this.chordIndex = 0;
      this.applyChord(false);
    }

    // Dynamic filter opening & totality awe swell
    if (this.padFilter) {
      const baseCutoff = next.mode === "solar" ? 560 : 410;
      const targetCutoff = baseCutoff + next.obscuration * 260 + next.totality * 440;
      this.padFilter.frequency.setTargetAtTime(targetCutoff, now, 0.45);
    }

    // Sub-bass gravitational presence deepens smoothly during totality
    if (this.subGain) {
      const targetSub = 0.13 + next.obscuration * 0.06 + next.totality * 0.11;
      this.subGain.gain.setTargetAtTime(targetSub, now, 0.5);
    }

    // Ethereal high fifth/ninth corona shimmer rises gently at 食甚 (Totality)
    if (this.coronaGain && this.coronaOscA && this.coronaOscB) {
      const targetCorona = next.totality * 0.085;
      this.coronaGain.gain.setTargetAtTime(targetCorona, now, 0.65);
      // Solar corona: luminous A5 + E6; Lunar blood moon: haunting A5 + F5
      this.coronaOscA.frequency.setTargetAtTime(next.mode === "solar" ? 440.0 : 349.23, now, 0.9);
      this.coronaOscB.frequency.setTargetAtTime(next.mode === "solar" ? 659.25 : 523.25, now, 0.9);
    }

    // Gentle solar wind presence subtly softens during totality hush
    if (this.windGain) {
      const windLevel = (next.mode === "solar" ? 0.032 : 0.022) * (1 - next.totality * 0.35);
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.5);
    }
  }

  /** Soft crystalline accent chime when user jumps to a key eclipse milestone. */
  public playMilestoneCue(isMajor = false): void {
    if (!this.ctx || !this.running || !this.fxInput) return;
    const scale = bellsForMode(this.state.mode);
    const freq = isMajor ? scale[3] : scale[Math.floor(Math.random() * 4)];
    this.triggerStarChime(freq, isMajor ? 0.11 : 0.065, isMajor ? 4.4 : 2.8, 0);
  }

  public dispose(): void {
    this.clearSchedulers();
    this.running = false;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.padVoices = [];
  }

  private buildGraph(): void {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master dynamics glue + gain
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 24;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.35;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Lush 4.5s Stereo Cathedral Convolution Reverb
    const reverb = ctx.createConvolver();
    reverb.buffer = this.createSpaceImpulse(ctx, 4.5, 2.7);
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = 0.62;
    const dryBus = ctx.createGain();
    dryBus.gain.value = 0.58;

    const fxInput = ctx.createGain();
    fxInput.connect(dryBus);
    fxInput.connect(reverb);
    reverb.connect(reverbWet);
    dryBus.connect(compressor);
    reverbWet.connect(compressor);
    this.fxInput = fxInput;

    // Subtle stereo ping-pong space delay feeding into reverb for starlight chimes
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.43;
    delayR.delayTime.value = 0.64;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.32;
    const delayOut = ctx.createGain();
    delayOut.gain.value = 0.28;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 2200;

    fxInput.connect(delayL);
    delayL.connect(delayFilter);
    delayFilter.connect(delayR);
    delayR.connect(delayFb);
    delayFb.connect(delayL);
    delayL.connect(delayOut);
    delayR.connect(delayOut);
    delayOut.connect(reverb);

    // Warm Analog Cosmic Pad Bus (4 stereo detuned voices -> breathing LPF -> fxInput)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 540;
    padFilter.Q.value = 0.9;

    const padBus = ctx.createGain();
    padBus.gain.value = 0.16;
    padFilter.connect(padBus);
    padBus.connect(fxInput);
    this.padFilter = padFilter;
    this.padBus = padBus;

    // Slow organic breathing LFO on the pad bus
    const breathLfo = ctx.createOscillator();
    breathLfo.type = "sine";
    breathLfo.frequency.value = 0.065; // ~15s cosmic breath
    const breathDepth = ctx.createGain();
    breathDepth.gain.value = 0.032;
    breathLfo.connect(breathDepth);
    breathDepth.connect(padBus.gain);
    breathLfo.start();

    const pans = [-0.48, -0.16, 0.18, 0.48];
    const initialChord = SOLAR_CHORDS[0];
    this.padVoices = initialChord.map((freq, idx) => {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = idx === 0 ? "triangle" : "sawtooth";
      oscB.type = "triangle";
      oscA.frequency.value = freq;
      oscB.frequency.value = freq;
      oscA.detune.value = -5.5;
      oscB.detune.value = 6.2;

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.36 : 0.22;

      const pan = ctx.createStereoPanner();
      pan.pan.value = pans[idx];

      oscA.connect(voiceGain);
      oscB.connect(voiceGain);
      voiceGain.connect(pan);
      pan.connect(padFilter);

      oscA.start();
      oscB.start();
      return { oscA, oscB, gain: voiceGain, pan };
    });

    // Deep Celestial Sub-Bass Drone (D2 = 73.42 Hz)
    const subOsc = ctx.createOscillator();
    subOsc.type = "sine";
    subOsc.frequency.value = 73.42;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.14;
    subOsc.connect(subGain);
    subGain.connect(compressor);
    subOsc.start();
    this.subOsc = subOsc;
    this.subGain = subGain;

    // Ethereal Totality Corona Shimmer Organ (rises at 食甚)
    const coronaOscA = ctx.createOscillator();
    const coronaOscB = ctx.createOscillator();
    coronaOscA.type = "sine";
    coronaOscB.type = "triangle";
    coronaOscA.frequency.value = 440.0;
    coronaOscB.frequency.value = 659.25;
    coronaOscB.detune.value = 4.0;
    const coronaFilter = ctx.createBiquadFilter();
    coronaFilter.type = "lowpass";
    coronaFilter.frequency.value = 1400;
    const coronaGain = ctx.createGain();
    coronaGain.gain.value = 0.0001;
    coronaOscA.connect(coronaFilter);
    coronaOscB.connect(coronaFilter);
    coronaFilter.connect(coronaGain);
    coronaGain.connect(reverb);
    coronaOscA.start();
    coronaOscB.start();
    this.coronaOscA = coronaOscA;
    this.coronaOscB = coronaOscB;
    this.coronaGain = coronaGain;

    // Ultra-gentle Solar Wind Atmospheric Texture (filtered pink noise)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = this.createPinkNoiseBuffer(ctx, 6);
    noiseSource.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 340;
    windFilter.Q.value = 1.4;

    const windLfo = ctx.createOscillator();
    windLfo.type = "sine";
    windLfo.frequency.value = 0.045;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 140;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.028;
    noiseSource.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(reverb);
    noiseSource.start();
    this.windGain = windGain;
  }

  private applyChord(immediate: boolean): void {
    if (!this.ctx) return;
    const chords = chordsForMode(this.state.mode);
    const chord = chords[this.chordIndex % chords.length];
    const now = this.ctx.currentTime;
    const glide = immediate ? 0.05 : 2.8;

    this.padVoices.forEach((voice, i) => {
      const target = chord[i] ?? chord[0];
      voice.oscA.frequency.cancelScheduledValues(now);
      voice.oscB.frequency.cancelScheduledValues(now);
      voice.oscA.frequency.setTargetAtTime(target, now, glide * 0.35);
      voice.oscB.frequency.setTargetAtTime(target, now, glide * 0.35);
    });

    // Root bass tracks chord root an octave down
    if (this.subOsc) {
      const subFreq = chord[0] * 0.5;
      this.subOsc.frequency.cancelScheduledValues(now);
      this.subOsc.frequency.setTargetAtTime(subFreq, now, glide * 0.4);
    }
  }

  private startSchedulers(): void {
    this.clearSchedulers();

    // Evolve harmonic progression gently every 11 seconds
    this.chordTimer = window.setInterval(() => {
      if (!this.running) return;
      this.chordIndex = (this.chordIndex + 1) % 4;
      this.applyChord(false);
    }, 11000);

    // Schedule poetic drifting starlight chimes
    const scheduleNextChime = () => {
      if (!this.running) return;
      const delayMs = this.state.playing ? 1700 + Math.random() * 1900 : 2800 + Math.random() * 2800;
      this.chimeTimer = window.setTimeout(() => {
        if (!this.running) return;
        const scale = bellsForMode(this.state.mode);
        const idx = Math.floor(Math.random() * scale.length);
        const freq = scale[idx];
        const pan = (Math.random() - 0.5) * 1.25;
        const gain = (0.042 + Math.random() * 0.032) * (0.85 + this.state.totality * 0.45);
        this.triggerStarChime(freq, gain, 3.6 + Math.random() * 2.0, pan);

        // Occasionally layer a delicate fifth / octave sparkle during orbital playback
        if (this.state.playing && Math.random() > 0.55) {
          const pairFreq = scale[(idx + 2) % scale.length];
          window.setTimeout(() => {
            if (this.running) this.triggerStarChime(pairFreq, gain * 0.65, 3.2, -pan * 0.7);
          }, 420);
        }
        scheduleNextChime();
      }, delayMs);
    };

    // Play a welcoming opening harmonic note after 1.1s
    this.chimeTimer = window.setTimeout(() => {
      if (!this.running) return;
      const scale = bellsForMode(this.state.mode);
      this.triggerStarChime(scale[3], 0.07, 4.2, -0.2);
      scheduleNextChime();
    }, 1100);
  }

  private clearSchedulers(): void {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  private triggerStarChime(freq: number, peakGain: number, duration: number, panValue: number): void {
    if (!this.ctx || !this.fxInput) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    osc.type = "sine";
    overtone.type = "triangle";
    osc.frequency.value = freq;
    overtone.frequency.value = freq * 2.0;

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.45);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.055);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.85, Math.min(0.85, panValue));

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(pan);
    pan.connect(this.fxInput);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.1);
    overtone.stop(now + duration + 0.1);
  }

  private createSpaceImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // One-pole low-pass damping for velvety warm hall reverb
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env;
      }
    }
    return buffer;
  }

  private createPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }
}

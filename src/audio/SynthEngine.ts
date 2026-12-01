import { state } from '../core/GameState';
import { BiomeTheme, getActiveBiome } from '../config/biomes';

const SFX_CD: Record<string, number> = {
  rifle: 65,
  deploy_infantry: 120,
  cannon: 110,
  deploy_tank: 240,
  tank_explode: 160,
  bomb_impact: 130,
  tower_fall: 450,
  turret: 140,
  jet: 340,
  tap: 85,
  shield: 300,
  emp: 350,
  hack: 350,
  meteor: 160,
  meteor_alert: 700,
  panic: 2600,
  frenzy: 400,
  sudden_horn: 800,
  nuclear_siren: 700,
  orbital_boom: 400,
  victory: 500,
  follow: 200,
};

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

interface BiomeTrack {
  baseBpm: number;
  brassWave: OscillatorType;
  brassCutoff: number;
  stringCutoff: number;
  accentKind: 'bell' | 'anvil' | 'darbuka' | 'wood';
  snareSteps: number[];
  hatSteps: number[];
  accentSteps: number[];
  bass: (number | null)[];
  brass: (number | null)[];
  counter: (number | null)[];
  strings: number[][];
}

type TrackLine = (number | null)[];
type BarOffsets = [number, number, number, number];

function expandTrackLine(pattern: TrackLine, offsets: BarOffsets): TrackLine {
  if (pattern.length !== 16) throw new Error('Biome music motifs must contain 16 steps');
  return offsets.flatMap((offset) => pattern.map((note) => note === null ? null : note + offset));
}

function makeBiomeTrack(
  settings: Omit<BiomeTrack, 'bass' | 'brass' | 'counter'>,
  motifs: { bass: TrackLine; brass: TrackLine; counter: TrackLine; offsets: BarOffsets },
): BiomeTrack {
  return {
    ...settings,
    bass: expandTrackLine(motifs.bass, motifs.offsets),
    brass: expandTrackLine(motifs.brass, motifs.offsets),
    counter: expandTrackLine(motifs.counter, motifs.offsets),
  };
}

const BIOME_TRACKS: Record<BiomeTheme['id'], BiomeTrack> = {
  // 1. Bosque Ancestral — Marcha Real Heroica en Re menor (Dm -> Bb -> C -> A7)
  grove: {
    baseBpm: 132,
    brassWave: 'sawtooth',
    brassCutoff: 2450,
    stringCutoff: 1750,
    accentKind: 'wood',
    snareSteps: [4, 12, 14, 15],
    hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    accentSteps: [3, 7, 11, 15],
    bass: [
      38, null, null, 38, null, null, 45, null, 38, null, 41, null, 45, null, 41, null,
      34, null, null, 34, null, null, 41, null, 34, null, 38, null, 41, null, 38, null,
      36, null, null, 36, null, null, 43, null, 36, null, 40, null, 43, null, 40, null,
      33, null, null, 33, null, 37, 40, null, 33, null, 37, null, 40, null, 45, null,
    ],
    brass: [
      62, null, null, 65, 69, null, null, 65, 74, null, 72, null, 69, null, 65, null,
      70, null, null, 69, 65, null, null, 62, 70, null, 72, null, 74, null, null, null,
      72, null, null, 70, 67, null, null, 64, 72, null, 74, null, 76, null, 72, null,
      69, null, null, 67, 64, null, 69, null, 73, null, null, 69, 76, null, null, null,
    ],
    counter: [
      null, null, 57, null, null, null, 62, null, null, null, 65, null, null, null, 62, null,
      null, null, 58, null, null, null, 62, null, null, null, 65, null, null, null, 62, null,
      null, null, 60, null, null, null, 64, null, null, null, 67, null, null, null, 64, null,
      null, null, 57, null, null, null, 61, null, null, null, 64, null, null, null, 61, null,
    ],
    strings: [
      [50, 57, 62, 65],
      [46, 53, 58, 62],
      [48, 55, 60, 64],
      [45, 52, 57, 61],
    ],
  },

  // 2. Cumbre Glacial — Asalto Nórdico en Mi menor (Em -> C -> G -> B7)
  frost: {
    baseBpm: 126,
    brassWave: 'sawtooth',
    brassCutoff: 2050,
    stringCutoff: 2250,
    accentKind: 'bell',
    snareSteps: [4, 12, 15],
    hatSteps: [0, 4, 8, 12, 14],
    accentSteps: [0, 6, 10, 14],
    bass: [
      40, null, null, 40, null, 47, null, null, 40, null, 43, null, 47, null, 43, null,
      36, null, null, 36, null, 43, null, null, 36, null, 40, null, 43, null, 40, null,
      43, null, null, 43, null, 38, null, null, 43, null, 47, null, 50, null, 47, null,
      35, null, null, 35, null, 42, null, null, 35, null, 39, null, 42, null, 47, null,
    ],
    brass: [
      64, null, 67, null, 71, null, null, null, 76, null, 74, null, 71, null, 67, null,
      72, null, 71, null, 67, null, null, null, 72, null, 74, null, 76, null, null, null,
      79, null, 76, null, 74, null, null, 71, 74, null, 76, null, 79, null, 74, null,
      71, null, 69, null, 66, null, 71, null, 75, null, null, 71, 76, null, null, null,
    ],
    counter: [
      76, null, null, null, 79, null, 76, null, 83, null, null, null, 79, null, 76, null,
      72, null, null, null, 76, null, 72, null, 79, null, null, null, 76, null, 72, null,
      74, null, null, null, 79, null, 74, null, 83, null, null, null, 79, null, 74, null,
      75, null, null, null, 78, null, 75, null, 83, null, null, null, 78, null, 75, null,
    ],
    strings: [
      [52, 59, 64, 67],
      [48, 55, 60, 64],
      [55, 59, 62, 67],
      [47, 54, 59, 63],
    ],
  },

  // 3. Falla Volcánica — Forja de Obsidiana en Do menor (Cm -> Ab -> Fm -> G7)
  volcano: {
    baseBpm: 140,
    brassWave: 'sawtooth',
    brassCutoff: 1950,
    stringCutoff: 1450,
    accentKind: 'anvil',
    snareSteps: [4, 10, 12, 14, 15],
    hatSteps: [0, 2, 4, 6, 8, 10, 12, 14, 15],
    accentSteps: [2, 6, 10, 14],
    bass: [
      36, 36, null, 36, null, 43, 36, null, 36, null, 39, null, 43, null, 42, null,
      32, 32, null, 32, null, 39, 32, null, 32, null, 36, null, 39, null, 36, null,
      41, 41, null, 41, null, 44, 41, null, 41, null, 39, null, 36, null, 39, null,
      31, null, 31, null, 38, null, 43, null, 31, 31, 35, null, 38, null, 43, null,
    ],
    brass: [
      60, null, null, 63, 67, null, 66, null, 67, null, null, 63, 72, null, 70, null,
      68, null, null, 67, 63, null, null, 60, 68, null, 70, null, 72, null, null, null,
      65, null, null, 68, 72, null, 70, null, 70, null, 68, null, 67, null, 65, null,
      67, null, 66, null, 67, null, 71, null, 74, null, null, 71, 72, null, null, null,
    ],
    counter: [
      48, null, 55, null, 51, null, 55, null, 48, null, 55, null, 54, null, 55, null,
      44, null, 51, null, 48, null, 51, null, 44, null, 51, null, 48, null, 51, null,
      41, null, 48, null, 44, null, 48, null, 41, null, 48, null, 44, null, 48, null,
      43, null, 50, null, 47, null, 50, null, 43, null, 50, null, 55, null, 50, null,
    ],
    strings: [
      [48, 55, 60, 63],
      [44, 51, 56, 60],
      [41, 48, 53, 56],
      [43, 50, 55, 59],
    ],
  },

  // 4. Dunas del Sol — Caravana de Guerra en Re Frigio Dominante (D -> Eb -> Cm -> D)
  desert: {
    baseBpm: 130,
    brassWave: 'sawtooth',
    brassCutoff: 2350,
    stringCutoff: 1900,
    accentKind: 'darbuka',
    snareSteps: [4, 7, 12, 14, 15],
    hatSteps: [0, 3, 6, 8, 11, 14],
    accentSteps: [0, 3, 6, 8, 10, 12, 15],
    bass: [
      38, null, 38, null, 45, null, 38, null, 38, null, 39, null, 45, null, 38, null,
      39, null, 39, null, 46, null, 39, null, 39, null, 43, null, 46, null, 43, null,
      36, null, 36, null, 43, null, 36, null, 36, null, 39, null, 43, null, 39, null,
      38, null, 45, null, 38, null, 42, null, 45, null, 46, null, 45, null, 38, null,
    ],
    brass: [
      62, null, 63, null, 66, null, 69, null, 70, null, 69, null, 66, null, 63, null,
      63, null, 67, null, 70, null, null, 67, 70, null, 69, null, 67, null, 63, null,
      60, null, 63, null, 67, null, 70, null, 69, null, 67, null, 63, null, 62, null,
      66, null, 69, null, 70, null, 69, null, 66, null, 63, null, 62, null, null, null,
    ],
    counter: [
      null, 62, null, 66, null, 69, null, 66, null, 62, null, 66, null, 69, null, 63,
      null, 63, null, 67, null, 70, null, 67, null, 63, null, 67, null, 70, null, 67,
      null, 60, null, 63, null, 67, null, 63, null, 60, null, 63, null, 67, null, 63,
      null, 62, null, 66, null, 69, null, 70, null, 69, null, 66, null, 63, null, 62,
    ],
    strings: [
      [50, 54, 57, 62],
      [51, 55, 58, 63],
      [48, 51, 55, 60],
      [50, 54, 57, 62],
    ],
  },
  'sky-temple': makeBiomeTrack({
    baseBpm: 116,
    brassWave: 'triangle',
    brassCutoff: 2250,
    stringCutoff: 2650,
    accentKind: 'bell',
    snareSteps: [4, 12],
    hatSteps: [0, 8, 12],
    accentSteps: [2, 10],
    strings: [
      [53, 60, 65, 69],
      [46, 53, 58, 62],
      [48, 55, 60, 64],
      [43, 50, 55, 59],
    ],
  }, {
    offsets: [0, -5, -2, -7],
    bass: [41, null, null, 41, null, 48, null, null, 41, null, 45, null, 48, null, 45, null],
    brass: [72, null, null, 76, 79, null, null, 76, 84, null, 81, null, 79, null, 76, null],
    counter: [84, null, 81, null, 79, null, 76, null, 79, null, 81, null, 84, null, 88, null],
  }),
  abyss: makeBiomeTrack({
    baseBpm: 108,
    brassWave: 'triangle',
    brassCutoff: 1250,
    stringCutoff: 1900,
    accentKind: 'bell',
    snareSteps: [12],
    hatSteps: [0, 8],
    accentSteps: [4, 12],
    strings: [
      [50, 57, 62, 65],
      [47, 54, 59, 62],
      [52, 59, 64, 67],
      [45, 52, 57, 60],
    ],
  }, {
    offsets: [0, -3, 2, -5],
    bass: [38, null, null, null, 45, null, null, 38, null, null, 41, null, null, 45, null, null],
    brass: [62, null, null, 65, null, null, 69, null, 72, null, null, 69, null, 65, null, null],
    counter: [74, null, null, null, 69, null, 65, null, 72, null, null, null, 67, null, 64, null],
  }),
  'crystal-cavern': makeBiomeTrack({
    baseBpm: 122,
    brassWave: 'sine',
    brassCutoff: 2850,
    stringCutoff: 2450,
    accentKind: 'bell',
    snareSteps: [4, 14],
    hatSteps: [0, 3, 8, 11],
    accentSteps: [0, 6, 10, 14],
    strings: [
      [45, 52, 57, 61],
      [48, 55, 60, 64],
      [50, 57, 62, 65],
      [43, 50, 55, 59],
    ],
  }, {
    offsets: [0, 3, 5, -2],
    bass: [33, null, 40, null, null, 45, null, 40, 33, null, 36, null, 40, null, 45, null],
    brass: [69, null, 73, null, 76, null, 80, null, 81, null, 80, null, 76, null, 73, null],
    counter: [81, null, 76, null, null, 73, null, 76, 85, null, 81, null, 76, null, 73, null],
  }),
  'neon-city': makeBiomeTrack({
    baseBpm: 136,
    brassWave: 'square',
    brassCutoff: 1750,
    stringCutoff: 1550,
    accentKind: 'wood',
    snareSteps: [4, 12, 14],
    hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    accentSteps: [3, 7, 11, 15],
    strings: [
      [42, 49, 54, 58],
      [46, 53, 58, 62],
      [49, 56, 61, 65],
      [44, 51, 56, 60],
    ],
  }, {
    offsets: [0, 4, 7, 2],
    bass: [30, null, 30, null, 37, null, 30, null, 30, null, 33, null, 37, null, 33, null],
    brass: [66, null, 69, 73, null, 76, null, 73, 78, null, 76, null, 73, 69, null, null],
    counter: [78, null, 73, null, 76, null, 73, null, 81, null, 78, null, 76, null, 73, null],
  }),
  'haunted-marsh': makeBiomeTrack({
    baseBpm: 112,
    brassWave: 'triangle',
    brassCutoff: 1350,
    stringCutoff: 1180,
    accentKind: 'wood',
    snareSteps: [6, 14],
    hatSteps: [0, 6, 8, 14],
    accentSteps: [2, 10, 14],
    strings: [
      [40, 47, 52, 56],
      [43, 50, 55, 59],
      [38, 45, 50, 54],
      [41, 48, 53, 57],
    ],
  }, {
    offsets: [0, 3, -2, 1],
    bass: [28, null, null, 28, null, 35, null, null, 28, null, 31, null, 35, null, 31, null],
    brass: [60, null, null, 63, null, 67, null, null, 65, null, 63, null, 60, null, null, null],
    counter: [72, null, 67, null, null, 63, null, 67, 70, null, 67, null, null, 63, null, 60],
  }),
  stormfront: makeBiomeTrack({
    baseBpm: 144,
    brassWave: 'sawtooth',
    brassCutoff: 2650,
    stringCutoff: 1850,
    accentKind: 'anvil',
    snareSteps: [4, 8, 12, 14],
    hatSteps: [0, 2, 4, 6, 8, 10, 12, 14],
    accentSteps: [2, 6, 10, 14],
    strings: [
      [43, 50, 55, 58],
      [46, 53, 58, 62],
      [41, 48, 53, 57],
      [48, 55, 60, 64],
    ],
  }, {
    offsets: [0, -3, -2, 5],
    bass: [31, null, 31, null, 38, null, 31, null, 31, null, 34, null, 38, null, 34, null],
    brass: [67, null, 70, null, 74, null, 77, null, 79, null, 77, null, 74, null, 70, null],
    counter: [79, null, 74, null, 70, null, 74, null, 82, null, 79, null, 77, null, 74, null],
  }),
};

export class SynthEngine {
  private ctx: AudioContext | null = null;
  private musicMasterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private customAudioEl: HTMLAudioElement | null = null;
  private customMediaNode: MediaElementAudioSourceNode | null = null;
  private customObjectUrl: string | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private seqTimer: ReturnType<typeof setInterval> | null = null;
  private seqStep = 0;
  private nextStepTime = 0;
  private duckTimer: ReturnType<typeof setTimeout> | null = null;
  private isDucked = false;
  private sfxLast: Record<string, number> = {};

  init(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();

        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 18;
        compressor.ratio.value = 4;
        compressor.attack.value = 0.005;
        compressor.release.value = 0.14;

        this.musicMasterGain = this.ctx.createGain();
        this.musicMasterGain.gain.value = state.audioEnabled && state.musicMode !== 'off' ? state.musicVolume : 0;

        this.dryBus = this.ctx.createGain();
        this.dryBus.gain.value = 0.82;

        const reverb = this.ctx.createConvolver();
        reverb.buffer = this.createHallImpulse(this.ctx, 1.35, 2.8);
        this.wetBus = this.ctx.createGain();
        this.wetBus.gain.value = 0.34;

        this.dryBus.connect(compressor);
        this.wetBus.connect(reverb);
        reverb.connect(compressor);
        compressor.connect(this.musicMasterGain);
        this.musicMasterGain.connect(this.ctx.destination);

        const len = Math.floor(this.ctx.sampleRate * 0.35);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    this.checkObsAudioUnlock();
  }

  private createHallImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const channelData = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        channelData[i] = (Math.random() * 2 - 1) * env * 0.6;
      }
    }
    return impulse;
  }

  private connectToMusicBuses(node: AudioNode, wetAmount = 0.35): void {
    if (!this.ctx || !this.dryBus || !this.wetBus) return;
    node.connect(this.dryBus);
    if (wetAmount > 0) {
      const send = this.ctx.createGain();
      send.gain.value = wetAmount;
      node.connect(send);
      send.connect(this.wetBus);
    }
  }

  private playChoirChord(notes: number[], stepSec: number, t: number, intense: boolean): void {
    if (!this.ctx) return;
    const peak = intense ? 0.026 : 0.016;
    for (const note of notes) {
      const lower = this.ctx.createOscillator();
      const upper = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      const frequency = midiToFreq(note);

      lower.type = 'sawtooth';
      upper.type = 'triangle';
      lower.frequency.setValueAtTime(frequency * 0.998, t);
      upper.frequency.setValueAtTime(frequency * 1.002, t);
      filter.type = 'lowpass';
      filter.Q.value = 0.7;
      filter.frequency.setValueAtTime(680, t);
      filter.frequency.linearRampToValueAtTime(intense ? 1750 : 1320, t + stepSec * 4);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(peak, t + stepSec * 3);
      gain.gain.setValueAtTime(peak * 0.82, t + stepSec * 11);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 15.8);

      lower.connect(filter);
      upper.connect(filter);
      filter.connect(gain);
      this.connectToMusicBuses(gain, 0.82);
      lower.start(t);
      upper.start(t);
      lower.stop(t + stepSec * 16);
      upper.stop(t + stepSec * 16);
    }
  }

  private playCinematicPercussion(t: number, bar: number, beatStep: number, intense: boolean): void {
    if (!this.ctx) return;

    if (beatStep === 0 || beatStep === 8) {
      const drum = this.ctx.createOscillator();
      const body = this.ctx.createGain();
      const strongHit = beatStep === 0;
      drum.type = 'sine';
      drum.frequency.setValueAtTime(strongHit ? 96 : 76, t);
      drum.frequency.exponentialRampToValueAtTime(34, t + 0.22);
      body.gain.setValueAtTime(0.001, t);
      body.gain.linearRampToValueAtTime((strongHit ? 0.2 : 0.13) * (intense ? 1.2 : 1), t + 0.008);
      body.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      drum.connect(body);
      this.connectToMusicBuses(body, 0.18);
      drum.start(t);
      drum.stop(t + 0.5);

      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        const filter = this.ctx.createBiquadFilter();
        const snap = this.ctx.createGain();
        noise.buffer = this.noiseBuffer;
        filter.type = 'lowpass';
        filter.frequency.value = strongHit ? 620 : 420;
        snap.gain.setValueAtTime(strongHit ? 0.075 : 0.045, t);
        snap.gain.exponentialRampToValueAtTime(0.001, t + 0.085);
        noise.connect(filter);
        filter.connect(snap);
        this.connectToMusicBuses(snap, 0.12);
        noise.start(t);
        noise.stop(t + 0.09);
      }
    }

    if (bar === 0 && beatStep === 0 && this.noiseBuffer) {
      const crash = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      crash.buffer = this.noiseBuffer;
      crash.loop = true;
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(2400, t);
      filter.frequency.exponentialRampToValueAtTime(8200, t + 0.8);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(intense ? 0.11 : 0.07, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
      crash.connect(filter);
      filter.connect(gain);
      this.connectToMusicBuses(gain, 0.72);
      crash.start(t);
      crash.stop(t + 1.4);
    }
  }

  private playVictoryStinger(t: number): void {
    if (!this.ctx) return;
    const notes = [261.63, 392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((frequency, index) => {
      if (!this.ctx) return;
      const start = t + index * 0.045;
      const oscillator = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      oscillator.type = index < 2 ? 'triangle' : 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, start);
      filter.type = 'lowpass';
      filter.frequency.value = index < 2 ? 1100 : 3200;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.045 - index * 0.004, start + 0.07);
      gain.gain.setValueAtTime(0.032 - index * 0.0025, start + 0.42);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 1.55);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.6);
    });

    const drum = this.ctx.createOscillator();
    const drumGain = this.ctx.createGain();
    drum.type = 'sine';
    drum.frequency.setValueAtTime(92, t);
    drum.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    drumGain.gain.setValueAtTime(0.001, t);
    drumGain.gain.linearRampToValueAtTime(0.2, t + 0.01);
    drumGain.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    drum.connect(drumGain);
    drumGain.connect(this.ctx.destination);
    drum.start(t);
    drum.stop(t + 0.92);

    if (this.noiseBuffer) {
      const crash = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      crash.buffer = this.noiseBuffer;
      crash.loop = true;
      filter.type = 'highpass';
      filter.frequency.value = 2600;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
      crash.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      crash.start(t);
      crash.stop(t + 1.4);
    }
  }

  checkObsAudioUnlock(): void {
    const btn = document.getElementById('obsAudioUnlock');
    if (!btn) return;
    if (!this.ctx || !state.audioEnabled || state.musicMode === 'off') {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.toggle('hidden', this.ctx.state !== 'suspended');
  }

  unlock(): void {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        this.checkObsAudioUnlock();
        this.applyMusicMode();
      }).catch(() => {});
    }
  }

  syncVolume(): void {
    if (this.musicMasterGain && this.ctx) {
      const target = state.audioEnabled && state.musicMode !== 'off'
        ? (this.isDucked ? state.musicVolume * 0.2 : state.musicVolume)
        : 0;
      this.musicMasterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = state.audioEnabled ? state.musicVolume : 0;
    }
  }

  duck(durationMs = 2800): void {
    if (!this.ctx || !this.musicMasterGain || state.musicMode === 'off') return;
    const now = this.ctx.currentTime;
    this.isDucked = true;
    this.musicMasterGain.gain.cancelScheduledValues(now);
    this.musicMasterGain.gain.setTargetAtTime(state.musicVolume * 0.2, now, 0.08);
    if (this.duckTimer) clearTimeout(this.duckTimer);
    this.duckTimer = setTimeout(() => {
      this.isDucked = false;
      this.syncVolume();
    }, durationMs);
  }

  getCurrentBPM(): number {
    const track = BIOME_TRACKS[getActiveBiome().id] ?? {
      baseBpm: 128,
      scale: [220, 261.63, 293.66, 329.63, 392, 440],
      lead: 'triangle',
      bass: 'sine',
      accent: 'sine',
    };
    const base = state.musicMode === 'pulse' ? Math.max(114, track.baseBpm - 10) : track.baseBpm;
    if (state.towerDecayActive) return Math.max(72, Math.round(base * 0.78));
    if (state.suddenDeathActive) return Math.round(base * 1.18);
    if (state.frenzyActive) return Math.round(base * 1.07);
    return base;
  }

  private playRoyalStep(step: number, stepSec: number, t: number): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.dryBus) return;
    const track = BIOME_TRACKS[getActiveBiome().id] ?? BIOME_TRACKS.grove;
    const idx = step % 64;
    const bar = Math.floor(idx / 16);
    const beatStep = idx % 16;
    const intense = state.suddenDeathActive || state.frenzyActive;

    const bassNote = track.bass[idx];
    if (bassNote) {
      const f = midiToFreq(bassNote);
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 1.45, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.045);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.36, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 1.85);
      o.connect(g);
      this.connectToMusicBuses(g, 0.18);
      o.start(t);
      o.stop(t + stepSec * 1.9);

      const sub = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(f * 0.5, t);
      sg.gain.setValueAtTime(0.001, t);
      sg.gain.linearRampToValueAtTime(0.24, t + 0.01);
      sg.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 1.6);
      sub.connect(sg);
      this.connectToMusicBuses(sg, 0.05);
      sub.start(t);
      sub.stop(t + stepSec * 1.65);
    }

    if (beatStep === 0) {
      const chord = track.strings[bar];
      chord.slice(0, 3).forEach((note) => {
        if (!this.ctx) return;
        const pad = this.ctx.createOscillator();
        const pf = this.ctx.createBiquadFilter();
        const pg = this.ctx.createGain();
        pad.type = 'triangle';
        pad.frequency.setValueAtTime(midiToFreq(note), t);
        pf.type = 'lowpass';
        pf.frequency.value = 950;
        pg.gain.setValueAtTime(0.001, t);
        pg.gain.linearRampToValueAtTime(0.045, t + stepSec * 2.5);
        pg.gain.setValueAtTime(0.04, t + stepSec * 12);
        pg.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 15.8);
        pad.connect(pf);
        pf.connect(pg);
        this.connectToMusicBuses(pg, 0.65);
        pad.start(t);
        pad.stop(t + stepSec * 16);
      });
      if (state.musicMode !== 'pulse') {
        this.playChoirChord(chord.slice(0, 3), stepSec, t, intense);
      }
    }

    const chord = track.strings[bar];
    const strNote = chord[idx % chord.length];
    const s1 = this.ctx.createOscillator();
    const s2 = this.ctx.createOscillator();
    const sf = this.ctx.createBiquadFilter();
    const sg = this.ctx.createGain();
    const sFreq = midiToFreq(strNote);
    s1.type = 'sawtooth';
    s2.type = 'sawtooth';
    s1.frequency.setValueAtTime(sFreq * 0.996, t);
    s2.frequency.setValueAtTime(sFreq * 1.004, t);
    sf.type = 'lowpass';
    sf.Q.value = 1.2;
    sf.frequency.setValueAtTime(intense ? track.stringCutoff * 1.22 : track.stringCutoff, t);
    sf.frequency.exponentialRampToValueAtTime(520, t + stepSec * 0.72);
    sg.gain.setValueAtTime(0.001, t);
    sg.gain.linearRampToValueAtTime(0.055, t + 0.009);
    sg.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 0.78);
    s1.connect(sf);
    s2.connect(sf);
    sf.connect(sg);
    this.connectToMusicBuses(sg, 0.42);
    s1.start(t);
    s2.start(t);
    s1.stop(t + stepSec * 0.82);
    s2.stop(t + stepSec * 0.82);

    const brassNote = track.brass[idx];
    if (brassNote && state.musicMode !== 'pulse') {
      const b1 = this.ctx.createOscillator();
      const b2 = this.ctx.createOscillator();
      const bSub = this.ctx.createOscillator();
      const bf = this.ctx.createBiquadFilter();
      const bg = this.ctx.createGain();
      const freq = midiToFreq(brassNote);

      b1.type = track.brassWave;
      b2.type = track.brassWave;
      bSub.type = 'triangle';
      b1.frequency.setValueAtTime(freq * 0.997, t);
      b2.frequency.setValueAtTime(freq * 1.003, t);
      bSub.frequency.setValueAtTime(freq * 0.5, t);

      bf.type = 'lowpass';
      bf.Q.value = 2.0;
      bf.frequency.setValueAtTime(720, t);
      bf.frequency.linearRampToValueAtTime(intense ? track.brassCutoff * 1.18 : track.brassCutoff, t + 0.055);
      bf.frequency.exponentialRampToValueAtTime(1050, t + stepSec * 2.3);

      bg.gain.setValueAtTime(0.001, t);
      bg.gain.linearRampToValueAtTime(0.115, t + 0.032);
      bg.gain.setValueAtTime(0.095, t + stepSec * 1.2);
      bg.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 2.45);

      b1.connect(bf);
      b2.connect(bf);
      bSub.connect(bf);
      bf.connect(bg);
      this.connectToMusicBuses(bg, 0.55);

      b1.start(t);
      b2.start(t);
      bSub.start(t);
      b1.stop(t + stepSec * 2.5);
      b2.stop(t + stepSec * 2.5);
      bSub.stop(t + stepSec * 2.5);
    }

    const counterNote = track.counter[idx];
    if (counterNote && state.musicMode !== 'pulse') {
      const co = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      co.type = track.accentKind === 'bell' ? 'sine' : 'triangle';
      co.frequency.setValueAtTime(midiToFreq(counterNote), t);
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(track.accentKind === 'bell' ? 0.085 : 0.06, t + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.001, t + stepSec * (track.accentKind === 'bell' ? 1.9 : 1.1));
      co.connect(cg);
      this.connectToMusicBuses(cg, 0.6);
      co.start(t);
      co.stop(t + stepSec * 2.0);
    }

    if (this.noiseBuffer) {
      if (track.snareSteps.includes(beatStep) || (state.suddenDeathActive && beatStep === 10)) {
        const sn = this.ctx.createBufferSource();
        sn.buffer = this.noiseBuffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 1850;
        flt.Q.value = 0.9;
        const g = this.ctx.createGain();
        const accent = beatStep === 4 || beatStep === 12 ? 0.17 : 0.085;
        g.gain.setValueAtTime(accent, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        sn.connect(flt);
        flt.connect(g);
        this.connectToMusicBuses(g, 0.35);
        sn.start(t);
        sn.stop(t + 0.1);
      }

      if (track.hatSteps.includes(beatStep)) {
        const hh = this.ctx.createBufferSource();
        hh.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = idx === 0 ? 4500 : 7200;
        const hg = this.ctx.createGain();
        const isCrash = idx === 0 || (intense && idx === 32);
        hg.gain.setValueAtTime(isCrash ? 0.14 : 0.035, t);
        hg.gain.exponentialRampToValueAtTime(0.001, t + (isCrash ? 0.32 : 0.035));
        hh.connect(hp);
        hp.connect(hg);
        this.connectToMusicBuses(hg, isCrash ? 0.65 : 0.15);
        hh.start(t);
        hh.stop(t + (isCrash ? 0.34 : 0.04));
      }
    }

    if (track.accentSteps.includes(beatStep) && track.accentKind !== 'bell') {
      const ao = this.ctx.createOscillator();
      const ag = this.ctx.createGain();
      if (track.accentKind === 'anvil') {
        ao.type = 'square';
        ao.frequency.setValueAtTime(880, t);
        ao.frequency.exponentialRampToValueAtTime(520, t + 0.07);
        ag.gain.setValueAtTime(0.045, t);
        ag.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      } else if (track.accentKind === 'darbuka') {
        ao.type = 'sine';
        ao.frequency.setValueAtTime(beatStep % 2 === 0 ? 290 : 440, t);
        ao.frequency.exponentialRampToValueAtTime(140, t + 0.06);
        ag.gain.setValueAtTime(0.09, t);
        ag.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      } else {
        ao.type = 'triangle';
        ao.frequency.setValueAtTime(620, t);
        ao.frequency.exponentialRampToValueAtTime(340, t + 0.04);
        ag.gain.setValueAtTime(0.055, t);
        ag.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      }
      ao.connect(ag);
      this.connectToMusicBuses(ag, 0.3);
      ao.start(t);
      ao.stop(t + 0.1);
    }

    this.playCinematicPercussion(t, bar, beatStep, intense);
  }

  private startSequencer(): void {
    this.stopSequencer();
    this.init();
    if (!this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.seqTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || !state.audioEnabled) return;
      if (state.musicMode === 'off' || state.musicMode === 'mp3') return;
      const bpm = this.getCurrentBPM();
      const bpmBadge = document.getElementById('bpmBadge');
      if (bpmBadge) bpmBadge.textContent = `${bpm} BPM`;
      const stepSec = 60 / bpm / 4;
      while (this.nextStepTime < this.ctx.currentTime + 0.12) {
        this.playRoyalStep(this.seqStep++, stepSec, this.nextStepTime);
        this.nextStepTime += stepSec;
      }
    }, 25);
  }

  private stopSequencer(): void {
    if (this.seqTimer) {
      clearInterval(this.seqTimer);
      this.seqTimer = null;
    }
  }

  applyMusicMode(): void {
    this.init();
    if (this.customAudioEl) {
      try { this.customAudioEl.pause(); } catch {}
    }
    this.stopSequencer();
    this.syncVolume();
    if (!state.audioEnabled || state.musicMode === 'off') return;
    if (state.musicMode === 'mp3') {
      if (this.customAudioEl) this.customAudioEl.play().catch(() => {});
    } else {
      this.startSequencer();
    }
  }

  loadCustomFile(file: File): void {
    this.init();
    if (!this.customAudioEl) {
      this.customAudioEl = new Audio();
      this.customAudioEl.loop = true;
      if (this.ctx && this.musicMasterGain) {
        this.customMediaNode = this.ctx.createMediaElementSource(this.customAudioEl);
        this.customMediaNode.connect(this.musicMasterGain);
      }
    }
    if (this.customObjectUrl) {
      URL.revokeObjectURL(this.customObjectUrl);
    }
    this.customObjectUrl = URL.createObjectURL(file);
    this.customAudioEl.src = this.customObjectUrl;
    state.musicMode = 'mp3';
    this.applyMusicMode();
    const lbl = document.getElementById('musicTrackLabel');
    if (lbl) lbl.textContent = `MP3 activo: ${file.name}`;
  }

  playSFX(type: string): void {
    if (!state.audioEnabled) return;
    const nowMs = performance.now();
    if (nowMs - (this.sfxLast[type] || 0) < (SFX_CD[type] || 80)) return;
    this.sfxLast[type] = nowMs;

    this.init();
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;

    const tone = (
      freq1: number,
      freq2: number,
      dur: number,
      wave: OscillatorType = 'triangle',
      vol = 0.14,
      delay = 0
    ) => {
      if (!this.ctx) return;
      const start = t + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(freq1, start);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), start + dur);
      g.gain.setValueAtTime(vol, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(start);
      o.stop(start + dur + 0.01);
    };

    const noiseHit = (
      filterType: BiquadFilterType,
      freq: number,
      dur: number,
      vol: number,
      delay = 0
    ) => {
      if (!this.ctx || !this.noiseBuffer) return;
      const start = t + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(freq, start);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.ctx.destination);
      src.start(start);
      src.stop(start + dur + 0.01);
    };

    switch (type) {
      // Soldado: disparo seco con ligera variación aleatoria para no sonar robótico
      case 'rifle': {
        const pitch = 0.92 + Math.random() * 0.16;
        tone(620 * pitch, 190 * pitch, 0.045, 'square', 0.032);
        noiseHit('bandpass', 2400 * pitch, 0.045, 0.045);
        break;
      }
      // Despliegue de infantería: doble toque rápido de marcha
      case 'deploy_infantry':
        tone(340, 480, 0.05, 'triangle', 0.06);
        tone(480, 640, 0.06, 'triangle', 0.055, 0.055);
        break;

      // Tanque: disparo grave con golpe de cañón
      case 'cannon':
        tone(125, 36, 0.2, 'sawtooth', 0.14);
        noiseHit('lowpass', 720, 0.16, 0.11);
        break;
      // Despliegue de tanque: arranque pesado mecánico
      case 'deploy_tank':
        tone(78, 128, 0.14, 'sawtooth', 0.09);
        tone(110, 82, 0.12, 'triangle', 0.07, 0.12);
        break;
      // Explosión de tanque destruido
      case 'tank_explode':
        tone(95, 26, 0.34, 'sawtooth', 0.18);
        noiseHit('lowpass', 520, 0.32, 0.15);
        break;

      // Bomba de Jet: impacto seco más agudo con chispazo
      case 'bomb_impact':
        tone(220, 52, 0.22, 'triangle', 0.14);
        noiseHit('bandpass', 1400, 0.2, 0.12);
        break;

      // Caída de torre lateral: derrumbe profundo (resalta la corona)
      case 'tower_fall':
        tone(88, 24, 0.55, 'sawtooth', 0.22);
        tone(160, 42, 0.42, 'triangle', 0.15, 0.06);
        noiseHit('lowpass', 420, 0.5, 0.18);
        break;

      // Torreta defensiva: pulso táctico muy limpio y sutil
      case 'turret':
        tone(880, 440, 0.045, 'sine', 0.032);
        break;

      // Alerta de lluvia de meteoritos (distinta a Muerte Súbita)
      case 'meteor_alert':
        tone(920, 260, 0.38, 'sawtooth', 0.13);
        tone(680, 190, 0.38, 'triangle', 0.1, 0.14);
        break;

      case 'jet': tone(420, 1100, 0.28, 'sawtooth', 0.08); break;
      case 'tap': tone(660, 880, 0.07, 'sine', 0.07); break;
      case 'shield': tone(360, 720, 0.3, 'sine', 0.14); break;
      case 'emp': tone(900, 90, 0.35, 'sawtooth', 0.15); break;
      case 'hack': tone(520, 1040, 0.26, 'square', 0.11); break;
      case 'meteor': tone(180, 42, 0.3, 'sawtooth', 0.15); break;
      case 'panic': tone(740, 520, 0.22, 'square', 0.1); break;
      case 'frenzy': tone(440, 880, 0.32, 'triangle', 0.16); break;
      case 'sudden_horn': tone(185, 138, 0.55, 'sawtooth', 0.18); break;
      case 'nuclear_siren': tone(420, 860, 0.5, 'sawtooth', 0.16); break;
      case 'orbital_boom': tone(110, 28, 0.65, 'sawtooth', 0.22); break;
      case 'victory': this.playVictoryStinger(t); break;
      case 'follow': tone(587, 880, 0.14, 'sine', 0.09); break;
    }
  }

  speak(text: string): void {
    if (!state.ttsEnabled || !state.audioEnabled || typeof speechSynthesis === 'undefined') return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'es-MX';
      u.rate = 1.1;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {}
  }
}
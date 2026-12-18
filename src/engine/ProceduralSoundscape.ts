import { AUDIO_DEFAULTS } from '@/src/config/experience';
import type { AudioTrackId, SoundEffectId } from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

interface ScenePianoProfile {
  /** Chord voicings in MIDI note numbers (D-flat major / B-flat minor harmonic world) */
  chords: readonly (readonly number[])[];
  /** Base interval between arpeggiated notes in milliseconds */
  stepMs: number;
  /** Expressive intensity (0..1) */
  intensity: number;
  /** Low-pass warmth cutoff in Hz (lower = softer felt piano) */
  warmthHz: number;
  /** Whether to play a gentle resolving ending instead of looping indefinitely */
  resolveOnce?: boolean;
}

/**
 * Emotional felt-piano harmonic evolution across all 11 scenes.
 * Rooted in D-flat major / B-flat minor for a luminous, warm, violet twilight tone.
 */
const SCENE_PIANO_PROFILES: Record<SceneId, ScenePianoProfile> = {
  awakening: {
    // Airy pearl-white upper register: DbMaj9 -> Fm7
    chords: [
      [61, 68, 72, 75, 77],
      [65, 72, 75, 79, 80],
    ],
    stepMs: 1180,
    intensity: 0.42,
    warmthHz: 1850,
  },
  welcome: {
    // Open welcoming shimmer: DbMaj7 -> Abadd9 -> Bbm9 -> GbMaj7
    chords: [
      [61, 65, 68, 72, 77],
      [56, 63, 68, 70, 75],
      [58, 65, 68, 72, 73],
      [54, 61, 65, 68, 73],
    ],
    stepMs: 920,
    intensity: 0.56,
    warmthHz: 2150,
  },
  clock: {
    // Contemplative time motif: Bbm9 -> Fsus4 -> GbMaj7 -> Ab6
    chords: [
      [58, 61, 65, 68, 72],
      [53, 60, 65, 70, 72],
      [54, 61, 65, 68, 70],
      [56, 63, 65, 68, 72],
    ],
    stepMs: 980,
    intensity: 0.52,
    warmthHz: 1750,
  },
  'purple-dust': {
    // Forward momentum & resolve: GbMaj9 -> Abadd9 -> Bbm11 -> Fm7
    chords: [
      [54, 61, 65, 68, 75],
      [56, 63, 68, 70, 75],
      [58, 65, 68, 72, 77],
      [53, 60, 63, 68, 72],
    ],
    stepMs: 820,
    intensity: 0.64,
    warmthHz: 2050,
  },
  forest: {
    // Lush woodland arpeggio: DbMaj9 -> GbMaj7 -> Ebm9 -> Ab13
    chords: [
      [49, 56, 61, 65, 68, 75],
      [54, 61, 65, 68, 73, 77],
      [51, 58, 61, 65, 68, 73],
      [56, 63, 66, 70, 73, 77],
    ],
    stepMs: 760,
    intensity: 0.68,
    warmthHz: 2300,
  },
  lake: {
    // Reflective water stillness: GbMaj9 -> Db/F -> Ebm9 -> Ab7sus4
    chords: [
      [54, 61, 65, 68, 75],
      [53, 61, 65, 68, 73],
      [51, 58, 61, 65, 70],
      [56, 61, 63, 68, 73],
    ],
    stepMs: 940,
    intensity: 0.62,
    warmthHz: 1950,
  },
  portrait: {
    // Luminous swelling emotional peak: DbMaj9 -> Bbm9 -> GbMaj9 -> Abadd9
    chords: [
      [49, 56, 61, 65, 72, 75],
      [58, 65, 68, 72, 77, 80],
      [54, 61, 65, 68, 75, 77],
      [56, 63, 68, 70, 75, 80],
    ],
    stepMs: 720,
    intensity: 0.78,
    warmthHz: 2650,
  },
  'purple-pearl': {
    // Radiant iconic identity swell: GbMaj9 -> Abadd9 -> DbMaj9 -> Fm9
    chords: [
      [54, 61, 65, 68, 75, 80],
      [56, 63, 68, 70, 77, 80],
      [49, 56, 61, 65, 72, 77],
      [53, 60, 63, 68, 72, 79],
    ],
    stepMs: 780,
    intensity: 0.82,
    warmthHz: 2800,
  },
  monument: {
    // Grounded, noble, hopeful cadence: Bbm9 -> GbMaj7 -> DbMaj9 -> Abadd9
    chords: [
      [46, 53, 58, 61, 65, 72],
      [54, 61, 65, 68, 73, 77],
      [49, 56, 61, 65, 68, 75],
      [56, 63, 68, 70, 75, 77],
    ],
    stepMs: 880,
    intensity: 0.72,
    warmthHz: 2200,
  },
  closet: {
    // Soft, close-mic intimate felt piano (Architecture Update sound direction)
    chords: [
      [54, 61, 65, 68, 73],
      [49, 56, 61, 65, 72],
      [51, 58, 61, 65, 68],
      [56, 61, 65, 68, 73],
    ],
    stepMs: 1120,
    intensity: 0.44,
    warmthHz: 1400,
  },
  farewell: {
    // Peaceful resolving pearl-white cadence settling into gentle silence
    chords: [
      [54, 61, 65, 68, 73],
      [56, 63, 68, 72, 75],
      [49, 56, 61, 65, 68, 73, 77],
    ],
    stepMs: 1260,
    intensity: 0.46,
    warmthHz: 1650,
    resolveOnce: true,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx: AudioContext, durationSec = 3): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Soft pink-ish noise via simple 3-pole running filter
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.04) * 0.55;
  }
  return buffer;
}

interface AmbientLoopNodes {
  source: AudioBufferSourceNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

/**
 * Pure Web Audio API procedural soundscape synthesizer serving as a live,
 * emotionally expressive fallback whenever individual MP3 tracks have not yet
 * been uploaded to `public/audio/`.
 *
 * Uses zero external libraries, zero fake audio files, and shares the single
 * AudioContext, mute state, and master volume with `AudioEngine`.
 */
export class ProceduralSoundscape {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbInput: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private activeTracks = new Set<AudioTrackId>();
  private currentSceneId: SceneId = 'awakening';
  private masterVolume: number = AUDIO_DEFAULTS.masterVolume;
  private isMuted = false;

  // Piano sequencer state
  private pianoTimer: ReturnType<typeof setTimeout> | null = null;
  private chordIndex = 0;
  private noteIndex = 0;
  private farewellResolved = false;

  // Clock ticking state
  private clockTimer: ReturnType<typeof setInterval> | null = null;
  private clockTickParity = false;

  // Continuous ambient noise loops
  private forestLoop: AmbientLoopNodes | null = null;
  private waterLoop: AmbientLoopNodes | null = null;

  attachContext(ctx: AudioContext, masterVolume: number, isMuted: boolean): void {
    if (this.ctx === ctx && this.masterGain) {
      this.setMix(masterVolume, isMuted);
      return;
    }

    this.detachContext();
    this.ctx = ctx;
    this.masterVolume = masterVolume;
    this.isMuted = isMuted;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.25;

    const masterGain = ctx.createGain();
    masterGain.gain.value = isMuted ? 0 : masterVolume;
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Lightweight stereo shimmer delay reverb bus (low CPU on mobile)
    const reverbInput = ctx.createGain();
    reverbInput.gain.value = 0.34;

    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.29;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.43;

    const fbL = ctx.createGain();
    fbL.gain.value = 0.38;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.36;

    const dampFilter = ctx.createBiquadFilter();
    dampFilter.type = 'lowpass';
    dampFilter.frequency.value = 2100;

    reverbInput.connect(dampFilter);
    dampFilter.connect(delayL);
    dampFilter.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayL.connect(masterGain);
    delayR.connect(masterGain);

    const musicBus = ctx.createGain();
    musicBus.gain.value = AUDIO_DEFAULTS.musicVolume;
    musicBus.connect(masterGain);
    musicBus.connect(reverbInput);

    const ambienceBus = ctx.createGain();
    ambienceBus.gain.value = AUDIO_DEFAULTS.ambienceVolume;
    ambienceBus.connect(masterGain);

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = AUDIO_DEFAULTS.sfxVolume;
    sfxBus.connect(masterGain);
    sfxBus.connect(reverbInput);

    this.masterGain = masterGain;
    this.musicBus = musicBus;
    this.ambienceBus = ambienceBus;
    this.sfxBus = sfxBus;
    this.reverbInput = reverbInput;
    this.noiseBuffer = createNoiseBuffer(ctx, 3);
  }

  setMix(masterVolume: number, isMuted: boolean): void {
    this.masterVolume = Math.max(0, Math.min(1, masterVolume));
    this.isMuted = isMuted;
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const target = isMuted ? 0.0001 : Math.max(0.0001, this.masterVolume);
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(isMuted ? 0 : target, now, 0.08);
  }

  setScene(sceneId: SceneId): void {
    if (this.currentSceneId !== sceneId) {
      this.currentSceneId = sceneId;
      this.chordIndex = 0;
      this.noteIndex = 0;
      this.farewellResolved = false;

      // Smoothly modulate music bus warmth/intimacy for Closet & Farewell
      if (this.ctx && this.musicBus) {
        const sceneScale = sceneId === 'closet' ? 0.72 : sceneId === 'farewell' ? 0.8 : 1.0;
        const now = this.ctx.currentTime;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setTargetAtTime(
          AUDIO_DEFAULTS.musicVolume * sceneScale,
          now,
          0.55,
        );
      }
    }
  }

  enableTrack(trackId: AudioTrackId): void {
    if (!this.ctx || this.ctx.state === 'closed') return;

    if (trackId === 'magical-chimes') {
      this.playSfx('magical-chimes');
      return;
    }

    const alreadyActive = this.activeTracks.has(trackId);
    this.activeTracks.add(trackId);

    switch (trackId) {
      case 'piano-main':
        if (!alreadyActive || !this.pianoTimer) {
          this.startPianoSequencer();
        }
        break;
      case 'clock-ticking':
        if (!alreadyActive || !this.clockTimer) {
          this.startClockTicking();
        }
        break;
      case 'forest-ambience':
        if (!this.forestLoop) {
          this.forestLoop = this.startAmbientLoop({
            filterType: 'bandpass',
            baseFreq: 520,
            q: 1.4,
            lfoRate: 0.14,
            lfoDepth: 220,
            targetGain: 0.22,
          });
        }
        break;
      case 'water-ambience':
        if (!this.waterLoop) {
          this.waterLoop = this.startAmbientLoop({
            filterType: 'lowpass',
            baseFreq: 760,
            q: 0.9,
            lfoRate: 0.24,
            lfoDepth: 260,
            targetGain: 0.2,
          });
        }
        break;
      default:
        break;
    }
  }

  disableTrack(trackId: AudioTrackId): void {
    this.activeTracks.delete(trackId);

    switch (trackId) {
      case 'piano-main':
        this.stopPianoSequencer();
        break;
      case 'clock-ticking':
        this.stopClockTicking();
        break;
      case 'forest-ambience':
        this.stopAmbientLoop(this.forestLoop);
        this.forestLoop = null;
        break;
      case 'water-ambience':
        this.stopAmbientLoop(this.waterLoop);
        this.waterLoop = null;
        break;
      default:
        break;
    }
  }

  pauseAll(): void {
    this.stopPianoSequencer();
    this.stopClockTicking();
    this.stopAmbientLoop(this.forestLoop);
    this.forestLoop = null;
    this.stopAmbientLoop(this.waterLoop);
    this.waterLoop = null;
    this.activeTracks.clear();
  }

  playSfx(cue: SoundEffectId): void {
    if (!this.ctx || !this.sfxBus || this.isMuted || this.ctx.state !== 'running') {
      return;
    }

    switch (cue) {
      case 'magical-chimes':
        this.playChimeArpeggio([73, 77, 80, 85, 89], 0.085, 0.24);
        break;
      case 'portrait-morph':
        this.playChimeArpeggio([68, 73, 77, 80], 0.07, 0.16);
        break;
      case 'transition-whoosh':
        this.playVelvetSweep(0.75, 280, 1180, 0.14);
        break;
      case 'monument-emerge':
        this.playWarmResonantSwell(49, 2.2, 0.24);
        this.playChimeArpeggio([61, 68, 73], 0.14, 0.14);
        break;
      case 'closet-door-open':
        this.playVelvetSweep(1.05, 190, 560, 0.11);
        this.playChimeArpeggio([72, 75, 80, 84], 0.11, 0.15);
        break;
      case 'closet-door-close':
        this.playVelvetSweep(0.85, 420, 140, 0.1);
        this.playFeltPianoNote(61, 0.34, 1200, 2.6, this.sfxBus);
        break;
      case 'swipe-snap':
        this.playFeltPianoNote(73, 0.18, 1500, 0.45, this.sfxBus);
        break;
      default:
        break;
    }
  }

  private startPianoSequencer(): void {
    this.stopPianoSequencer();

    const tick = () => {
      if (!this.ctx || !this.musicBus || !this.activeTracks.has('piano-main')) {
        return;
      }

      if (this.ctx.state !== 'running' || this.isMuted) {
        this.pianoTimer = setTimeout(tick, 450);
        return;
      }

      const profile = SCENE_PIANO_PROFILES[this.currentSceneId];
      if (profile.resolveOnce && this.farewellResolved) {
        this.pianoTimer = null;
        return;
      }

      const chord = profile.chords[this.chordIndex % profile.chords.length];
      const midi = chord[this.noteIndex % chord.length];
      const isRootNote = this.noteIndex === 0;

      // Subtle organic velocity & rubato timing humanization
      const velocity =
        profile.intensity * (isRootNote ? 0.92 : 0.68 + Math.sin(this.noteIndex * 1.7) * 0.12);
      const decaySec = isRootNote ? 4.4 : 3.2;

      this.playFeltPianoNote(midi, velocity, profile.warmthHz, decaySec, this.musicBus);

      // On root beat of richer scenes, softly voice the warm bass octave underneath
      if (isRootNote && profile.intensity >= 0.6 && midi >= 54) {
        this.playFeltPianoNote(
          midi - 12,
          velocity * 0.58,
          Math.max(850, profile.warmthHz * 0.65),
          5.2,
          this.musicBus,
        );
      }

      this.noteIndex += 1;
      if (this.noteIndex >= chord.length) {
        this.noteIndex = 0;
        this.chordIndex += 1;

        if (profile.resolveOnce && this.chordIndex >= profile.chords.length) {
          // Final resolving soft pearl chord
          this.farewellResolved = true;
          const finalChord = profile.chords[profile.chords.length - 1];
          finalChord.forEach((n, idx) => {
            setTimeout(() => {
              if (this.ctx && this.musicBus && !this.isMuted && this.activeTracks.has('piano-main')) {
                this.playFeltPianoNote(n, 0.34, 1500, 6.2, this.musicBus);
              }
            }, idx * 110);
          });
          this.pianoTimer = null;
          return;
        }
      }

      const rubatoJitter = (Math.sin(this.noteIndex * 2.1 + this.chordIndex) * 0.1 + 1) * profile.stepMs;
      const chordPause = this.noteIndex === 0 ? profile.stepMs * 0.45 : 0;
      this.pianoTimer = setTimeout(tick, Math.max(320, rubatoJitter + chordPause));
    };

    // Slight gentle initial breath before first note blooms
    this.pianoTimer = setTimeout(tick, 220);
  }

  private stopPianoSequencer(): void {
    if (this.pianoTimer) {
      clearTimeout(this.pianoTimer);
      this.pianoTimer = null;
    }
  }

  /**
   * Warm felt-piano voice: fundamental triangle + soft 2nd sine harmonic + gentle
   * low-pass velocity envelope so it feels intimate and cinematic on phone speakers.
   */
  private playFeltPianoNote(
    midi: number,
    velocity: number,
    warmthHz: number,
    decaySec: number,
    destination: AudioNode,
  ): void {
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    const oscFundamental = this.ctx.createOscillator();
    oscFundamental.type = 'triangle';
    oscFundamental.frequency.setValueAtTime(freq, now);

    const oscHarmonic = this.ctx.createOscillator();
    oscHarmonic.type = 'sine';
    oscHarmonic.frequency.setValueAtTime(freq * 2, now);
    oscHarmonic.detune.setValueAtTime(2.5, now);

    const harmonicGain = this.ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.18, now);
    harmonicGain.gain.exponentialRampToValueAtTime(0.01, now + decaySec * 0.55);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(warmthHz * (0.7 + velocity * 0.55), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, warmthHz * 0.35), now + decaySec);

    const env = this.ctx.createGain();
    const peakGain = Math.min(0.24, Math.max(0.02, velocity * 0.2));
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + 0.028);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.42, now + 0.48);
    env.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);

    oscFundamental.connect(filter);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(destination);

    oscFundamental.start(now);
    oscHarmonic.start(now);
    const stopTime = now + decaySec + 0.08;
    oscFundamental.stop(stopTime);
    oscHarmonic.stop(stopTime);
  }

  private startClockTicking(): void {
    this.stopClockTicking();

    const triggerTick = () => {
      if (!this.ctx || !this.ambienceBus || this.isMuted || this.ctx.state !== 'running') {
        return;
      }

      const now = this.ctx.currentTime;
      const isTock = this.clockTickParity;
      this.clockTickParity = !this.clockTickParity;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      const baseHz = isTock ? 1420 : 1780;
      osc.frequency.setValueAtTime(baseHz, now);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 0.45, now + 0.028);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isTock ? 1350 : 1750;
      filter.Q.value = 3.2;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(isTock ? 0.14 : 0.18, now + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.ambienceBus);

      osc.start(now);
      osc.stop(now + 0.055);
    };

    triggerTick();
    this.clockTimer = setInterval(triggerTick, 1000);
  }

  private stopClockTicking(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  private startAmbientLoop(options: {
    filterType: BiquadFilterType;
    baseFreq: number;
    q: number;
    lfoRate: number;
    lfoDepth: number;
    targetGain: number;
  }): AmbientLoopNodes | null {
    if (!this.ctx || !this.ambienceBus || !this.noiseBuffer) return null;

    const now = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = options.filterType;
    filter.frequency.setValueAtTime(options.baseFreq, now);
    filter.Q.value = options.q;

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = options.lfoRate;

    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = options.lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(options.targetGain, now + 1.15);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceBus);

    source.start(now);
    lfo.start(now);

    return { source, lfo, lfoGain, filter, gain };
  }

  private stopAmbientLoop(loop: AmbientLoopNodes | null): void {
    if (!loop) return;
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'closed') {
      const now = ctx.currentTime;
      try {
        loop.gain.gain.cancelScheduledValues(now);
        loop.gain.gain.setTargetAtTime(0.0001, now, 0.22);
        loop.source.stop(now + 0.9);
        loop.lfo.stop(now + 0.9);
      } catch {
        // Ignore nodes already stopped during teardown
      }
    } else {
      try {
        loop.source.stop();
        loop.lfo.stop();
      } catch {
        // Ignore teardown race
      }
    }
  }

  private playChimeArpeggio(notes: readonly number[], spacingSec: number, gainPeak: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;

    notes.forEach((midi, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const start = now + idx * spacingSec;
      const freq = midiToFreq(midi);

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      const overtone = this.ctx.createOscillator();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2.0, start);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.22, start);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(gainPeak * (0.85 - idx * 0.06), start + 0.018);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.85);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.sfxBus);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 1.95);
      overtone.stop(start + 1.95);
    });
  }

  private playVelvetSweep(
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + durationSec * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    source.connect(filter);
    filter.connect(env);
    env.connect(this.sfxBus);

    source.start(now);
    source.stop(now + durationSec + 0.06);
  }

  private playWarmResonantSwell(midi: number, durationSec: number, peakGain: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const freq = midiToFreq(midi);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const fifth = this.ctx.createOscillator();
    fifth.type = 'triangle';
    fifth.frequency.setValueAtTime(freq * 1.5, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peakGain, now + durationSec * 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(filter);
    fifth.connect(filter);
    filter.connect(env);
    env.connect(this.sfxBus);

    osc.start(now);
    fifth.start(now);
    osc.stop(now + durationSec + 0.08);
    fifth.stop(now + durationSec + 0.08);
  }

  detachContext(): void {
    this.pauseAll();
    this.masterGain?.disconnect();
    this.musicBus?.disconnect();
    this.ambienceBus?.disconnect();
    this.sfxBus?.disconnect();
    this.reverbInput?.disconnect();
    this.masterGain = null;
    this.musicBus = null;
    this.ambienceBus = null;
    this.sfxBus = null;
    this.reverbInput = null;
    this.noiseBuffer = null;
    this.ctx = null;
  }
}

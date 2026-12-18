import { ASSET_MAP, AUDIO_ASSET_URLS } from '@/src/config/assets';
import { AUDIO_DEFAULTS } from '@/src/config/experience';
import { getSceneById } from '@/src/config/scenes';
import { ProceduralSoundscape } from '@/src/engine/ProceduralSoundscape';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { AudioChannelCategory, AudioTrackId, SoundEffectId } from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

interface ManagedAudioTrack {
  id: AudioTrackId;
  category: AudioChannelCategory;
  loop: boolean;
  element: HTMLAudioElement;
  available: boolean;
}

const CATEGORY_VOLUME_SCALE: Record<AudioChannelCategory, number> = {
  music: AUDIO_DEFAULTS.musicVolume,
  ambience: AUDIO_DEFAULTS.ambienceVolume,
  sfx: AUDIO_DEFAULTS.sfxVolume,
};

/**
 * Centralized Phase 07 hybrid audio engine.
 *
 * - Prefers uploaded MP3 files in `public/audio/` with smooth volume crossfades
 *   and scene-aware dynamic intimacy ducking.
 * - Automatically falls back to the pure Web Audio `ProceduralSoundscape`
 *   (emotional felt piano, clock ticking, woodland breeze, lake ambience, and
 *   synchronized cinematic SFX) for any track whose MP3 file is not yet supplied.
 * - Enforces browser autoplay rules (unlocking strictly after visitor interaction),
 *   synchronizes mute/volume with Zustand, and cleans up safely under Strict Mode.
 */
export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private readonly soundscape = new ProceduralSoundscape();
  private readonly tracks = new Map<AudioTrackId, ManagedAudioTrack>();
  private readonly availabilityChecked = new Map<AudioTrackId, boolean>();
  private readonly inFlightProbes = new Map<AudioTrackId, Promise<boolean>>();
  private readonly activeFades = new Map<AudioTrackId, ReturnType<typeof setInterval>>();

  private masterVolume: number = AUDIO_DEFAULTS.masterVolume;
  private isMuted = false;
  private currentSceneId: SceneId = 'awakening';
  private sessionToken = 0;

  private syncPreferencesFromStore(): void {
    const { audio } = useExperienceStore.getState();
    this.isMuted = audio.isMuted;
    this.masterVolume = audio.masterVolume;
  }

  private getTrackMetadata(trackId: AudioTrackId): {
    loop: boolean;
    category: AudioChannelCategory;
  } {
    const asset = ASSET_MAP[trackId];
    return {
      loop: asset?.loop ?? true,
      category: asset?.audioCategory ?? 'music',
    };
  }

  private getSceneVolumeMultiplier(trackId: AudioTrackId): number {
    if (trackId === 'piano-main') {
      if (this.currentSceneId === 'closet') return 0.72;
      if (this.currentSceneId === 'farewell') return 0.8;
    }
    return 1;
  }

  private computeEffectiveVolume(category: AudioChannelCategory, trackId?: AudioTrackId): number {
    if (this.isMuted) return 0;
    const sceneScale = trackId ? this.getSceneVolumeMultiplier(trackId) : 1;
    return Math.max(0, Math.min(1, this.masterVolume * CATEGORY_VOLUME_SCALE[category] * sceneScale));
  }

  private cancelFade(trackId: AudioTrackId): void {
    const timer = this.activeFades.get(trackId);
    if (timer) {
      clearInterval(timer);
      this.activeFades.delete(trackId);
    }
  }

  private fadeTrackVolume(
    track: ManagedAudioTrack,
    targetVolume: number,
    durationMs: number,
    onDone?: () => void,
  ): void {
    this.cancelFade(track.id);
    const clampedTarget = Math.max(0, Math.min(1, targetVolume));
    const startVolume = track.element.volume;

    if (durationMs <= 40 || Math.abs(startVolume - clampedTarget) < 0.005) {
      track.element.volume = clampedTarget;
      onDone?.();
      return;
    }

    const stepMs = 30;
    const totalSteps = Math.max(1, Math.round(durationMs / stepMs));
    let currentStep = 0;

    const timer = setInterval(() => {
      currentStep += 1;
      const ratio = Math.min(1, currentStep / totalSteps);
      // Smooth sine ease-in-out curve for natural crossfades
      const eased = 0.5 - Math.cos(ratio * Math.PI) * 0.5;
      track.element.volume = Math.max(
        0,
        Math.min(1, startVolume + (clampedTarget - startVolume) * eased),
      );

      if (ratio >= 1) {
        this.cancelFade(track.id);
        track.element.volume = clampedTarget;
        onDone?.();
      }
    }, stepMs);

    this.activeFades.set(track.id, timer);
  }

  async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    const currentSession = this.sessionToken;
    this.syncPreferencesFromStore();

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtx && (!this.audioContext || this.audioContext.state === 'closed')) {
        this.audioContext = new AudioCtx();
      }

      if (this.audioContext && this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }

      if (currentSession !== this.sessionToken) {
        return false;
      }

      if (this.audioContext) {
        this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
      }

      const store = useExperienceStore.getState();
      store.setAudioUnlocked(true);
      store.setAudioPlaying(!this.isMuted);
      this.syncSceneAudio(store.currentSceneId);
      return true;
    } catch {
      return false;
    }
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    const store = useExperienceStore.getState();
    store.setAudioMuted(muted);
    store.setAudioPlaying(store.audio.isUnlocked && !muted);
    this.soundscape.setMix(this.masterVolume, this.isMuted);
    this.applyVolumeToTracks();

    if (muted) {
      this.soundscape.pauseAll();
    } else if (store.audio.isUnlocked) {
      if (this.audioContext && this.audioContext.state === 'suspended') {
        void this.audioContext.resume();
      }
      this.syncSceneAudio(store.currentSceneId);
    }
  }

  toggleMute(): void {
    this.syncPreferencesFromStore();
    const store = useExperienceStore.getState();
    if (!store.audio.isUnlocked) {
      void this.unlock().then((unlocked) => {
        if (unlocked) {
          this.setMuted(false);
        }
      });
      return;
    }
    this.setMuted(!this.isMuted);
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    useExperienceStore.getState().setMasterVolume(this.masterVolume);
    this.soundscape.setMix(this.masterVolume, this.isMuted);
    this.applyVolumeToTracks();
  }

  syncSceneAudio(sceneId: SceneId): void {
    this.syncPreferencesFromStore();
    this.currentSceneId = sceneId;
    this.soundscape.setScene(sceneId);

    const definition = getSceneById(sceneId);
    const desiredTracks = [...definition.audioTracks];
    const store = useExperienceStore.getState();
    store.setActiveAudioTracks(desiredTracks);

    // Smoothly fade out HTMLAudio tracks no longer needed by the destination scene.
    for (const [trackId, track] of this.tracks.entries()) {
      if (!desiredTracks.includes(trackId)) {
        this.fadeTrackVolume(track, 0, AUDIO_DEFAULTS.crossfadeDurationMs * 0.75, () => {
          track.element.pause();
          if (!track.loop) {
            track.element.currentTime = 0;
          }
        });
      }
    }

    // Stop unneeded procedural ambience layers cleanly.
    const allProceduralCandidates: readonly AudioTrackId[] = [
      'piano-main',
      'clock-ticking',
      'forest-ambience',
      'water-ambience',
    ];
    for (const candidate of allProceduralCandidates) {
      if (!desiredTracks.includes(candidate)) {
        this.soundscape.disableTrack(candidate);
      }
    }

    if (!store.audio.isUnlocked || this.isMuted) {
      this.pauseAllTracks();
      store.setAudioPlaying(false);
      return;
    }

    if (this.audioContext && this.audioContext.state === 'suspended') {
      void this.audioContext.resume();
    }

    store.setAudioPlaying(true);

    // Activate desired tracks (real MP3 if present, seamless Web Audio soundscape otherwise).
    for (const trackId of desiredTracks) {
      const { loop } = this.getTrackMetadata(trackId);
      void this.playTrack(trackId, loop);
    }
  }

  /**
   * Plays a synchronized one-shot cinematic sound effect cue.
   * Respects audio unlock, mute state, and master volume.
   */
  playSfx(cue: SoundEffectId): void {
    this.syncPreferencesFromStore();
    const store = useExperienceStore.getState();
    if (typeof window === 'undefined' || !store.audio.isUnlocked || this.isMuted) {
      return;
    }

    if (cue === 'magical-chimes') {
      const mp3Available = this.availabilityChecked.get('magical-chimes');
      if (mp3Available === true) {
        void this.playTrack('magical-chimes', false);
        return;
      }
    }

    if (this.audioContext) {
      if (this.audioContext.state === 'suspended') {
        void this.audioContext.resume();
      }
      this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
      this.soundscape.playSfx(cue);
    }
  }

  /**
   * Loads and plays a specific track from `public/audio/` with crossfade ramp.
   * If the MP3 file is not yet uploaded, falls back cleanly to `ProceduralSoundscape`.
   */
  async playTrack(trackId: AudioTrackId, loopOverride?: boolean): Promise<boolean> {
    this.syncPreferencesFromStore();
    const currentSession = this.sessionToken;
    const store = useExperienceStore.getState();

    if (typeof window === 'undefined' || !store.audio.isUnlocked || this.isMuted) {
      return false;
    }

    const url = AUDIO_ASSET_URLS[trackId];
    const meta = this.getTrackMetadata(trackId);
    const loop = loopOverride ?? meta.loop;

    const existing = this.tracks.get(trackId);
    if (existing && existing.available) {
      existing.loop = loop;
      existing.element.loop = loop;
      const targetVol = this.computeEffectiveVolume(existing.category, trackId);

      if (!loop) {
        existing.element.currentTime = 0;
        existing.element.volume = targetVol;
      }

      if (!existing.element.paused && loop) {
        this.fadeTrackVolume(existing, targetVol, AUDIO_DEFAULTS.crossfadeDurationMs * 0.6);
        return true;
      }

      try {
        if (loop) {
          existing.element.volume = 0;
        }
        await existing.element.play();
        if (currentSession !== this.sessionToken) {
          existing.element.pause();
          return false;
        }
        if (loop) {
          this.fadeTrackVolume(existing, targetVol, AUDIO_DEFAULTS.crossfadeDurationMs);
        }
        return true;
      } catch {
        return false;
      }
    }

    const available = url ? await this.probeTrackAvailability(trackId, url) : false;
    if (currentSession !== this.sessionToken) {
      return false;
    }

    const latestStore = useExperienceStore.getState();
    this.syncPreferencesFromStore();
    if (
      !latestStore.audio.isUnlocked ||
      this.isMuted ||
      (!latestStore.audio.activeTracks.includes(trackId) && loop)
    ) {
      return false;
    }

    if (!available || !url) {
      // Engage live Web Audio procedural soundscape fallback for this track.
      if (this.audioContext) {
        this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
        this.soundscape.enableTrack(trackId);
        return true;
      }
      return false;
    }

    try {
      const element = new Audio(url);
      element.loop = loop;
      element.preload = 'metadata';
      const targetVol = this.computeEffectiveVolume(meta.category, trackId);
      element.volume = loop ? 0 : targetVol;

      const managed: ManagedAudioTrack = {
        id: trackId,
        category: meta.category,
        loop,
        element,
        available: true,
      };
      this.tracks.set(trackId, managed);

      await element.play();
      if (currentSession !== this.sessionToken) {
        element.pause();
        return false;
      }
      if (loop) {
        this.fadeTrackVolume(managed, targetVol, AUDIO_DEFAULTS.crossfadeDurationMs);
      }
      return true;
    } catch {
      this.availabilityChecked.set(trackId, false);
      if (this.audioContext) {
        this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
        this.soundscape.enableTrack(trackId);
        return true;
      }
      return false;
    }
  }

  private async probeTrackAvailability(trackId: AudioTrackId, url: string): Promise<boolean> {
    const cached = this.availabilityChecked.get(trackId);
    if (cached !== undefined) {
      return cached;
    }

    const pending = this.inFlightProbes.get(trackId);
    if (pending) {
      return pending;
    }

    if (typeof fetch === 'undefined') {
      this.availabilityChecked.set(trackId, false);
      return false;
    }

    const probePromise = fetch(url, { method: 'HEAD' })
      .then((response) => {
        const contentType = response.headers?.get('content-type') ?? '';
        const isAudioOrBinary =
          response.ok && !contentType.toLowerCase().includes('text/html');
        this.availabilityChecked.set(trackId, isAudioOrBinary);
        return isAudioOrBinary;
      })
      .catch(() => {
        this.availabilityChecked.set(trackId, false);
        return false;
      })
      .finally(() => {
        this.inFlightProbes.delete(trackId);
      });

    this.inFlightProbes.set(trackId, probePromise);
    return probePromise;
  }

  pauseAllTracks(): void {
    for (const trackId of this.activeFades.keys()) {
      this.cancelFade(trackId);
    }
    for (const track of this.tracks.values()) {
      track.element.pause();
    }
    this.soundscape.pauseAll();
  }

  getTrackCount(): number {
    return this.tracks.size;
  }

  private applyVolumeToTracks(): void {
    for (const track of this.tracks.values()) {
      this.cancelFade(track.id);
      track.element.volume = this.computeEffectiveVolume(track.category, track.id);
      if (this.isMuted) {
        track.element.pause();
      }
    }
  }

  dispose(): void {
    this.sessionToken += 1;
    this.pauseAllTracks();
    for (const track of this.tracks.values()) {
      track.element.src = '';
    }
    this.tracks.clear();
    this.inFlightProbes.clear();
    this.soundscape.detachContext();

    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close();
    }
    this.audioContext = null;

    const store = useExperienceStore.getState();
    store.setAudioUnlocked(false);
    store.setAudioPlaying(false);
    store.setActiveAudioTracks([]);
  }
}

export const audioEngine = new AudioEngine();

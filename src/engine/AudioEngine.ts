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

const BUNDLED_AUDIO_TRACKS: ReadonlySet<AudioTrackId> = new Set<AudioTrackId>(['piano-main']);

/**
 * Centralized Phase 07 hybrid audio engine.
 *
 * - Plays the bundled main website soundtrack (`public/audio/piano-main.mp3`)
 *   directly via HTMLAudioElement with synchronous user-gesture unlock, seamless
 *   cross-scene looping, sine-eased volume crossfades, and intimacy ducking.
 * - Uses `ProceduralSoundscape` strictly for subtle scene ambience (clock ticking,
 *   woodland breeze, lakeside water) and cinematic SFX when optional ambience MP3s
 *   are not supplied.
 * - Enforces browser autoplay rules, synchronizes mute/volume with Zustand,
 *   and cleans up safely under React Strict Mode.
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
  private needsMediaGestureResume = false;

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

  private ensureManagedTrack(
    trackId: AudioTrackId,
    url: string,
    category: AudioChannelCategory,
    loop: boolean,
  ): ManagedAudioTrack {
    const existing = this.tracks.get(trackId);
    if (existing && existing.available) {
      existing.loop = loop;
      existing.element.loop = loop;
      return existing;
    }

    const element = new Audio(url);
    element.loop = loop;
    element.preload = 'auto';
    element.setAttribute('playsinline', '');
    element.volume = 0;

    const managed: ManagedAudioTrack = {
      id: trackId,
      category,
      loop,
      element,
      available: true,
    };

    this.tracks.set(trackId, managed);
    this.availabilityChecked.set(trackId, true);
    return managed;
  }

  private startManagedTrack(
    managed: ManagedAudioTrack,
    currentSession: number,
  ): Promise<boolean> {
    const targetVol = this.computeEffectiveVolume(managed.category, managed.id);

    if (!managed.loop) {
      managed.element.currentTime = 0;
      managed.element.volume = targetVol;
    }

    if (!managed.element.paused && managed.loop) {
      this.needsMediaGestureResume = false;
      this.fadeTrackVolume(managed, targetVol, AUDIO_DEFAULTS.crossfadeDurationMs * 0.6);
      return Promise.resolve(true);
    }

    if (managed.loop && managed.element.currentTime === 0) {
      managed.element.volume = 0;
    } else if (managed.loop) {
      managed.element.volume = Math.min(managed.element.volume, targetVol);
    }

    // Invoke play() synchronously inside the caller's gesture tick for iOS Safari / mobile support.
    const playPromise = managed.element.play();

    return Promise.resolve(playPromise)
      .then(() => {
        if (currentSession !== this.sessionToken || this.isMuted) {
          managed.element.pause();
          return false;
        }
        this.needsMediaGestureResume = false;
        if (managed.loop) {
          this.fadeTrackVolume(managed, targetVol, AUDIO_DEFAULTS.crossfadeDurationMs);
        }
        return true;
      })
      .catch((error: unknown) => {
        const errorName =
          error && typeof error === 'object' && 'name' in error
            ? String((error as { name?: unknown }).name)
            : '';

        // Autoplay restriction or transient abort: keep the real track ready for the next gesture.
        if (
          errorName === 'NotAllowedError' ||
          errorName === 'AbortError' ||
          BUNDLED_AUDIO_TRACKS.has(managed.id)
        ) {
          this.needsMediaGestureResume = true;
          return false;
        }

        managed.available = false;
        this.availabilityChecked.set(managed.id, false);
        if (this.audioContext) {
          this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
          this.soundscape.enableTrack(managed.id);
          return true;
        }
        return false;
      });
  }

  needsGestureResume(): boolean {
    if (this.isMuted) return false;
    const mainTrack = this.tracks.get('piano-main');
    if (this.needsMediaGestureResume) return true;
    if (mainTrack && mainTrack.available && mainTrack.element.paused) {
      return true;
    }
    return false;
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

      const resumeContextPromise =
        this.audioContext && this.audioContext.state === 'suspended'
          ? this.audioContext.resume().catch(() => undefined)
          : Promise.resolve();

      const store = useExperienceStore.getState();
      store.setAudioUnlocked(true);
      store.setAudioPlaying(!this.isMuted);

      // Start the bundled main website soundtrack synchronously inside the user gesture
      // BEFORE awaiting AudioContext.resume() so iOS Safari and Android Chrome allow playback.
      this.syncSceneAudio(store.currentSceneId);

      await resumeContextPromise;

      if (currentSession !== this.sessionToken) {
        return false;
      }

      if (this.audioContext) {
        this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
        if (!this.isMuted) {
          this.syncSceneAudio(useExperienceStore.getState().currentSceneId);
        }
      }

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
      this.needsMediaGestureResume = false;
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
      this.isMuted = false;
      store.setAudioMuted(false);
      void this.unlock();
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

    // Ensure synthesized piano is never active alongside the bundled website soundtrack.
    this.soundscape.disableTrack('piano-main');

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

    // Activate desired tracks (bundled main MP3 immediately, optional ambience/SFX with Web Audio fallback).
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
   * Bundled tracks (such as the main website soundtrack) start synchronously without
   * waiting on a network HEAD probe so mobile autoplay restrictions never reject them.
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

    // Fast path for already-created or bundled primary MP3 tracks (synchronous play() call).
    if (url && (BUNDLED_AUDIO_TRACKS.has(trackId) || this.tracks.get(trackId)?.available)) {
      const managed = this.ensureManagedTrack(trackId, url, meta.category, loop);
      return this.startManagedTrack(managed, currentSession);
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
      if (BUNDLED_AUDIO_TRACKS.has(trackId)) {
        return false;
      }
      // Engage live Web Audio procedural soundscape fallback for optional ambience/SFX.
      if (this.audioContext) {
        this.soundscape.attachContext(this.audioContext, this.masterVolume, this.isMuted);
        this.soundscape.enableTrack(trackId);
        return true;
      }
      return false;
    }

    const managed = this.ensureManagedTrack(trackId, url, meta.category, loop);
    return this.startManagedTrack(managed, currentSession);
  }

  private async probeTrackAvailability(trackId: AudioTrackId, url: string): Promise<boolean> {
    if (BUNDLED_AUDIO_TRACKS.has(trackId)) {
      this.availabilityChecked.set(trackId, true);
      return true;
    }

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
    this.needsMediaGestureResume = false;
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

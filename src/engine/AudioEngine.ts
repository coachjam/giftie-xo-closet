import { ASSET_MAP, AUDIO_ASSET_URLS } from '@/src/config/assets';
import { AUDIO_DEFAULTS } from '@/src/config/experience';
import { getSceneById } from '@/src/config/scenes';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { AudioChannelCategory, AudioTrackId } from '@/src/types/experience';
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
 * Centralized audio coordinator prepared for Phase 07 sound design.
 *
 * Enforces browser autoplay restrictions (unlocking strictly after visitor
 * interaction), synchronizes track playback and volume with scene progression
 * and the Zustand store, handles missing audio files silently with caching,
 * and cancels in-flight work cleanly across React Strict Mode mount cycles.
 */
export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private readonly tracks = new Map<AudioTrackId, ManagedAudioTrack>();
  private readonly availabilityChecked = new Map<AudioTrackId, boolean>();
  private readonly inFlightProbes = new Map<AudioTrackId, Promise<boolean>>();
  private masterVolume: number = AUDIO_DEFAULTS.masterVolume;
  private isMuted = false;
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

  private computeEffectiveVolume(category: AudioChannelCategory): number {
    if (this.isMuted) return 0;
    return Math.max(0, Math.min(1, this.masterVolume * CATEGORY_VOLUME_SCALE[category]));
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
    this.applyVolumeToTracks();

    if (!muted && store.audio.isUnlocked) {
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
    this.applyVolumeToTracks();
  }

  syncSceneAudio(sceneId: SceneId): void {
    this.syncPreferencesFromStore();
    const definition = getSceneById(sceneId);
    const desiredTracks = [...definition.audioTracks];
    const store = useExperienceStore.getState();
    store.setActiveAudioTracks(desiredTracks);

    // Stop tracks no longer needed by the destination scene.
    for (const [trackId, track] of this.tracks.entries()) {
      if (!desiredTracks.includes(trackId)) {
        track.element.pause();
        if (!track.loop) {
          track.element.currentTime = 0;
        }
      }
    }

    if (!store.audio.isUnlocked || this.isMuted) {
      this.pauseAllTracks();
      store.setAudioPlaying(false);
      return;
    }

    store.setAudioPlaying(true);

    // Activate desired tracks (missing files are resolved and cached silently).
    for (const trackId of desiredTracks) {
      const { loop } = this.getTrackMetadata(trackId);
      void this.playTrack(trackId, loop);
    }
  }

  /**
   * Loads and plays a specific track once the corresponding file has been
   * placed in `public/audio/`. Missing files are marked unavailable silently
   * and cached so no repeated network requests occur.
   */
  async playTrack(trackId: AudioTrackId, loopOverride?: boolean): Promise<boolean> {
    this.syncPreferencesFromStore();
    const currentSession = this.sessionToken;
    const store = useExperienceStore.getState();

    if (typeof window === 'undefined' || !store.audio.isUnlocked || this.isMuted) {
      return false;
    }

    const url = AUDIO_ASSET_URLS[trackId];
    if (!url) return false;

    const meta = this.getTrackMetadata(trackId);
    const loop = loopOverride ?? meta.loop;

    const existing = this.tracks.get(trackId);
    if (existing) {
      if (!existing.available) return false;
      existing.loop = loop;
      existing.element.loop = loop;
      existing.element.volume = this.computeEffectiveVolume(existing.category);
      if (!loop) {
        existing.element.currentTime = 0;
      }
      if (!existing.element.paused && loop) {
        return true;
      }
      try {
        await existing.element.play();
        return currentSession === this.sessionToken;
      } catch {
        return false;
      }
    }

    const available = await this.probeTrackAvailability(trackId, url);
    if (!available || currentSession !== this.sessionToken) {
      return false;
    }

    // Re-check store state after async probe in case scene changed or user muted.
    const latestStore = useExperienceStore.getState();
    this.syncPreferencesFromStore();
    if (
      !latestStore.audio.isUnlocked ||
      this.isMuted ||
      !latestStore.audio.activeTracks.includes(trackId)
    ) {
      return false;
    }

    try {
      const element = new Audio(url);
      element.loop = loop;
      element.preload = 'metadata';
      element.volume = this.computeEffectiveVolume(meta.category);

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
      return true;
    } catch {
      this.availabilityChecked.set(trackId, false);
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
        const ok = response.ok;
        this.availabilityChecked.set(trackId, ok);
        return ok;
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
    for (const track of this.tracks.values()) {
      track.element.pause();
    }
  }

  getTrackCount(): number {
    return this.tracks.size;
  }

  private applyVolumeToTracks(): void {
    for (const track of this.tracks.values()) {
      track.element.volume = this.computeEffectiveVolume(track.category);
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

import { AUDIO_ASSET_URLS } from '@/src/config/assets';
import { AUDIO_DEFAULTS } from '@/src/config/experience';
import { getSceneById } from '@/src/config/scenes';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { AudioTrackId } from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

interface ManagedAudioTrack {
  id: AudioTrackId;
  element: HTMLAudioElement;
  available: boolean;
}

/**
 * Centralized audio coordinator prepared for Phase 07 sound design.
 *
 * Enforces browser autoplay restrictions (unlocking strictly after user
 * interaction) and handles absent audio assets gracefully without uncaught
 * playback errors during repository initialization.
 */
export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private readonly tracks = new Map<AudioTrackId, ManagedAudioTrack>();
  private readonly availabilityChecked = new Map<AudioTrackId, boolean>();
  private masterVolume: number = AUDIO_DEFAULTS.masterVolume;
  private isMuted = false;

  async unlock(): Promise<boolean> {
    if (typeof window === 'undefined') return false;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtx && !this.audioContext) {
        this.audioContext = new AudioCtx();
      }

      if (this.audioContext && this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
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
  }

  toggleMute(): void {
    const store = useExperienceStore.getState();
    if (!store.audio.isUnlocked) {
      void this.unlock().then(() => {
        this.setMuted(false);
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
    const definition = getSceneById(sceneId);
    const store = useExperienceStore.getState();
    store.setActiveAudioTracks([...definition.audioTracks]);

    if (!store.audio.isUnlocked || this.isMuted) {
      this.pauseAllTracks();
      return;
    }

    for (const [trackId, track] of this.tracks.entries()) {
      if (!definition.audioTracks.includes(trackId)) {
        track.element.pause();
      }
    }
  }

  /**
   * Loads and plays a specific track once the corresponding file has been
   * placed in `public/audio/`. Missing files are marked unavailable silently.
   */
  async playTrack(trackId: AudioTrackId, loop = true): Promise<boolean> {
    const store = useExperienceStore.getState();
    if (typeof window === 'undefined' || !store.audio.isUnlocked || this.isMuted) {
      return false;
    }

    const url = AUDIO_ASSET_URLS[trackId];
    if (!url) return false;

    const existing = this.tracks.get(trackId);
    if (existing) {
      if (!existing.available) return false;
      existing.element.loop = loop;
      existing.element.volume = this.masterVolume;
      try {
        await existing.element.play();
        return true;
      } catch {
        return false;
      }
    }

    const alreadyUnavailable = this.availabilityChecked.get(trackId) === false;
    if (alreadyUnavailable) return false;

    try {
      const headResponse = await fetch(url, { method: 'HEAD' });
      if (!headResponse.ok) {
        this.availabilityChecked.set(trackId, false);
        return false;
      }

      const element = new Audio(url);
      element.loop = loop;
      element.preload = 'metadata';
      element.volume = this.isMuted ? 0 : this.masterVolume;

      this.availabilityChecked.set(trackId, true);
      this.tracks.set(trackId, { id: trackId, element, available: true });

      await element.play();
      return true;
    } catch {
      this.availabilityChecked.set(trackId, false);
      return false;
    }
  }

  pauseAllTracks(): void {
    for (const track of this.tracks.values()) {
      track.element.pause();
    }
  }

  private applyVolumeToTracks(): void {
    const targetVolume = this.isMuted ? 0 : this.masterVolume;
    for (const track of this.tracks.values()) {
      track.element.volume = targetVolume;
      if (this.isMuted) {
        track.element.pause();
      }
    }
  }

  dispose(): void {
    this.pauseAllTracks();
    for (const track of this.tracks.values()) {
      track.element.src = '';
    }
    this.tracks.clear();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close();
    }
    this.audioContext = null;
  }
}

export const audioEngine = new AudioEngine();

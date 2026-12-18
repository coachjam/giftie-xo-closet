'use client';

import { useCallback } from 'react';
import { audioEngine } from '@/src/engine/AudioEngine';
import { useExperienceStore } from '@/src/store/useExperienceStore';

import type { SoundEffectId } from '@/src/types/experience';

/**
 * Reactive audio state and user-action interface.
 * Scene-to-audio synchronization is owned centrally by ExperienceController
 * to avoid duplicate sync calls across multiple hook consumers.
 */
export function useAudio() {
  const audio = useExperienceStore((state) => state.audio);

  const unlockAudio = useCallback(() => {
    return audioEngine.unlock();
  }, []);

  const toggleMute = useCallback(() => {
    audioEngine.toggleMute();
  }, []);

  const setVolume = useCallback((volume: number) => {
    audioEngine.setMasterVolume(volume);
  }, []);

  const playSfx = useCallback((cue: SoundEffectId) => {
    audioEngine.playSfx(cue);
  }, []);

  return {
    ...audio,
    unlockAudio,
    toggleMute,
    setVolume,
    playSfx,
  };
}

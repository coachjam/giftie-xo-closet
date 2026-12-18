'use client';

import { useCallback, useEffect } from 'react';
import { audioEngine } from '@/src/engine/AudioEngine';
import { useExperienceStore } from '@/src/store/useExperienceStore';

export function useAudio() {
  const audio = useExperienceStore((state) => state.audio);
  const currentSceneId = useExperienceStore((state) => state.currentSceneId);

  useEffect(() => {
    audioEngine.syncSceneAudio(currentSceneId);
  }, [currentSceneId]);

  const unlockAudio = useCallback(() => {
    return audioEngine.unlock();
  }, []);

  const toggleMute = useCallback(() => {
    audioEngine.toggleMute();
  }, []);

  const setVolume = useCallback((volume: number) => {
    audioEngine.setMasterVolume(volume);
  }, []);

  return {
    ...audio,
    unlockAudio,
    toggleMute,
    setVolume,
  };
}

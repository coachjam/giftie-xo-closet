'use client';

import { useEffect } from 'react';
import { AudioController } from '@/src/components/AudioController';
import { ExperienceCanvas } from '@/src/components/ExperienceCanvas';
import { LoadingExperience } from '@/src/components/LoadingExperience';
import { SceneOverlay } from '@/src/components/SceneOverlay';
import { SwipeController } from '@/src/components/SwipeController';
import { audioEngine } from '@/src/engine/AudioEngine';
import { experienceController } from '@/src/engine/ExperienceController';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';

/**
 * Root client orchestrator shell mounting the WebGL canvas, gesture surface,
 * audio coordinator, loading veil, and semantic scene overlay.
 */
export function ExperienceShell() {
  useReducedMotion();

  useEffect(() => {
    void experienceController.initialize();

    return () => {
      audioEngine.dispose();
      experienceController.dispose();
    };
  }, []);

  return (
    <SwipeController>
      <ExperienceCanvas />
      <SceneOverlay />
      <AudioController />
      <LoadingExperience />
    </SwipeController>
  );
}

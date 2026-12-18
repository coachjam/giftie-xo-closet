'use client';

import { useCallback, useMemo } from 'react';
import { getSceneById, SCENE_DEFINITIONS } from '@/src/config/scenes';
import { experienceController } from '@/src/engine/ExperienceController';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { SceneId } from '@/src/types/scene';

export function useScene() {
  const currentSceneId = useExperienceStore((state) => state.currentSceneId);
  const previousSceneId = useExperienceStore((state) => state.previousSceneId);
  const status = useExperienceStore((state) => state.status);
  const isTransitionLocked = useExperienceStore((state) => state.isTransitionLocked);
  const transitionProgress = useExperienceStore((state) => state.transitionProgress);
  const registeredSceneIds = useExperienceStore((state) => state.registeredSceneIds);

  const currentScene = useMemo(() => getSceneById(currentSceneId), [currentSceneId]);

  const goNext = useCallback(() => {
    return experienceController.requestNextScene();
  }, []);

  const goPrevious = useCallback(() => {
    return experienceController.requestPreviousScene();
  }, []);

  const goToScene = useCallback((sceneId: SceneId) => {
    return experienceController.transitionToScene(sceneId);
  }, []);

  const restart = useCallback(() => {
    return experienceController.reset();
  }, []);

  return {
    currentScene,
    currentSceneId,
    previousSceneId,
    sceneIndex: currentScene.index,
    totalScenes: SCENE_DEFINITIONS.length,
    status,
    isTransitionLocked,
    transitionProgress,
    registeredSceneIds,
    canGoNext: currentScene.nextSceneId !== null && !isTransitionLocked,
    canGoPrevious: currentScene.previousSceneId !== null && !isTransitionLocked,
    goNext,
    goPrevious,
    goToScene,
    restart,
  };
}

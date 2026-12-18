'use client';

import { useEffect, type RefObject } from 'react';
import { experienceController } from '@/src/engine/ExperienceController';
import { useExperienceStore } from '@/src/store/useExperienceStore';

export function useSwipe(targetRef: RefObject<HTMLElement | null>) {
  const isDragging = useExperienceStore((state) => state.isDragging);
  const dragProgress = useExperienceStore((state) => state.dragProgress);
  const dragDirection = useExperienceStore((state) => state.dragDirection);
  const isTransitionLocked = useExperienceStore((state) => state.isTransitionLocked);
  const isIdlePromptVisible = useExperienceStore((state) => state.isIdlePromptVisible);

  useEffect(() => {
    const element = targetRef.current;
    if (!element) return;

    const detach = experienceController.interactionManager.attachToElement(element);
    return () => {
      detach();
    };
  }, [targetRef]);

  return {
    isDragging,
    dragProgress,
    dragDirection,
    isTransitionLocked,
    isIdlePromptVisible,
  };
}

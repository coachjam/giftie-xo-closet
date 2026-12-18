'use client';

import { useEffect } from 'react';
import { useExperienceStore } from '@/src/store/useExperienceStore';

export function useReducedMotion(): boolean {
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);
  const setReducedMotion = useExperienceStore((state) => state.setReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncPreference = () => {
      setReducedMotion(mediaQuery.matches);
    };

    syncPreference();
    mediaQuery.addEventListener('change', syncPreference);
    return () => {
      mediaQuery.removeEventListener('change', syncPreference);
    };
  }, [setReducedMotion]);

  return isReducedMotion;
}

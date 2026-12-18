'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scenes 16–18 — World Dissolution, Final Message & Credits (Phase 06 target).
 * Structural foundation returning to the pearl-white atmosphere.
 */
export function FarewellScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

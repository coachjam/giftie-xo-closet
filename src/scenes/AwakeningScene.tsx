'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scene 01 — The White Beginning (Phase 02 implementation target).
 * Structural foundation registered with the centralized experience engine.
 */
export function AwakeningScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

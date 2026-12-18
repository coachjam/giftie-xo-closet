'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scene 09 — The Lake Awakening (Phase 04 implementation target).
 * Structural foundation prepared for procedural water surface and reflection shaders.
 */
export function LakeScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

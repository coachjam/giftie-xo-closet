'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scene 08 — The Forest Reveal (Phase 04 implementation target).
 * Structural foundation prepared for purple-forest.glb and butterfly flight paths.
 */
export function ForestScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

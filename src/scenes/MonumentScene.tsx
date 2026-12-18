'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scenes 14–15 — Ancient Wooden Monument & Quote Engraving (Phase 06 target).
 * Structural foundation prepared for wooden-monument.glb and inscription effects.
 */
export function MonumentScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

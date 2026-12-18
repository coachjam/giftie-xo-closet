'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scenes 06–07 — Through the Purple Dust & Clock's Second Journey (Phase 03 target).
 * Structural foundation prepared for volumetric dust and tracking camera motion.
 */
export function PurpleDustScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

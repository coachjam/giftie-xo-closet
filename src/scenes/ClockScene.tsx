'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scene 05 — The Clock's Arrival (Phase 03 implementation target).
 * Structural foundation prepared for antique-clock.glb and ticking choreography.
 */
export function ClockScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

'use client';

import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import type { SceneComponentProps } from '@/src/types/scene';

/**
 * Scenes 02–04 — Welcome, First Invitation & Disintegration (Phase 02 target).
 * Structural foundation registered with the centralized experience engine.
 */
export function WelcomeScene(props: SceneComponentProps) {
  return <SceneAtmosphereRig {...props} />;
}

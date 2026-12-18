import gsap from 'gsap';
import * as THREE from 'three';
import { dampVector3 } from '@/src/animation/physics';
import { createManagedTimeline } from '@/src/animation/timelines';
import type { CameraShotConfig } from '@/src/types/animation';
import type { SceneCameraPreset, SceneId } from '@/src/types/scene';

// Pre-allocated scratch vectors to ensure zero per-frame allocations in render loops.
const _targetPosition = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();
const _scenePosOffset = new THREE.Vector3();
const _sceneLookOffset = new THREE.Vector3();
let _sceneFovOffset = 0;

/**
 * Applies a transient scene-specific cinematic camera offset (tracking shots,
 * dolly pushes, controlled orbits) blended cleanly inside applyDampedCameraPreset.
 */
export function setSceneCameraOffset(
  posX: number,
  posY: number,
  posZ: number,
  lookX = 0,
  lookY = 0,
  lookZ = 0,
  fovOffset = 0,
): void {
  _scenePosOffset.set(posX, posY, posZ);
  _sceneLookOffset.set(lookX, lookY, lookZ);
  _sceneFovOffset = fovOffset;
}

/**
 * Resets any active scene camera offset when a scene unmounts or transitions.
 */
export function resetSceneCameraOffset(): void {
  _scenePosOffset.set(0, 0, 0);
  _sceneLookOffset.set(0, 0, 0);
  _sceneFovOffset = 0;
}

/**
 * Smoothly damps a Three.js PerspectiveCamera toward a scene camera preset
 * with optional proportional drag parallax, subtle handheld cinema breathing,
 * silky transition lens push, and scripted scene offsets.
 */
export function applyDampedCameraPreset(
  camera: THREE.PerspectiveCamera,
  preset: SceneCameraPreset,
  dragProgress: number,
  deltaSec: number,
  reducedMotion: boolean,
  elapsedSec = 0,
  transitionProgress = 0,
): void {
  const dragOffsetX = reducedMotion ? 0 : dragProgress * 0.85;
  const dragOffsetZ = reducedMotion ? 0 : Math.abs(dragProgress) * 0.35;
  const motionFactor = reducedMotion ? 0 : 1;

  // Subtle organic cinema breathing micro-drift so still shots feel alive.
  const breathX = motionFactor * Math.sin(elapsedSec * 0.42) * 0.032;
  const breathY = motionFactor * Math.cos(elapsedSec * 0.34) * 0.022;

  // Silky optical lens breath peaking at midpoint during scene dissolves.
  const transitionWave =
    transitionProgress > 0 && transitionProgress < 1
      ? Math.sin(transitionProgress * Math.PI) * motionFactor
      : 0;

  _targetPosition.set(
    preset.position.x + dragOffsetX + _scenePosOffset.x * motionFactor + breathX,
    preset.position.y + _scenePosOffset.y * motionFactor + breathY,
    preset.position.z - dragOffsetZ + _scenePosOffset.z * motionFactor - transitionWave * 0.24,
  );
  _targetLookAt.set(
    preset.target.x + dragOffsetX * 0.35 + _sceneLookOffset.x * motionFactor + breathX * 0.35,
    preset.target.y + _sceneLookOffset.y * motionFactor + breathY * 0.25,
    preset.target.z + _sceneLookOffset.z * motionFactor,
  );

  const dampingLambda = reducedMotion ? 18 : 4.2;
  dampVector3(camera.position, _targetPosition, dampingLambda, deltaSec);
  dampVector3(_currentLookAt, _targetLookAt, dampingLambda, deltaSec);
  camera.lookAt(_currentLookAt);

  const targetFov = preset.fov + _sceneFovOffset * motionFactor + transitionWave * 1.5;
  if (Math.abs(camera.fov - targetFov) > 0.04) {
    camera.fov = THREE.MathUtils.damp(
      camera.fov,
      targetFov,
      dampingLambda,
      Math.min(deltaSec, 0.1),
    );
    camera.updateProjectionMatrix();
  }
}

/**
 * Creates a managed GSAP timeline for scripted cinematic camera shots in future phases.
 */
export function createCameraShotTimeline(
  sceneId: SceneId,
  shotId: string,
  camera: THREE.PerspectiveCamera,
  shot: CameraShotConfig,
  reducedMotion = false,
): gsap.core.Timeline {
  const duration = reducedMotion ? Math.min(shot.durationSec * 0.3, 0.4) : shot.durationSec;
  const lookAtState = {
    x: shot.fromTarget.x,
    y: shot.fromTarget.y,
    z: shot.fromTarget.z,
  };

  camera.position.set(shot.fromPosition.x, shot.fromPosition.y, shot.fromPosition.z);
  camera.lookAt(lookAtState.x, lookAtState.y, lookAtState.z);

  const timeline = createManagedTimeline({
    id: `camera:${sceneId}:${shotId}`,
    sceneId,
    durationSec: duration,
    ease: shot.ease ?? 'power2.inOut',
  });

  timeline.to(
    camera.position,
    {
      x: shot.toPosition.x,
      y: shot.toPosition.y,
      z: shot.toPosition.z,
      duration,
      ease: shot.ease ?? 'power2.inOut',
    },
    0,
  );

  timeline.to(
    lookAtState,
    {
      x: shot.toTarget.x,
      y: shot.toTarget.y,
      z: shot.toTarget.z,
      duration,
      ease: shot.ease ?? 'power2.inOut',
      onUpdate: () => {
        camera.lookAt(lookAtState.x, lookAtState.y, lookAtState.z);
      },
    },
    0,
  );

  if (shot.fov !== undefined) {
    timeline.to(
      camera,
      {
        fov: shot.fov,
        duration,
        ease: shot.ease ?? 'power2.inOut',
        onUpdate: () => camera.updateProjectionMatrix(),
      },
      0,
    );
  }

  return timeline;
}

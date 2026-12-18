import * as THREE from 'three';
import type { SpringConfig, SpringState } from '@/src/types/animation';

export const DEFAULT_SPRING_CONFIG: SpringConfig = {
  stiffness: 180,
  damping: 22,
  mass: 1,
  precision: 0.0005,
};

/**
 * Frame-rate independent exponential damping for smooth physical settling.
 */
export function dampValue(
  current: number,
  target: number,
  lambda: number,
  deltaSec: number,
): number {
  const safeDelta = Math.min(Math.max(deltaSec, 0), 0.1);
  return THREE.MathUtils.damp(current, target, lambda, safeDelta);
}

/**
 * Mutates `current` in place toward `target` with frame-rate independent damping.
 */
export function dampVector3(
  current: THREE.Vector3,
  target: THREE.Vector3,
  lambda: number,
  deltaSec: number,
): THREE.Vector3 {
  const safeDelta = Math.min(Math.max(deltaSec, 0), 0.1);
  current.x = THREE.MathUtils.damp(current.x, target.x, lambda, safeDelta);
  current.y = THREE.MathUtils.damp(current.y, target.y, lambda, safeDelta);
  current.z = THREE.MathUtils.damp(current.z, target.z, lambda, safeDelta);
  return current;
}

/**
 * Semi-implicit Euler step for a second-order spring oscillator.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  deltaSec: number,
  config: SpringConfig = DEFAULT_SPRING_CONFIG,
): { nextState: SpringState; settled: boolean } {
  const dt = Math.min(Math.max(deltaSec, 0), 0.05);
  const displacement = state.value - target;
  const springForce = -config.stiffness * displacement;
  const dampingForce = -config.damping * state.velocity;
  const acceleration = (springForce + dampingForce) / config.mass;

  const nextVelocity = state.velocity + acceleration * dt;
  const nextValue = state.value + nextVelocity * dt;

  const settled =
    Math.abs(nextValue - target) <= config.precision &&
    Math.abs(nextVelocity) <= config.precision;

  return {
    nextState: settled
      ? { value: target, velocity: 0 }
      : { value: nextValue, velocity: nextVelocity },
    settled,
  };
}

/**
 * Projects gesture momentum distance from current displacement and velocity.
 */
export function computeGestureMomentum(
  deltaPx: number,
  velocityPxPerMs: number,
  decelerationMs = 140,
): number {
  return deltaPx + velocityPxPerMs * decelerationMs;
}

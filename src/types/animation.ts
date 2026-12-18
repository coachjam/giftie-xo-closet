import type { SceneId, Vector3Tuple } from './scene';

export type TimelineId = string;

export interface TimelineConfig {
  id: TimelineId;
  sceneId: SceneId;
  durationSec?: number;
  ease?: string;
  paused?: boolean;
  repeat?: number;
  yoyo?: boolean;
}

export type TransitionDirection = 'forward' | 'backward';

export interface TransitionConfig {
  fromSceneId: SceneId;
  toSceneId: SceneId;
  direction: TransitionDirection;
  durationSec: number;
  ease: string;
  reducedMotion: boolean;
}

export type ParticleBehavior =
  | 'ambient-drift'
  | 'converge-circle'
  | 'form-text'
  | 'scatter'
  | 'swirl'
  | 'dissolve'
  | 'butterfly-trail';

export interface ParticleSystemConfig {
  count: number;
  baseSize: number;
  spreadRadius: number;
  colorHex: string;
  secondaryColorHex: string;
  opacity: number;
  speed: number;
  behavior: ParticleBehavior;
}

export type CameraMotionType =
  | 'establishing'
  | 'dolly'
  | 'tracking'
  | 'orbit'
  | 'zoom'
  | 'flyby'
  | 'settle';

export interface CameraShotConfig {
  motionType: CameraMotionType;
  fromPosition: Vector3Tuple;
  toPosition: Vector3Tuple;
  fromTarget: Vector3Tuple;
  toTarget: Vector3Tuple;
  fov?: number;
  durationSec: number;
  ease?: string;
}

export type TypographyEffectType =
  | 'character-reveal'
  | 'word-reveal'
  | 'particle-formation'
  | 'dissolve'
  | 'light-sweep'
  | 'fade-rise';

export interface TypographyAnimationConfig {
  effect: TypographyEffectType;
  staggerSec: number;
  durationSec: number;
  delaySec?: number;
  ease?: string;
  reducedMotion?: boolean;
}

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
  precision: number;
}

export interface SpringState {
  value: number;
  velocity: number;
}

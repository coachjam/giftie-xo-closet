import gsap from 'gsap';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import type { TransitionConfig } from '@/src/types/animation';

const ACTIVE_TRANSITION_TIMELINE_ID = 'experience:scene-transition';
const SNAP_BACK_TIMELINE_ID = 'experience:drag-snap-back';

export interface TransitionCallbacks {
  onProgress: (progress: number) => void;
  onMidpoint?: () => void;
  onComplete: () => void;
}

/**
 * Coordinates a GSAP-driven scene transition timeline and guarantees
 * midpoint + completion callbacks even when reduced motion is enabled.
 */
export function runSceneTransition(
  config: TransitionConfig,
  callbacks: TransitionCallbacks,
): gsap.core.Timeline {
  killTimeline(SNAP_BACK_TIMELINE_ID);
  killTimeline(ACTIVE_TRANSITION_TIMELINE_ID);

  const effectiveDuration = config.reducedMotion
    ? Math.min(config.durationSec * 0.35, 0.35)
    : config.durationSec;

  const state = { progress: 0 };
  let midpointTriggered = false;

  const timeline = createManagedTimeline({
    id: ACTIVE_TRANSITION_TIMELINE_ID,
    sceneId: config.toSceneId,
    durationSec: effectiveDuration,
    ease: config.ease,
  });

  timeline.to(state, {
    progress: 1,
    duration: effectiveDuration,
    ease: config.ease,
    onUpdate: () => {
      callbacks.onProgress(state.progress);
      if (!midpointTriggered && state.progress >= 0.48) {
        midpointTriggered = true;
        callbacks.onMidpoint?.();
      }
    },
    onComplete: () => {
      if (!midpointTriggered) {
        midpointTriggered = true;
        callbacks.onMidpoint?.();
      }
      callbacks.onProgress(1);
      callbacks.onComplete();
    },
  });

  return timeline;
}

/**
 * Smoothly returns an incomplete drag gesture back to resting position (0).
 */
export function runDragSnapBack(
  fromProgress: number,
  durationSec: number,
  reducedMotion: boolean,
  onUpdate: (progress: number) => void,
  onComplete?: () => void,
): gsap.core.Tween {
  killTimeline(SNAP_BACK_TIMELINE_ID);

  const state = { progress: fromProgress };
  const effectiveDuration = reducedMotion ? 0.12 : durationSec;

  return gsap.to(state, {
    progress: 0,
    duration: effectiveDuration,
    ease: 'power3.out',
    onUpdate: () => onUpdate(state.progress),
    onComplete: () => {
      onUpdate(0);
      onComplete?.();
    },
  });
}

/**
 * Maps raw normalized drag progress (-1..1) into subtle physical visual offsets.
 */
export function computeDragResponse(dragProgress: number): {
  translateXPercent: number;
  opacity: number;
  scale: number;
} {
  const clamped = Math.max(-1, Math.min(1, dragProgress));
  const abs = Math.abs(clamped);

  return {
    translateXPercent: clamped * -8,
    opacity: 1 - abs * 0.22,
    scale: 1 - abs * 0.025,
  };
}

import type gsap from 'gsap';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import type { TransitionConfig } from '@/src/types/animation';
import type { SceneId } from '@/src/types/scene';

export const ACTIVE_TRANSITION_TIMELINE_ID = 'experience:scene-transition';
export const SNAP_BACK_TIMELINE_ID = 'experience:drag-snap-back';

export interface TransitionCallbacks {
  onProgress: (progress: number) => void;
  onMidpoint?: () => Promise<void> | void;
  onComplete: () => void;
  onError?: (error: unknown) => void;
}

export function killActiveTransitionTimelines(): void {
  killTimeline(SNAP_BACK_TIMELINE_ID);
  killTimeline(ACTIVE_TRANSITION_TIMELINE_ID);
}

/**
 * Coordinates a GSAP-driven scene transition timeline and guarantees that
 * asynchronous midpoint scene activation settles before `onComplete` fires.
 * Midpoint failures abort the active timeline and propagate via `onError`.
 */
export function runSceneTransition(
  config: TransitionConfig,
  callbacks: TransitionCallbacks,
): gsap.core.Timeline {
  killActiveTransitionTimelines();

  const effectiveDuration = config.reducedMotion
    ? Math.min(config.durationSec * 0.35, 0.35)
    : config.durationSec;

  const state = { progress: 0 };
  let midpointTriggered = false;
  let midpointPromise: Promise<boolean> = Promise.resolve(true);
  let hasFailed = false;
  let hasSettled = false;

  const failTransition = (error: unknown) => {
    if (hasFailed || hasSettled) return;
    hasFailed = true;
    hasSettled = true;
    killTimeline(ACTIVE_TRANSITION_TIMELINE_ID);
    callbacks.onError?.(error);
  };

  const triggerMidpoint = () => {
    if (midpointTriggered) return;
    midpointTriggered = true;

    try {
      const result = callbacks.onMidpoint?.();
      if (result instanceof Promise) {
        midpointPromise = result.then(
          () => true,
          (error) => {
            failTransition(error);
            return false;
          },
        );
      }
    } catch (error) {
      midpointPromise = Promise.resolve(false);
      failTransition(error);
    }
  };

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
      if (hasFailed) return;
      callbacks.onProgress(state.progress);
      if (!midpointTriggered && state.progress >= 0.48) {
        triggerMidpoint();
      }
    },
    onComplete: () => {
      if (hasFailed) return;
      if (!midpointTriggered) {
        triggerMidpoint();
      }

      void midpointPromise.then((succeeded) => {
        if (!succeeded || hasFailed || hasSettled) return;
        hasSettled = true;
        callbacks.onProgress(1);
        callbacks.onComplete();
      });
    },
  });

  return timeline;
}

/**
 * Smoothly returns an incomplete drag gesture back to resting position (0),
 * registered under the managed timeline registry so transitions cancel it cleanly.
 */
export function runDragSnapBack(
  sceneId: SceneId,
  fromProgress: number,
  durationSec: number,
  reducedMotion: boolean,
  onUpdate: (progress: number) => void,
  onComplete?: () => void,
): gsap.core.Timeline {
  killTimeline(SNAP_BACK_TIMELINE_ID);

  const state = { progress: fromProgress };
  const effectiveDuration = reducedMotion ? 0.12 : durationSec;

  const timeline = createManagedTimeline({
    id: SNAP_BACK_TIMELINE_ID,
    sceneId,
    durationSec: effectiveDuration,
    ease: 'power3.out',
  });

  timeline.to(state, {
    progress: 0,
    duration: effectiveDuration,
    ease: 'power3.out',
    onUpdate: () => onUpdate(state.progress),
    onComplete: () => {
      onUpdate(0);
      onComplete?.();
    },
  });

  return timeline;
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

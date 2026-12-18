import gsap from 'gsap';
import { createManagedTimeline } from '@/src/animation/timelines';
import type { TypographyAnimationConfig } from '@/src/types/animation';
import type { SceneId } from '@/src/types/scene';

export type TextSplitMode = 'word' | 'character';

/**
 * Splits a headline or quotation into discrete units for choreographed reveals
 * while preserving natural spacing for screen-reader and visual legibility.
 */
export function splitTextIntoUnits(text: string, mode: TextSplitMode): string[] {
  if (mode === 'character') {
    return Array.from(text);
  }
  return text.split(/\s+/).filter(Boolean);
}

/**
 * Creates a GSAP timeline for editorial typography reveals with automatic
 * reduced-motion simplification.
 */
export function createTypographyRevealTimeline(
  sceneId: SceneId,
  id: string,
  targets: Element[] | NodeListOf<Element>,
  config: TypographyAnimationConfig,
): gsap.core.Timeline {
  const reduced = Boolean(config.reducedMotion);
  const duration = reduced ? Math.min(config.durationSec * 0.35, 0.25) : config.durationSec;

  const timeline = createManagedTimeline({
    id: `typography:${sceneId}:${id}`,
    sceneId,
    durationSec: duration,
    ease: config.ease ?? 'power3.out',
  });

  if (reduced) {
    timeline.fromTo(
      targets,
      { opacity: 0 },
      { opacity: 1, duration, delay: config.delaySec ?? 0 },
    );
    return timeline;
  }

  timeline.fromTo(
    targets,
    { opacity: 0, y: 14 },
    {
      opacity: 1,
      y: 0,
      duration,
      stagger: config.staggerSec,
      delay: config.delaySec ?? 0,
      ease: config.ease ?? 'power3.out',
    },
  );

  return timeline;
}

/**
 * Creates a GSAP timeline for dissolving scene typography during transitions.
 */
export function createTypographyDissolveTimeline(
  sceneId: SceneId,
  id: string,
  targets: Element[] | NodeListOf<Element>,
  reducedMotion = false,
): gsap.core.Timeline {
  const duration = reducedMotion ? 0.2 : 0.65;

  const timeline = createManagedTimeline({
    id: `typography:${sceneId}:${id}:dissolve`,
    sceneId,
    durationSec: duration,
    ease: 'power2.in',
  });

  timeline.to(targets, {
    opacity: 0,
    y: reducedMotion ? 0 : -10,
    duration,
    stagger: reducedMotion ? 0 : 0.025,
    ease: 'power2.in',
  });

  return timeline;
}

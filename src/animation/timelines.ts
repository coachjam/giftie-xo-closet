import gsap from 'gsap';
import type { TimelineConfig, TimelineId } from '@/src/types/animation';
import type { SceneId } from '@/src/types/scene';

interface ManagedTimelineEntry {
  id: TimelineId;
  sceneId: SceneId;
  timeline: gsap.core.Timeline;
}

const timelineRegistry = new Map<TimelineId, ManagedTimelineEntry>();

export function createManagedTimeline(config: TimelineConfig): gsap.core.Timeline {
  killTimeline(config.id);

  const timeline = gsap.timeline({
    paused: config.paused ?? false,
    repeat: config.repeat ?? 0,
    yoyo: config.yoyo ?? false,
    defaults: {
      duration: config.durationSec ?? 0.8,
      ease: config.ease ?? 'power2.out',
    },
  });

  timelineRegistry.set(config.id, {
    id: config.id,
    sceneId: config.sceneId,
    timeline,
  });

  return timeline;
}

export function getManagedTimeline(id: TimelineId): gsap.core.Timeline | undefined {
  return timelineRegistry.get(id)?.timeline;
}

export function killTimeline(id: TimelineId): void {
  const entry = timelineRegistry.get(id);
  if (!entry) return;
  entry.timeline.kill();
  timelineRegistry.delete(id);
}

export function killSceneTimelines(sceneId: SceneId): void {
  for (const [id, entry] of timelineRegistry.entries()) {
    if (entry.sceneId === sceneId) {
      entry.timeline.kill();
      timelineRegistry.delete(id);
    }
  }
}

export function pauseAllTimelines(): void {
  for (const entry of timelineRegistry.values()) {
    entry.timeline.pause();
  }
}

export function resumeAllTimelines(): void {
  for (const entry of timelineRegistry.values()) {
    entry.timeline.resume();
  }
}

export function clearAllTimelines(): void {
  for (const entry of timelineRegistry.values()) {
    entry.timeline.kill();
  }
  timelineRegistry.clear();
}

export function getActiveTimelineCount(): number {
  return timelineRegistry.size;
}

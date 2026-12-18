import { killSceneTimelines } from '@/src/animation/timelines';
import { SCENE_ORDER } from '@/src/config/scenes';
import type {
  SceneDefinition,
  SceneId,
  SceneLifecycleHooks,
  SceneLifecycleState,
  SceneRegistration,
} from '@/src/types/scene';

export class SceneManager {
  private readonly registry = new Map<SceneId, SceneRegistration>();
  private activeSceneId: SceneId | null = null;
  private isActivating = false;

  registerScene(definition: SceneDefinition, hooks: SceneLifecycleHooks = {}): void {
    const existing = this.registry.get(definition.id);
    if (existing) {
      existing.hooks = { ...existing.hooks, ...hooks };
      return;
    }

    this.registry.set(definition.id, {
      definition,
      lifecycleState: 'REGISTERED',
      hooks,
    });
  }

  unregisterScene(sceneId: SceneId): void {
    const entry = this.registry.get(sceneId);
    if (!entry) return;

    killSceneTimelines(sceneId);
    entry.hooks.onDispose?.();
    entry.lifecycleState = 'DISPOSED';
    this.registry.delete(sceneId);

    if (this.activeSceneId === sceneId) {
      this.activeSceneId = null;
    }
  }

  hasScene(sceneId: SceneId): boolean {
    return this.registry.has(sceneId);
  }

  getRegistration(sceneId: SceneId): SceneRegistration | undefined {
    return this.registry.get(sceneId);
  }

  getActiveSceneId(): SceneId | null {
    return this.activeSceneId;
  }

  getRegisteredSceneIds(): SceneId[] {
    return SCENE_ORDER.filter((id) => this.registry.has(id));
  }

  getLifecycleState(sceneId: SceneId): SceneLifecycleState {
    return this.registry.get(sceneId)?.lifecycleState ?? 'UNREGISTERED';
  }

  isTransitionReady(targetSceneId: SceneId): boolean {
    if (this.isActivating) return false;
    const target = this.registry.get(targetSceneId);
    if (!target) return false;
    return target.lifecycleState !== 'EXITING' && target.lifecycleState !== 'DISPOSED';
  }

  async prepareScene(sceneId: SceneId): Promise<void> {
    const entry = this.registry.get(sceneId);
    if (!entry) {
      throw new Error(`Cannot prepare unregistered scene: ${sceneId}`);
    }

    if (entry.lifecycleState === 'ACTIVE' || entry.lifecycleState === 'PREPARING') {
      return;
    }

    entry.lifecycleState = 'PREPARING';
    await entry.hooks.onPrepare?.();
  }

  async activateScene(sceneId: SceneId): Promise<void> {
    if (this.isActivating) {
      return;
    }

    const nextEntry = this.registry.get(sceneId);
    if (!nextEntry) {
      throw new Error(`Cannot activate unregistered scene: ${sceneId}`);
    }

    if (this.activeSceneId === sceneId && nextEntry.lifecycleState === 'ACTIVE') {
      return;
    }

    this.isActivating = true;

    try {
      if (this.activeSceneId && this.activeSceneId !== sceneId) {
        await this.deactivateScene(this.activeSceneId);
      }

      if (nextEntry.lifecycleState === 'REGISTERED') {
        nextEntry.lifecycleState = 'PREPARING';
        await nextEntry.hooks.onPrepare?.();
      }

      this.activeSceneId = sceneId;
      nextEntry.lifecycleState = 'ACTIVE';
      await nextEntry.hooks.onEnter?.();
    } finally {
      this.isActivating = false;
    }
  }

  async deactivateScene(sceneId: SceneId): Promise<void> {
    const entry = this.registry.get(sceneId);
    if (!entry || entry.lifecycleState !== 'ACTIVE') {
      return;
    }

    entry.lifecycleState = 'EXITING';
    await entry.hooks.onExit?.();
    killSceneTimelines(sceneId);
    entry.lifecycleState = 'REGISTERED';

    if (this.activeSceneId === sceneId) {
      this.activeSceneId = null;
    }
  }

  disposeAll(): void {
    for (const sceneId of Array.from(this.registry.keys())) {
      this.unregisterScene(sceneId);
    }
    this.activeSceneId = null;
    this.isActivating = false;
  }
}

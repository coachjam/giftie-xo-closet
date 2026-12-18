import { clearAllTimelines, pauseAllTimelines, resumeAllTimelines } from '@/src/animation/timelines';
import {
  killActiveTransitionTimelines,
  runDragSnapBack,
  runSceneTransition,
} from '@/src/animation/transitions';
import { SWIPE_DEFAULTS } from '@/src/config/experience';
import {
  getNextSceneId,
  getPreviousSceneId,
  getSceneById,
  INITIAL_SCENE_ID,
  SCENE_DEFINITIONS,
} from '@/src/config/scenes';
import { AssetManager } from '@/src/engine/AssetManager';
import { audioEngine } from '@/src/engine/AudioEngine';
import { InteractionManager } from '@/src/engine/InteractionManager';
import { PerformanceManager } from '@/src/engine/PerformanceManager';
import { SceneManager } from '@/src/engine/SceneManager';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { InteractionEvent } from '@/src/types/experience';
import type { SceneId, SceneLifecycleHooks } from '@/src/types/scene';

export class ExperienceController {
  public readonly sceneManager = new SceneManager();
  public readonly interactionManager = new InteractionManager();
  public readonly assetManager = new AssetManager();
  public readonly performanceManager = new PerformanceManager();

  private isInitialized = false;
  private initToken = 0;
  private transitionToken = 0;
  private abortPendingTransition: (() => void) | null = null;
  private cancelIdlePreload: (() => void) | null = null;
  private unsubscribeInteraction: (() => void) | null = null;
  private unsubscribePerformance: (() => void) | null = null;

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    const currentToken = ++this.initToken;
    const store = useExperienceStore.getState();
    store.setError(null);
    store.setTransitionLocked(false);
    store.setTransitionProgress(0);
    store.setDragState({ isDragging: false, dragProgress: 0, dragDirection: 'none' });
    store.setIdlePromptVisible(false);
    this.interactionManager.setLocked(false);

    store.setStatus('INITIALIZING');
    store.setLoadingState(0.15, 'Assessing device capabilities');

    try {
      const capabilities = this.performanceManager.assessDevice();
      if (currentToken !== this.initToken) return;
      store.setDeviceCapabilities(capabilities);

      this.unsubscribePerformance?.();
      this.unsubscribePerformance = this.performanceManager.subscribe((profile, metrics) => {
        const currentStore = useExperienceStore.getState();
        currentStore.setPerformanceProfile(profile);
        currentStore.setFps(metrics.fps);
      });

      this.unsubscribeInteraction?.();
      this.unsubscribeInteraction = this.interactionManager.subscribe((event) => {
        this.handleInteractionEvent(event);
      });

      store.setStatus('LOADING');
      store.setLoadingState(0.4, 'Registering story chapters');

      for (const definition of SCENE_DEFINITIONS) {
        this.registerScene(definition.id);
      }

      store.setLoadingState(0.6, 'Preparing boot resources');
      await this.assetManager.preloadBootAssets((progress) => {
        if (currentToken !== this.initToken) return;
        store.setLoadingState(0.6 + progress.ratio * 0.15);
      });
      if (currentToken !== this.initToken) return;

      // Load only the initial scene's assets; never block boot on later scenes.
      await this.prepareSceneWithAssets(INITIAL_SCENE_ID, (ratio) => {
        if (currentToken !== this.initToken) return;
        store.setLoadingState(0.75 + ratio * 0.2, 'Preparing opening atmosphere');
      });
      if (currentToken !== this.initToken) return;

      await this.sceneManager.activateScene(INITIAL_SCENE_ID);
      if (currentToken !== this.initToken) return;

      store.setCurrentScene(INITIAL_SCENE_ID, null);
      audioEngine.syncSceneAudio(INITIAL_SCENE_ID);
      store.setLoadingState(1, 'Ready');
      store.setStatus('READY');

      this.isInitialized = true;
      this.performanceManager.startMonitoring();

      // Transition immediately from READY into WAITING_FOR_INTERACTION for the opening shell.
      this.enterInteractiveState(INITIAL_SCENE_ID);
    } catch (error) {
      if (currentToken !== this.initToken) return;
      const message =
        error instanceof Error ? error.message : 'Unable to initialize the experience.';
      this.reportError('INIT_FAILED', message, true);
    }
  }

  registerScene(sceneId: SceneId, hooks?: SceneLifecycleHooks): void {
    const definition = getSceneById(sceneId);
    this.sceneManager.registerScene(definition, hooks);
    useExperienceStore.getState().registerSceneId(sceneId);
  }

  unregisterScene(sceneId: SceneId): void {
    this.sceneManager.unregisterScene(sceneId);
    useExperienceStore.getState().unregisterSceneId(sceneId);
  }

  startExperience(): void {
    const store = useExperienceStore.getState();
    if (!store.hasStarted) {
      store.setHasStarted(true);
    }
    if (store.status === 'READY' || store.status === 'PAUSED') {
      this.enterInteractiveState(store.currentSceneId);
    }
  }

  requestNextScene(): Promise<boolean> {
    const { currentSceneId } = useExperienceStore.getState();
    const nextId = getNextSceneId(currentSceneId);
    if (!nextId) {
      this.complete();
      return Promise.resolve(false);
    }
    return this.transitionToScene(nextId);
  }

  requestPreviousScene(): Promise<boolean> {
    const { currentSceneId } = useExperienceStore.getState();
    const prevId = getPreviousSceneId(currentSceneId);
    if (!prevId) {
      return Promise.resolve(false);
    }
    return this.transitionToScene(prevId);
  }

  private async prepareSceneWithAssets(
    sceneId: SceneId,
    onProgress?: (ratio: number) => void,
  ): Promise<void> {
    await this.assetManager.preloadSceneAssets(
      sceneId,
      (progress) => {
        onProgress?.(progress.ratio);
      },
      { nonBlockingOptional: true },
    );
    await this.sceneManager.prepareScene(sceneId);
  }

  async transitionToScene(targetSceneId: SceneId): Promise<boolean> {
    const store = useExperienceStore.getState();

    if (store.isTransitionLocked || store.status === 'TRANSITIONING') {
      return false;
    }

    if (store.currentSceneId === targetSceneId) {
      return false;
    }

    if (!this.sceneManager.isTransitionReady(targetSceneId)) {
      return false;
    }

    const currentTransitionToken = ++this.transitionToken;
    const fromSceneId = store.currentSceneId;
    const fromDef = getSceneById(fromSceneId);
    const toDef = getSceneById(targetSceneId);
    const direction = toDef.index >= fromDef.index ? 'forward' : 'backward';

    killActiveTransitionTimelines();
    this.clearScheduledPreload();

    store.setHasStarted(true);
    store.setTransitionLocked(true);
    store.setIdlePromptVisible(false);
    store.setStatus('TRANSITIONING');
    store.setTransitionProgress(0);
    store.setDragState({ isDragging: false, dragProgress: 0, dragDirection: 'none' });
    this.interactionManager.setLocked(true);
    audioEngine.playSfx('transition-whoosh');

    try {
      await this.prepareSceneWithAssets(targetSceneId, (ratio) => {
        if (currentTransitionToken !== this.transitionToken) return;
        useExperienceStore.getState().setLoadingState(ratio, `Preparing ${toDef.title}`);
      });

      if (currentTransitionToken !== this.transitionToken) {
        return false;
      }

      const completed = await new Promise<boolean>((resolve, reject) => {
        let settled = false;
        const finish = (value: boolean) => {
          if (settled) return;
          settled = true;
          if (this.abortPendingTransition === cancel) {
            this.abortPendingTransition = null;
          }
          resolve(value);
        };
        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          if (this.abortPendingTransition === cancel) {
            this.abortPendingTransition = null;
          }
          reject(error);
        };
        const cancel = () => {
          killActiveTransitionTimelines();
          finish(false);
        };

        this.abortPendingTransition = cancel;

        runSceneTransition(
          {
            fromSceneId,
            toSceneId: targetSceneId,
            direction,
            durationSec: toDef.transitionDurationSec,
            ease: 'power2.inOut',
            reducedMotion: useExperienceStore.getState().isReducedMotion,
          },
          {
            onProgress: (progress) => {
              if (currentTransitionToken !== this.transitionToken) return;
              useExperienceStore.getState().setTransitionProgress(progress);
            },
            onMidpoint: async () => {
              if (currentTransitionToken !== this.transitionToken) return;

              // Await full destination activation (which guarantees previous scene deactivation).
              await this.sceneManager.activateScene(targetSceneId);

              if (currentTransitionToken !== this.transitionToken) return;

              // Update store and audio strictly after scene activation succeeds.
              useExperienceStore.getState().setCurrentScene(targetSceneId, fromSceneId);
              audioEngine.syncSceneAudio(targetSceneId);
              this.assetManager.disposeSceneAssets(fromSceneId, targetSceneId);
            },
            onComplete: () => {
              finish(currentTransitionToken === this.transitionToken);
            },
            onError: (error) => {
              fail(error);
            },
          },
        );
      });

      if (!completed || currentTransitionToken !== this.transitionToken) {
        return false;
      }

      const latestStore = useExperienceStore.getState();
      latestStore.setTransitionProgress(0);
      latestStore.setLoadingState(1, 'Ready');
      latestStore.setTransitionLocked(false);
      this.interactionManager.setLocked(false);

      if (toDef.nextSceneId === null) {
        this.complete();
      } else {
        this.enterInteractiveState(targetSceneId);
      }

      return true;
    } catch (error) {
      killActiveTransitionTimelines();

      if (currentTransitionToken !== this.transitionToken) {
        return false;
      }

      // Restore consistent active scene state if destination activation failed after deactivation.
      const activeAfterFailure = this.sceneManager.getActiveSceneId();
      if (activeAfterFailure === null && this.sceneManager.hasScene(fromSceneId)) {
        try {
          await this.sceneManager.activateScene(fromSceneId);
        } catch {
          // Keep error recovery deterministic even if fallback scene fails to re-enter.
        }
      }

      const consistentSceneId = this.sceneManager.getActiveSceneId() ?? fromSceneId;
      const latestStore = useExperienceStore.getState();
      latestStore.setCurrentScene(consistentSceneId, latestStore.previousSceneId);
      audioEngine.syncSceneAudio(consistentSceneId);
      latestStore.setTransitionProgress(0);
      latestStore.setTransitionLocked(false);
      this.interactionManager.setLocked(false);

      const message =
        error instanceof Error ? error.message : 'Scene transition encountered an error.';
      this.reportError('TRANSITION_FAILED', message, true, targetSceneId);
      return false;
    }
  }

  private enterInteractiveState(sceneId: SceneId): void {
    const store = useExperienceStore.getState();
    const definition = getSceneById(sceneId);

    store.setStatus(definition.requiresInteraction ? 'WAITING_FOR_INTERACTION' : 'PLAYING');
    store.setIdlePromptVisible(false);
    this.interactionManager.setLocked(false);

    if (definition.requiresInteraction) {
      this.interactionManager.startIdleTimer(definition.idleDelayMs);
    }

    // Progressively warm up the next scene's optional assets during browser idle time
    // without ever blocking boot or the active scene's entrance animation.
    if (definition.nextSceneId) {
      this.scheduleNextScenePreload(definition.nextSceneId);
    }
  }

  private clearScheduledPreload(): void {
    this.cancelIdlePreload?.();
    this.cancelIdlePreload = null;
  }

  private scheduleNextScenePreload(nextSceneId: SceneId): void {
    this.clearScheduledPreload();
    if (typeof window === 'undefined') return;

    const scheduledToken = this.transitionToken;
    const runPreload = () => {
      if (scheduledToken !== this.transitionToken || !this.isInitialized) return;
      void this.assetManager.preloadSceneAssets(nextSceneId).catch(() => {
        // Optional look-ahead preload failures are non-fatal; transition will handle required assets.
      });
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const delayTimer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        const idleId = win.requestIdleCallback(runPreload, { timeout: 1600 });
        this.cancelIdlePreload = () => win.cancelIdleCallback?.(idleId);
      } else {
        runPreload();
      }
    }, 400);

    this.cancelIdlePreload = () => {
      window.clearTimeout(delayTimer);
    };
  }

  private handleInteractionEvent(event: InteractionEvent): void {
    const store = useExperienceStore.getState();
    if (store.isTransitionLocked || store.status === 'ERROR') {
      return;
    }

    switch (event.type) {
      case 'drag-start':
        killActiveTransitionTimelines();
        store.setIdlePromptVisible(false);
        store.setDragState({
          isDragging: true,
          dragProgress: 0,
          dragDirection: 'none',
        });
        break;

      case 'drag-move':
        store.setDragState({
          isDragging: true,
          dragProgress: event.gesture.progress,
          dragDirection: event.direction,
        });
        break;

      case 'swipe-commit':
      case 'keyboard-nav':
        if (event.direction === 'left') {
          void this.requestNextScene();
        } else if (event.direction === 'right') {
          void this.requestPreviousScene();
        }
        break;

      case 'swipe-cancel': {
        const currentProgress = store.dragProgress;
        if (Math.abs(currentProgress) > 0.001) {
          audioEngine.playSfx('swipe-snap');
          runDragSnapBack(
            store.currentSceneId,
            currentProgress,
            SWIPE_DEFAULTS.snapBackDurationSec,
            store.isReducedMotion,
            (progress) => {
              useExperienceStore.getState().setDragState({
                isDragging: false,
                dragProgress: progress,
                dragDirection: 'none',
              });
            },
            () => {
              const activeDef = getSceneById(useExperienceStore.getState().currentSceneId);
              if (activeDef.requiresInteraction) {
                this.interactionManager.startIdleTimer(activeDef.idleDelayMs);
              }
            },
          );
        } else {
          store.setDragState({
            isDragging: false,
            dragProgress: 0,
            dragDirection: 'none',
          });
        }
        break;
      }

      case 'idle-trigger':
        if (store.status === 'WAITING_FOR_INTERACTION' && !store.isDragging) {
          store.setIdlePromptVisible(true);
        }
        break;

      default:
        break;
    }
  }

  pause(): void {
    const store = useExperienceStore.getState();
    if (store.status === 'PLAYING' || store.status === 'WAITING_FOR_INTERACTION') {
      pauseAllTimelines();
      audioEngine.pauseAllTracks();
      this.performanceManager.stopMonitoring();
      this.interactionManager.clearIdleTimer();
      store.setStatus('PAUSED');
    }
  }

  resume(): void {
    const store = useExperienceStore.getState();
    if (store.status === 'PAUSED') {
      resumeAllTimelines();
      this.performanceManager.startMonitoring();
      audioEngine.syncSceneAudio(store.currentSceneId);
      this.enterInteractiveState(store.currentSceneId);
    }
  }

  complete(): void {
    const store = useExperienceStore.getState();
    this.interactionManager.clearIdleTimer();
    store.setIdlePromptVisible(false);
    store.setStatus('COMPLETED');
  }

  async reset(): Promise<void> {
    this.transitionToken += 1;
    this.abortPendingTransition?.();
    this.abortPendingTransition = null;
    clearAllTimelines();
    this.interactionManager.clearIdleTimer();
    this.interactionManager.setLocked(false);

    const store = useExperienceStore.getState();
    store.resetExperienceState();
    await this.prepareSceneWithAssets(INITIAL_SCENE_ID);
    await this.sceneManager.activateScene(INITIAL_SCENE_ID);
    store.setCurrentScene(INITIAL_SCENE_ID, null);
    audioEngine.syncSceneAudio(INITIAL_SCENE_ID);
    this.enterInteractiveState(INITIAL_SCENE_ID);
  }

  reportError(code: string, message: string, recoverable = true, sceneId?: SceneId): void {
    useExperienceStore.getState().setError({
      code,
      message,
      recoverable,
      sceneId,
      timestamp: Date.now(),
    });
  }

  async recoverFromError(): Promise<void> {
    const store = useExperienceStore.getState();
    store.setError(null);
    store.setTransitionLocked(false);
    this.interactionManager.setLocked(false);
    await this.reset();
  }

  dispose(): void {
    this.initToken += 1;
    this.transitionToken += 1;
    this.abortPendingTransition?.();
    this.abortPendingTransition = null;
    this.clearScheduledPreload();
    clearAllTimelines();
    this.unsubscribeInteraction?.();
    this.unsubscribeInteraction = null;
    this.unsubscribePerformance?.();
    this.unsubscribePerformance = null;
    this.interactionManager.dispose();
    this.performanceManager.dispose();
    this.sceneManager.disposeAll();
    this.assetManager.disposeAll();
    this.isInitialized = false;

    const store = useExperienceStore.getState();
    store.setTransitionLocked(false);
    store.setTransitionProgress(0);
    store.setDragState({ isDragging: false, dragProgress: 0, dragDirection: 'none' });
    store.setIdlePromptVisible(false);
  }
}

export const experienceController = new ExperienceController();

import { computeGestureMomentum } from '@/src/animation/physics';
import { SWIPE_DEFAULTS } from '@/src/config/experience';
import type {
  GestureDirection,
  GestureState,
  InteractionEvent,
  SwipeConfig,
} from '@/src/types/experience';

type InteractionListener = (event: InteractionEvent) => void;

const INITIAL_GESTURE_STATE: GestureState = {
  isDragging: false,
  pointerType: 'none',
  startX: 0,
  startY: 0,
  currentX: 0,
  currentY: 0,
  deltaX: 0,
  deltaY: 0,
  velocityX: 0,
  progress: 0,
  direction: 'none',
  timestamp: 0,
};

export class InteractionManager {
  private readonly config: SwipeConfig;
  private readonly listeners = new Set<InteractionListener>();
  private gesture: GestureState = { ...INITIAL_GESTURE_STATE };
  private isLocked = false;
  private activePointerId: number | null = null;
  private axisLocked: 'horizontal' | 'vertical' | null = null;
  private lastSampleX = 0;
  private lastSampleTime = 0;
  private viewportWidth = 375;
  private idleTimerId: number | null = null;

  constructor(config: Partial<SwipeConfig> = {}) {
    this.config = { ...SWIPE_DEFAULTS, ...config };
  }

  subscribe(listener: InteractionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setLocked(locked: boolean): void {
    this.isLocked = locked;
    if (locked) {
      this.clearIdleTimer();
      if (this.gesture.isDragging) {
        this.resetGesture();
      }
    }
  }

  getLocked(): boolean {
    return this.isLocked;
  }

  getGestureState(): GestureState {
    return { ...this.gesture };
  }

  startIdleTimer(delayMs: number = this.config.idleInvitationDelayMs): void {
    if (typeof window === 'undefined' || this.isLocked || this.gesture.isDragging) {
      return;
    }
    this.clearIdleTimer();
    this.idleTimerId = window.setTimeout(() => {
      if (this.isLocked || this.gesture.isDragging) return;
      this.emit({
        type: 'idle-trigger',
        gesture: this.getGestureState(),
        direction: 'left',
        committed: false,
      });
    }, delayMs);
  }

  clearIdleTimer(): void {
    if (this.idleTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.idleTimerId);
      this.idleTimerId = null;
    }
  }

  attachToElement(element: HTMLElement): () => void {
    const onPointerDown = (event: PointerEvent) => this.handlePointerDown(event);
    const onPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
    const onPointerUp = (event: PointerEvent) => this.handlePointerUp(event);
    const onPointerCancel = (event: PointerEvent) => this.handlePointerCancel(event);
    const onWindowBlur = () => this.cancelActiveDrag();
    const onKeyDown = (event: KeyboardEvent) => this.handleKeyDown(event);

    element.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      element.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown);
      this.clearIdleTimer();
      this.resetGesture();
    };
  }

  private handlePointerDown(event: PointerEvent): void {
    if (this.isLocked || this.activePointerId !== null) return;
    if (event.isPrimary === false) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, [data-no-swipe="true"]')) {
      return;
    }

    this.clearIdleTimer();
    this.activePointerId = event.pointerId;
    this.axisLocked = null;
    this.viewportWidth = typeof window !== 'undefined' ? Math.max(window.innerWidth, 320) : 375;

    const now = performance.now();
    this.lastSampleX = event.clientX;
    this.lastSampleTime = now;

    this.gesture = {
      isDragging: true,
      pointerType: this.normalizePointerType(event.pointerType),
      startX: event.clientX,
      startY: event.clientY,
      currentX: event.clientX,
      currentY: event.clientY,
      deltaX: 0,
      deltaY: 0,
      velocityX: 0,
      progress: 0,
      direction: 'none',
      timestamp: now,
    };

    this.emit({
      type: 'drag-start',
      gesture: this.getGestureState(),
      direction: 'none',
      committed: false,
    });
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.isLocked || this.activePointerId !== event.pointerId || !this.gesture.isDragging) {
      return;
    }

    const deltaX = event.clientX - this.gesture.startX;
    const deltaY = event.clientY - this.gesture.startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (this.axisLocked === null && (absX > 6 || absY > 6)) {
      this.axisLocked =
        absX >= absY * this.config.axisLockRatio ? 'horizontal' : 'vertical';
    }

    if (this.axisLocked === 'vertical') {
      return;
    }

    const now = performance.now();
    const dt = Math.max(now - this.lastSampleTime, 1);
    const instantVelocity = (event.clientX - this.lastSampleX) / dt;
    const smoothedVelocity = this.gesture.velocityX * 0.45 + instantVelocity * 0.55;

    this.lastSampleX = event.clientX;
    this.lastSampleTime = now;

    // Positive progress corresponds to a leftward swipe (advancing the story).
    const rawProgress = (-deltaX * this.config.dragResistance) / (this.viewportWidth * 0.65);
    const progress = Math.max(-1, Math.min(1, rawProgress));
    const direction: GestureDirection = deltaX < -4 ? 'left' : deltaX > 4 ? 'right' : 'none';

    this.gesture = {
      ...this.gesture,
      currentX: event.clientX,
      currentY: event.clientY,
      deltaX,
      deltaY,
      velocityX: smoothedVelocity,
      progress,
      direction,
      timestamp: now,
    };

    this.emit({
      type: 'drag-move',
      gesture: this.getGestureState(),
      direction,
      committed: false,
    });
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId || !this.gesture.isDragging) {
      return;
    }

    const finalGesture = this.getGestureState();
    this.activePointerId = null;
    this.axisLocked = null;
    this.gesture.isDragging = false;

    const projectedDelta = computeGestureMomentum(finalGesture.deltaX, finalGesture.velocityX);
    const absDeltaX = Math.abs(finalGesture.deltaX);
    const passedDistance = Math.abs(projectedDelta) >= this.config.distanceThresholdPx;
    const passedProgress = Math.abs(finalGesture.progress) >= this.config.progressThreshold;
    const passedVelocity =
      absDeltaX >= 22 && Math.abs(finalGesture.velocityX) >= this.config.velocityThresholdPxPerMs;

    const committed =
      !this.isLocked &&
      finalGesture.direction !== 'none' &&
      (passedDistance || passedProgress || passedVelocity);

    this.emit({
      type: 'drag-end',
      gesture: finalGesture,
      direction: finalGesture.direction,
      committed,
    });

    this.emit({
      type: committed ? 'swipe-commit' : 'swipe-cancel',
      gesture: finalGesture,
      direction: finalGesture.direction,
      committed,
    });

    this.resetGesture();
  }

  private handlePointerCancel(event: PointerEvent): void {
    if (this.activePointerId !== event.pointerId) return;
    this.cancelActiveDrag();
  }

  private cancelActiveDrag(): void {
    if (!this.gesture.isDragging && this.activePointerId === null) return;
    const cancelled = this.getGestureState();
    this.resetGesture();
    this.emit({
      type: 'swipe-cancel',
      gesture: cancelled,
      direction: 'none',
      committed: false,
    });
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.isLocked) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
      return;
    }

    if (event.key === 'ArrowRight') {
      this.clearIdleTimer();
      this.emit({
        type: 'keyboard-nav',
        gesture: { ...INITIAL_GESTURE_STATE, pointerType: 'keyboard', direction: 'left' },
        direction: 'left',
        committed: true,
      });
    } else if (event.key === 'ArrowLeft') {
      this.clearIdleTimer();
      this.emit({
        type: 'keyboard-nav',
        gesture: { ...INITIAL_GESTURE_STATE, pointerType: 'keyboard', direction: 'right' },
        direction: 'right',
        committed: true,
      });
    }
  }

  private normalizePointerType(type: string): GestureState['pointerType'] {
    if (type === 'touch' || type === 'mouse' || type === 'pen') {
      return type;
    }
    return 'none';
  }

  private resetGesture(): void {
    this.activePointerId = null;
    this.axisLocked = null;
    this.gesture = { ...INITIAL_GESTURE_STATE };
  }

  private emit(event: InteractionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  dispose(): void {
    this.clearIdleTimer();
    this.listeners.clear();
    this.isLocked = false;
    this.resetGesture();
  }
}

import type { SceneId } from './scene';

export type ExperienceStatus =
  | 'INITIALIZING'
  | 'LOADING'
  | 'READY'
  | 'PLAYING'
  | 'WAITING_FOR_INTERACTION'
  | 'TRANSITIONING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'ERROR';

export type QualityProfile = 'HIGH' | 'BALANCED' | 'LITE';

export interface QualitySettings {
  profile: QualityProfile;
  maxDpr: number;
  antialias: boolean;
  shadows: boolean;
  particleLimit: number;
  enablePostProcessing: boolean;
  reflectionMode: 'full' | 'simplified' | 'none';
  useCanvasParticlesFallback: boolean;
}

export interface DeviceCapabilities {
  isMobile: boolean;
  isTouchDevice: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  devicePixelRatio: number;
  hasWebGL2: boolean;
  hasWebGL: boolean;
  isSoftwareWebGL: boolean;
  maxTextureSize: number;
  recommendedProfile: QualityProfile;
}

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  sampleCount: number;
  isDegraded: boolean;
}

export type AudioTrackId =
  | 'piano-main'
  | 'clock-ticking'
  | 'magical-chimes'
  | 'forest-ambience'
  | 'water-ambience'
  | 'transition-cue';

export type AudioChannelCategory = 'music' | 'ambience' | 'sfx';

export type SoundEffectId =
  | 'magical-chimes'
  | 'transition-whoosh'
  | 'portrait-morph'
  | 'monument-emerge'
  | 'closet-door-open'
  | 'closet-door-close'
  | 'swipe-snap';

export interface AudioTrackState {
  id: AudioTrackId;
  category: AudioChannelCategory;
  loaded: boolean;
  available: boolean;
  playing: boolean;
  volume: number;
  loop: boolean;
}

export interface AudioState {
  isUnlocked: boolean;
  isMuted: boolean;
  masterVolume: number;
  isPlaying: boolean;
  activeTracks: AudioTrackId[];
}

export type AssetType = 'image' | 'model' | 'audio' | 'font';

export type AssetStatus = 'IDLE' | 'LOADING' | 'LOADED' | 'MISSING' | 'ERROR' | 'DISPOSED';

export interface AssetDefinition {
  id: string;
  type: AssetType;
  url: string;
  sceneIds: SceneId[];
  requiredForBoot: boolean;
  optional: boolean;
  estimatedSizeKb?: number;
  loop?: boolean;
  audioCategory?: AudioChannelCategory;
}

export interface LoadedAssetRecord {
  definition: AssetDefinition;
  status: AssetStatus;
  data: unknown;
  loadedAt: number | null;
  errorMessage: string | null;
}

export interface AssetLoadProgress {
  loaded: number;
  total: number;
  ratio: number;
  currentAssetId: string | null;
}

export type GestureDirection = 'left' | 'right' | 'none';

export type InteractionEventType =
  | 'drag-start'
  | 'drag-move'
  | 'drag-end'
  | 'swipe-commit'
  | 'swipe-cancel'
  | 'idle-trigger'
  | 'keyboard-nav';

export interface GestureState {
  isDragging: boolean;
  pointerType: 'touch' | 'mouse' | 'pen' | 'keyboard' | 'none';
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  deltaX: number;
  deltaY: number;
  velocityX: number;
  progress: number;
  direction: GestureDirection;
  timestamp: number;
}

export interface InteractionEvent {
  type: InteractionEventType;
  gesture: GestureState;
  direction: GestureDirection;
  committed: boolean;
}

export interface SwipeConfig {
  distanceThresholdPx: number;
  progressThreshold: number;
  velocityThresholdPxPerMs: number;
  axisLockRatio: number;
  dragResistance: number;
  snapBackDurationSec: number;
  idleInvitationDelayMs: number;
}

export interface ExperienceError {
  code: string;
  message: string;
  recoverable: boolean;
  sceneId?: SceneId;
  timestamp: number;
}

export interface ExperienceState {
  status: ExperienceStatus;
  currentSceneId: SceneId;
  previousSceneId: SceneId | null;
  registeredSceneIds: SceneId[];
  hasStarted: boolean;
  isTransitionLocked: boolean;
  transitionProgress: number;
  dragProgress: number;
  dragDirection: GestureDirection;
  isDragging: boolean;
  isIdlePromptVisible: boolean;
  loadingProgress: number;
  loadingLabel: string;
  audio: AudioState;
  performanceProfile: QualityProfile;
  deviceCapabilities: DeviceCapabilities | null;
  fps: number;
  isReducedMotion: boolean;
  isWebGLContextLost: boolean;
  error: ExperienceError | null;
}

export interface ExperienceActions {
  setStatus: (status: ExperienceStatus) => void;
  setCurrentScene: (sceneId: SceneId, previousSceneId?: SceneId | null) => void;
  registerSceneId: (sceneId: SceneId) => void;
  unregisterSceneId: (sceneId: SceneId) => void;
  setHasStarted: (started: boolean) => void;
  setTransitionLocked: (locked: boolean) => void;
  setTransitionProgress: (progress: number) => void;
  setDragState: (payload: {
    isDragging: boolean;
    dragProgress: number;
    dragDirection: GestureDirection;
  }) => void;
  setIdlePromptVisible: (visible: boolean) => void;
  setLoadingState: (progress: number, label?: string) => void;
  setAudioUnlocked: (unlocked: boolean) => void;
  setAudioMuted: (muted: boolean) => void;
  setMasterVolume: (volume: number) => void;
  setAudioPlaying: (playing: boolean) => void;
  setActiveAudioTracks: (tracks: AudioTrackId[]) => void;
  setPerformanceProfile: (profile: QualityProfile) => void;
  setDeviceCapabilities: (capabilities: DeviceCapabilities) => void;
  setFps: (fps: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  setWebGLContextLost: (lost: boolean) => void;
  setError: (error: ExperienceError | null) => void;
  resetExperienceState: () => void;
}

export type ExperienceStore = ExperienceState & ExperienceActions;

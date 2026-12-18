import type { AudioTrackId, QualityProfile } from './experience';

export type SceneId =
  | 'awakening'
  | 'welcome'
  | 'clock'
  | 'purple-dust'
  | 'forest'
  | 'lake'
  | 'portrait'
  | 'purple-pearl'
  | 'monument'
  | 'closet'
  | 'farewell';

export type ActId = 'act-1' | 'act-2' | 'act-3' | 'act-4' | 'act-5';

export type SceneLifecycleState =
  | 'UNREGISTERED'
  | 'REGISTERED'
  | 'PREPARING'
  | 'ACTIVE'
  | 'EXITING'
  | 'DISPOSED';

export type LightingMood = 'pearl-daylight' | 'lavender-haze' | 'twilight-violet' | 'deep-sanctuary';

export interface Vector3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface SceneAtmosphere {
  backgroundHex: string;
  fogHex: string;
  fogNear: number;
  fogFar: number;
  accentHex: string;
  keyLightHex: string;
  keyLightIntensity: number;
  hemisphereSkyHex: string;
  hemisphereGroundHex: string;
  hemisphereIntensity: number;
  mood: LightingMood;
  isLightTheme: boolean;
}

export interface SceneCameraPreset {
  position: Vector3Tuple;
  target: Vector3Tuple;
  fov: number;
}

export interface SceneDefinition {
  id: SceneId;
  index: number;
  act: ActId;
  actLabel: string;
  componentName: string;
  title: string;
  subtitle: string;
  blueprintReference: string;
  implementationPhase: string;
  requiresInteraction: boolean;
  interactionPrompt: string | null;
  nextSceneId: SceneId | null;
  previousSceneId: SceneId | null;
  atmosphere: SceneAtmosphere;
  camera: SceneCameraPreset;
  assetIds: string[];
  audioTracks: AudioTrackId[];
  idleDelayMs: number;
  transitionDurationSec: number;
}

export interface SceneLifecycleHooks {
  onPrepare?: () => Promise<void> | void;
  onEnter?: () => Promise<void> | void;
  onExit?: () => Promise<void> | void;
  onDispose?: () => void;
}

export interface SceneRegistration {
  definition: SceneDefinition;
  lifecycleState: SceneLifecycleState;
  hooks: SceneLifecycleHooks;
}

export interface SceneComponentProps {
  definition: SceneDefinition;
  isActive: boolean;
  dragProgress: number;
  transitionProgress: number;
  reducedMotion: boolean;
  qualityProfile: QualityProfile;
}

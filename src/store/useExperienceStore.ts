import { create } from 'zustand';
import { AUDIO_DEFAULTS } from '@/src/config/experience';
import { INITIAL_SCENE_ID } from '@/src/config/scenes';
import type {
  AudioTrackId,
  DeviceCapabilities,
  ExperienceError,
  ExperienceState,
  ExperienceStatus,
  ExperienceStore,
  GestureDirection,
  QualityProfile,
} from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

const INITIAL_EXPERIENCE_STATE: ExperienceState = {
  status: 'INITIALIZING',
  currentSceneId: INITIAL_SCENE_ID,
  previousSceneId: null,
  registeredSceneIds: [],
  hasStarted: false,
  isTransitionLocked: false,
  transitionProgress: 0,
  dragProgress: 0,
  dragDirection: 'none',
  isDragging: false,
  isIdlePromptVisible: false,
  loadingProgress: 0,
  loadingLabel: 'Preparing the experience',
  audio: {
    isUnlocked: false,
    isMuted: false,
    masterVolume: AUDIO_DEFAULTS.masterVolume,
    isPlaying: false,
    activeTracks: [],
  },
  performanceProfile: 'BALANCED',
  deviceCapabilities: null,
  fps: 60,
  isReducedMotion: false,
  isWebGLContextLost: false,
  error: null,
};

export const useExperienceStore = create<ExperienceStore>((set) => ({
  ...INITIAL_EXPERIENCE_STATE,

  setStatus: (status: ExperienceStatus) => set({ status }),

  setCurrentScene: (sceneId: SceneId, previousSceneId?: SceneId | null) =>
    set((state) => ({
      currentSceneId: sceneId,
      previousSceneId: previousSceneId !== undefined ? previousSceneId : state.currentSceneId,
    })),

  registerSceneId: (sceneId: SceneId) =>
    set((state) => {
      if (state.registeredSceneIds.includes(sceneId)) {
        return state;
      }
      return {
        registeredSceneIds: [...state.registeredSceneIds, sceneId],
      };
    }),

  unregisterSceneId: (sceneId: SceneId) =>
    set((state) => ({
      registeredSceneIds: state.registeredSceneIds.filter((id) => id !== sceneId),
    })),

  setHasStarted: (hasStarted: boolean) => set({ hasStarted }),

  setTransitionLocked: (isTransitionLocked: boolean) => set({ isTransitionLocked }),

  setTransitionProgress: (transitionProgress: number) =>
    set({ transitionProgress: Math.max(0, Math.min(1, transitionProgress)) }),

  setDragState: ({
    isDragging,
    dragProgress,
    dragDirection,
  }: {
    isDragging: boolean;
    dragProgress: number;
    dragDirection: GestureDirection;
  }) =>
    set({
      isDragging,
      dragProgress: Math.max(-1, Math.min(1, dragProgress)),
      dragDirection,
    }),

  setIdlePromptVisible: (isIdlePromptVisible: boolean) => set({ isIdlePromptVisible }),

  setLoadingState: (progress: number, label?: string) =>
    set((state) => ({
      loadingProgress: Math.max(0, Math.min(1, progress)),
      loadingLabel: label ?? state.loadingLabel,
    })),

  setAudioUnlocked: (isUnlocked: boolean) =>
    set((state) => ({
      audio: { ...state.audio, isUnlocked },
    })),

  setAudioMuted: (isMuted: boolean) =>
    set((state) => ({
      audio: { ...state.audio, isMuted },
    })),

  setMasterVolume: (masterVolume: number) =>
    set((state) => ({
      audio: {
        ...state.audio,
        masterVolume: Math.max(0, Math.min(1, masterVolume)),
      },
    })),

  setAudioPlaying: (isPlaying: boolean) =>
    set((state) => ({
      audio: { ...state.audio, isPlaying },
    })),

  setActiveAudioTracks: (activeTracks: AudioTrackId[]) =>
    set((state) => ({
      audio: { ...state.audio, activeTracks },
    })),

  setPerformanceProfile: (performanceProfile: QualityProfile) => set({ performanceProfile }),

  setDeviceCapabilities: (deviceCapabilities: DeviceCapabilities) =>
    set({
      deviceCapabilities,
      performanceProfile: deviceCapabilities.recommendedProfile,
    }),

  setFps: (fps: number) => set({ fps }),

  setReducedMotion: (isReducedMotion: boolean) => set({ isReducedMotion }),

  setWebGLContextLost: (isWebGLContextLost: boolean) => set({ isWebGLContextLost }),

  setError: (error: ExperienceError | null) =>
    set((state) => ({
      error,
      status: error ? 'ERROR' : state.status,
    })),

  resetExperienceState: () =>
    set((state) => ({
      ...INITIAL_EXPERIENCE_STATE,
      registeredSceneIds: state.registeredSceneIds,
      deviceCapabilities: state.deviceCapabilities,
      performanceProfile: state.performanceProfile,
      isReducedMotion: state.isReducedMotion,
      audio: {
        ...INITIAL_EXPERIENCE_STATE.audio,
        isUnlocked: state.audio.isUnlocked,
        isMuted: state.audio.isMuted,
        masterVolume: state.audio.masterVolume,
      },
      status: 'READY',
    })),
}));

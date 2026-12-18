import type { QualityProfile, QualitySettings, SwipeConfig } from '@/src/types/experience';

export const BRAND_IDENTITY = {
  title: 'Giftie XO Closet',
  subtitle: 'The Purple Pearl',
  dedication: 'Dedicated to Giftie XO',
  quote: "Don't watch the clock; do what it does. Keep going.",
  creatorLabel: 'Creative Direction & Development',
  creatorName: 'Joel Amosu',
  creatorMonogram: 'JAM',
  closingStatement: 'Created with imagination and purpose',
} as const;

export const COLOR_PALETTE = {
  pearlWhite: '#FDFBFF',
  lavenderMist: '#EDE2FF',
  softViolet: '#C5A0F5',
  royalPurple: '#9050CF',
  deepPurple: '#54217F',
  nightViolet: '#190D2B',
} as const;

export const TYPOGRAPHY_ROLES = {
  editorial: 'font-cormorant',
  identity: 'font-playfair',
  interface: 'font-inter',
} as const;

export const QUALITY_PROFILES: Record<QualityProfile, QualitySettings> = {
  HIGH: {
    profile: 'HIGH',
    maxDpr: 1.75,
    antialias: true,
    shadows: true,
    particleLimit: 3600,
    enablePostProcessing: true,
    reflectionMode: 'full',
    useCanvasParticlesFallback: false,
  },
  BALANCED: {
    profile: 'BALANCED',
    maxDpr: 1.35,
    antialias: true,
    shadows: false,
    particleLimit: 1600,
    enablePostProcessing: false,
    reflectionMode: 'simplified',
    useCanvasParticlesFallback: false,
  },
  LITE: {
    profile: 'LITE',
    maxDpr: 1,
    antialias: false,
    shadows: false,
    particleLimit: 450,
    enablePostProcessing: false,
    reflectionMode: 'none',
    useCanvasParticlesFallback: true,
  },
};

export const SWIPE_DEFAULTS: SwipeConfig = {
  distanceThresholdPx: 72,
  progressThreshold: 0.24,
  velocityThresholdPxPerMs: 0.45,
  axisLockRatio: 1.25,
  dragResistance: 0.85,
  snapBackDurationSec: 0.55,
  idleInvitationDelayMs: 4200,
};

export const PERFORMANCE_THRESHOLDS = {
  targetFps: 60,
  downgradeFpsThreshold: 34,
  sampleWindowFrames: 90,
  mobileBreakpointPx: 768,
} as const;

export const AUDIO_DEFAULTS = {
  masterVolume: 0.75,
  musicVolume: 0.72,
  ambienceVolume: 0.35,
  sfxVolume: 0.45,
  crossfadeDurationMs: 1200,
} as const;

import type { AssetDefinition, AudioTrackId } from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

/**
 * Centralized asset manifest for Giftie XO Closet — The Purple Pearl.
 *
 * All assets are marked `requiredForBoot: false` and `optional: true` during
 * repository initialization so the shell operates cleanly without 404 errors
 * until the final photographs, GLB models, and audio tracks are supplied.
 */
export const ASSET_MANIFEST: readonly AssetDefinition[] = [
  // Photographs (Phase 05)
  {
    id: 'image-giftie-01',
    type: 'image',
    url: '/images/giftie-01.webp',
    sceneIds: ['portrait', 'purple-pearl'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 180,
  },
  {
    id: 'image-giftie-02',
    type: 'image',
    url: '/images/giftie-02.webp',
    sceneIds: ['portrait', 'purple-pearl'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 180,
  },
  {
    id: 'image-giftie-03',
    type: 'image',
    url: '/images/giftie-03.webp',
    sceneIds: ['portrait', 'purple-pearl'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 180,
  },

  // 3D Models (Phases 03–06)
  {
    id: 'model-antique-clock',
    type: 'model',
    url: '/models/antique-clock.glb',
    sceneIds: ['clock', 'purple-dust'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 420,
  },
  {
    id: 'model-purple-forest',
    type: 'model',
    url: '/models/purple-forest.glb',
    sceneIds: ['forest', 'lake'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 480,
  },
  {
    id: 'model-purple-butterfly',
    type: 'model',
    url: '/models/purple-butterfly.glb',
    sceneIds: ['awakening', 'forest', 'lake', 'portrait', 'monument', 'farewell'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 140,
  },
  {
    id: 'model-wooden-monument',
    type: 'model',
    url: '/models/wooden-monument.glb',
    sceneIds: ['monument'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 360,
  },

  // Audio Tracks (Phase 07)
  {
    id: 'piano-main',
    type: 'audio',
    url: '/audio/piano-main.mp3',
    sceneIds: [
      'awakening',
      'welcome',
      'clock',
      'purple-dust',
      'forest',
      'lake',
      'portrait',
      'purple-pearl',
      'monument',
      'farewell',
    ],
    requiredForBoot: false,
    optional: true,
    loop: true,
    audioCategory: 'music',
  },
  {
    id: 'clock-ticking',
    type: 'audio',
    url: '/audio/clock-ticking.mp3',
    sceneIds: ['clock', 'purple-dust'],
    requiredForBoot: false,
    optional: true,
    loop: true,
    audioCategory: 'ambience',
  },
  {
    id: 'magical-chimes',
    type: 'audio',
    url: '/audio/magical-chimes.mp3',
    sceneIds: ['welcome', 'purple-pearl', 'monument'],
    requiredForBoot: false,
    optional: true,
    loop: false,
    audioCategory: 'sfx',
  },
  {
    id: 'forest-ambience',
    type: 'audio',
    url: '/audio/forest-ambience.mp3',
    sceneIds: ['forest'],
    requiredForBoot: false,
    optional: true,
    loop: true,
    audioCategory: 'ambience',
  },
  {
    id: 'water-ambience',
    type: 'audio',
    url: '/audio/water-ambience.mp3',
    sceneIds: ['lake', 'portrait', 'monument'],
    requiredForBoot: false,
    optional: true,
    loop: true,
    audioCategory: 'ambience',
  },
] as const;

export const ASSET_MAP: Readonly<Record<string, AssetDefinition>> = ASSET_MANIFEST.reduce<
  Record<string, AssetDefinition>
>((acc, asset) => {
  acc[asset.id] = asset;
  return acc;
}, {});

export const AUDIO_ASSET_URLS: Readonly<Partial<Record<AudioTrackId, string>>> = {
  'piano-main': '/audio/piano-main.mp3',
  'clock-ticking': '/audio/clock-ticking.mp3',
  'magical-chimes': '/audio/magical-chimes.mp3',
  'forest-ambience': '/audio/forest-ambience.mp3',
  'water-ambience': '/audio/water-ambience.mp3',
};

export function getAssetsForScene(sceneId: SceneId): AssetDefinition[] {
  return ASSET_MANIFEST.filter((asset) => asset.sceneIds.includes(sceneId));
}

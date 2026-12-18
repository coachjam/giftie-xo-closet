import type { AssetDefinition, AudioTrackId } from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

/**
 * Centralized asset manifest for Giftie XO Closet — The Purple Pearl.
 *
 * Planned binary paths remain optional declarations until supplied in their
 * dedicated phases so missing assets resolve cleanly without blocking boot.
 */
export const ASSET_MANIFEST: readonly AssetDefinition[] = [
  // Photographs (Phase 05 & reused in Scene 10 Closet)
  {
    id: 'image-giftie-01',
    type: 'image',
    url: '/images/giftie-01.webp',
    sceneIds: ['portrait', 'purple-pearl', 'closet'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 180,
  },
  {
    id: 'image-giftie-02',
    type: 'image',
    url: '/images/giftie-02.webp',
    sceneIds: ['portrait', 'purple-pearl', 'closet'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 180,
  },
  {
    id: 'image-giftie-03',
    type: 'image',
    url: '/images/giftie-03.webp',
    sceneIds: ['portrait', 'purple-pearl', 'closet'],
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
    sceneIds: ['awakening', 'welcome', 'forest', 'lake', 'portrait', 'monument', 'closet', 'farewell'],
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
  {
    id: 'model-purple-closet',
    type: 'model',
    url: '/models/purple-closet.glb',
    sceneIds: ['closet'],
    requiredForBoot: false,
    optional: true,
    estimatedSizeKb: 420,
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
      'closet',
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
    sceneIds: ['welcome', 'purple-pearl', 'monument', 'closet'],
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

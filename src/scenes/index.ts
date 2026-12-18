import type { ComponentType } from 'react';
import { AwakeningScene } from '@/src/scenes/AwakeningScene';
import { ClockScene } from '@/src/scenes/ClockScene';
import { ClosetScene } from '@/src/scenes/ClosetScene';
import { FarewellScene } from '@/src/scenes/FarewellScene';
import { ForestScene } from '@/src/scenes/ForestScene';
import { LakeScene } from '@/src/scenes/LakeScene';
import { MonumentScene } from '@/src/scenes/MonumentScene';
import { PortraitScene } from '@/src/scenes/PortraitScene';
import { PurpleDustScene } from '@/src/scenes/PurpleDustScene';
import { PurplePearlScene } from '@/src/scenes/PurplePearlScene';
import { WelcomeScene } from '@/src/scenes/WelcomeScene';
import type { SceneComponentProps, SceneId } from '@/src/types/scene';

export const SCENE_COMPONENTS: Readonly<Record<SceneId, ComponentType<SceneComponentProps>>> = {
  awakening: AwakeningScene,
  welcome: WelcomeScene,
  clock: ClockScene,
  'purple-dust': PurpleDustScene,
  forest: ForestScene,
  lake: LakeScene,
  portrait: PortraitScene,
  'purple-pearl': PurplePearlScene,
  monument: MonumentScene,
  closet: ClosetScene,
  farewell: FarewellScene,
};

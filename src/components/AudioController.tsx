'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { motion } from 'motion/react';
import { useAudio } from '@/src/hooks/useAudio';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Accessible centralized audio control respecting browser autoplay restrictions
 * and adapting contrast to the active scene atmosphere.
 */
export function AudioController() {
  const { isUnlocked, isMuted, toggleMute } = useAudio();
  const { currentScene, status } = useScene();
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);

  const isExperienceReady = status !== 'INITIALIZING' && status !== 'LOADING';
  if (!isExperienceReady) {
    return null;
  }

  const isLight = currentScene.atmosphere.isLightTheme;
  const isAwakening = currentScene.id === 'awakening';
  const isAudible = isUnlocked && !isMuted;

  return (
    <motion.div
      initial={isAwakening && !isReducedMotion ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{
        duration: isReducedMotion ? 0.15 : 0.85,
        delay: isAwakening && !isReducedMotion ? 3.8 : 0,
      }}
      className="pointer-events-none fixed top-0 right-0 z-30 p-4 sm:p-6"
    >
      <button
        type="button"
        data-no-swipe="true"
        onClick={toggleMute}
        aria-label={isAudible ? 'Mute experience audio' : 'Enable experience audio'}
        aria-pressed={isAudible}
        className={`pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple ${
          isLight
            ? 'border-deep-purple/15 bg-pearl-white/90 text-night-violet hover:border-royal-purple/40 hover:bg-lavender-mist/70'
            : 'border-soft-violet/25 bg-night-violet/85 text-pearl-white hover:border-soft-violet/50 hover:bg-deep-purple/60'
        }`}
      >
        {isAudible ? (
          <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden whitespace-nowrap sm:inline">
          {isAudible ? 'Sound On' : 'Sound Off'}
        </span>
      </button>
    </motion.div>
  );
}

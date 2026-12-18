'use client';

import { useEffect, useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAudio } from '@/src/hooks/useAudio';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Accessible centralized audio control respecting browser autoplay restrictions,
 * adapting contrast to the active scene atmosphere, and exposing both mute
 * (`M` shortcut) and fine-grained volume adjustment without visual clutter.
 */
export function AudioController() {
  const { isUnlocked, isMuted, masterVolume, toggleMute, setVolume } = useAudio();
  const { currentScene, status } = useScene();
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);
  const [isVolumeOpen, setIsVolumeOpen] = useState(false);

  const isExperienceReady = status !== 'INITIALIZING' && status !== 'LOADING';

  // Keyboard shortcut: press "M" to mute / unmute without interfering with inputs.
  useEffect(() => {
    if (!isExperienceReady) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        toggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isExperienceReady, toggleMute]);

  if (!isExperienceReady) {
    return null;
  }

  const isLight = currentScene.atmosphere.isLightTheme;
  const isAwakening = currentScene.id === 'awakening';
  const isAudible = isUnlocked && !isMuted && masterVolume > 0.01;
  const volumePercent = Math.round(masterVolume * 100);

  const surfaceClass = isLight
    ? 'border-deep-purple/15 bg-pearl-white/92 text-night-violet shadow-[0_6px_20px_rgba(84,33,127,0.1)]'
    : 'border-soft-violet/25 bg-night-violet/88 text-pearl-white shadow-[0_6px_22px_rgba(12,4,24,0.45)]';

  const hoverClass = isLight
    ? 'hover:border-royal-purple/40 hover:bg-lavender-mist/70'
    : 'hover:border-soft-violet/50 hover:bg-deep-purple/60';

  return (
    <motion.div
      initial={isAwakening && !isReducedMotion ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={{
        duration: isReducedMotion ? 0.15 : 0.85,
        delay: isAwakening && !isReducedMotion ? 3.8 : 0,
      }}
      className="pointer-events-none fixed top-0 right-0 z-30 flex flex-col items-end gap-2 p-4 sm:p-6"
    >
      <div className="pointer-events-auto flex items-center gap-1.5" data-no-swipe="true">
        <button
          type="button"
          data-no-swipe="true"
          onClick={toggleMute}
          aria-label={
            isAudible ? 'Mute experience audio (M)' : 'Enable experience audio (M)'
          }
          aria-pressed={isAudible}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium tracking-wide transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple ${surfaceClass} ${hoverClass}`}
        >
          {isAudible ? (
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}

          {/* Subtle live equalizer bars when music is actively playing */}
          {isAudible && !isReducedMotion && (
            <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
              {[0, 1, 2].map((bar) => (
                <motion.span
                  key={bar}
                  className={`w-[2px] rounded-full ${
                    isLight ? 'bg-royal-purple' : 'bg-soft-violet'
                  }`}
                  animate={{ height: ['28%', '95%', '42%', '80%', '28%'] }}
                  transition={{
                    duration: 1.35 + bar * 0.22,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: bar * 0.16,
                  }}
                />
              ))}
            </span>
          )}

          <span className="hidden whitespace-nowrap sm:inline">
            {isAudible ? 'Sound On' : 'Sound Off'}
          </span>
        </button>

        {isUnlocked && (
          <button
            type="button"
            data-no-swipe="true"
            onClick={() => setIsVolumeOpen((prev) => !prev)}
            aria-label="Adjust audio volume"
            aria-expanded={isVolumeOpen}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple ${surfaceClass} ${hoverClass}`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {isUnlocked && isVolumeOpen && (
          <motion.div
            key="volume-drawer"
            data-no-swipe="true"
            initial={isReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={isReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: isReducedMotion ? 0.12 : 0.22 }}
            className={`pointer-events-auto flex items-center gap-3 rounded-full border px-4 py-2.5 ${surfaceClass}`}
          >
            <label
              htmlFor="giftie-master-volume"
              className={`font-inter text-[11px] font-medium tracking-wide ${
                isLight ? 'text-deep-purple/80' : 'text-lavender-mist/90'
              }`}
            >
              Volume
            </label>
            <input
              id="giftie-master-volume"
              type="range"
              data-no-swipe="true"
              min={0}
              max={100}
              step={5}
              value={isMuted ? 0 : volumePercent}
              aria-label="Master audio volume"
              onChange={(event) => {
                const next = Number(event.target.value) / 100;
                if (isMuted && next > 0) {
                  toggleMute();
                }
                setVolume(next);
              }}
              className="h-1.5 w-24 cursor-pointer accent-royal-purple sm:w-28"
            />
            <span className="w-7 text-right font-inter text-[11px] tabular-nums opacity-80">
              {isMuted ? 0 : volumePercent}%
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

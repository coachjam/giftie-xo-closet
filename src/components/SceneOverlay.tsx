'use client';

import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { computeDragResponse } from '@/src/animation/transitions';
import { Credits } from '@/src/components/Credits';
import { BRAND_IDENTITY } from '@/src/config/experience';
import { experienceController } from '@/src/engine/ExperienceController';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Semantic presentation layer for the active scene.
 *
 * Keeps editorial typography, accessible navigation, and gesture invitations
 * completely decoupled from 3D rendering and engine orchestration.
 */
export function SceneOverlay() {
  const {
    currentScene,
    sceneIndex,
    totalScenes,
    status,
    canGoNext,
    canGoPrevious,
    goNext,
    goPrevious,
  } = useScene();

  const dragProgress = useExperienceStore((state) => state.dragProgress);
  const isIdlePromptVisible = useExperienceStore((state) => state.isIdlePromptVisible);
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);
  const error = useExperienceStore((state) => state.error);

  const isLight = currentScene.atmosphere.isLightTheme;
  const isFarewell = currentScene.id === 'farewell' || status === 'COMPLETED';
  const dragResponse = computeDragResponse(isReducedMotion ? 0 : dragProgress);
  const progressRatio = (sceneIndex + 1) / totalScenes;

  const textPrimary = isLight ? 'text-night-violet' : 'text-pearl-white';
  const textSecondary = isLight ? 'text-deep-purple/80' : 'text-lavender-mist/85';
  const textMuted = isLight ? 'text-deep-purple/60' : 'text-soft-violet/80';
  const dividerClass = isLight ? 'bg-deep-purple/15' : 'bg-soft-violet/25';

  if (error) {
    return (
      <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-pearl-white px-6 text-center text-night-violet">
        <div className="max-w-md space-y-4">
          <h1 className="font-playfair text-2xl font-medium text-night-violet">
            A moment of stillness
          </h1>
          <p className="font-inter text-sm leading-relaxed text-deep-purple/80">
            {error.message}
          </p>
          {error.recoverable && (
            <button
              type="button"
              data-no-swipe="true"
              onClick={() => void experienceController.recoverFromError()}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-royal-purple/30 bg-lavender-mist/40 px-5 py-2.5 text-xs font-medium text-deep-purple transition-colors hover:bg-lavender-mist"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Restart Experience</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-6 py-6 sm:px-10 sm:py-8">
      {/* Top-left quiet wordmark */}
      <header className="flex items-center justify-between pr-24">
        <p
          className={`font-playfair text-sm font-medium tracking-[0.16em] whitespace-nowrap transition-colors duration-500 sm:text-base ${textPrimary}`}
        >
          {BRAND_IDENTITY.title}
        </p>
      </header>

      {/* Center editorial stage */}
      <main
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center text-center"
        style={{
          transform: `translate3d(${dragResponse.translateXPercent}%, 0, 0) scale(${dragResponse.scale})`,
          opacity: dragResponse.opacity,
          transition: dragProgress === 0 ? 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms ease' : 'none',
        }}
      >
        <AnimatePresence mode="wait">
          {isFarewell ? (
            <motion.div
              key="farewell-credits"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: isReducedMotion ? 0.15 : 0.5 }}
              className="w-full"
            >
              <Credits />
            </motion.div>
          ) : (
            <motion.div
              key={currentScene.id}
              initial={{ opacity: 0, y: isReducedMotion ? 0 : 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: isReducedMotion ? 0 : -10 }}
              transition={{ duration: isReducedMotion ? 0.18 : 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-center"
            >
              <p className={`font-inter text-xs tracking-[0.16em] ${textMuted}`}>
                <span>{currentScene.actLabel}</span>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span className="tabular-nums">
                  {String(sceneIndex + 1).padStart(2, '0')} / {String(totalScenes).padStart(2, '0')}
                </span>
              </p>

              <h1
                className={`mt-5 max-w-xl text-balance leading-[1.14] ${
                  currentScene.id === 'purple-pearl' || currentScene.id === 'welcome'
                    ? 'font-playfair text-3xl font-medium tracking-[0.02em] sm:text-5xl'
                    : 'font-cormorant text-4xl font-medium tracking-[0.01em] sm:text-6xl'
                } ${textPrimary}`}
              >
                {currentScene.title}
              </h1>

              <p
                className={`mt-5 max-w-md font-cormorant text-lg italic leading-relaxed text-balance sm:text-xl ${textSecondary}`}
              >
                {currentScene.subtitle}
              </p>

              <div className={`mt-7 h-px w-12 ${dividerClass}`} aria-hidden="true" />

              <p className={`mt-4 font-inter text-xs tracking-wide ${textMuted}`}>
                <span>{currentScene.componentName}</span>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span>{currentScene.blueprintReference}</span>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span>{currentScene.implementationPhase}</span>
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Bottom gesture prompt & accessible progression controls */}
      <footer className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 pb-1">
        {!isFarewell && currentScene.interactionPrompt && (
          <motion.div
            animate={
              isIdlePromptVisible && !isReducedMotion
                ? { x: [0, -8, 0] }
                : { x: 0 }
            }
            transition={{
              duration: 1.6,
              repeat: isIdlePromptVisible && !isReducedMotion ? Infinity : 0,
              repeatDelay: 1.4,
              ease: 'easeInOut',
            }}
            className={`flex items-center gap-2 font-inter text-xs tracking-wide ${textSecondary}`}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{currentScene.interactionPrompt}</span>
          </motion.div>
        )}

        <div className="flex w-full items-center justify-between gap-4">
          <button
            type="button"
            data-no-swipe="true"
            onClick={() => void goPrevious()}
            disabled={!canGoPrevious}
            aria-label="Previous chapter"
            className={`pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 font-inter text-xs font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple disabled:pointer-events-none disabled:opacity-25 whitespace-nowrap ${
              isLight
                ? 'text-deep-purple hover:bg-lavender-mist/60'
                : 'text-lavender-mist hover:bg-deep-purple/50'
            }`}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </button>

          <div
            className={`h-px flex-1 overflow-hidden ${dividerClass}`}
            role="progressbar"
            aria-label="Story progress"
            aria-valuemin={1}
            aria-valuemax={totalScenes}
            aria-valuenow={sceneIndex + 1}
          >
            <div
              className={`h-full origin-left transition-transform duration-500 ease-out ${
                isLight ? 'bg-royal-purple' : 'bg-soft-violet'
              }`}
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>

          <button
            type="button"
            data-no-swipe="true"
            onClick={() => void goNext()}
            disabled={!canGoNext}
            aria-label="Next chapter"
            className={`pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 font-inter text-xs font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple disabled:pointer-events-none disabled:opacity-25 whitespace-nowrap ${
              isLight
                ? 'text-deep-purple hover:bg-lavender-mist/60'
                : 'text-lavender-mist hover:bg-deep-purple/50'
            }`}
          >
            <span className="hidden sm:inline">Continue</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}

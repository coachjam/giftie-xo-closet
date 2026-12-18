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
 * Keeps editorial typography, opening choreography, accessible navigation,
 * and gesture invitations decoupled from 3D rendering and engine orchestration.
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
  const transitionProgress = useExperienceStore((state) => state.transitionProgress);
  const isIdlePromptVisible = useExperienceStore((state) => state.isIdlePromptVisible);
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);
  const error = useExperienceStore((state) => state.error);

  const isExperienceReady = status !== 'INITIALIZING' && status !== 'LOADING';
  const isLight = currentScene.atmosphere.isLightTheme;
  const isAwakening = currentScene.id === 'awakening';
  const isWelcome = currentScene.id === 'welcome';
  const isFarewell = currentScene.id === 'farewell' || status === 'COMPLETED';
  const isTransitioning = status === 'TRANSITIONING' && transitionProgress > 0;

  const dragResponse = computeDragResponse(isReducedMotion ? 0 : dragProgress);
  const progressRatio = (sceneIndex + 1) / totalScenes;

  // Scene 04 Welcome disintegration curve (maps 0..0.48 pre-midpoint into 0..1)
  const welcomeDissolve =
    isWelcome && transitionProgress > 0
      ? Math.min(Math.max(transitionProgress / 0.48, 0), 1)
      : 0;

  // Soft radial lavender-violet dust veil bridging across midpoint swaps (no backdrop-blur)
  const transitionVeilOpacity = isTransitioning
    ? Math.sin(transitionProgress * Math.PI) * (isReducedMotion ? 0.24 : 0.44)
    : 0;

  const textPrimary = isLight ? 'text-night-violet' : 'text-pearl-white';
  const textSecondary = isLight ? 'text-deep-purple/80' : 'text-lavender-mist/85';
  const textMuted = isLight ? 'text-deep-purple/65' : 'text-soft-violet/80';
  const dividerClass = isLight ? 'bg-deep-purple/20' : 'bg-soft-violet/25';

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

  // Keep overlay unmounted during boot/loading so opening delays never tick underneath the loader.
  if (!isExperienceReady) {
    return null;
  }

  return (
    <>
      {/* Non-blocking purple dust atmospheric veil during transitions */}
      {transitionVeilOpacity > 0.005 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            opacity: transitionVeilOpacity,
            background:
              'radial-gradient(circle at 50% 48%, rgba(197, 160, 245, 0.78) 0%, rgba(144, 80, 207, 0.45) 48%, rgba(237, 226, 255, 0.12) 100%)',
          }}
        />
      )}

      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-hidden px-5 py-5 sm:px-10 sm:py-8">
        {/* Top-left quiet wordmark (arrives only after Scene 01 particle ring converges) */}
        <motion.header
          initial={isAwakening && !isReducedMotion ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{
            duration: isReducedMotion ? 0.15 : 0.85,
            delay: isAwakening && !isReducedMotion ? 3.8 : 0,
          }}
          className="flex items-center justify-between pr-24"
        >
          <p
            className={`font-playfair text-xs font-medium tracking-[0.18em] whitespace-nowrap transition-colors duration-500 sm:text-sm ${textPrimary}`}
          >
            {BRAND_IDENTITY.title}
          </p>
        </motion.header>

        {/* Center editorial stage */}
        <main
          className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-2 text-center"
          style={{
            transform: `translate3d(${dragResponse.translateXPercent}%, 0, 0) scale(${dragResponse.scale})`,
            opacity: dragResponse.opacity,
            transition:
              dragProgress === 0
                ? 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms ease'
                : 'none',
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
            ) : isAwakening ? (
              /* Scene 01 — Text appears strictly after particle convergence (3.35s) */
              <motion.div
                key="scene-awakening"
                initial={{ opacity: 0, y: isReducedMotion ? 0 : 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: isReducedMotion ? 0 : -10 }}
                transition={{
                  duration: isReducedMotion ? 0.2 : 1.05,
                  delay: isReducedMotion ? 0 : 3.35,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex max-w-lg flex-col items-center"
              >
                <p className="font-cormorant text-xs font-medium tracking-[0.28em] uppercase text-deep-purple/75 sm:text-sm">
                  {BRAND_IDENTITY.subtitle}
                </p>

                <h1 className="mt-4 font-playfair text-3xl font-medium tracking-[0.04em] text-night-violet text-balance sm:text-5xl">
                  {BRAND_IDENTITY.title}
                </h1>

                <p className="mt-4 max-w-sm font-cormorant text-lg italic leading-relaxed text-deep-purple/80 text-balance sm:text-xl">
                  {currentScene.subtitle}
                </p>

                <div className="mt-7 h-px w-12 bg-royal-purple/30" aria-hidden="true" />
              </motion.div>
            ) : isWelcome ? (
              /* Scenes 02–04 — Text crystallizes out of settled particles (1.75s) */
              <motion.div
                key="scene-welcome"
                initial={{ opacity: 0, scale: isReducedMotion ? 1 : 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: isReducedMotion ? 0.2 : 0.95,
                  delay: isReducedMotion ? 0 : 1.75,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex w-full max-w-xl flex-col items-center"
              >
                <div
                  className="relative flex w-full flex-col items-center will-change-transform"
                  style={{
                    transform: isReducedMotion
                      ? 'none'
                      : `rotate(${-welcomeDissolve * 11}deg) scale(${1 + welcomeDissolve * 0.08})`,
                    opacity: 1 - welcomeDissolve,
                    filter:
                      !isReducedMotion && welcomeDissolve > 0.05
                        ? `blur(${(welcomeDissolve * 3.5).toFixed(2)}px)`
                        : 'none',
                  }}
                >
                  <p
                    className="font-cormorant text-xs font-medium uppercase text-deep-purple/80 sm:text-base"
                    style={{
                      letterSpacing: isReducedMotion
                        ? '0.28em'
                        : `${(0.28 + welcomeDissolve * 0.32).toFixed(3)}em`,
                    }}
                  >
                    Welcome to
                  </p>

                  <div className="relative mt-3 overflow-hidden px-1 py-1">
                    <h1
                      className="font-playfair text-3xl font-medium leading-[1.12] text-night-violet text-balance sm:text-5xl md:text-6xl"
                      style={{
                        letterSpacing: isReducedMotion
                          ? '0.04em'
                          : `${(0.04 + welcomeDissolve * 0.28).toFixed(3)}em`,
                      }}
                    >
                      GIFTIE XO CLOSET
                    </h1>

                    {/* Subtle pearl light-sweep shimmer synced to 2.45s after settled headline */}
                    {!isReducedMotion && welcomeDissolve === 0 && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: '-120%', opacity: 0 }}
                        animate={{ x: '220%', opacity: [0, 0.55, 0] }}
                        transition={{
                          delay: 2.45,
                          duration: 1.25,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(253,251,255,0) 0%, rgba(253,251,255,0.75) 50%, rgba(253,251,255,0) 100%)',
                        }}
                      />
                    )}
                  </div>

                  <div className="mt-6 h-px w-14 bg-royal-purple/35" aria-hidden="true" />
                </div>
              </motion.div>
            ) : (
              /* Structural foundation presentation for Phases 03–06 scenes */
              <motion.div
                key={currentScene.id}
                initial={{ opacity: 0, y: isReducedMotion ? 0 : 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: isReducedMotion ? 0 : -10 }}
                transition={{
                  duration: isReducedMotion ? 0.18 : 0.6,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="flex flex-col items-center"
              >
                <p className={`font-inter text-xs tracking-[0.16em] ${textMuted}`}>
                  <span>{currentScene.actLabel}</span>
                  <span aria-hidden="true" className="mx-2">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {String(sceneIndex + 1).padStart(2, '0')} /{' '}
                    {String(totalScenes).padStart(2, '0')}
                  </span>
                </p>

                <h1
                  className={`mt-5 max-w-xl text-balance leading-[1.14] ${
                    currentScene.id === 'purple-pearl'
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

        {/* Bottom gesture invitation & accessible progression controls */}
        <motion.footer
          initial={isAwakening && !isReducedMotion ? { opacity: 0 } : false}
          animate={{ opacity: 1 - welcomeDissolve * 0.85 }}
          transition={{
            duration: isReducedMotion ? 0.15 : 0.85,
            delay: isAwakening && !isReducedMotion ? 3.85 : 0,
          }}
          className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 pb-1"
        >
          {!isFarewell && currentScene.interactionPrompt && (
            <motion.div
              key={`prompt-${currentScene.id}`}
              initial={{ opacity: 0, y: isReducedMotion ? 0 : 6 }}
              animate={
                isIdlePromptVisible && !isReducedMotion
                  ? { opacity: [0.72, 1, 0.72], x: [0, -10, 0] }
                  : { opacity: 1, y: 0, x: 0 }
              }
              transition={
                isIdlePromptVisible && !isReducedMotion
                  ? {
                      duration: 1.7,
                      repeat: Infinity,
                      repeatDelay: 1.1,
                      ease: 'easeInOut',
                    }
                  : {
                      duration: isReducedMotion ? 0.18 : 0.75,
                      delay: isWelcome && !isReducedMotion ? 2.75 : 0,
                      ease: [0.16, 1, 0.3, 1],
                    }
              }
              className={`flex items-center gap-2.5 text-center font-inter text-xs tracking-[0.06em] sm:text-sm ${textSecondary}`}
            >
              <motion.span
                aria-hidden="true"
                animate={isReducedMotion ? { x: 0 } : { x: [0, -5, 0] }}
                transition={{
                  duration: 2.1,
                  repeat: isReducedMotion ? 0 : Infinity,
                  repeatDelay: 0.9,
                  ease: 'easeInOut',
                }}
                className="inline-flex items-center"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-royal-purple" />
              </motion.span>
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
        </motion.footer>
      </div>
    </>
  );
}

'use client';

import { ArrowLeft, ArrowRight, Heart, RotateCcw } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { computeDragResponse } from '@/src/animation/transitions';
import {
  CadenceWordsText,
  KineticScatterText,
  TypewriterPearlText,
} from '@/src/components/CinematicText';
import { Credits } from '@/src/components/Credits';
import { BRAND_IDENTITY } from '@/src/config/experience';
import { experienceController } from '@/src/engine/ExperienceController';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Semantic presentation layer for all 11 scenes.
 *
 * Keeps expressive editorial typography, mobile contrast scrims, accessible
 * navigation, and gesture invitations decoupled from 3D rendering and engine
 * orchestration.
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
  const isClock = currentScene.id === 'clock';
  const isPurpleDust = currentScene.id === 'purple-dust';
  const isForest = currentScene.id === 'forest';
  const isLake = currentScene.id === 'lake';
  const isPortrait = currentScene.id === 'portrait';
  const isPurplePearl = currentScene.id === 'purple-pearl';
  const isMonument = currentScene.id === 'monument';
  const isCloset = currentScene.id === 'closet';
  const isFarewell = currentScene.id === 'farewell' || status === 'COMPLETED';
  const isTransitioning = status === 'TRANSITIONING' && transitionProgress > 0;

  const isLowerBandScene =
    isClock ||
    isPurpleDust ||
    isForest ||
    isLake ||
    isPortrait ||
    isPurplePearl ||
    isMonument;

  const dragResponse = computeDragResponse(isReducedMotion ? 0 : dragProgress);
  const progressRatio = (sceneIndex + 1) / totalScenes;

  // Pre-midpoint radial scatter & dissolve curves
  const awakeningDissolve =
    isAwakening && transitionProgress > 0
      ? Math.min(Math.max(transitionProgress / 0.48, 0), 1)
      : 0;

  const welcomeDissolve =
    isWelcome && transitionProgress > 0
      ? Math.min(Math.max(transitionProgress / 0.48, 0), 1)
      : 0;

  const sceneDissolve =
    (isLowerBandScene || isCloset) && transitionProgress > 0
      ? Math.min(Math.max(transitionProgress / 0.44, 0), 1)
      : 0;

  // Soft radial lavender-violet dust veil bridging across midpoint swaps (no backdrop-blur)
  const transitionVeilOpacity = isTransitioning
    ? Math.sin(transitionProgress * Math.PI) * (isReducedMotion ? 0.24 : 0.44)
    : 0;

  const textPrimary = isLight ? 'text-night-violet' : 'text-pearl-white';
  const textSecondary = isLight ? 'text-deep-purple/90' : 'text-lavender-mist';
  const dividerClass = isLight ? 'bg-deep-purple/25' : 'bg-soft-violet/30';
  const shadowClass = isLight
    ? '[text-shadow:0_1px_14px_rgba(253,251,255,0.92)]'
    : '[text-shadow:0_2px_18px_rgba(14,4,28,0.9)]';

  if (error) {
    return (
      <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-pearl-white px-6 text-center text-night-violet">
        <div className="max-w-md space-y-4">
          <h1 className="font-playfair text-2xl font-medium text-night-violet">
            A moment of stillness
          </h1>
          <p className="font-inter text-sm leading-relaxed text-deep-purple/85">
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

  const promptDelay = isReducedMotion
    ? 0
    : isWelcome
      ? 3.85
      : isClock
        ? 3.6
        : isPurpleDust
          ? 5.25
          : isForest
            ? 3.65
            : isLake
              ? 5.45
              : isPortrait
                ? 5.4
                : isPurplePearl
                  ? 5.85
                  : isMonument
                    ? 6.3
                    : isCloset
                      ? 16.5
                      : 0;

  return (
    <>
      {/* Pure CSS contrast scrims for effortless mobile readability (zero backdrop-blur over WebGL) */}
      {isLowerBandScene && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[44vh] sm:h-[38vh]"
          style={{
            background: isLight
              ? 'linear-gradient(to top, rgba(237, 226, 255, 0.82) 0%, rgba(237, 226, 255, 0.42) 52%, rgba(237, 226, 255, 0) 100%)'
              : 'linear-gradient(to top, rgba(16, 6, 30, 0.84) 0%, rgba(16, 6, 30, 0.48) 56%, rgba(16, 6, 30, 0) 100%)',
          }}
        />
      )}

      {/* Intimate twilight veil fading in behind the Memory Closet poem after doors close */}
      {isCloset && (
        <motion.div
          aria-hidden="true"
          initial={{ opacity: isReducedMotion ? 0.68 : 0 }}
          animate={{ opacity: 0.72 * (1 - sceneDissolve) }}
          transition={{
            duration: isReducedMotion ? 0.2 : 1.35,
            delay: isReducedMotion ? 0 : 9.15,
            ease: 'easeInOut',
          }}
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(22, 8, 40, 0.84) 0%, rgba(16, 6, 30, 0.62) 65%, rgba(16, 6, 30, 0.35) 100%)',
          }}
        />
      )}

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
            className={`font-playfair text-xs font-medium tracking-[0.18em] whitespace-nowrap transition-colors duration-500 sm:text-sm ${textPrimary} ${shadowClass}`}
          >
            {BRAND_IDENTITY.title}
          </p>
        </motion.header>

        {/* Center / lower-band editorial stage */}
        <main
          className={`mx-auto flex w-full max-w-2xl flex-1 flex-col items-center px-2 text-center ${shadowClass} ${
            isLowerBandScene ? 'justify-end pb-4 sm:pb-7' : 'justify-center'
          }`}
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
              /* Scene 01 — Converges character-by-character after particles settle; scatters radially on exit */
              <motion.div
                key="scene-awakening"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: isReducedMotion ? 0.2 : 0.4,
                  delay: isReducedMotion ? 0 : 3.1,
                }}
                className="flex max-w-lg flex-col items-center"
              >
                <p className="font-cormorant text-sm font-semibold tracking-[0.26em] uppercase text-deep-purple/90 sm:text-base">
                  <KineticScatterText
                    text={BRAND_IDENTITY.subtitle}
                    delay={isReducedMotion ? 0 : 3.15}
                    charStagger={0.028}
                    scatterProgress={awakeningDissolve}
                    reducedMotion={isReducedMotion}
                    spread={0.95}
                  />
                </p>

                <h1 className="mt-3.5 font-playfair text-[2rem] font-medium leading-[1.15] tracking-[0.04em] text-night-violet text-balance sm:mt-4 sm:text-5xl">
                  <KineticScatterText
                    text={BRAND_IDENTITY.title}
                    delay={isReducedMotion ? 0 : 3.45}
                    charStagger={0.042}
                    scatterProgress={awakeningDissolve}
                    reducedMotion={isReducedMotion}
                    spread={1.25}
                    breathe
                  />
                </h1>

                <div
                  className="mt-4 max-w-sm font-cormorant text-[1.2rem] italic leading-[1.42] text-deep-purple/90 text-balance sm:text-xl will-change-transform"
                  style={{
                    opacity: Math.max(0, 1 - awakeningDissolve * 1.15),
                    transform: isReducedMotion
                      ? 'none'
                      : `translate3d(0, ${(awakeningDissolve * 18).toFixed(1)}px, 0) scale(${(1 + awakeningDissolve * 0.06).toFixed(3)})`,
                    filter:
                      !isReducedMotion && awakeningDissolve > 0.05
                        ? `blur(${(awakeningDissolve * 3.5).toFixed(2)}px)`
                        : 'none',
                  }}
                >
                  <CadenceWordsText
                    text={currentScene.subtitle}
                    delay={isReducedMotion ? 0 : 4.25}
                    wordStagger={0.08}
                    variant="lake-ripple"
                    reducedMotion={isReducedMotion}
                  />
                </div>

                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{
                    scaleX: 1 - awakeningDissolve,
                    opacity: Math.max(0, 1 - awakeningDissolve * 1.3),
                  }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.8,
                    delay: isReducedMotion ? 0 : 4.55,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-6 h-px w-12 origin-center bg-royal-purple/35"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isWelcome ? (
              /* Scenes 02–04 — Types itself out from settled particles & scatters letter-by-letter on exit */
              <motion.div
                key="scene-welcome"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.35 }}
                className="flex w-full max-w-xl flex-col items-center"
              >
                <div className="relative flex w-full flex-col items-center">
                  <p className="font-cormorant text-sm font-semibold tracking-[0.26em] uppercase text-deep-purple/90 sm:text-base">
                    <TypewriterPearlText
                      text="Welcome to"
                      startDelaySec={isReducedMotion ? 0 : 1.55}
                      charIntervalMs={62}
                      scatterProgress={welcomeDissolve}
                      reducedMotion={isReducedMotion}
                      cursorColorClass="bg-royal-purple/75"
                      spread={1.0}
                    />
                  </p>

                  <div className="relative mt-3 overflow-visible px-1 py-1">
                    <h1 className="font-playfair text-[2rem] font-medium leading-[1.15] tracking-[0.04em] text-night-violet text-balance sm:text-5xl md:text-6xl">
                      <TypewriterPearlText
                        text="GIFTIE XO CLOSET"
                        startDelaySec={isReducedMotion ? 0 : 2.35}
                        charIntervalMs={68}
                        scatterProgress={welcomeDissolve}
                        reducedMotion={isReducedMotion}
                        cursorColorClass="bg-royal-purple"
                        spread={1.25}
                      />
                    </h1>

                    {!isReducedMotion && welcomeDissolve === 0 && (
                      <motion.span
                        aria-hidden="true"
                        initial={{ x: '-120%', opacity: 0 }}
                        animate={{ x: '220%', opacity: [0, 0.6, 0] }}
                        transition={{
                          delay: 3.55,
                          duration: 1.25,
                          ease: 'easeInOut',
                        }}
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -skew-x-12"
                        style={{
                          background:
                            'linear-gradient(90deg, rgba(253,251,255,0) 0%, rgba(253,251,255,0.8) 50%, rgba(253,251,255,0) 100%)',
                        }}
                      />
                    )}
                  </div>

                  <motion.div
                    initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                    animate={{
                      scaleX: Math.max(0, 1 - welcomeDissolve),
                      opacity: Math.max(0, 1 - welcomeDissolve * 1.4),
                    }}
                    transition={{
                      duration: isReducedMotion ? 0.15 : 0.75,
                      delay: isReducedMotion ? 0 : 3.45,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="mt-6 h-px w-14 origin-center bg-royal-purple/40"
                    aria-hidden="true"
                  />
                </div>
              </motion.div>
            ) : isClock ? (
              /* Scene 05 — The Clock's Arrival (measured ticking word cadence) */
              <motion.div
                key="scene-clock"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.4 }}
                className="flex max-w-lg flex-col items-center"
              >
                <h1 className="font-cormorant text-[1.6rem] font-semibold italic leading-[1.3] text-night-violet text-balance sm:text-4xl">
                  <CadenceWordsText
                    text="“Some people watch time pass.”"
                    delay={isReducedMotion ? 0 : 1.75}
                    wordStagger={0.34}
                    variant="clock-tick"
                    reducedMotion={isReducedMotion}
                    highlightWords={['time', 'pass']}
                    highlightClassName="text-royal-purple"
                  />
                </h1>
                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.75,
                    delay: isReducedMotion ? 0 : 3.25,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-12 origin-center bg-royal-purple/35"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isPurpleDust ? (
              /* Scenes 06–07 — Philosophical quote glides in unhurriedly and STAYS visible on screen */
              <motion.div
                key="scene-purple-dust"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.45 }}
                className="flex w-full max-w-xl flex-col items-center px-1"
              >
                <h1 className="font-cormorant text-[1.52rem] font-medium italic leading-[1.34] text-pearl-white text-balance sm:text-4xl">
                  <CadenceWordsText
                    text="“But some people keep moving,"
                    delay={isReducedMotion ? 0 : 1.15}
                    wordStagger={0.24}
                    variant="momentum-glide"
                    reducedMotion={isReducedMotion}
                    highlightWords={['moving']}
                    highlightClassName="text-lavender-mist"
                  />{' '}
                  <CadenceWordsText
                    text="regardless of what time says.”"
                    delay={isReducedMotion ? 0 : 3.0}
                    wordStagger={0.26}
                    variant="momentum-glide"
                    reducedMotion={isReducedMotion}
                    className="text-lavender-mist"
                    highlightWords={['time', 'says']}
                    highlightClassName="text-pearl-white"
                  />
                </h1>

                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.85,
                    delay: isReducedMotion ? 0 : 4.75,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-14 origin-center bg-soft-violet/45"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isForest ? (
              /* Scene 08 — The Purple Forest (clean poetic line, no Act tag) */
              <motion.div
                key="scene-forest"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.45 }}
                className="flex max-w-lg flex-col items-center px-1"
              >
                <h1 className="font-cormorant text-[1.52rem] font-medium italic leading-[1.34] text-pearl-white text-balance sm:text-4xl">
                  <CadenceWordsText
                    text={currentScene.subtitle}
                    delay={isReducedMotion ? 0 : 2.35}
                    wordStagger={0.16}
                    variant="forest-breeze"
                    reducedMotion={isReducedMotion}
                    highlightWords={['violet', 'awakens']}
                    highlightClassName="text-lavender-mist"
                  />
                </h1>
                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.75,
                    delay: isReducedMotion ? 0 : 3.25,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-12 origin-center bg-soft-violet/40"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isLake ? (
              /* Scene 09 — The Lake Awakening */
              <motion.div
                key="scene-lake"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.45 }}
                className="flex max-w-lg flex-col items-center px-1"
              >
                <h1 className="font-cormorant text-[1.52rem] font-medium italic leading-[1.34] text-pearl-white text-balance sm:text-4xl">
                  <CadenceWordsText
                    text={currentScene.subtitle}
                    delay={isReducedMotion ? 0 : 4.5}
                    wordStagger={0.16}
                    variant="lake-ripple"
                    reducedMotion={isReducedMotion}
                    highlightWords={['purple', 'water']}
                    highlightClassName="text-lavender-mist"
                  />
                </h1>
                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.75,
                    delay: isReducedMotion ? 0 : 5.15,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-12 origin-center bg-soft-violet/40"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isPortrait ? (
              /* Scenes 10–11 — The Three Portraits (appears after all 3 portraits arrive & begin shape choreography) */
              <motion.div
                key="scene-portrait"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.45 }}
                className="flex max-w-lg flex-col items-center px-1"
              >
                <h1 className="font-cormorant text-[1.52rem] font-medium italic leading-[1.34] text-pearl-white text-balance sm:text-4xl">
                  <CadenceWordsText
                    text={currentScene.subtitle}
                    delay={isReducedMotion ? 0 : 3.9}
                    wordStagger={0.16}
                    variant="lake-ripple"
                    reducedMotion={isReducedMotion}
                    highlightWords={['moments', 'violet', 'light']}
                    highlightClassName="text-lavender-mist"
                  />
                </h1>
                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.75,
                    delay: isReducedMotion ? 0 : 4.85,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-12 origin-center bg-soft-violet/40"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isPurplePearl ? (
              /* Scenes 12–13 — Primary Identity Reveal: GIFTIE XO · THE PURPLE PEARL */
              <motion.div
                key="scene-purple-pearl"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.4 }}
                className="flex w-full max-w-xl flex-col items-center px-1"
              >
                <h1 className="font-playfair text-[1.95rem] font-medium tracking-[0.14em] text-pearl-white sm:text-5xl">
                  <KineticScatterText
                    text="GIFTIE XO"
                    delay={isReducedMotion ? 0 : 1.3}
                    charStagger={0.055}
                    scatterProgress={sceneDissolve}
                    reducedMotion={isReducedMotion}
                    spread={1.1}
                    breathe
                  />
                </h1>

                <p className="mt-1.5 font-cormorant text-sm font-semibold tracking-[0.3em] uppercase text-lavender-mist sm:text-base">
                  <TypewriterPearlText
                    text="THE PURPLE PEARL"
                    startDelaySec={isReducedMotion ? 0 : 2.15}
                    charIntervalMs={56}
                    scatterProgress={sceneDissolve}
                    reducedMotion={isReducedMotion}
                    cursorColorClass="bg-lavender-mist"
                    spread={0.95}
                  />
                </p>

                <div
                  className="mt-3 max-w-lg font-cormorant text-[1.22rem] italic leading-[1.38] text-pearl-white/95 text-balance sm:text-2xl"
                  style={{ opacity: Math.max(0, 1 - sceneDissolve * 1.2) }}
                >
                  <CadenceWordsText
                    text="“Every journey has a story, every story has someone who refuses to stop.”"
                    delay={isReducedMotion ? 0 : 3.3}
                    wordStagger={0.16}
                    variant="momentum-glide"
                    reducedMotion={isReducedMotion}
                    highlightWords={['story', 'refuses', 'stop']}
                    highlightClassName="text-lavender-mist"
                  />
                </div>

                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{
                    scaleX: Math.max(0, 1 - sceneDissolve),
                    opacity: Math.max(0, 1 - sceneDissolve * 1.3),
                  }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.85,
                    delay: isReducedMotion ? 0 : 5.35,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-14 origin-center bg-soft-violet/45"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isMonument ? (
              /* Scenes 14–15 — Ancient Wooden Monument Quote Engraving */
              <motion.div
                key="scene-monument"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{ duration: isReducedMotion ? 0.2 : 0.45 }}
                className="flex w-full max-w-xl flex-col items-center px-1"
              >
                <h1 className="font-cormorant text-[1.48rem] font-medium italic leading-[1.35] text-pearl-white text-balance sm:text-4xl">
                  <CadenceWordsText
                    text="“Don't watch the clock; do what it does."
                    delay={isReducedMotion ? 0 : 2.8}
                    wordStagger={0.22}
                    variant="clock-tick"
                    reducedMotion={isReducedMotion}
                    highlightWords={['clock', 'does']}
                    highlightClassName="text-lavender-mist"
                  />
                </h1>

                <p className="mt-2 font-playfair text-2xl font-medium tracking-[0.06em] text-lavender-mist sm:text-4xl">
                  <TypewriterPearlText
                    text="Keep going.”"
                    startDelaySec={isReducedMotion ? 0 : 4.85}
                    charIntervalMs={68}
                    scatterProgress={sceneDissolve}
                    reducedMotion={isReducedMotion}
                    cursorColorClass="bg-pearl-white"
                  />
                </p>

                <motion.div
                  initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
                  animate={{ scaleX: 1, opacity: 1 - sceneDissolve }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.8,
                    delay: isReducedMotion ? 0 : 5.8,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="mt-4 h-px w-14 origin-center bg-soft-violet/45"
                  aria-hidden="true"
                />
              </motion.div>
            ) : isCloset ? (
              /* Scene 10 (Architecture Update) — Memory Closet final message after doors close */
              <motion.div
                key="scene-closet"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 - sceneDissolve }}
                exit={{ opacity: 0 }}
                transition={{
                  duration: isReducedMotion ? 0.2 : 0.6,
                  delay: isReducedMotion ? 0 : 9.3,
                }}
                className="flex w-full max-w-lg flex-col items-center space-y-3.5 px-2 sm:space-y-4"
              >
                <p className="font-cormorant text-[1.3rem] font-medium leading-[1.38] text-lavender-mist text-balance sm:text-2xl">
                  <CadenceWordsText
                    text="Some people have clothes in their closets."
                    delay={isReducedMotion ? 0 : 9.45}
                    wordStagger={0.14}
                    variant="lake-ripple"
                    reducedMotion={isReducedMotion}
                  />
                </p>

                <p className="font-cormorant text-[1.5rem] font-semibold italic text-pearl-white sm:text-3xl">
                  <TypewriterPearlText
                    text="But hers?"
                    startDelaySec={isReducedMotion ? 0 : 11.1}
                    charIntervalMs={72}
                    reducedMotion={isReducedMotion}
                    cursorColorClass="bg-lavender-mist"
                  />
                </p>

                <p className="font-cormorant text-[1.32rem] font-medium leading-[1.4] text-pearl-white text-balance sm:text-2xl">
                  <CadenceWordsText
                    text="Hers is filled with words, memories, little moments and stories worth keeping."
                    delay={isReducedMotion ? 0 : 12.15}
                    wordStagger={0.14}
                    variant="momentum-glide"
                    reducedMotion={isReducedMotion}
                    highlightWords={['words', 'memories', 'moments', 'stories']}
                    highlightClassName="text-lavender-mist"
                  />
                </p>

                <p className="font-cormorant text-[1.3rem] italic leading-[1.4] text-lavender-mist text-balance sm:text-2xl">
                  <CadenceWordsText
                    text="Because some things are too beautiful to simply forget."
                    delay={isReducedMotion ? 0 : 14.2}
                    wordStagger={0.14}
                    variant="forest-breeze"
                    reducedMotion={isReducedMotion}
                    highlightWords={['beautiful', 'forget']}
                    highlightClassName="text-pearl-white"
                  />
                </p>

                <motion.div
                  initial={isReducedMotion ? false : { opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{
                    duration: isReducedMotion ? 0.15 : 0.85,
                    delay: isReducedMotion ? 0 : 15.85,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="flex items-center gap-2.5 pt-2"
                >
                  <span className="font-playfair text-xl font-semibold tracking-[0.16em] text-pearl-white sm:text-2xl">
                    GIFTIE XO.
                  </span>
                  <motion.span
                    animate={isReducedMotion ? undefined : { scale: [1, 1.2, 1] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="inline-flex"
                  >
                    <Heart
                      className="h-5 w-5 fill-soft-violet text-lavender-mist"
                      aria-hidden="true"
                    />
                  </motion.span>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </main>

        {/* Bottom gesture invitation & accessible progression controls */}
        <motion.footer
          initial={isAwakening && !isReducedMotion ? { opacity: 0 } : false}
          animate={{
            opacity: 1 - Math.max(awakeningDissolve, welcomeDissolve, sceneDissolve) * 0.85,
          }}
          transition={{
            duration: isReducedMotion ? 0.15 : 0.85,
            delay: isAwakening && !isReducedMotion ? 4.4 : 0,
          }}
          className={`mx-auto flex w-full max-w-xl flex-col items-center gap-3.5 pb-1 ${shadowClass}`}
        >
          {!isFarewell && currentScene.interactionPrompt && (
            <motion.div
              key={`prompt-${currentScene.id}`}
              initial={{ opacity: 0, y: isReducedMotion ? 0 : 6 }}
              animate={
                isIdlePromptVisible && !isReducedMotion
                  ? { opacity: [0.78, 1, 0.78], x: [0, -10, 0] }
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
                      delay: promptDelay,
                      ease: [0.16, 1, 0.3, 1],
                    }
              }
              className={`flex items-center gap-2.5 text-center font-inter text-[13px] font-medium tracking-[0.05em] sm:text-sm ${textSecondary}`}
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
                <ArrowLeft
                  className={`h-4 w-4 shrink-0 ${isLight ? 'text-royal-purple' : 'text-lavender-mist'}`}
                />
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

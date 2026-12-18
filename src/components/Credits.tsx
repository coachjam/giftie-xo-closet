'use client';

import { Heart, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { CadenceWordsText, TypewriterPearlText } from '@/src/components/CinematicText';
import { BRAND_IDENTITY } from '@/src/config/experience';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Scenes 17–18 — Closing farewell message and creator credits in pearl-white stillness.
 * Enters crisply as the purple world dissolves so the transition from Closet feels immediate.
 */
export function Credits() {
  const { restart } = useScene();
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);

  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        duration: isReducedMotion ? 0.15 : 0.45,
        delay: isReducedMotion ? 0 : 0.22,
      }}
      className="pointer-events-auto mx-auto flex max-w-xl flex-col items-center px-3 text-center text-night-violet [text-shadow:0_1px_14px_rgba(253,251,255,0.92)]"
      aria-label="Closing message and credits"
    >
      <p className="font-cormorant text-[1.75rem] font-medium leading-[1.22] text-balance text-night-violet sm:text-5xl">
        <TypewriterPearlText
          text="Thank you for visiting my closet."
          startDelaySec={isReducedMotion ? 0 : 0.32}
          charIntervalMs={28}
          reducedMotion={isReducedMotion}
          cursorColorClass="bg-royal-purple/75"
        />
      </p>

      <motion.p
        initial={isReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: isReducedMotion ? 0.15 : 0.55,
          delay: isReducedMotion ? 0 : 1.3,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="mt-4 font-inter text-sm tracking-wide text-deep-purple/90 sm:mt-5"
      >
        An experience created especially for
      </motion.p>

      <motion.div
        initial={isReducedMotion ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          duration: isReducedMotion ? 0.15 : 0.6,
          delay: isReducedMotion ? 0 : 1.6,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="mt-2 flex items-center gap-2.5"
      >
        <span className="font-playfair text-2xl font-semibold tracking-[0.12em] text-deep-purple sm:text-3xl">
          GIFTIE XO
        </span>
        <motion.span
          animate={isReducedMotion ? undefined : { scale: [1, 1.18, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex"
        >
          <Heart
            className="h-5 w-5 fill-royal-purple text-royal-purple"
            aria-hidden="true"
          />
        </motion.span>
      </motion.div>

      <motion.div
        initial={isReducedMotion ? false : { scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={{
          duration: isReducedMotion ? 0.15 : 0.55,
          delay: isReducedMotion ? 0 : 1.9,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="my-6 h-px w-16 origin-center bg-soft-violet/70 sm:my-7"
        aria-hidden="true"
      />

      <motion.div
        initial={isReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: isReducedMotion ? 0.15 : 0.65,
          delay: isReducedMotion ? 0 : 2.1,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="space-y-1.5 text-deep-purple/90"
      >
        <p className="font-cormorant text-lg italic sm:text-xl">
          <CadenceWordsText
            text={BRAND_IDENTITY.closingStatement}
            delay={isReducedMotion ? 0 : 2.15}
            wordStagger={0.08}
            variant="lake-ripple"
            reducedMotion={isReducedMotion}
          />
        </p>
        <p className="pt-2 font-inter text-xs font-medium tracking-[0.2em] uppercase text-deep-purple/75">
          Developed by
        </p>
        <p className="font-playfair text-xl font-semibold tracking-[0.1em] text-night-violet">
          {BRAND_IDENTITY.creatorName}
        </p>
        <p className="font-inter text-xs font-semibold tracking-[0.28em] text-royal-purple">
          {BRAND_IDENTITY.creatorMonogram}
        </p>
      </motion.div>

      <motion.button
        type="button"
        data-no-swipe="true"
        onClick={() => void restart()}
        initial={isReducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: isReducedMotion ? 0.15 : 0.55,
          delay: isReducedMotion ? 0 : 2.6,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full border border-royal-purple/35 bg-pearl-white/95 px-5 py-2.5 font-inter text-xs font-medium tracking-wide text-deep-purple transition-colors duration-200 hover:border-royal-purple hover:bg-lavender-mist/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple whitespace-nowrap sm:mt-8"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Return to Beginning</span>
      </motion.button>
    </motion.section>
  );
}

'use client';

import { Heart, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { BRAND_IDENTITY } from '@/src/config/experience';
import { useScene } from '@/src/hooks/useScene';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Closing farewell message and creator credits for the final pearl-white state.
 */
export function Credits() {
  const { restart } = useScene();
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);

  return (
    <motion.section
      initial={{ opacity: 0, y: isReducedMotion ? 0 : 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: isReducedMotion ? 0.2 : 0.85, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-auto mx-auto flex max-w-xl flex-col items-center text-center text-night-violet"
      aria-label="Closing message and credits"
    >
      <p className="font-cormorant text-3xl font-medium leading-tight text-balance text-night-violet sm:text-5xl">
        Thank you for visiting my closet.
      </p>

      <p className="mt-5 font-inter text-sm tracking-wide text-deep-purple/80">
        An experience created especially for
      </p>

      <div className="mt-2 flex items-center gap-2.5">
        <span className="font-playfair text-2xl font-medium tracking-[0.12em] text-deep-purple sm:text-3xl">
          GIFTIE XO
        </span>
        <Heart
          className="h-4 w-4 fill-royal-purple text-royal-purple"
          aria-hidden="true"
        />
      </div>

      <div className="my-8 h-px w-16 bg-soft-violet/60" aria-hidden="true" />

      <div className="space-y-1.5 text-deep-purple/85">
        <p className="font-cormorant text-base italic sm:text-lg">
          {BRAND_IDENTITY.closingStatement}
        </p>
        <p className="pt-2 font-inter text-xs tracking-[0.18em] text-deep-purple/65">
          Developed by
        </p>
        <p className="font-playfair text-lg font-medium tracking-[0.1em] text-night-violet">
          {BRAND_IDENTITY.creatorName}
        </p>
        <p className="font-inter text-xs font-medium tracking-[0.26em] text-royal-purple">
          {BRAND_IDENTITY.creatorMonogram}
        </p>
      </div>

      <button
        type="button"
        data-no-swipe="true"
        onClick={() => void restart()}
        className="mt-9 inline-flex min-h-11 items-center gap-2 rounded-full border border-royal-purple/30 bg-pearl-white px-5 py-2.5 font-inter text-xs font-medium tracking-wide text-deep-purple transition-colors duration-200 hover:border-royal-purple hover:bg-lavender-mist/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-purple whitespace-nowrap"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Return to Beginning</span>
      </button>
    </motion.section>
  );
}

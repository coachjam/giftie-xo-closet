'use client';

import { AnimatePresence, motion } from 'motion/react';
import { BRAND_IDENTITY } from '@/src/config/experience';
import { useExperienceStore } from '@/src/store/useExperienceStore';

/**
 * Restrained pearl-white loading veil displayed strictly while the experience
 * initializes or loads boot-critical resources.
 */
export function LoadingExperience() {
  const status = useExperienceStore((state) => state.status);
  const loadingProgress = useExperienceStore((state) => state.loadingProgress);
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);

  const isVisible = status === 'INITIALIZING' || status === 'LOADING';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="loading-experience"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: isReducedMotion ? 0.15 : 0.65, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-pearl-white px-6 text-center text-night-violet"
          role="status"
          aria-live="polite"
          aria-label="Loading Giftie XO Closet"
        >
          <p className="font-playfair text-2xl font-medium tracking-[0.14em] text-night-violet sm:text-3xl">
            {BRAND_IDENTITY.title}
          </p>
          <p className="mt-2 font-cormorant text-base italic tracking-wide text-deep-purple/80 sm:text-lg">
            {BRAND_IDENTITY.subtitle}
          </p>

          <div className="mt-8 h-px w-40 overflow-hidden bg-lavender-mist">
            <div
              className="h-full origin-left bg-royal-purple transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${Math.max(0.08, loadingProgress)})` }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

interface WordSegment {
  word: string;
  startIndex: number;
}

/**
 * Pure helper computing word segments with global character start offsets
 * (avoids mutating loop variables inside JSX render callbacks).
 */
function splitWordsWithOffsets(text: string): WordSegment[] {
  const words = text.split(' ');
  const segments: WordSegment[] = [];
  let offset = 0;

  for (const word of words) {
    segments.push({ word, startIndex: offset });
    offset += word.length + 1;
  }

  return segments;
}

/**
 * Deterministic pseudo-random helper so each character/word scatters along a
 * repeatable, organic trajectory without triggering impure-render issues.
 */
function seededSigned(index: number, salt: number): number {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function getScatterTransform(
  index: number,
  total: number,
  progress: number,
  reducedMotion: boolean,
  spread = 1,
): { transform: string; opacity: number; filter: string } {
  if (progress <= 0.002) {
    return { transform: 'none', opacity: 1, filter: 'none' };
  }
  if (reducedMotion) {
    return {
      transform: 'none',
      opacity: Math.max(0, 1 - progress),
      filter: 'none',
    };
  }

  const centerBias = total > 1 ? (index / (total - 1)) * 2 - 1 : 0;
  const delayFactor = Math.abs(seededSigned(index, 3)) * 0.24;
  const p = Math.min(Math.max((progress - delayFactor) / (1 - delayFactor), 0), 1);
  const eased = p * p * (3 - 2 * p);

  const driftX = (centerBias * 64 + seededSigned(index, 11) * 48) * spread * eased;
  const driftY = (-32 + seededSigned(index, 23) * 62) * spread * eased;
  const rot = (seededSigned(index, 37) * 42 + centerBias * 18) * eased;
  const scale = 1 + (0.18 + seededSigned(index, 53) * 0.25) * eased;
  const blurPx = (eased * 4.5).toFixed(2);

  return {
    transform: `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
    opacity: Math.max(0, 1 - Math.pow(eased, 1.15)),
    filter: eased > 0.04 ? `blur(${blurPx}px)` : 'none',
  };
}

interface KineticScatterTextProps {
  text: string;
  delay?: number;
  charStagger?: number;
  scatterProgress?: number;
  reducedMotion: boolean;
  className?: string;
  spread?: number;
  /** Subtle ambient pearl breathing glow after characters settle. */
  breathe?: boolean;
}

/**
 * Character-level luminous convergence + radial particle-scatter exit.
 * Used for Scene 01 (Awakening) so the first scene's typography scatters into
 * drifting violet glyphs harmoniously alongside its 3D particle burst.
 */
export function KineticScatterText({
  text,
  delay = 0,
  charStagger = 0.042,
  scatterProgress = 0,
  reducedMotion,
  className = '',
  spread = 1,
  breathe = false,
}: KineticScatterTextProps) {
  const segments = splitWordsWithOffsets(text);
  const totalChars = text.length;

  return (
    <span className={`inline-flex flex-wrap items-center justify-center ${className}`}>
      {segments.map(({ word, startIndex }, wordIdx) => (
        <span
          key={`${word}-${wordIdx}`}
          className="inline-flex whitespace-nowrap"
          style={{ marginRight: wordIdx < segments.length - 1 ? '0.28em' : undefined }}
        >
          {Array.from(word).map((char, charIdx) => {
            const globalIdx = startIndex + charIdx;
            const scatter = getScatterTransform(
              globalIdx,
              totalChars,
              scatterProgress,
              reducedMotion,
              spread,
            );
            const enterX = reducedMotion ? 0 : seededSigned(globalIdx, 7) * 14;
            const enterY = reducedMotion ? 0 : 12 + Math.abs(seededSigned(globalIdx, 13)) * 10;

            return (
              <span
                key={`${char}-${globalIdx}`}
                className="inline-block will-change-transform"
                style={scatter}
              >
                <motion.span
                  className="inline-block"
                  initial={
                    reducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, x: enterX, y: enterY, scale: 0.86, filter: 'blur(5px)' }
                  }
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : breathe
                        ? {
                            opacity: [0, 1, 0.88, 1],
                            x: 0,
                            y: [enterY, 0, -1.5, 0],
                            scale: 1,
                            filter: 'blur(0px)',
                          }
                        : { opacity: 1, x: 0, y: 0, scale: 1, filter: 'blur(0px)' }
                  }
                  transition={
                    reducedMotion
                      ? { duration: 0.15 }
                      : {
                          duration: 0.85,
                          delay: delay + globalIdx * charStagger,
                          ease: [0.16, 1, 0.3, 1],
                        }
                  }
                >
                  {char}
                </motion.span>
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

interface TypewriterPearlTextProps {
  text: string;
  startDelaySec?: number;
  charIntervalMs?: number;
  scatterProgress?: number;
  reducedMotion: boolean;
  className?: string;
  showCursor?: boolean;
  cursorColorClass?: string;
  spread?: number;
}

/**
 * Creative typewriter reveal with a soft luminous lavender-violet cursor beam
 * and character-by-character radial scatter on scene exit.
 */
export function TypewriterPearlText({
  text,
  startDelaySec = 0,
  charIntervalMs = 58,
  scatterProgress = 0,
  reducedMotion,
  className = '',
  showCursor = true,
  cursorColorClass = 'bg-royal-purple/75',
  spread = 1.05,
}: TypewriterPearlTextProps) {
  const [typedCount, setTypedCount] = useState(0);
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (reducedMotion) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;
    let hideCursorTimer: ReturnType<typeof setTimeout> | null = null;

    const startTimer = setTimeout(() => {
      setTypedCount(0);
      setIsTyping(true);
      let count = 0;

      intervalId = setInterval(() => {
        count += 1;
        setTypedCount(count);
        if (count >= text.length) {
          if (intervalId) clearInterval(intervalId);
          hideCursorTimer = setTimeout(() => setIsTyping(false), 650);
        }
      }, charIntervalMs);
    }, startDelaySec * 1000);

    return () => {
      clearTimeout(startTimer);
      if (intervalId) clearInterval(intervalId);
      if (hideCursorTimer) clearTimeout(hideCursorTimer);
    };
  }, [text, startDelaySec, charIntervalMs, reducedMotion]);

  const effectiveCount = reducedMotion ? text.length : typedCount;
  const effectiveTyping = reducedMotion ? false : isTyping;
  const segments = splitWordsWithOffsets(text);
  const totalChars = text.length;

  return (
    <span className={`inline-flex flex-wrap items-center justify-center ${className}`}>
      {segments.map(({ word, startIndex }, wordIdx) => (
        <span
          key={`${word}-${wordIdx}`}
          className="inline-flex whitespace-nowrap"
          style={{ marginRight: wordIdx < segments.length - 1 ? '0.28em' : undefined }}
        >
          {Array.from(word).map((char, charIdx) => {
            const globalIdx = startIndex + charIdx;
            const isRevealed = globalIdx < effectiveCount;
            const isLatestTyped = effectiveTyping && globalIdx === effectiveCount - 1;
            const scatter = getScatterTransform(
              globalIdx,
              totalChars,
              scatterProgress,
              reducedMotion,
              spread,
            );

            return (
              <span
                key={`${char}-${globalIdx}`}
                className="relative inline-block will-change-transform"
                style={scatter}
              >
                <motion.span
                  className="inline-block"
                  initial={false}
                  animate={
                    isRevealed
                      ? {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          filter: 'blur(0px)',
                        }
                      : {
                          opacity: 0,
                          y: reducedMotion ? 0 : 6,
                          scale: reducedMotion ? 1 : 0.9,
                          filter: reducedMotion ? 'blur(0px)' : 'blur(3px)',
                        }
                  }
                  transition={{
                    duration: reducedMotion ? 0.08 : 0.28,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  {char}
                </motion.span>

                {showCursor && !reducedMotion && isLatestTyped && scatterProgress < 0.02 && (
                  <motion.span
                    aria-hidden="true"
                    animate={{ opacity: [1, 0.2, 1] }}
                    transition={{ duration: 0.65, repeat: Infinity, ease: 'easeInOut' }}
                    className={`pointer-events-none absolute -right-[0.12em] top-[12%] h-[76%] w-[2px] rounded-full ${cursorColorClass}`}
                  />
                )}
              </span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

interface CadenceWordsTextProps {
  text: string;
  delay?: number;
  wordStagger?: number;
  variant: 'clock-tick' | 'momentum-glide' | 'forest-breeze' | 'lake-ripple';
  reducedMotion: boolean;
  className?: string;
  highlightWords?: readonly string[];
  highlightClassName?: string;
}

/**
 * Expressive word-level choreography tailored to each Act's narrative physics:
 * - clock-tick: crisp, measured beat-by-beat cadence matching the antique clock.
 * - momentum-glide: forward horizontal motion drift matching the surging purple dust.
 * - forest-breeze: gentle rising canopy float with continuous subtle breeze breath.
 * - lake-ripple: symmetric center-outward emergence mirroring concentric water ripples.
 */
export function CadenceWordsText({
  text,
  delay = 0,
  wordStagger = 0.22,
  variant,
  reducedMotion,
  className = '',
  highlightWords = [],
  highlightClassName = 'text-lavender-mist',
}: CadenceWordsTextProps) {
  const words = text.split(' ');
  const mid = (words.length - 1) / 2;

  return (
    <span
      className={`inline-flex flex-wrap items-baseline justify-center gap-x-[0.26em] gap-y-1 ${className}`}
    >
      {words.map((word, idx) => {
        const cleanWord = word.replace(/[^a-zA-Z]/g, '').toLowerCase();
        const isHighlighted = highlightWords.includes(cleanWord);

        const orderIndex = variant === 'lake-ripple' ? Math.abs(idx - mid) : idx;
        const wordDelay = delay + orderIndex * wordStagger;

        const initialState = reducedMotion
          ? { opacity: 1 }
          : variant === 'clock-tick'
            ? { opacity: 0, y: 10, scale: 0.96, filter: 'blur(3px)' }
            : variant === 'momentum-glide'
              ? { opacity: 0, x: -16, y: 4, filter: 'blur(4px)' }
              : variant === 'forest-breeze'
                ? { opacity: 0, y: 14, rotate: -2.2, filter: 'blur(4px)' }
                : { opacity: 0, y: 8, scale: 0.92, filter: 'blur(5px)' };

        const animateState = reducedMotion
          ? { opacity: 1 }
          : variant === 'clock-tick'
            ? { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }
            : variant === 'momentum-glide'
              ? { opacity: 1, x: 0, y: 0, filter: 'blur(0px)' }
              : variant === 'forest-breeze'
                ? { opacity: 1, y: 0, rotate: 0, filter: 'blur(0px)' }
                : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' };

        return (
          <motion.span
            key={`${word}-${idx}`}
            initial={initialState}
            animate={animateState}
            transition={
              reducedMotion
                ? { duration: 0.15 }
                : {
                    duration: variant === 'clock-tick' ? 0.55 : 0.85,
                    delay: wordDelay,
                    ease: variant === 'clock-tick' ? [0.22, 1, 0.36, 1] : [0.16, 1, 0.3, 1],
                  }
            }
            className={`inline-block ${isHighlighted ? highlightClassName : ''}`}
          >
            {!reducedMotion && (variant === 'forest-breeze' || variant === 'lake-ripple') ? (
              <motion.span
                className="inline-block"
                animate={
                  variant === 'forest-breeze'
                    ? { y: [0, -2.5, 0] }
                    : { opacity: [1, 0.82, 1] }
                }
                transition={{
                  duration: variant === 'forest-breeze' ? 3.8 : 4.2,
                  delay: wordDelay + 0.9 + idx * 0.25,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              >
                {word}
              </motion.span>
            ) : (
              word
            )}
          </motion.span>
        );
      })}
    </span>
  );
}

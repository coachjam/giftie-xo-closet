'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { audioEngine } from '@/src/engine/AudioEngine';
import { useAudio } from '@/src/hooks/useAudio';
import { useSwipe } from '@/src/hooks/useSwipe';

interface SwipeControllerProps {
  children: ReactNode;
}

/**
 * Full-viewport interaction surface connecting touch, mouse drag, and keyboard
 * gestures to the centralized InteractionManager while unlocking Web Audio and
 * streaming HTMLAudio playback strictly on the visitor's deliberate gesture.
 */
export function SwipeController({ children }: SwipeControllerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { isDragging } = useSwipe(containerRef);
  const { isUnlocked, isMuted, unlockAudio } = useAudio();

  const handleUserGesture = () => {
    if (!isUnlocked || (!isMuted && audioEngine.needsGestureResume())) {
      void unlockAudio();
    }
  };

  useEffect(() => {
    const handleKeyGesture = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight' ||
        event.key === 'Enter' ||
        event.key === ' '
      ) {
        if (!isUnlocked || (!isMuted && audioEngine.needsGestureResume())) {
          void unlockAudio();
        }
      }
    };
    window.addEventListener('keydown', handleKeyGesture, { passive: true });
    return () => window.removeEventListener('keydown', handleKeyGesture);
  }, [isUnlocked, isMuted, unlockAudio]);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleUserGesture}
      onClick={handleUserGesture}
      className={`relative h-dvh w-screen overflow-hidden overscroll-none select-none touch-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      role="application"
      aria-label="Giftie XO Closet interactive storytelling experience"
    >
      {children}
    </div>
  );
}

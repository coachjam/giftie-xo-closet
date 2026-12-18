'use client';

import { useRef, type ReactNode } from 'react';
import { useAudio } from '@/src/hooks/useAudio';
import { useSwipe } from '@/src/hooks/useSwipe';

interface SwipeControllerProps {
  children: ReactNode;
}

/**
 * Full-viewport interaction surface connecting touch, mouse drag, and keyboard
 * gestures to the centralized InteractionManager.
 */
export function SwipeController({ children }: SwipeControllerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { isDragging } = useSwipe(containerRef);
  const { isUnlocked, unlockAudio } = useAudio();

  const handleFirstInteraction = () => {
    if (!isUnlocked) {
      void unlockAudio();
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handleFirstInteraction}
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

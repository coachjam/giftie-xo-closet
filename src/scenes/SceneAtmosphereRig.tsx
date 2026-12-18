'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { dampValue } from '@/src/animation/physics';
import { experienceController } from '@/src/engine/ExperienceController';
import type { SceneComponentProps } from '@/src/types/scene';

interface SceneAtmosphereRigProps extends SceneComponentProps {
  children?: ReactNode;
}

/**
 * Shared 3D scene structural wrapper.
 *
 * Connects each scene module to the centralized ExperienceController lifecycle,
 * configures its atmospheric lighting rig, and applies damped horizontal drag
 * responsiveness without preempting future phase-specific 3D content.
 */
export function SceneAtmosphereRig({
  definition,
  isActive,
  dragProgress,
  reducedMotion,
  children,
}: SceneAtmosphereRigProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { atmosphere } = definition;

  useEffect(() => {
    experienceController.registerScene(definition.id, {
      onPrepare: () => undefined,
      onEnter: () => undefined,
      onExit: () => undefined,
      onDispose: () => undefined,
    });
  }, [definition.id]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const targetX = reducedMotion ? 0 : -dragProgress * 1.1;
    group.position.x = dampValue(group.position.x, targetX, reducedMotion ? 16 : 6, delta);
  });

  if (!isActive) {
    return null;
  }

  return (
    <group ref={groupRef} name={`scene-${definition.id}`}>
      <hemisphereLight
        args={[
          atmosphere.hemisphereSkyHex,
          atmosphere.hemisphereGroundHex,
          atmosphere.hemisphereIntensity,
        ]}
      />
      <directionalLight
        position={[4, 6, 5]}
        color={atmosphere.keyLightHex}
        intensity={atmosphere.keyLightIntensity}
      />
      {children}
    </group>
  );
}

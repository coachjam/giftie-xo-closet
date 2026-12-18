'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { resetSceneCameraOffset, setSceneCameraOffset } from '@/src/animation/camera';
import {
  createAtmosphericDustField,
  disposeAtmosphericDustField,
  type AtmosphericDustFieldResources,
} from '@/src/animation/particles';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import { PurpleForestEnvironment } from '@/src/scenes/shared/PurpleForestEnvironment';
import {
  PurpleLakeSurface,
  type LakeSurfaceControlState,
} from '@/src/scenes/shared/PurpleLakeSurface';
import type { SceneComponentProps } from '@/src/types/scene';

const FOREST_TIMELINE_ID = 'forest:reveal-journey';

interface ForestFlightState {
  camPosZ: number;
  camPosY: number;
  camTargetZ: number;
  camFov: number;
  curtainOpacity: number;
  butterflyVis: number;
  distantLakeReflection: number;
}

const FOREST_BUTTERFLIES: ReadonlyArray<{
  id: string;
  anchor: [number, number, number];
  scale: number;
  phaseOffset: number;
  highOnly?: boolean;
}> = [
  // Foreground crossing butterfly gliding across the camera plane
  { id: 'bf-foreground', anchor: [0.85, 0.85, 3.9], scale: 0.44, phaseOffset: 0.55 },
  // Mid-left violet canopy glider
  { id: 'bf-mid-left', anchor: [-2.15, 1.55, 0.8], scale: 0.48, phaseOffset: 2.15 },
  // Mid-right pathway guide leading toward the distant lake
  { id: 'bf-mid-right', anchor: [1.75, 1.15, -2.2], scale: 0.5, phaseOffset: 3.75 },
  // Deeper sanctuary scout near the lake horizon
  { id: 'bf-deep-scout', anchor: [-0.85, 1.35, -5.6], scale: 0.52, phaseOffset: 5.1, highOnly: true },
  // High sunbeam dancer floating through the diagonal light shafts
  { id: 'bf-canopy', anchor: [0.55, 2.5, -2.8], scale: 0.42, phaseOffset: 1.35, highOnly: true },
];

interface DustCurtainRig {
  resources: AtmosphericDustFieldResources;
  points: THREE.Points;
}

function updateDustCurtain(
  rig: DustCurtainRig,
  elapsed: number,
  pixelRatio: number,
  opacity: number,
  drag: number,
  curtainDriftZ: number,
): void {
  rig.resources.material.uniforms.uTime.value = elapsed;
  rig.resources.material.uniforms.uPixelRatio.value = pixelRatio;
  rig.resources.material.uniforms.uOpacity.value = opacity;
  rig.resources.material.uniforms.uDrag.value = drag;
  rig.points.position.z = curtainDriftZ;
  rig.points.visible = opacity > 0.01;
}

/**
 * Scene 08 — The Forest Reveal (Act III · The Purple World).
 *
 * The purple particle curtain from Scene 07 parts and transforms symbolically
 * into glowing purple butterflies as the camera glides slowly down an enchanted
 * purple forest corridor toward a shimmering distant violet lake.
 */
export function ForestScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const { gl } = useThree();

  const dustHostRef = useRef<THREE.Group>(null);
  const dustRigRef = useRef<DustCurtainRig | null>(null);
  const elapsedRef = useRef(0);

  const butterflyVisRef = useRef(reducedMotion ? 1 : 0);
  const flightRef = useRef<ForestFlightState>({
    camPosZ: reducedMotion ? -1.4 : 2.2,
    camPosY: reducedMotion ? 0 : 0.36,
    camTargetZ: reducedMotion ? -4.2 : -1.2,
    camFov: reducedMotion ? -1.5 : 3.0,
    curtainOpacity: reducedMotion ? 0.16 : 0.82,
    butterflyVis: reducedMotion ? 1 : 0,
    distantLakeReflection: reducedMotion ? 1.1 : 0.72,
  });

  const distantLakeCtrlRef = useRef<LakeSurfaceControlState>({
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -17.5,
    reflectionIntensity: 0.9,
    opacity: 1,
  });

  // Entry purple-dust curtain that parts into luminous ambient sanctuary air
  useEffect(() => {
    const host = dustHostRef.current;
    if (!host) return;

    const requestedCount = qualityProfile === 'HIGH' ? 420 : qualityProfile === 'BALANCED' ? 280 : 150;
    const resources = createAtmosphericDustField({
      mode: 'clock-drift',
      requestedCount,
      profile: qualityProfile,
      reducedMotion,
      primaryColorHex: COLOR_PALETTE.softViolet,
      secondaryColorHex: COLOR_PALETTE.lavenderMist,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(resources.geometry, resources.material);
    points.name = 'forest-entry-dust-points';
    points.position.set(0, 1.2, 4.2);

    host.add(points);
    dustRigRef.current = { resources, points };

    return () => {
      host.remove(points);
      disposeAtmosphericDustField(resources);
      dustRigRef.current = null;
    };
  }, [qualityProfile, reducedMotion]);

  // GSAP Scene 08 meditative forward forest glide & butterfly awakening
  useEffect(() => {
    const state = flightRef.current;

    if (reducedMotion) {
      state.camPosZ = -1.4;
      state.camPosY = 0;
      state.camTargetZ = -4.2;
      state.camFov = -1.5;
      state.curtainOpacity = 0.16;
      state.butterflyVis = 1;
      state.distantLakeReflection = 1.1;
      butterflyVisRef.current = 1;
      setSceneCameraOffset(0, 0, -1.4, 0, 0, -4.2, -1.5);
      return () => {
        resetSceneCameraOffset();
      };
    }

    state.camPosZ = 2.2;
    state.camPosY = 0.36;
    state.camTargetZ = -1.2;
    state.camFov = 3.0;
    state.curtainOpacity = 0.82;
    state.butterflyVis = 0;
    state.distantLakeReflection = 0.72;
    butterflyVisRef.current = 0;

    const tl = createManagedTimeline({
      id: FOREST_TIMELINE_ID,
      sceneId: 'forest',
    });

    // 1. Part the incoming purple dust veil from Scene 07 (0.0s -> 1.65s)
    tl.to(
      state,
      {
        curtainOpacity: 0.22,
        duration: 1.65,
        ease: 'power2.out',
      },
      0,
    );

    // 2. Transform the parting dust into returning glowing purple butterflies (0.55s -> 2.15s)
    tl.to(
      state,
      {
        butterflyVis: 1,
        duration: 1.6,
        ease: 'power2.out',
      },
      0.55,
    );

    // 3. Slow meditative forward travel through the purple trees toward the distant lake
    tl.to(
      state,
      {
        camPosZ: -2.25,
        camPosY: -0.08,
        camTargetZ: -5.2,
        camFov: -2.2,
        distantLakeReflection: 1.18,
        duration: 6.8,
        ease: 'sine.inOut',
      },
      0,
    );

    return () => {
      killTimeline(FOREST_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = flightRef.current;
    butterflyVisRef.current = state.butterflyVis;

    // Gentle organic walking sway + smooth forward glide into LakeScene on exit
    const swayX = reducedMotion ? 0 : Math.sin(t * 0.38) * 0.24;
    const swayY = reducedMotion ? 0 : Math.cos(t * 0.52) * 0.08;
    const dragPanX = reducedMotion ? 0 : -dragProgress * 0.65;
    const exitAdvanceZ = reducedMotion ? 0 : -transitionProgress * 3.2;

    setSceneCameraOffset(
      swayX + dragPanX,
      state.camPosY + swayY,
      state.camPosZ + exitAdvanceZ,
      swayX * 0.45 + dragPanX * 0.3,
      swayY * 0.35 - transitionProgress * 0.35,
      state.camTargetZ + exitAdvanceZ * 0.75,
      state.camFov - transitionProgress * 2.0,
    );

    const lakeCtrl = distantLakeCtrlRef.current;
    lakeCtrl.reflectionIntensity = state.distantLakeReflection;
    lakeCtrl.opacity = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.4;

    const dustRig = dustRigRef.current;
    if (dustRig) {
      const exitFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.0, 0.55);
      const driftZ = reducedMotion ? 2.5 : 4.2 - Math.min(t * 0.8, 3.6);
      updateDustCurtain(
        dustRig,
        t,
        Math.min(gl.getPixelRatio(), 2),
        state.curtainOpacity * exitFade,
        dragProgress,
        driftZ,
      );
    }
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.5, 1.0) * 0.6;
  const visibleButterflies =
    qualityProfile === 'LITE'
      ? FOREST_BUTTERFLIES.filter((bf) => !bf.highOnly)
      : FOREST_BUTTERFLIES;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Soft moonlit lavender lighting sculpting the forest corridor & distant lake */}
      <pointLight
        position={[0, 5.4, 1.8]}
        intensity={1.55}
        distance={22}
        decay={1.8}
        color={COLOR_PALETTE.lavenderMist}
      />
      <pointLight
        position={[0, 2.4, -13.5]}
        intensity={2.1}
        distance={28}
        decay={1.6}
        color={COLOR_PALETTE.softViolet}
      />

      {/* Lush undulating purple forest avenue with swaying canopies, flowers & fireflies */}
      <PurpleForestEnvironment
        variant="corridor"
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        fadeMultiplier={worldFade}
      />

      {/* Shimmering distant purple lake emerging at the end of the forest path */}
      <PurpleLakeSurface
        position={[0, -1.32, -18.2]}
        size={[26, 20]}
        controlRef={distantLakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      {/* Parting purple dust veil transforming into luminous sanctuary air */}
      <group ref={dustHostRef} name="forest-entry-dust-curtain" />

      {/* Returning glowing purple butterflies (including foreground crossing) */}
      {visibleButterflies.map((bf) => (
        <PurpleButterflyMotif
          key={bf.id}
          anchor={bf.anchor}
          scale={bf.scale}
          visibilityRef={butterflyVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={bf.phaseOffset}
        />
      ))}
    </SceneAtmosphereRig>
  );
}

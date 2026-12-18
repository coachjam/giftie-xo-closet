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

const LAKE_TIMELINE_ID = 'lake:awakening-sequence';

interface LakeChoreographyState {
  camPosX: number;
  camPosY: number;
  camPosZ: number;
  camTargetX: number;
  camTargetY: number;
  camTargetZ: number;
  camFov: number;
  heroX: number;
  heroY: number;
  heroZ: number;
  heroRotY: number;
  heroVis: number;
  ambientButterflyVis: number;
  eventRipple: number;
  rippleOriginX: number;
  rippleOriginZ: number;
  reflectionIntensity: number;
}

const LAKESHORE_BUTTERFLIES: ReadonlyArray<{
  id: string;
  anchor: [number, number, number];
  scale: number;
  phaseOffset: number;
  highOnly?: boolean;
}> = [
  { id: 'lake-bf-left', anchor: [-3.4, 1.35, -3.2], scale: 0.44, phaseOffset: 1.2 },
  { id: 'lake-bf-right', anchor: [3.2, 1.5, -4.5], scale: 0.46, phaseOffset: 3.4 },
  { id: 'lake-bf-far', anchor: [-1.1, 1.7, -8.8], scale: 0.42, phaseOffset: 5.0, highOnly: true },
];

function applyHeroButterflyTransform(
  group: THREE.Group,
  state: LakeChoreographyState,
  elapsed: number,
  reducedMotion: boolean,
): void {
  const hoverY = reducedMotion ? 0 : Math.sin(elapsed * 2.2) * 0.06;
  group.position.set(state.heroX, state.heroY + hoverY, state.heroZ);
  group.rotation.y = state.heroRotY;
}

interface LakeMistRig {
  resources: AtmosphericDustFieldResources;
  points: THREE.Points;
}

function updateLakeMist(
  rig: LakeMistRig,
  elapsed: number,
  pixelRatio: number,
  opacity: number,
  drag: number,
): void {
  rig.resources.material.uniforms.uTime.value = elapsed;
  rig.resources.material.uniforms.uPixelRatio.value = pixelRatio;
  rig.resources.material.uniforms.uOpacity.value = opacity;
  rig.resources.material.uniforms.uDrag.value = drag;
  rig.points.visible = opacity > 0.01;
}

/**
 * Scene 09 — The Lake Awakening (Act III · The Purple World).
 *
 * The forest opens onto a vast, serene reflective purple lake framed by curved
 * violet-moss shores. Concentric ripples shimmer across the water as a hero
 * glowing purple butterfly glides close to the camera for an intimate wing
 * close-up, skims the water to send a second luminous ripple across the lake,
 * and leaves the tranquil mirror ready for the three portraits in Phase 05.
 */
export function LakeScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const { gl } = useThree();

  const heroGroupRef = useRef<THREE.Group>(null);
  const mistHostRef = useRef<THREE.Group>(null);
  const mistRigRef = useRef<LakeMistRig | null>(null);
  const elapsedRef = useRef(0);

  const heroVisRef = useRef(reducedMotion ? 0.92 : 0);
  const ambientVisRef = useRef(reducedMotion ? 1 : 0);

  const choreoRef = useRef<LakeChoreographyState>({
    camPosX: 0,
    camPosY: reducedMotion ? 0 : 0.42,
    camPosZ: reducedMotion ? 0 : 1.75,
    camTargetX: 0,
    camTargetY: 0,
    camTargetZ: 0,
    camFov: 0,
    heroX: reducedMotion ? 1.55 : -3.2,
    heroY: reducedMotion ? 0.55 : 0.72,
    heroZ: reducedMotion ? -1.4 : -2.6,
    heroRotY: reducedMotion ? -0.3 : 0.55,
    heroVis: reducedMotion ? 0.92 : 0,
    ambientButterflyVis: reducedMotion ? 1 : 0,
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -3.4,
    reflectionIntensity: 1.05,
  });

  const lakeCtrlRef = useRef<LakeSurfaceControlState>({
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -3.4,
    reflectionIntensity: 1.05,
    opacity: 1,
  });

  // Soft shimmering lake-air pollen motes hovering above the reflective water
  useEffect(() => {
    const host = mistHostRef.current;
    if (!host) return;

    const requestedCount = qualityProfile === 'HIGH' ? 240 : qualityProfile === 'BALANCED' ? 160 : 90;
    const resources = createAtmosphericDustField({
      mode: 'clock-drift',
      requestedCount,
      profile: qualityProfile,
      reducedMotion,
      primaryColorHex: COLOR_PALETTE.lavenderMist,
      secondaryColorHex: COLOR_PALETTE.softViolet,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(resources.geometry, resources.material);
    points.name = 'lake-ambient-mist-points';
    points.position.set(0, 0.9, -4.5);

    host.add(points);
    mistRigRef.current = { resources, points };

    return () => {
      host.remove(points);
      disposeAtmosphericDustField(resources);
      mistRigRef.current = null;
    };
  }, [qualityProfile, reducedMotion]);

  // GSAP Scene 09 choreography: lakeside arrival -> hero butterfly close-up -> water-skim ripple
  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.camPosX = 0;
      state.camPosY = 0;
      state.camPosZ = 0;
      state.camTargetX = 0;
      state.camTargetY = 0;
      state.camTargetZ = 0;
      state.camFov = 0;
      state.heroX = 1.55;
      state.heroY = 0.55;
      state.heroZ = -1.4;
      state.heroRotY = -0.3;
      state.heroVis = 0.92;
      state.ambientButterflyVis = 1;
      state.eventRipple = 0;
      state.reflectionIntensity = 1.1;
      heroVisRef.current = 0.92;
      ambientVisRef.current = 1;
      resetSceneCameraOffset();
      return () => {
        resetSceneCameraOffset();
      };
    }

    // Initial state at lakeside approach
    state.camPosX = 0;
    state.camPosY = 0.42;
    state.camPosZ = 1.75;
    state.camTargetX = 0;
    state.camTargetY = 0.05;
    state.camTargetZ = 0;
    state.camFov = 1.5;
    state.heroX = -3.2;
    state.heroY = 0.72;
    state.heroZ = -2.6;
    state.heroRotY = 0.58;
    state.heroVis = 0;
    state.ambientButterflyVis = 0;
    state.eventRipple = 0;
    state.rippleOriginX = 0;
    state.rippleOriginZ = -3.4;
    state.reflectionIntensity = 0.92;
    heroVisRef.current = 0;
    ambientVisRef.current = 0;

    const tl = createManagedTimeline({
      id: LAKE_TIMELINE_ID,
      sceneId: 'lake',
    });

    // Beat 1 (0.0s -> 1.65s): Camera settles at the serene purple lakeside + first ripple pulse
    tl.to(
      state,
      {
        camPosY: 0,
        camPosZ: 0,
        camTargetY: 0,
        camFov: 0,
        reflectionIntensity: 1.12,
        ambientButterflyVis: 1,
        duration: 1.65,
        ease: 'power2.out',
      },
      0,
    );

    tl.to(
      state,
      {
        eventRipple: 1,
        duration: 2.1,
        ease: 'power1.out',
      },
      0.2,
    );

    // Beat 2 (1.35s -> 3.0s): Hero glowing purple butterfly swoops near the camera lens
    tl.to(
      state,
      {
        heroVis: 1,
        duration: 0.65,
        ease: 'power2.out',
      },
      1.35,
    );

    tl.to(
      state,
      {
        heroX: 0.28,
        heroY: 0.62,
        heroZ: 4.35,
        heroRotY: -0.22,
        duration: 1.7,
        ease: 'sine.inOut',
      },
      1.35,
    );

    // Camera gently leans toward the hero butterfly wings for an intimate close-up focus
    tl.to(
      state,
      {
        camPosX: 0.14,
        camPosY: 0.08,
        camTargetX: 0.24,
        camTargetY: 0.42,
        camTargetZ: 1.2,
        camFov: -4.2,
        duration: 1.25,
        ease: 'sine.inOut',
      },
      1.85,
    );

    // Brief floating close-up linger (3.05s -> 3.5s)
    tl.to(
      state,
      {
        heroX: 0.42,
        heroY: 0.56,
        heroZ: 4.15,
        heroRotY: -0.45,
        duration: 0.48,
        ease: 'sine.inOut',
      },
      3.05,
    );

    // Beat 3 (3.53s -> 4.35s): Butterfly dips gracefully down to skim the purple lake surface
    tl.to(
      state,
      {
        heroX: 0.55,
        heroY: -0.62,
        heroZ: -1.5,
        heroRotY: -0.78,
        duration: 0.92,
        ease: 'power2.inOut',
      },
      3.53,
    );

    // Trigger second luminous concentric ripple right where the butterfly skims the water
    tl.call(
      () => {
        state.rippleOriginX = 0.55;
        state.rippleOriginZ = -1.75;
        state.eventRipple = 0;
      },
      undefined,
      4.15,
    );

    tl.to(
      state,
      {
        eventRipple: 1,
        duration: 2.35,
        ease: 'power1.out',
      },
      4.18,
    );

    // Beat 4 (4.45s -> 5.85s): Butterfly glides serenely toward the far shore as camera frames the still lake
    tl.to(
      state,
      {
        heroX: 2.85,
        heroY: 0.78,
        heroZ: -4.8,
        heroRotY: -0.35,
        duration: 1.55,
        ease: 'sine.out',
      },
      4.45,
    );

    tl.to(
      state,
      {
        camPosX: 0,
        camPosY: -0.06,
        camPosZ: -0.35,
        camTargetX: 0,
        camTargetY: -0.08,
        camTargetZ: -0.6,
        camFov: 0,
        reflectionIntensity: 1.18,
        duration: 1.45,
        ease: 'sine.inOut',
      },
      3.75,
    );

    return () => {
      killTimeline(LAKE_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = choreoRef.current;
    heroVisRef.current = state.heroVis;
    ambientVisRef.current = state.ambientButterflyVis;

    if (heroGroupRef.current) {
      applyHeroButterflyTransform(heroGroupRef.current, state, t, reducedMotion);
    }

    // Gentle lakeside water-level breathing + interactive horizontal parallax
    const breatheX = reducedMotion ? 0 : Math.sin(t * 0.32) * 0.14;
    const breatheY = reducedMotion ? 0 : Math.cos(t * 0.44) * 0.05;
    const dragPanX = reducedMotion ? 0 : -dragProgress * 0.55;
    const exitGlideZ = reducedMotion ? 0 : -transitionProgress * 2.2;

    setSceneCameraOffset(
      state.camPosX + breatheX + dragPanX,
      state.camPosY + breatheY,
      state.camPosZ + exitGlideZ,
      state.camTargetX + dragPanX * 0.25,
      state.camTargetY,
      state.camTargetZ + exitGlideZ * 0.5,
      state.camFov - transitionProgress * 1.5,
    );

    const lakeCtrl = lakeCtrlRef.current;
    lakeCtrl.eventRipple = state.eventRipple;
    lakeCtrl.rippleOriginX = state.rippleOriginX;
    lakeCtrl.rippleOriginZ = state.rippleOriginZ;
    lakeCtrl.reflectionIntensity = state.reflectionIntensity;
    lakeCtrl.opacity = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.35;

    const mistRig = mistRigRef.current;
    if (mistRig) {
      const exitFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.0, 0.55);
      updateLakeMist(mistRig, t, Math.min(gl.getPixelRatio(), 2), 0.24 * exitFade, dragProgress);
    }
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.55;
  const ambientButterflies =
    qualityProfile === 'LITE'
      ? LAKESHORE_BUTTERFLIES.filter((bf) => !bf.highOnly)
      : LAKESHORE_BUTTERFLIES;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Moonlit rim & water-bounce accent lighting */}
      <pointLight
        position={[0, 4.6, -12.5]}
        intensity={2.2}
        distance={30}
        decay={1.5}
        color={COLOR_PALETTE.lavenderMist}
      />
      <pointLight
        position={[0.4, 1.2, 5.2]}
        intensity={1.15}
        distance={12}
        decay={1.8}
        color={COLOR_PALETTE.softViolet}
      />

      {/* Curved lakeside purple shoreline, silhouette trees, glowing flowers & fireflies */}
      <PurpleForestEnvironment
        variant="lakeshore"
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        fadeMultiplier={worldFade}
      />

      {/* Reflective shimmering purple lake with concentric ripples & moonlight reflection */}
      <PurpleLakeSurface
        position={[0, -1.16, -5.8]}
        size={[36, 34]}
        controlRef={lakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      {/* Subtle glowing lake-air mist motes */}
      <group ref={mistHostRef} name="lake-ambient-mist" />

      {/* Hero glowing purple butterfly close-up fly-by & water-skim choreography */}
      <group ref={heroGroupRef} name="lake-hero-butterfly-carrier">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={0.56}
          visibilityRef={heroVisRef}
          dragProgress={dragProgress * 0.45}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={0.25}
        />
      </group>

      {/* Distant ambient shoreline butterflies */}
      {ambientButterflies.map((bf) => (
        <PurpleButterflyMotif
          key={bf.id}
          anchor={bf.anchor}
          scale={bf.scale}
          visibilityRef={ambientVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={bf.phaseOffset}
        />
      ))}
    </SceneAtmosphereRig>
  );
}

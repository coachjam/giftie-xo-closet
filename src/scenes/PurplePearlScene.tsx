'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { resetSceneCameraOffset, setSceneCameraOffset } from '@/src/animation/camera';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import {
  OrganicPortraitPlane,
  type PortraitPlaneControlState,
} from '@/src/scenes/shared/OrganicPortraitPlane';
import {
  PortraitParticleChoreography,
  type GeometricParticleControlState,
} from '@/src/scenes/shared/PortraitParticleChoreography';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import { PurpleForestEnvironment } from '@/src/scenes/shared/PurpleForestEnvironment';
import {
  PurpleLakeSurface,
  type LakeSurfaceControlState,
} from '@/src/scenes/shared/PurpleLakeSurface';
import type { SceneComponentProps } from '@/src/types/scene';

const PEARL_TIMELINE_ID = 'purple-pearl:identity-reveal';

const PEARL_HALO_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PEARL_HALO_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uReducedMotion;
  uniform vec3 uCoreColor;
  uniform vec3 uRingColor;

  varying vec2 vUv;

  void main() {
    float motion = mix(1.0, 0.12, uReducedMotion);
    float dist = length((vUv - 0.5) * 2.0);
    if (dist > 1.0) discard;

    float breath = 1.0 + sin(uTime * 1.1 * motion) * 0.08;
    float pearlCore = exp(-dist * dist * 5.2) * 0.58 * breath;
    float innerRing = exp(-pow((dist - 0.44 * breath) / 0.14, 2.0)) * 0.34;
    float outerMist = smoothstep(1.0, 0.08, dist) * 0.28;

    vec3 color = mix(uRingColor, uCoreColor, clamp(pearlCore * 1.5, 0.0, 1.0));
    float alpha = (pearlCore + innerRing + outerMist) * uIntensity;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.68));
  }
`;

interface PearlChoreoState {
  triptychReveal: number;
  haloIntensity: number;
  sheen1: number;
  sheen2: number;
  sheen3: number;
  camPushZ: number;
  butterflyVis: number;
}

function createInitialTriptychCtrl(): PortraitPlaneControlState {
  return {
    posX: 0,
    posY: 0.9,
    posZ: -0.5,
    rotX: 0,
    rotY: 0,
    scale: 1,
    opacity: 1,
    reveal: 1,
    edgeDissolve: 0,
    fluidWave: 0,
    sheen: -0.6,
    rimGlow: 1.08,
  };
}

function updatePearlHaloMaterial(
  mat: THREE.ShaderMaterial,
  elapsed: number,
  intensity: number,
  reducedMotion: boolean,
): void {
  mat.uniforms.uTime.value = elapsed;
  mat.uniforms.uIntensity.value = intensity;
  mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
}

/**
 * Scenes 12–13 — Giftie XO: The Purple Pearl & Photograph Ascension (Phase 05).
 *
 * Primary identity reveal: all three photographs unite into one luminous
 * elevated triptych framed by a radiant Purple Pearl halo and orbiting fine
 * violet particles, with a slow reverent camera push inward.
 * When the visitor swipes left toward Act IV (MonumentScene), the photographs
 * soften into fluid water-like forms and ascend gracefully against gravity
 * while the lake below reflects their departure.
 */
export function PurplePearlScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const compact = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const haloHostRef = useRef<THREE.Group>(null);
  const haloMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const butterflyVisRef = useRef(reducedMotion ? 0.9 : 0);
  const elapsedRef = useRef(0);

  const p1CtrlRef = useRef<PortraitPlaneControlState>(createInitialTriptychCtrl());
  const p2CtrlRef = useRef<PortraitPlaneControlState>(createInitialTriptychCtrl());
  const p3CtrlRef = useRef<PortraitPlaneControlState>(createInitialTriptychCtrl());

  const geoCtrlRef = useRef<GeometricParticleControlState>({
    morphCircle: 1,
    morphTriangle: 1,
    morphHeart: 1,
    morphPearl: 1,
    ascend: 0,
    opacity: 0.82,
    spin: 0.24,
    pulse: 0.08,
  });

  const lakeCtrlRef = useRef<LakeSurfaceControlState>({
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -2.2,
    reflectionIntensity: 1.18,
    opacity: 1,
  });

  const choreoRef = useRef<PearlChoreoState>({
    triptychReveal: reducedMotion ? 1 : 0.35,
    haloIntensity: reducedMotion ? 0.72 : 0.2,
    sheen1: -0.6,
    sheen2: -0.6,
    sheen3: -0.6,
    camPushZ: reducedMotion ? -0.25 : 0.85,
    butterflyVis: reducedMotion ? 0.9 : 0,
  });

  // Strict Mode–safe luminous Purple Pearl halo behind the unified triptych
  useEffect(() => {
    const host = haloHostRef.current;
    if (!host) return;

    const geo = new THREE.PlaneGeometry(compact ? 5.6 : 8.2, compact ? 5.6 : 8.2);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: reducedMotion ? 0.72 : 0.2 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uCoreColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
        uRingColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      },
      vertexShader: PEARL_HALO_VERTEX_SHADER,
      fragmentShader: PEARL_HALO_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'purple-pearl-halo';
    mesh.position.set(0, compact ? 1.02 : 1.08, -1.6);
    host.add(mesh);
    haloMatRef.current = mat;

    return () => {
      host.remove(mesh);
      geo.dispose();
      mat.dispose();
      haloMatRef.current = null;
    };
  }, [compact, reducedMotion]);

  // GSAP Scene 12 reverent reveal, sequential pearl light sweeps & slow camera push
  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.triptychReveal = 1;
      state.haloIntensity = 0.72;
      state.camPushZ = -0.25;
      state.butterflyVis = 0.9;
      butterflyVisRef.current = 0.9;
      setSceneCameraOffset(0, 0.12, -0.25, 0, 0.42, -0.35, 0);
      return () => {
        resetSceneCameraOffset();
      };
    }

    state.triptychReveal = 0.35;
    state.haloIntensity = 0.18;
    state.sheen1 = -0.6;
    state.sheen2 = -0.6;
    state.sheen3 = -0.6;
    state.camPushZ = 0.85;
    state.butterflyVis = 0;
    butterflyVisRef.current = 0;

    const tl = createManagedTimeline({
      id: PEARL_TIMELINE_ID,
      sceneId: 'purple-pearl',
    });

    tl.to(
      state,
      {
        triptychReveal: 1,
        haloIntensity: 0.78,
        duration: 1.45,
        ease: 'power2.out',
      },
      0,
    )
      .to(
        state,
        {
          butterflyVis: 0.92,
          duration: 1.3,
          ease: 'power2.out',
        },
        0.75,
      )
      // Slow reverent camera push toward the unified composition
      .to(
        state,
        {
          camPushZ: -0.45,
          duration: 6.8,
          ease: 'sine.inOut',
        },
        0.15,
      )
      // Sequential pearl light-sweep across the unified three-portrait triptych
      .to(state, { sheen1: 1.65, duration: 1.25, ease: 'power1.inOut' }, 1.55)
      .to(state, { sheen2: 1.65, duration: 1.35, ease: 'power1.inOut' }, 2.15)
      .to(state, { sheen3: 1.65, duration: 1.25, ease: 'power1.inOut' }, 2.75);

    return () => {
      killTimeline(PEARL_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = choreoRef.current;
    butterflyVisRef.current = state.butterflyVis;

    // Scene 13: Gravity-defying upward fluid ascension during swipe-exit into MonumentScene
    const ascend =
      transitionProgress > 0
        ? THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.56, 1), 0, 1)
        : 0;
    const ascendEase = ascend * ascend;

    const spreadX = compact ? 1.08 : 1.88;
    const outerY = compact ? 0.92 : 0.96;
    const centerY = compact ? 1.18 : 1.16;
    const outerZ = compact ? -0.48 : -0.58;
    const centerZ = compact ? 0.04 : -0.1;

    const hover1 = reducedMotion ? 0 : Math.sin(t * 1.05) * 0.04;
    const hover2 = reducedMotion ? 0 : Math.sin(t * 1.05 + 1.8) * 0.045;
    const hover3 = reducedMotion ? 0 : Math.sin(t * 1.05 + 3.6) * 0.04;

    const fadeOut = 1 - THREE.MathUtils.smoothstep(ascend, 0.45, 1.0);
    const fluidAmount = reducedMotion ? 0 : ascend * 1.05;
    const dissolveAmount = ascend * 0.55;

    // Portrait 1 (left wing of triptych -> separates left & ascends like rising purple water)
    const p1 = p1CtrlRef.current;
    p1.posX = -spreadX - ascend * (compact ? 0.45 : 0.85);
    p1.posY = outerY + hover1 + ascendEase * 3.65;
    p1.posZ = outerZ - ascend * 0.35;
    p1.rotY = 0.22 + ascend * 0.18;
    p1.rotX = -ascend * 0.16;
    p1.scale = 0.96 + ascend * 0.08;
    p1.opacity = state.triptychReveal * fadeOut;
    p1.reveal = state.triptychReveal;
    p1.edgeDissolve = dissolveAmount;
    p1.fluidWave = fluidAmount;
    p1.sheen = state.sheen1;
    p1.rimGlow = 1.08 + ascend * 0.4;

    // Portrait 2 (hero center -> ascends serenely first)
    const p2 = p2CtrlRef.current;
    p2.posX = 0;
    p2.posY = centerY + hover2 + ascendEase * 4.2;
    p2.posZ = centerZ;
    p2.rotY = 0;
    p2.rotX = -ascend * 0.14;
    p2.scale = 1.08 + ascend * 0.06;
    p2.opacity = state.triptychReveal * fadeOut;
    p2.reveal = state.triptychReveal;
    p2.edgeDissolve = dissolveAmount;
    p2.fluidWave = fluidAmount;
    p2.sheen = state.sheen2;
    p2.rimGlow = 1.2 + ascend * 0.45;

    // Portrait 3 (right wing of triptych -> separates right & ascends)
    const p3 = p3CtrlRef.current;
    p3.posX = spreadX + ascend * (compact ? 0.45 : 0.85);
    p3.posY = outerY + hover3 + ascendEase * 3.45;
    p3.posZ = outerZ - ascend * 0.35;
    p3.rotY = -0.22 - ascend * 0.18;
    p3.rotX = -ascend * 0.16;
    p3.scale = 0.96 + ascend * 0.08;
    p3.opacity = state.triptychReveal * fadeOut;
    p3.reveal = state.triptychReveal;
    p3.edgeDissolve = dissolveAmount;
    p3.fluidWave = fluidAmount;
    p3.sheen = state.sheen3;
    p3.rimGlow = 1.08 + ascend * 0.4;

    // Orbiting Purple Pearl constellation rises gently alongside the portraits on Scene 13 exit
    const geo = geoCtrlRef.current;
    geo.morphCircle = 1;
    geo.morphTriangle = 1;
    geo.morphHeart = 1;
    geo.morphPearl = 1;
    geo.ascend = ascend;
    geo.spin = 0.24 + ascend * 0.55;
    geo.pulse = 0.06 + ascend * 0.25;
    geo.opacity = 0.82 * (1 - THREE.MathUtils.smoothstep(ascend, 0.55, 1.0));

    // Lake reflection ripples softly as the photographs ascend away
    const lake = lakeCtrlRef.current;
    lake.eventRipple = ascend;
    lake.reflectionIntensity = 1.18 * (1 - ascend * 0.25);
    lake.opacity = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.25;

    if (haloMatRef.current) {
      updatePearlHaloMaterial(
        haloMatRef.current,
        t,
        state.haloIntensity * (1 - ascend * 0.85),
        reducedMotion,
      );
    }

    // Slow reverent push forward + subtle upward gaze tilt following Scene 13 ascension
    const swayX = reducedMotion ? 0 : Math.sin(t * 0.28) * 0.12 - dragProgress * 0.45;
    setSceneCameraOffset(
      swayX,
      0.12 + ascend * 0.35,
      state.camPushZ,
      -dragProgress * 0.2,
      0.42 + ascend * 1.15,
      -0.35,
      -ascend * 1.4,
    );
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.4;
  const basePortraitWidth = compact ? 1.06 : 1.54;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Soft violet-pearl gallery illumination */}
      <pointLight
        position={[0, 3.8, 3.4]}
        intensity={1.7}
        distance={18}
        decay={1.7}
        color={COLOR_PALETTE.pearlWhite}
      />
      <pointLight
        position={[0, 1.4, -3.2]}
        intensity={2.4}
        distance={24}
        decay={1.5}
        color={COLOR_PALETTE.softViolet}
      />

      {/* Still twilight lakeside sanctuary */}
      <PurpleForestEnvironment
        variant="lakeshore"
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        fadeMultiplier={worldFade}
      />

      {/* Reflective purple lake mirroring the unified triptych and its Scene 13 ascent */}
      <PurpleLakeSurface
        position={[0, -1.38, -5.8]}
        size={[36, 34]}
        controlRef={lakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      {/* Radiant Purple Pearl radial aura halo */}
      <group ref={haloHostRef} name="purple-pearl-aura-host" />

      {/* Unified 3D Purple Pearl orbital particle halo */}
      <PortraitParticleChoreography
        controlRef={geoCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        compact={compact}
      />

      {/* Unified Three-Portrait Triptych Composition */}
      <OrganicPortraitPlane
        assetId="image-giftie-01"
        baseWidth={basePortraitWidth}
        controlRef={p1CtrlRef}
        reducedMotion={reducedMotion}
        seed={1.3}
      />
      <OrganicPortraitPlane
        assetId="image-giftie-02"
        baseWidth={basePortraitWidth * 1.08}
        controlRef={p2CtrlRef}
        reducedMotion={reducedMotion}
        seed={2.7}
      />
      <OrganicPortraitPlane
        assetId="image-giftie-03"
        baseWidth={basePortraitWidth}
        controlRef={p3CtrlRef}
        reducedMotion={reducedMotion}
        seed={4.1}
      />

      {/* Serene framing purple butterflies */}
      <PurpleButterflyMotif
        anchor={compact ? [-1.35, 2.05, -0.4] : [-2.65, 2.1, -0.5]}
        scale={compact ? 0.34 : 0.42}
        visibilityRef={butterflyVisRef}
        dragProgress={dragProgress}
        transitionProgress={transitionProgress}
        reducedMotion={reducedMotion}
        phaseOffset={1.1}
      />
      <PurpleButterflyMotif
        anchor={compact ? [1.35, 1.95, -0.3] : [2.65, 2.0, -0.45]}
        scale={compact ? 0.34 : 0.42}
        visibilityRef={butterflyVisRef}
        dragProgress={dragProgress}
        transitionProgress={transitionProgress}
        reducedMotion={reducedMotion}
        phaseOffset={3.7}
      />
    </SceneAtmosphereRig>
  );
}

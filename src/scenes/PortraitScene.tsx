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

const PORTRAIT_TIMELINE_ID = 'portrait:three-reveals-and-geometry';

const BLOOM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BLOOM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uIntensity;
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  varying vec2 vUv;

  void main() {
    float dist = length((vUv - 0.5) * 2.0);
    if (dist > 1.0) discard;
    float core = exp(-dist * dist * 4.2);
    float halo = smoothstep(1.0, 0.05, dist) * 0.55;
    vec3 color = mix(uOuterColor, uInnerColor, core);
    float alpha = (core * 0.72 + halo * 0.45) * uIntensity;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.75));
  }
`;

interface PortraitChoreoState {
  // Portrait 1 (left — revealed by butterfly particle release)
  p1Reveal: number;
  p1Opacity: number;
  p1EdgeDissolve: number;
  p1Sheen: number;
  p1YOffset: number;
  // Portrait 2 (center — rises from lake reflection with concentric ripple)
  p2Reveal: number;
  p2Opacity: number;
  p2EdgeDissolve: number;
  p2Fluid: number;
  p2Sheen: number;
  p2RiseY: number;
  // Portrait 3 (right — revealed behind coordinated scattering butterflies + light sweep)
  p3Reveal: number;
  p3Opacity: number;
  p3EdgeDissolve: number;
  p3Sheen: number;
  p3YOffset: number;
  // Scene 11 orbital motion + geometric particle convergence
  orbitMix: number;
  orbitAngle: number;
  morphCircle: number;
  morphDiamond: number;
  morphPearl: number;
  particleOpacity: number;
  particleSpin: number;
  particlePulse: number;
  bloomIntensity: number;
  // Lake ripple for Portrait 2 emergence
  lakeRipple: number;
  // Coordinated butterfly sweeps
  bfLeadX: number;
  bfLeadY: number;
  bfLeadZ: number;
  bfLeadVis: number;
  bfClusterScatter: number;
  bfClusterVis: number;
  // Subtle camera orbit around the three-portrait composition
  camOrbitAngle: number;
  camPosZ: number;
  camFov: number;
}

function createInitialPortraitCtrl(): PortraitPlaneControlState {
  return {
    posX: 0,
    posY: 0,
    posZ: -0.5,
    rotX: 0,
    rotY: 0,
    scale: 1,
    opacity: 0,
    reveal: 0,
    edgeDissolve: 0,
    fluidWave: 0,
    sheen: -0.6,
    rimGlow: 0.95,
  };
}

function updateBloomMaterial(mat: THREE.ShaderMaterial, intensity: number): void {
  mat.uniforms.uIntensity.value = intensity;
}

function updateButterflyCarriers(
  leadGroup: THREE.Group | null,
  clusterGroupA: THREE.Group | null,
  clusterGroupB: THREE.Group | null,
  state: PortraitChoreoState,
  compact: boolean,
): void {
  if (leadGroup) {
    leadGroup.position.set(state.bfLeadX, state.bfLeadY, state.bfLeadZ);
  }
  const baseX = compact ? 1.18 : 2.05;
  const spread = state.bfClusterScatter;
  if (clusterGroupA) {
    clusterGroupA.position.set(baseX - spread * 1.4, 0.75 + spread * 0.9, 0.55 + spread * 0.8);
  }
  if (clusterGroupB) {
    clusterGroupB.position.set(baseX + spread * 1.35, 0.35 + spread * 1.15, 0.35 - spread * 0.7);
  }
}

/**
 * Scenes 10–11 — The Three Portrait Reveals & Geometric Transformation (Phase 05).
 *
 * Introduces the three supplied portraits organically over the purple lake:
 * 1. Portrait 01 materializes from butterfly-released purple particles.
 * 2. Portrait 02 rises from a concentric ripple in the lake reflection.
 * 3. Portrait 03 emerges behind coordinated scattering butterflies with a light sweep.
 * Then all three gently orbit while geometric particle formations morph from
 * circle -> 3D diamond -> converging 3D Purple Pearl constellation.
 */
export function PortraitScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const compact = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const bloomHostRef = useRef<THREE.Group>(null);
  const bloomMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const leadBfGroupRef = useRef<THREE.Group>(null);
  const clusterBfARef = useRef<THREE.Group>(null);
  const clusterBfBRef = useRef<THREE.Group>(null);
  const leadBfVisRef = useRef(reducedMotion ? 0.85 : 0);
  const clusterBfVisRef = useRef(reducedMotion ? 0.85 : 0);
  const elapsedRef = useRef(0);

  const p1CtrlRef = useRef<PortraitPlaneControlState>(createInitialPortraitCtrl());
  const p2CtrlRef = useRef<PortraitPlaneControlState>(createInitialPortraitCtrl());
  const p3CtrlRef = useRef<PortraitPlaneControlState>(createInitialPortraitCtrl());

  const geoCtrlRef = useRef<GeometricParticleControlState>({
    morphCircle: 0,
    morphDiamond: 0,
    morphPearl: reducedMotion ? 1 : 0,
    ascend: 0,
    opacity: 0.78,
    spin: 0.35,
    pulse: 0,
  });

  const lakeCtrlRef = useRef<LakeSurfaceControlState>({
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -1.8,
    reflectionIntensity: 1.12,
    opacity: 1,
  });

  const choreoRef = useRef<PortraitChoreoState>({
    p1Reveal: reducedMotion ? 1 : 0,
    p1Opacity: reducedMotion ? 1 : 0,
    p1EdgeDissolve: 0,
    p1Sheen: -0.6,
    p1YOffset: 0,
    p2Reveal: reducedMotion ? 1 : 0,
    p2Opacity: reducedMotion ? 1 : 0,
    p2EdgeDissolve: 0,
    p2Fluid: 0,
    p2Sheen: -0.6,
    p2RiseY: 0,
    p3Reveal: reducedMotion ? 1 : 0,
    p3Opacity: reducedMotion ? 1 : 0,
    p3EdgeDissolve: 0,
    p3Sheen: -0.6,
    p3YOffset: 0,
    orbitMix: 0,
    orbitAngle: 0,
    morphCircle: 0,
    morphDiamond: 0,
    morphPearl: reducedMotion ? 1 : 0,
    particleOpacity: 0.78,
    particleSpin: 0.35,
    particlePulse: 0,
    bloomIntensity: reducedMotion ? 0.28 : 0.08,
    lakeRipple: 0,
    bfLeadX: compact ? -1.4 : -2.4,
    bfLeadY: 0.9,
    bfLeadZ: 2.2,
    bfLeadVis: reducedMotion ? 0.85 : 0,
    bfClusterScatter: reducedMotion ? 0.8 : 0,
    bfClusterVis: reducedMotion ? 0.85 : 0,
    camOrbitAngle: 0,
    camPosZ: 0,
    camFov: 0,
  });

  // Strict Mode–safe central violet light bloom behind the convergence point
  useEffect(() => {
    const host = bloomHostRef.current;
    if (!host) return;

    const geo = new THREE.PlaneGeometry(7.6, 7.6);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uIntensity: { value: reducedMotion ? 0.28 : 0.08 },
        uInnerColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
        uOuterColor: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
      },
      vertexShader: BLOOM_VERTEX_SHADER,
      fragmentShader: BLOOM_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.72, -1.65);
    host.add(mesh);
    bloomMatRef.current = mat;

    return () => {
      host.remove(mesh);
      geo.dispose();
      mat.dispose();
      bloomMatRef.current = null;
    };
  }, [reducedMotion]);

  // GSAP Scenes 10–11 choreography: 3 individual reveals -> orbit -> geometric particle convergence
  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.p1Reveal = 1;
      state.p1Opacity = 1;
      state.p1EdgeDissolve = 0;
      state.p1YOffset = 0;
      state.p2Reveal = 1;
      state.p2Opacity = 1;
      state.p2EdgeDissolve = 0;
      state.p2Fluid = 0;
      state.p2RiseY = 0;
      state.p3Reveal = 1;
      state.p3Opacity = 1;
      state.p3EdgeDissolve = 0;
      state.p3YOffset = 0;
      state.orbitMix = 0;
      state.orbitAngle = 0;
      state.morphCircle = 0;
      state.morphDiamond = 0;
      state.morphPearl = 1;
      state.bloomIntensity = 0.28;
      state.bfLeadVis = 0.85;
      state.bfClusterVis = 0.85;
      state.bfClusterScatter = 0.8;
      leadBfVisRef.current = 0.85;
      clusterBfVisRef.current = 0.85;
      resetSceneCameraOffset();
      return () => {
        resetSceneCameraOffset();
      };
    }

    // Reset initial animation state
    state.p1Reveal = 0;
    state.p1Opacity = 0;
    state.p1EdgeDissolve = 0.35;
    state.p1Sheen = -0.6;
    state.p1YOffset = -0.3;

    state.p2Reveal = 0;
    state.p2Opacity = 0;
    state.p2EdgeDissolve = 0.25;
    state.p2Fluid = 0.95;
    state.p2Sheen = -0.6;
    state.p2RiseY = -2.1;

    state.p3Reveal = 0;
    state.p3Opacity = 0;
    state.p3EdgeDissolve = 0.3;
    state.p3Sheen = -0.6;
    state.p3YOffset = 0.25;

    state.orbitMix = 0;
    state.orbitAngle = 0;
    state.morphCircle = 0;
    state.morphDiamond = 0;
    state.morphPearl = 0;
    state.particleOpacity = 0.75;
    state.particleSpin = 0.32;
    state.particlePulse = 0;
    state.bloomIntensity = 0.08;
    state.lakeRipple = 0;

    state.bfLeadX = compact ? -1.4 : -2.6;
    state.bfLeadY = 0.85;
    state.bfLeadZ = 3.2;
    state.bfLeadVis = 0;
    state.bfClusterScatter = 0;
    state.bfClusterVis = 0;

    state.camOrbitAngle = 0;
    state.camPosZ = 0.4;
    state.camFov = 0;

    leadBfVisRef.current = 0;
    clusterBfVisRef.current = 0;

    const tl = createManagedTimeline({
      id: PORTRAIT_TIMELINE_ID,
      sceneId: 'portrait',
    });

    // --- BEAT 1: Photograph One (0.0s -> 2.3s) — Butterfly approaches & releases violet particles ---
    tl.to(state, { bfLeadVis: 1, duration: 0.5, ease: 'power2.out' }, 0.05)
      .to(
        state,
        {
          bfLeadX: compact ? -1.2 : -2.05,
          bfLeadY: 0.72,
          bfLeadZ: 0.25,
          duration: 1.45,
          ease: 'sine.inOut',
        },
        0.05,
      )
      .to(
        state,
        {
          p1Opacity: 1,
          p1Reveal: 1,
          p1EdgeDissolve: 0,
          p1YOffset: 0,
          duration: 1.55,
          ease: 'power2.out',
        },
        0.75,
      )
      .to(state, { p1Sheen: 1.65, duration: 1.25, ease: 'power1.inOut' }, 1.2)
      .to(
        state,
        {
          bfLeadX: compact ? -1.75 : -3.2,
          bfLeadY: 1.7,
          bfLeadZ: -0.9,
          duration: 1.5,
          ease: 'sine.out',
        },
        1.55,
      );

    // --- BEAT 2: Photograph Two (2.0s -> 4.3s) — Circular ripple expands & portrait rises from lake ---
    tl.to(state, { lakeRipple: 1, duration: 2.2, ease: 'power1.out' }, 2.05)
      .to(
        state,
        {
          p2Opacity: 1,
          p2Reveal: 1,
          p2RiseY: 0,
          p2Fluid: 0.05,
          p2EdgeDissolve: 0,
          duration: 1.95,
          ease: 'power3.out',
        },
        2.35,
      )
      .to(state, { p2Sheen: 1.65, duration: 1.25, ease: 'power1.inOut' }, 3.15);

    // --- BEAT 3: Photograph Three (4.0s -> 6.3s) — Butterflies scatter & light sweep reveals portrait ---
    tl.to(state, { bfClusterVis: 1, duration: 0.45, ease: 'power2.out' }, 4.0)
      .to(
        state,
        {
          bfClusterScatter: 1.15,
          duration: 1.55,
          ease: 'power2.out',
        },
        4.35,
      )
      .to(
        state,
        {
          p3Opacity: 1,
          p3Reveal: 1,
          p3EdgeDissolve: 0,
          p3YOffset: 0,
          duration: 1.5,
          ease: 'power2.out',
        },
        4.55,
      )
      .to(state, { p3Sheen: 1.65, duration: 1.35, ease: 'power2.inOut' }, 5.05);

    // --- BEAT 4 (Scene 11): Orbital Motion & Geometric Transformation (6.35s -> 10.6s) ---
    // Circle formation + orbital swing + subtle edge particle shimmer
    tl.to(
      state,
      {
        morphCircle: 1,
        orbitMix: 1,
        orbitAngle: Math.PI * 0.42,
        p1EdgeDissolve: 0.24,
        p2EdgeDissolve: 0.2,
        p3EdgeDissolve: 0.24,
        particleOpacity: 0.92,
        particleSpin: 0.65,
        camOrbitAngle: 0.22,
        camPosZ: 0.75,
        duration: 1.55,
        ease: 'sine.inOut',
      },
      6.35,
    )
      // 3D Diamond sacred geometry formation
      .to(
        state,
        {
          morphDiamond: 1,
          orbitAngle: Math.PI * 0.92,
          particleSpin: 0.95,
          camOrbitAngle: -0.2,
          camFov: -2.2,
          bloomIntensity: 0.32,
          duration: 1.55,
          ease: 'sine.inOut',
        },
        7.9,
      )
      // All particles converge -> bright purple light expands -> reconstruct unified arrangement
      .to(
        state,
        {
          morphPearl: 1,
          orbitMix: 0,
          orbitAngle: Math.PI,
          p1EdgeDissolve: 0,
          p2EdgeDissolve: 0,
          p3EdgeDissolve: 0,
          particlePulse: 0.75,
          bloomIntensity: 0.62,
          camOrbitAngle: 0,
          camPosZ: -0.2,
          camFov: -1.2,
          duration: 1.15,
          ease: 'power2.inOut',
        },
        9.45,
      )
      .to(
        state,
        {
          particlePulse: 0.08,
          particleSpin: 0.3,
          bloomIntensity: 0.26,
          duration: 1.1,
          ease: 'power2.out',
        },
        10.6,
      );

    return () => {
      killTimeline(PORTRAIT_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion, compact]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = choreoRef.current;
    leadBfVisRef.current = state.bfLeadVis;
    clusterBfVisRef.current = state.bfClusterVis;

    updateButterflyCarriers(
      leadBfGroupRef.current,
      clusterBfARef.current,
      clusterBfBRef.current,
      state,
      compact,
    );

    // Responsive triptych coordinates blended smoothly with Scene 11 orbital motion
    const spreadX = compact ? 1.16 : 2.12;
    const outerY = compact ? 0.54 : 0.62;
    const centerY = compact ? 0.88 : 0.84;
    const outerZ = compact ? -0.45 : -0.55;
    const centerZ = compact ? 0.08 : -0.12;

    const orbitRadiusX = compact ? 1.35 : 2.35;
    const orbitRadiusZ = compact ? 0.95 : 1.35;
    const floatA = reducedMotion ? 0 : Math.sin(t * 1.15) * 0.055;
    const floatB = reducedMotion ? 0 : Math.sin(t * 1.15 + 2.1) * 0.06;
    const floatC = reducedMotion ? 0 : Math.sin(t * 1.15 + 4.2) * 0.055;

    // Gentle convergence inward as the visitor swipes left into Scene 12 (Purple Pearl)
    const exitTighten = THREE.MathUtils.smoothstep(transitionProgress, 0, 0.55);

    // Portrait 1 (left)
    const a1 = state.orbitAngle + Math.PI * 0.95;
    const p1 = p1CtrlRef.current;
    p1.posX = THREE.MathUtils.lerp(-spreadX * (1 - exitTighten * 0.12), Math.cos(a1) * orbitRadiusX, state.orbitMix);
    p1.posY = outerY + state.p1YOffset + floatA + exitTighten * 0.18;
    p1.posZ = THREE.MathUtils.lerp(outerZ, Math.sin(a1) * orbitRadiusZ - 0.5, state.orbitMix);
    p1.rotY = THREE.MathUtils.lerp(0.18, -Math.cos(a1) * 0.35, state.orbitMix);
    p1.rotX = 0;
    p1.scale = 1 - exitTighten * 0.04;
    p1.opacity = state.p1Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p1.reveal = state.p1Reveal;
    p1.edgeDissolve = state.p1EdgeDissolve + exitTighten * 0.18;
    p1.fluidWave = 0;
    p1.sheen = state.p1Sheen;
    p1.rimGlow = 0.95 + state.particlePulse * 0.45;

    // Portrait 2 (center hero — rises from lake reflection)
    const a2 = state.orbitAngle + Math.PI * 0.3;
    const p2 = p2CtrlRef.current;
    p2.posX = THREE.MathUtils.lerp(0, Math.cos(a2) * orbitRadiusX, state.orbitMix);
    p2.posY = centerY + state.p2RiseY + floatB + exitTighten * 0.16;
    p2.posZ = THREE.MathUtils.lerp(centerZ, Math.sin(a2) * orbitRadiusZ - 0.35, state.orbitMix);
    p2.rotY = THREE.MathUtils.lerp(0, -Math.cos(a2) * 0.32, state.orbitMix);
    p2.rotX = 0;
    p2.scale = 1.06;
    p2.opacity = state.p2Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p2.reveal = state.p2Reveal;
    p2.edgeDissolve = state.p2EdgeDissolve + exitTighten * 0.18;
    p2.fluidWave = state.p2Fluid;
    p2.sheen = state.p2Sheen;
    p2.rimGlow = 1.05 + state.particlePulse * 0.5;

    // Portrait 3 (right)
    const a3 = state.orbitAngle + Math.PI * 1.62;
    const p3 = p3CtrlRef.current;
    p3.posX = THREE.MathUtils.lerp(spreadX * (1 - exitTighten * 0.12), Math.cos(a3) * orbitRadiusX, state.orbitMix);
    p3.posY = outerY + state.p3YOffset + floatC + exitTighten * 0.18;
    p3.posZ = THREE.MathUtils.lerp(outerZ, Math.sin(a3) * orbitRadiusZ - 0.5, state.orbitMix);
    p3.rotY = THREE.MathUtils.lerp(-0.18, -Math.cos(a3) * 0.35, state.orbitMix);
    p3.rotX = 0;
    p3.scale = 1 - exitTighten * 0.04;
    p3.opacity = state.p3Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p3.reveal = state.p3Reveal;
    p3.edgeDissolve = state.p3EdgeDissolve + exitTighten * 0.18;
    p3.fluidWave = 0;
    p3.sheen = state.p3Sheen;
    p3.rimGlow = 0.95 + state.particlePulse * 0.45;

    // Sync geometric particle choreography
    const geo = geoCtrlRef.current;
    geo.morphCircle = state.morphCircle;
    geo.morphDiamond = state.morphDiamond;
    geo.morphPearl = state.morphPearl;
    geo.spin = state.particleSpin;
    geo.pulse = state.particlePulse + exitTighten * 0.35;
    geo.opacity = state.particleOpacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.4, 0.95));

    // Sync lake ripple & reflection
    const lake = lakeCtrlRef.current;
    lake.eventRipple = state.lakeRipple;
    lake.reflectionIntensity = 1.12 + state.bloomIntensity * 0.4;
    lake.opacity = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.35;

    if (bloomMatRef.current) {
      updateBloomMaterial(
        bloomMatRef.current,
        (state.bloomIntensity + exitTighten * 0.4) *
          (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.5, 1.0)),
      );
    }

    // Subtle orbital camera sway + gentle push toward center on exit
    const camX = reducedMotion ? 0 : Math.sin(state.camOrbitAngle) * 2.2 - dragProgress * 0.6;
    const camZ = reducedMotion ? 0 : state.camPosZ - exitTighten * 0.85;
    setSceneCameraOffset(
      camX,
      reducedMotion ? 0 : Math.cos(t * 0.42) * 0.05,
      camZ,
      -dragProgress * 0.25,
      0.22,
      -0.4,
      state.camFov - exitTighten * 2.2,
    );
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.45;
  const basePortraitWidth = compact ? 1.12 : 1.62;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Soft lavender gallery lighting over the reflective purple lake */}
      <pointLight
        position={[0, 3.6, 3.2]}
        intensity={1.55}
        distance={18}
        decay={1.8}
        color={COLOR_PALETTE.pearlWhite}
      />
      <pointLight
        position={[0, 1.2, -3.5]}
        intensity={2.2}
        distance={24}
        decay={1.5}
        color={COLOR_PALETTE.softViolet}
      />

      {/* Continuous lakeside sanctuary environment */}
      <PurpleForestEnvironment
        variant="lakeshore"
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        fadeMultiplier={worldFade}
      />

      {/* Reflective purple lake surface (origin of Portrait Two's ripple emergence) */}
      <PurpleLakeSurface
        position={[0, -1.32, -5.8]}
        size={[36, 34]}
        controlRef={lakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      {/* Expanding central violet-pearl convergence glow */}
      <group ref={bloomHostRef} name="portrait-convergence-bloom" />

      {/* Geometric particle formations (organic swirl -> circle -> 3D diamond -> Pearl halo) */}
      <PortraitParticleChoreography
        controlRef={geoCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        compact={compact}
      />

      {/* The Three Supplied Photographs — frameless organic light-infused reveals */}
      <OrganicPortraitPlane
        assetId="image-giftie-01"
        baseWidth={basePortraitWidth}
        controlRef={p1CtrlRef}
        reducedMotion={reducedMotion}
        seed={1.3}
      />
      <OrganicPortraitPlane
        assetId="image-giftie-02"
        baseWidth={basePortraitWidth * 1.06}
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

      {/* Lead butterfly releasing violet particles for Portrait One */}
      <group ref={leadBfGroupRef} name="portrait-lead-butterfly">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={compact ? 0.36 : 0.44}
          visibilityRef={leadBfVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={0.6}
        />
      </group>

      {/* Coordinated scattering butterfly duo revealing Portrait Three */}
      <group ref={clusterBfARef} name="portrait-cluster-butterfly-a">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={compact ? 0.32 : 0.38}
          visibilityRef={clusterBfVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={2.4}
        />
      </group>
      <group ref={clusterBfBRef} name="portrait-cluster-butterfly-b">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={compact ? 0.3 : 0.36}
          visibilityRef={clusterBfVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={4.5}
        />
      </group>
    </SceneAtmosphereRig>
  );
}

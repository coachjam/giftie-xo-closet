'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { resetSceneCameraOffset, setSceneCameraOffset } from '@/src/animation/camera';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { audioEngine } from '@/src/engine/AudioEngine';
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

const PORTRAIT_TIMELINE_ID = 'portrait:three-reveals-and-shapes';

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
  // Portrait 1 (left — butterfly-wing spiral unfurl + pendulum float)
  p1Reveal: number;
  p1Opacity: number;
  p1EdgeDissolve: number;
  p1Sheen: number;
  p1SpinOffset: number;
  p1ScaleMul: number;
  // Portrait 2 (center — liquid lake-reflection rise + buoyancy pulse)
  p2Reveal: number;
  p2Opacity: number;
  p2EdgeDissolve: number;
  p2Fluid: number;
  p2Sheen: number;
  p2RiseY: number;
  // Portrait 3 (right — butterfly-scatter prism bloom + 3D tilt unfold)
  p3Reveal: number;
  p3Opacity: number;
  p3EdgeDissolve: number;
  p3Sheen: number;
  p3TiltX: number;
  p3SlideZ: number;
  // Scene 11 shape progression: First present -> Circle -> Triangle -> Heart
  circleMix: number;
  circleOrbitAngle: number;
  triangleMix: number;
  heartMix: number;
  morphCircle: number;
  morphTriangle: number;
  morphHeart: number;
  particleOpacity: number;
  particleSpin: number;
  particlePulse: number;
  bloomIntensity: number;
  lakeRipple: number;
  // Escort butterflies
  bfLeadX: number;
  bfLeadY: number;
  bfLeadZ: number;
  bfLeadVis: number;
  bfClusterScatter: number;
  bfClusterVis: number;
  // Subtle camera motion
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
  const baseX = compact ? 1.15 : 2.05;
  const spread = state.bfClusterScatter;
  if (clusterGroupA) {
    clusterGroupA.position.set(baseX - spread * 1.4, 0.85 + spread * 0.9, 0.55 + spread * 0.8);
  }
  if (clusterGroupB) {
    clusterGroupB.position.set(baseX + spread * 1.35, 0.45 + spread * 1.1, 0.35 - spread * 0.7);
  }
}

/**
 * Scenes 10–11 — The Three Portrait Reveals & Circle / Triangle / Heart Choreography.
 *
 * All three portraits appear swiftly with completely distinct individual animations:
 * - Portrait 01: Butterfly-escorted spiral unfurl with pendulum glide.
 * - Portrait 02: Liquid lake-reflection rise from a concentric water ripple.
 * - Portrait 03: Scattering-butterfly prism bloom with 3D tilt unfold & light sweep.
 * After all three are clearly present, particles and portraits choreograph through
 * Circle -> Triangle -> glowing Heart formations before settling for Scene 12.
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
    morphTriangle: 0,
    morphHeart: reducedMotion ? 1 : 0,
    morphPearl: 0,
    ascend: 0,
    opacity: 0.8,
    spin: 0.32,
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
    p1SpinOffset: 0,
    p1ScaleMul: 1,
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
    p3TiltX: 0,
    p3SlideZ: 0,
    circleMix: 0,
    circleOrbitAngle: 0,
    triangleMix: 0,
    heartMix: reducedMotion ? 1 : 0,
    morphCircle: 0,
    morphTriangle: 0,
    morphHeart: reducedMotion ? 1 : 0,
    particleOpacity: 0.8,
    particleSpin: 0.32,
    particlePulse: 0,
    bloomIntensity: reducedMotion ? 0.3 : 0.1,
    lakeRipple: 0,
    bfLeadX: compact ? -1.4 : -2.4,
    bfLeadY: 0.9,
    bfLeadZ: 2.4,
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

    const geo = new THREE.PlaneGeometry(7.8, 7.8);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uIntensity: { value: reducedMotion ? 0.3 : 0.1 },
        uInnerColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
        uOuterColor: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
      },
      vertexShader: BLOOM_VERTEX_SHADER,
      fragmentShader: BLOOM_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.82, -1.65);
    host.add(mesh);
    bloomMatRef.current = mat;

    return () => {
      host.remove(mesh);
      geo.dispose();
      mat.dispose();
      bloomMatRef.current = null;
    };
  }, [reducedMotion]);

  // GSAP Scenes 10–11: Swift distinct entrances -> hold together -> Circle -> Triangle -> Heart
  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.p1Reveal = 1;
      state.p1Opacity = 1;
      state.p1SpinOffset = 0;
      state.p1ScaleMul = 1;
      state.p2Reveal = 1;
      state.p2Opacity = 1;
      state.p2Fluid = 0;
      state.p2RiseY = 0;
      state.p3Reveal = 1;
      state.p3Opacity = 1;
      state.p3TiltX = 0;
      state.p3SlideZ = 0;
      state.circleMix = 0;
      state.triangleMix = 0;
      state.heartMix = 1;
      state.morphCircle = 1;
      state.morphTriangle = 1;
      state.morphHeart = 1;
      state.bloomIntensity = 0.32;
      state.bfLeadVis = 0.85;
      state.bfClusterVis = 0.85;
      state.bfClusterScatter = 0.85;
      leadBfVisRef.current = 0.85;
      clusterBfVisRef.current = 0.85;
      resetSceneCameraOffset();
      return () => {
        resetSceneCameraOffset();
      };
    }

    // Initial state: each portrait has a distinct entrance starting pose
    state.p1Reveal = 0;
    state.p1Opacity = 0;
    state.p1EdgeDissolve = 0.3;
    state.p1Sheen = -0.6;
    state.p1SpinOffset = -1.25; // Spiral-in rotation
    state.p1ScaleMul = 0.68;

    state.p2Reveal = 0;
    state.p2Opacity = 0;
    state.p2EdgeDissolve = 0.22;
    state.p2Fluid = 1.0; // Liquid water rise
    state.p2Sheen = -0.6;
    state.p2RiseY = -2.15;

    state.p3Reveal = 0;
    state.p3Opacity = 0;
    state.p3EdgeDissolve = 0.28;
    state.p3Sheen = -0.6;
    state.p3TiltX = -0.58; // 3D tilt prism unfold
    state.p3SlideZ = -1.6;

    state.circleMix = 0;
    state.circleOrbitAngle = 0;
    state.triangleMix = 0;
    state.heartMix = 0;
    state.morphCircle = 0;
    state.morphTriangle = 0;
    state.morphHeart = 0;
    state.particleOpacity = 0.72;
    state.particleSpin = 0.3;
    state.particlePulse = 0;
    state.bloomIntensity = 0.1;
    state.lakeRipple = 0;

    state.bfLeadX = compact ? -1.4 : -2.6;
    state.bfLeadY = 0.9;
    state.bfLeadZ = 3.0;
    state.bfLeadVis = 0;
    state.bfClusterScatter = 0;
    state.bfClusterVis = 0;

    state.camOrbitAngle = 0;
    state.camPosZ = 0.35;
    state.camFov = 0;

    leadBfVisRef.current = 0;
    clusterBfVisRef.current = 0;

    const tl = createManagedTimeline({
      id: PORTRAIT_TIMELINE_ID,
      sceneId: 'portrait',
    });

    // --- PHASE 1 (0.0s -> 3.8s): All three portraits arrive swiftly with unique animations ---
    // Portrait 01: Butterfly spiral unfurl
    tl.to(state, { bfLeadVis: 1, duration: 0.4, ease: 'power2.out' }, 0.05)
      .to(
        state,
        {
          bfLeadX: compact ? -1.2 : -2.05,
          bfLeadY: 0.8,
          bfLeadZ: 0.25,
          duration: 1.15,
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
          p1SpinOffset: 0,
          p1ScaleMul: 1,
          duration: 1.25,
          ease: 'power3.out',
        },
        0.2,
      )
      .to(state, { p1Sheen: 1.65, duration: 1.1, ease: 'power1.inOut' }, 0.65)
      .to(
        state,
        {
          bfLeadX: compact ? -1.75 : -3.2,
          bfLeadY: 1.85,
          bfLeadZ: -0.9,
          duration: 1.4,
          ease: 'sine.out',
        },
        1.15,
      );

    // Portrait 02: Concentric lake ripple + liquid upward emergence
    tl.to(state, { lakeRipple: 1, duration: 2.0, ease: 'power1.out' }, 0.95)
      .to(
        state,
        {
          p2Opacity: 1,
          p2Reveal: 1,
          p2RiseY: 0,
          p2Fluid: 0.05,
          p2EdgeDissolve: 0,
          duration: 1.55,
          ease: 'power3.out',
        },
        1.15,
      )
      .to(state, { p2Sheen: 1.65, duration: 1.15, ease: 'power1.inOut' }, 1.9);

    // Portrait 03: Coordinated butterfly scatter + 3D prism tilt bloom
    tl.to(state, { bfClusterVis: 1, duration: 0.35, ease: 'power2.out' }, 1.9)
      .to(
        state,
        {
          bfClusterScatter: 1.2,
          duration: 1.4,
          ease: 'power2.out',
        },
        2.15,
      )
      .to(
        state,
        {
          p3Opacity: 1,
          p3Reveal: 1,
          p3EdgeDissolve: 0,
          p3TiltX: 0,
          p3SlideZ: 0,
          duration: 1.35,
          ease: 'back.out(1.2)',
        },
        2.2,
      )
      .to(state, { p3Sheen: 1.65, duration: 1.2, ease: 'power2.inOut' }, 2.75);

    // --- Hold all 3 portraits proudly visible together (3.6s -> 4.6s) ---

    // --- PHASE 2 (4.6s -> 6.6s): CIRCLE formation + graceful orbital motion ---
    tl.call(() => audioEngine.playSfx('portrait-morph'), undefined, 4.6)
      .to(
        state,
        {
          morphCircle: 1,
          circleMix: 1,
          circleOrbitAngle: Math.PI * 0.65,
          p1EdgeDissolve: 0.14,
          p2EdgeDissolve: 0.12,
          p3EdgeDissolve: 0.14,
          particleOpacity: 0.92,
          particleSpin: 0.62,
          camOrbitAngle: 0.18,
          camPosZ: 0.65,
          duration: 1.9,
          ease: 'sine.inOut',
        },
        4.6,
      )
      // --- PHASE 3 (6.6s -> 8.6s): TRIANGLE formation (portraits form balanced triad inside sacred prism!) ---
      .call(() => audioEngine.playSfx('portrait-morph'), undefined, 6.6)
      .call(() => audioEngine.playSfx('magical-chimes'), undefined, 8.6)
      .to(
        state,
        {
          morphTriangle: 1,
          circleMix: 0,
          triangleMix: 1,
          p1EdgeDissolve: 0.05,
          p2EdgeDissolve: 0.04,
          p3EdgeDissolve: 0.05,
          particleSpin: 0.45,
          camOrbitAngle: -0.16,
          camPosZ: 0.45,
          camFov: -1.5,
          bloomIntensity: 0.28,
          duration: 1.9,
          ease: 'sine.inOut',
        },
        6.6,
      )
      // --- PHASE 4 (8.6s -> 10.8s): Glowing HEART formation wrapping all 3 portraits ---
      .to(
        state,
        {
          morphHeart: 1,
          triangleMix: 0,
          heartMix: 1,
          p1EdgeDissolve: 0,
          p2EdgeDissolve: 0,
          p3EdgeDissolve: 0,
          particleSpin: 0.2,
          particlePulse: 0.42,
          bloomIntensity: 0.5,
          camOrbitAngle: 0,
          camPosZ: -0.1,
          camFov: -1.0,
          duration: 1.85,
          ease: 'power2.inOut',
        },
        8.6,
      )
      .to(
        state,
        {
          particlePulse: 0.12,
          bloomIntensity: 0.3,
          duration: 1.1,
          ease: 'power2.out',
        },
        10.5,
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

    // Base triptych positions (mobile-safe & desktop balanced)
    const spreadX = compact ? 1.14 : 2.12;
    const baseOuterY = compact ? 0.68 : 0.7;
    const baseCenterY = compact ? 1.02 : 0.92;
    const outerZ = compact ? -0.42 : -0.55;
    const centerZ = compact ? 0.06 : -0.12;

    // Distinct continuous idle animations for each portrait!
    // Portrait 1: gentle pendulum sway
    const p1FloatY = reducedMotion ? 0 : Math.sin(t * 1.15) * 0.06;
    const p1PendulumRotY = reducedMotion ? 0 : Math.sin(t * 0.95) * 0.07;

    // Portrait 2: calm water-buoyancy hover + soft breath scale
    const p2FloatY = reducedMotion ? 0 : Math.sin(t * 1.35 + 1.4) * 0.07;
    const p2BreathScale = reducedMotion ? 1 : 1 + Math.sin(t * 1.6) * 0.024;

    // Portrait 3: delicate 3D figure-8 drift
    const p3DriftX = reducedMotion ? 0 : Math.sin(t * 0.85 + 2.2) * 0.055;
    const p3FloatY = reducedMotion ? 0 : Math.sin(t * 1.7 + 2.2) * 0.055;

    const orbitRX = compact ? 1.32 : 2.25;
    const orbitRZ = compact ? 0.92 : 1.25;
    const exitTighten = THREE.MathUtils.smoothstep(transitionProgress, 0, 0.55);

    // Blend targets: Base -> Circle Orbit -> Triangle Triad -> Heart Framing
    // Triangle triad puts Portrait 2 high apex, Portrait 1 bottom-left, Portrait 3 bottom-right
    const triX1 = compact ? -1.18 : -1.95;
    const triY1 = compact ? 0.34 : 0.35;
    const triY2 = compact ? 1.42 : 1.48;
    const triX3 = compact ? 1.18 : 1.95;
    const triY3 = compact ? 0.34 : 0.35;

    // Heart framing keeps all 3 nestled warmly inside the glowing heart lobes
    const heartX1 = compact ? -1.04 : -1.85;
    const heartY1 = compact ? 0.86 : 0.92;
    const heartY2 = compact ? 1.12 : 1.06;
    const heartX3 = compact ? 1.04 : 1.85;
    const heartY3 = compact ? 0.86 : 0.92;

    // Portrait 1
    const a1 = state.circleOrbitAngle + Math.PI * 0.95;
    let x1 = THREE.MathUtils.lerp(-spreadX, Math.cos(a1) * orbitRX, state.circleMix);
    let y1 = THREE.MathUtils.lerp(baseOuterY, baseOuterY + 0.1, state.circleMix);
    let z1 = THREE.MathUtils.lerp(outerZ, Math.sin(a1) * orbitRZ - 0.45, state.circleMix);
    x1 = THREE.MathUtils.lerp(x1, triX1, state.triangleMix);
    y1 = THREE.MathUtils.lerp(y1, triY1, state.triangleMix);
    x1 = THREE.MathUtils.lerp(x1, heartX1, state.heartMix);
    y1 = THREE.MathUtils.lerp(y1, heartY1, state.heartMix);

    const p1 = p1CtrlRef.current;
    p1.posX = x1 * (1 - exitTighten * 0.1);
    p1.posY = y1 + p1FloatY + exitTighten * 0.16;
    p1.posZ = z1;
    p1.rotY = 0.18 + state.p1SpinOffset + p1PendulumRotY;
    p1.rotX = 0;
    p1.scale = state.p1ScaleMul * (1 - exitTighten * 0.04);
    p1.opacity = state.p1Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p1.reveal = state.p1Reveal;
    p1.edgeDissolve = state.p1EdgeDissolve + exitTighten * 0.18;
    p1.fluidWave = 0;
    p1.sheen = state.p1Sheen;
    p1.rimGlow = 0.98 + state.particlePulse * 0.45;

    // Portrait 2 (center hero)
    const a2 = state.circleOrbitAngle + Math.PI * 0.3;
    let x2 = THREE.MathUtils.lerp(0, Math.cos(a2) * orbitRX, state.circleMix);
    let y2 = THREE.MathUtils.lerp(baseCenterY, baseCenterY + 0.12, state.circleMix);
    let z2 = THREE.MathUtils.lerp(centerZ, Math.sin(a2) * orbitRZ - 0.35, state.circleMix);
    x2 = THREE.MathUtils.lerp(x2, 0, state.triangleMix);
    y2 = THREE.MathUtils.lerp(y2, triY2, state.triangleMix);
    x2 = THREE.MathUtils.lerp(x2, 0, state.heartMix);
    y2 = THREE.MathUtils.lerp(y2, heartY2, state.heartMix);

    const p2 = p2CtrlRef.current;
    p2.posX = x2;
    p2.posY = y2 + state.p2RiseY + p2FloatY + exitTighten * 0.16;
    p2.posZ = z2;
    p2.rotY = THREE.MathUtils.lerp(0, -Math.cos(a2) * 0.25, state.circleMix);
    p2.rotX = 0;
    p2.scale = 1.06 * p2BreathScale;
    p2.opacity = state.p2Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p2.reveal = state.p2Reveal;
    p2.edgeDissolve = state.p2EdgeDissolve + exitTighten * 0.18;
    p2.fluidWave = state.p2Fluid;
    p2.sheen = state.p2Sheen;
    p2.rimGlow = 1.08 + state.particlePulse * 0.5;

    // Portrait 3
    const a3 = state.circleOrbitAngle + Math.PI * 1.62;
    let x3 = THREE.MathUtils.lerp(spreadX, Math.cos(a3) * orbitRX, state.circleMix);
    let y3 = THREE.MathUtils.lerp(baseOuterY, baseOuterY + 0.1, state.circleMix);
    let z3 = THREE.MathUtils.lerp(outerZ, Math.sin(a3) * orbitRZ - 0.45, state.circleMix);
    x3 = THREE.MathUtils.lerp(x3, triX3, state.triangleMix);
    y3 = THREE.MathUtils.lerp(y3, triY3, state.triangleMix);
    x3 = THREE.MathUtils.lerp(x3, heartX3, state.heartMix);
    y3 = THREE.MathUtils.lerp(y3, heartY3, state.heartMix);

    const p3 = p3CtrlRef.current;
    p3.posX = x3 * (1 - exitTighten * 0.1) + p3DriftX;
    p3.posY = y3 + p3FloatY + exitTighten * 0.16;
    p3.posZ = z3 + state.p3SlideZ;
    p3.rotY = -0.18;
    p3.rotX = state.p3TiltX;
    p3.scale = 1 - exitTighten * 0.04;
    p3.opacity = state.p3Opacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.35, 0.9));
    p3.reveal = state.p3Reveal;
    p3.edgeDissolve = state.p3EdgeDissolve + exitTighten * 0.18;
    p3.fluidWave = 0;
    p3.sheen = state.p3Sheen;
    p3.rimGlow = 0.98 + state.particlePulse * 0.45;

    // Sync Circle -> Triangle -> Heart particle choreography
    const geo = geoCtrlRef.current;
    geo.morphCircle = state.morphCircle;
    geo.morphTriangle = state.morphTriangle;
    geo.morphHeart = state.morphHeart;
    geo.morphPearl = 0;
    geo.spin = state.particleSpin;
    geo.pulse = state.particlePulse + exitTighten * 0.35;
    geo.opacity =
      state.particleOpacity * (1 - THREE.MathUtils.smoothstep(transitionProgress, 0.4, 0.95));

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

    const camX = reducedMotion ? 0 : Math.sin(state.camOrbitAngle) * 2.0 - dragProgress * 0.55;
    const camZ = reducedMotion ? 0 : state.camPosZ - exitTighten * 0.8;
    setSceneCameraOffset(
      camX,
      reducedMotion ? 0 : Math.cos(t * 0.42) * 0.05,
      camZ,
      -dragProgress * 0.25,
      0.28,
      -0.4,
      state.camFov - exitTighten * 2.0,
    );
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.55, 1.0) * 0.45;
  const basePortraitWidth = compact ? 1.1 : 1.62;

  return (
    <SceneAtmosphereRig {...props}>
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

      <PurpleForestEnvironment
        variant="lakeshore"
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        fadeMultiplier={worldFade}
      />

      <PurpleLakeSurface
        position={[0, -1.32, -5.8]}
        size={[36, 34]}
        controlRef={lakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      <group ref={bloomHostRef} name="portrait-convergence-bloom" />

      <PortraitParticleChoreography
        controlRef={geoCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
        compact={compact}
      />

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

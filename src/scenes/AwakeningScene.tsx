'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  createOpeningParticleField,
  disposeOpeningParticleField,
  type OpeningParticleFieldResources,
} from '@/src/animation/particles';
import { dampValue } from '@/src/animation/physics';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { SceneComponentProps } from '@/src/types/scene';

const PULSE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PULSE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uOpacity;
  uniform float uReducedMotion;
  uniform vec3 uCoreColor;
  uniform vec3 uRingColor;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist > 1.0) discard;

    // Expanding luminous lavender ring + soft central breath
    float radius = mix(0.06, 0.72, uPulse);
    float ringWidth = mix(0.09, 0.16, uPulse);
    float ring = exp(-pow((dist - radius) / ringWidth, 2.0));

    float breath = 1.0 + sin(uTime * 1.15) * mix(0.08, 0.015, uReducedMotion);
    float softCore = smoothstep(0.68, 0.0, dist) * 0.28 * breath;

    // Gentle expanding ripple wave after initial convergence
    float wavePhase = fract(uTime * 0.14);
    float secondaryRadius = mix(0.18, 0.92, wavePhase);
    float secondaryRing = exp(-pow((dist - secondaryRadius) / 0.12, 2.0))
      * (1.0 - wavePhase)
      * smoothstep(0.5, 1.0, uPulse)
      * mix(0.32, 0.0, uReducedMotion);

    float intensity = (ring * 0.52 + softCore + secondaryRing) * uOpacity;
    if (intensity < 0.006) discard;

    vec3 color = mix(uCoreColor, uRingColor, smoothstep(0.1, 0.75, dist));
    gl_FragColor = vec4(color, clamp(intensity, 0.0, 0.42));
  }
`;

interface AwakeningChoreographyState {
  reveal: number;
  gather: number;
  swirl: number;
  pulse: number;
  haloOpacity: number;
  butterflyVisibility: number;
}

/**
 * Scene 01 — The White Beginning (Phase 02).
 *
 * Opens in calm pearl-white stillness before isolated purple particles enter
 * from the edges, multiply with depth parallax, converge into a luminous
 * circular halo with a soft lavender pulse, and welcome the recurring glowing
 * purple butterfly motif.
 */
export function AwakeningScene(props: SceneComponentProps) {
  const { dragProgress, transitionProgress, reducedMotion, qualityProfile } = props;
  const status = useExperienceStore((state) => state.status);
  const isExperienceReady = status !== 'INITIALIZING' && status !== 'LOADING';
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const aspectBucket = viewportWidth / Math.max(viewportHeight, 1) < 0.85 ? 0.65 : 1.6;

  const stageHostRef = useRef<THREE.Group>(null);
  const particleResourcesRef = useRef<OpeningParticleFieldResources | null>(null);
  const pulseMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const elapsedRef = useRef(0);
  const dampedDragRef = useRef(0);
  const butterflyVisRef = useRef(reducedMotion ? 0.92 : 0);

  const choreographyRef = useRef<AwakeningChoreographyState>({
    reveal: reducedMotion ? 1 : 0,
    gather: reducedMotion ? 1 : 0,
    swirl: reducedMotion ? 0.12 : 1.55,
    pulse: reducedMotion ? 0.72 : 0,
    haloOpacity: reducedMotion ? 0.55 : 0,
    butterflyVisibility: reducedMotion ? 0.92 : 0,
  });

  // Strict Mode–safe GPU resource construction and disposal.
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const particleResources = createOpeningParticleField({
      mode: 'awakening-circle',
      requestedCount: 1650,
      profile: qualityProfile,
      reducedMotion,
      viewportAspect: aspectBucket,
      primaryColorHex: COLOR_PALETTE.royalPurple,
      secondaryColorHex: COLOR_PALETTE.softViolet,
    });

    const points = new THREE.Points(particleResources.geometry, particleResources.material);
    points.name = 'awakening-particle-field';
    points.frustumCulled = false;

    const pulseGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const pulseMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: reducedMotion ? 0.72 : 0 },
        uOpacity: { value: reducedMotion ? 0.55 : 0 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uCoreColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
        uRingColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      },
      vertexShader: PULSE_VERTEX_SHADER,
      fragmentShader: PULSE_FRAGMENT_SHADER,
    });

    const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    pulseMesh.name = 'awakening-lavender-pulse';
    pulseMesh.position.set(0, 0, -0.8);

    host.add(pulseMesh, points);
    particleResourcesRef.current = particleResources;
    pulseMaterialRef.current = pulseMat;

    return () => {
      host.remove(pulseMesh, points);
      disposeOpeningParticleField(particleResources);
      pulseGeo.dispose();
      pulseMat.dispose();
      particleResourcesRef.current = null;
      pulseMaterialRef.current = null;
    };
  }, [aspectBucket, qualityProfile, reducedMotion]);

  // GSAP Scene 01 entrance sequence begins strictly after boot/loading veil clears.
  useEffect(() => {
    const state = choreographyRef.current;

    if (!isExperienceReady) {
      state.reveal = 0;
      state.gather = 0;
      state.swirl = 1.55;
      state.pulse = 0;
      state.haloOpacity = 0;
      state.butterflyVisibility = 0;
      butterflyVisRef.current = 0;
      return;
    }

    if (reducedMotion) {
      state.reveal = 1;
      state.gather = 1;
      state.swirl = 0.12;
      state.pulse = 0.72;
      state.haloOpacity = 0.55;
      state.butterflyVisibility = 0.92;
      butterflyVisRef.current = 0.92;
      return;
    }

    state.reveal = 0;
    state.gather = 0;
    state.swirl = 1.55;
    state.pulse = 0;
    state.haloOpacity = 0;
    state.butterflyVisibility = 0;
    butterflyVisRef.current = 0;

    const tl = createManagedTimeline({
      id: 'opening:awakening-sequence',
      sceneId: 'awakening',
    });

    // 0.9s calm pearl-white stillness -> particles enter -> converge into circular halo -> pulse -> butterfly
    tl.to(
      state,
      {
        reveal: 1,
        duration: 1.4,
        ease: 'power2.out',
      },
      0.9,
    )
      .to(
        state,
        {
          gather: 1,
          swirl: 0.18,
          duration: 1.85,
          ease: 'power2.inOut',
        },
        1.45,
      )
      .to(
        state,
        {
          pulse: 0.78,
          haloOpacity: 0.62,
          duration: 1.65,
          ease: 'power2.out',
        },
        1.85,
      )
      .to(
        state,
        {
          butterflyVisibility: 1,
          duration: 1.25,
          ease: 'power2.out',
        },
        2.5,
      );

    return () => {
      killTimeline('opening:awakening-sequence');
    };
  }, [isExperienceReady, reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;

    dampedDragRef.current = dampValue(
      dampedDragRef.current,
      reducedMotion ? 0 : dragProgress,
      reducedMotion ? 14 : 7,
      dt,
    );

    const state = choreographyRef.current;
    butterflyVisRef.current = state.butterflyVisibility;

    // Full particle scatter burst as Scene 01 transitions into Scene 02 (before midpoint swap)
    const exitCurve =
      transitionProgress > 0
        ? THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.48, 1), 0, 1)
        : 0;

    const particles = particleResourcesRef.current;
    if (particles) {
      const { uniforms } = particles.material;
      uniforms.uTime.value = elapsedRef.current;
      uniforms.uReveal.value = state.reveal;
      uniforms.uGather.value = THREE.MathUtils.clamp(state.gather - exitCurve * 0.45, 0, 1);
      uniforms.uSwirl.value = state.swirl + exitCurve * 1.45;
      uniforms.uDissolve.value = exitCurve;
      uniforms.uDrag.value = dampedDragRef.current;
      uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      const scatterOpacity = THREE.MathUtils.lerp(0.88, 0.96, Math.min(exitCurve * 2.0, 1));
      uniforms.uOpacity.value = reducedMotion ? 0.88 * (1 - exitCurve) : scatterOpacity;
    }

    const pulseMat = pulseMaterialRef.current;
    if (pulseMat) {
      pulseMat.uniforms.uTime.value = elapsedRef.current;
      pulseMat.uniforms.uPulse.value = state.pulse + exitCurve * 0.35;
      pulseMat.uniforms.uOpacity.value = state.haloOpacity * (1 - exitCurve * 0.9);
      pulseMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    }
  });

  return (
    <SceneAtmosphereRig {...props}>
      <group ref={stageHostRef} name="awakening-visual-stage" />
      <PurpleButterflyMotif
        anchor={aspectBucket < 1 ? [0.85, 0.95, 0.65] : [1.65, 0.72, 0.7]}
        scale={aspectBucket < 1 ? 0.38 : 0.48}
        visibilityRef={butterflyVisRef}
        dragProgress={dragProgress}
        transitionProgress={transitionProgress}
        reducedMotion={reducedMotion}
        phaseOffset={0.4}
      />
    </SceneAtmosphereRig>
  );
}

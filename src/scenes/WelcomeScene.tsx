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
import type { SceneComponentProps } from '@/src/types/scene';

const AURA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSheen;
  uniform float uReducedMotion;
  uniform vec3 uAuraColor;
  uniform vec3 uHighlightColor;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * vec2(1.75, 2.25);
    float dist = length(centered);
    if (dist > 1.2) discard;

    // Soft elliptical violet atmosphere framing the Welcome title formation
    float breath = 1.0 + sin(uTime * 0.9) * mix(0.06, 0.01, uReducedMotion);
    float radialGlow = smoothstep(1.15, 0.05, dist) * 0.36 * breath;

    // Diagonal pearl light sweep after the title settles
    float diag = vUv.x * 0.85 + vUv.y * 0.35;
    float sweepBand = exp(-pow((diag - uSheen) / 0.14, 2.0))
      * smoothstep(1.0, 0.15, dist)
      * mix(0.45, 0.0, uReducedMotion);

    vec3 color = mix(uAuraColor, uHighlightColor, clamp(sweepBand * 1.4, 0.0, 1.0));
    float alpha = (radialGlow + sweepBand * 0.32) * uOpacity;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.45));
  }
`;

interface WelcomeChoreographyState {
  reveal: number;
  gather: number;
  swirl: number;
  particleOpacity: number;
  auraOpacity: number;
  sheen: number;
  butterflyVisibility: number;
}

/**
 * Scenes 02–04 — Welcome Formation, First Invitation & Disintegration (Phase 02).
 *
 * Particles coalesce into a luminous "WELCOME TO / GIFTIE XO CLOSET" particle
 * constellation surrounded by gently floating lavender-violet dust and the
 * recurring purple butterfly. Once settled, the editorial title crystallizes
 * cleanly out of the particles while ambient dust shimmers softly around it.
 * When the visitor initiates the swipe transition, the constellation boosts,
 * rotates around its center, bursts into scattering purple dust, swells toward
 * the camera, and clears cleanly into the next chapter.
 */
export function WelcomeScene(props: SceneComponentProps) {
  const { dragProgress, transitionProgress, reducedMotion, qualityProfile } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const aspectBucket = viewportWidth / Math.max(viewportHeight, 1) < 0.85 ? 0.65 : 1.6;

  const stageHostRef = useRef<THREE.Group>(null);
  const particleResourcesRef = useRef<OpeningParticleFieldResources | null>(null);
  const auraMaterialRef = useRef<THREE.ShaderMaterial | null>(null);
  const elapsedRef = useRef(0);
  const dampedDragRef = useRef(0);
  const butterflyVisRef = useRef(reducedMotion ? 0.9 : 0);

  const choreographyRef = useRef<WelcomeChoreographyState>({
    reveal: 1,
    gather: reducedMotion ? 1 : 0.08,
    swirl: reducedMotion ? 0.08 : 1.35,
    particleOpacity: reducedMotion ? 0.52 : 0.92,
    auraOpacity: reducedMotion ? 0.48 : 0,
    sheen: -0.6,
    butterflyVisibility: reducedMotion ? 0.9 : 0,
  });

  // Strict Mode–safe GPU particle constellation & ambient violet aura lifecycle.
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const particleResources = createOpeningParticleField({
      mode: 'welcome-text',
      requestedCount: 2400,
      profile: qualityProfile,
      reducedMotion,
      viewportAspect: aspectBucket,
      primaryColorHex: COLOR_PALETTE.deepPurple,
      secondaryColorHex: COLOR_PALETTE.royalPurple,
    });

    const points = new THREE.Points(particleResources.geometry, particleResources.material);
    points.name = 'welcome-particle-constellation';
    points.frustumCulled = false;

    const auraGeo = new THREE.PlaneGeometry(aspectBucket < 1 ? 5.6 : 8.8, 4.8);
    const auraMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: reducedMotion ? 0.48 : 0 },
        uSheen: { value: -0.6 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uAuraColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
        uHighlightColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
      },
      vertexShader: AURA_VERTEX_SHADER,
      fragmentShader: AURA_FRAGMENT_SHADER,
    });

    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.name = 'welcome-violet-aura';
    auraMesh.position.set(0, 0.05, -0.75);

    host.add(auraMesh, points);
    particleResourcesRef.current = particleResources;
    auraMaterialRef.current = auraMat;

    return () => {
      host.remove(auraMesh, points);
      disposeOpeningParticleField(particleResources);
      auraGeo.dispose();
      auraMat.dispose();
      particleResourcesRef.current = null;
      auraMaterialRef.current = null;
    };
  }, [aspectBucket, qualityProfile, reducedMotion]);

  // GSAP Welcome formation & light-sweep sequence managed via shared registry.
  useEffect(() => {
    const state = choreographyRef.current;

    if (reducedMotion) {
      state.reveal = 1;
      state.gather = 1;
      state.swirl = 0.08;
      state.particleOpacity = 0.52;
      state.auraOpacity = 0.48;
      state.sheen = -0.6;
      state.butterflyVisibility = 0.9;
      butterflyVisRef.current = 0.9;
      return;
    }

    state.reveal = 0.88;
    state.gather = 0.08;
    state.swirl = 1.35;
    state.particleOpacity = 0.92;
    state.auraOpacity = 0;
    state.sheen = -0.6;
    state.butterflyVisibility = 0;
    butterflyVisRef.current = 0;

    const tl = createManagedTimeline({
      id: 'opening:welcome-sequence',
      sceneId: 'welcome',
    });

    // 0.0s -> 1.75s: Particles gather first into the Welcome constellation
    tl.to(
      state,
      {
        reveal: 1,
        duration: 0.45,
        ease: 'power1.out',
      },
      0,
    )
      .to(
        state,
        {
          gather: 1,
          swirl: 0.08,
          duration: 1.7,
          ease: 'power3.out',
        },
        0.05,
      )
      .to(
        state,
        {
          auraOpacity: 0.52,
          duration: 1.25,
          ease: 'power2.out',
        },
        0.4,
      )
      .to(
        state,
        {
          butterflyVisibility: 1,
          duration: 1.2,
          ease: 'power2.out',
        },
        1.0,
      )
      // 1.75s -> 2.55s: Soften settled constellation as crisp editorial title crystallizes out of it
      .to(
        state,
        {
          particleOpacity: 0.54,
          duration: 0.85,
          ease: 'power2.out',
        },
        1.75,
      )
      // 2.45s -> 3.65s: Subtle pearl light sweep across the settled formation
      .to(
        state,
        {
          sheen: 1.65,
          duration: 1.25,
          ease: 'power2.inOut',
        },
        2.45,
      );

    return () => {
      killTimeline('opening:welcome-sequence');
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;

    dampedDragRef.current = dampValue(
      dampedDragRef.current,
      reducedMotion ? 0 : dragProgress,
      reducedMotion ? 14 : 7.5,
      dt,
    );

    const state = choreographyRef.current;
    butterflyVisRef.current = state.butterflyVisibility;

    // Scene 04 disintegration spans transitionProgress 0..0.48 before midpoint scene swap.
    const dissolve =
      transitionProgress > 0
        ? THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.48, 1), 0, 1)
        : 0;

    const particles = particleResourcesRef.current;
    if (particles) {
      const { uniforms } = particles.material;
      uniforms.uTime.value = elapsedRef.current;
      uniforms.uReveal.value = state.reveal;
      uniforms.uGather.value = state.gather;
      uniforms.uSwirl.value = state.swirl;
      uniforms.uDissolve.value = dissolve;
      uniforms.uDrag.value = dampedDragRef.current;
      uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      // Boost dust visibility during disintegration scatter so typography clearly bursts back into purple dust
      const activeOpacity = THREE.MathUtils.lerp(state.particleOpacity, 0.94, Math.min(dissolve * 2.2, 1));
      uniforms.uOpacity.value = reducedMotion ? 0.52 * (1 - dissolve) : activeOpacity;
    }

    const auraMat = auraMaterialRef.current;
    if (auraMat) {
      auraMat.uniforms.uTime.value = elapsedRef.current;
      auraMat.uniforms.uOpacity.value = state.auraOpacity * (1 - dissolve);
      auraMat.uniforms.uSheen.value = state.sheen;
      auraMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
    }
  });

  return (
    <SceneAtmosphereRig {...props}>
      <group ref={stageHostRef} name="welcome-visual-stage" />
      <PurpleButterflyMotif
        anchor={aspectBucket < 1 ? [-0.9, 1.05, 0.7] : [-1.85, 0.92, 0.75]}
        scale={aspectBucket < 1 ? 0.36 : 0.46}
        visibilityRef={butterflyVisRef}
        dragProgress={dragProgress}
        transitionProgress={transitionProgress}
        reducedMotion={reducedMotion}
        phaseOffset={2.2}
      />
    </SceneAtmosphereRig>
  );
}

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
import { dampValue } from '@/src/animation/physics';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import {
  AntiqueClockModel,
  type AntiqueClockControlState,
} from '@/src/scenes/shared/AntiqueClockModel';
import type { SceneComponentProps } from '@/src/types/scene';

const RIPPLE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RIPPLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uRipple;
  uniform float uShadowStrength;
  uniform float uOpacity;
  uniform vec3 uShadowColor;
  uniform vec3 uRingColor;
  uniform vec3 uGlowColor;

  varying vec2 vUv;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float dist = length(centered);
    if (dist > 1.0) discard;

    // Soft grounded radial contact shadow directly beneath the antique clock
    float shadow = smoothstep(0.38, 0.02, dist) * 0.34 * uShadowStrength;

    // Primary & secondary expanding circular energy ripples on impact
    float r1 = mix(0.06, 0.92, uRipple);
    float ring1 = exp(-pow((dist - r1) / 0.045, 2.0)) * (1.0 - smoothstep(0.55, 1.0, uRipple));

    float r2Phase = clamp((uRipple - 0.14) / 0.86, 0.0, 1.0);
    float r2 = mix(0.05, 0.78, r2Phase);
    float ring2 = exp(-pow((dist - r2) / 0.032, 2.0)) * (1.0 - smoothstep(0.5, 1.0, r2Phase)) * step(0.14, uRipple);

    float energy = (ring1 * 0.85 + ring2 * 0.55) * step(0.005, uRipple);

    vec3 col = mix(uShadowColor, mix(uRingColor, uGlowColor, clamp(ring1, 0.0, 1.0)), clamp(energy * 1.4, 0.0, 1.0));
    float alpha = clamp((shadow + energy * 0.62) * uOpacity, 0.0, 0.78);
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

interface ClockSceneAnimState {
  ripple: number;
  shockwave: number;
  shadowStrength: number;
  cameraPushZ: number;
}

/**
 * Scene 05 — The Clock's Arrival (Phase 03).
 *
 * The antique clock descends from above with realistic gravity acceleration,
 * lands with a controlled bounce, triggers an expanding circular energy ripple
 * and lavender dust shockwave, settles into poise, and begins authentic 1Hz
 * mechanical ticking while the environment becomes serene.
 * (No butterfly appears during the clock sequence per Master Spec §18.)
 */
export function ClockScene(props: SceneComponentProps) {
  const { dragProgress, transitionProgress, reducedMotion, qualityProfile } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const isPortrait = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const stageHostRef = useRef<THREE.Group>(null);
  const dustRef = useRef<AtmosphericDustFieldResources | null>(null);
  const rippleMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const elapsedRef = useRef(0);
  const dampedDragRef = useRef(0);

  const restY = isPortrait ? 0.42 : 0.28;

  const clockCtrlRef = useRef<AntiqueClockControlState>({
    x: 0,
    y: reducedMotion ? restY : 6.2,
    z: 0,
    rotX: reducedMotion ? 0.04 : 0.16,
    rotY: reducedMotion ? 0.08 : -0.45,
    rotZ: 0,
    scale: 1,
    opacity: 1,
    emissiveGlow: 0.06,
    tickActive: reducedMotion,
    spinMultiplier: 1,
  });

  const sceneAnimRef = useRef<ClockSceneAnimState>({
    ripple: 0,
    shockwave: 0,
    shadowStrength: reducedMotion ? 0.9 : 0.08,
    cameraPushZ: 0,
  });

  // Strict Mode–safe GPU dust field & floor impact ripple construction/disposal.
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const dust = createAtmosphericDustField({
      mode: 'clock-drift',
      requestedCount: 1150,
      profile: qualityProfile,
      reducedMotion,
      primaryColorHex: COLOR_PALETTE.royalPurple,
      secondaryColorHex: COLOR_PALETTE.softViolet,
      blending: THREE.NormalBlending,
    });
    const points = new THREE.Points(dust.geometry, dust.material);
    points.name = 'clock-ambient-dust';
    points.frustumCulled = false;

    const rippleGeo = new THREE.PlaneGeometry(8.6, 8.6);
    const rippleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uRipple: { value: 0 },
        uShadowStrength: { value: reducedMotion ? 0.9 : 0.08 },
        uOpacity: { value: 1 },
        uShadowColor: { value: new THREE.Color(COLOR_PALETTE.deepPurple) },
        uRingColor: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
        uGlowColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
      },
      vertexShader: RIPPLE_VERTEX_SHADER,
      fragmentShader: RIPPLE_FRAGMENT_SHADER,
    });

    const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
    rippleMesh.name = 'clock-impact-ripple';
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.set(0, isPortrait ? -1.12 : -1.48, 0);

    host.add(rippleMesh, points);
    dustRef.current = dust;
    rippleMatRef.current = rippleMat;

    return () => {
      host.remove(rippleMesh, points);
      disposeAtmosphericDustField(dust);
      rippleGeo.dispose();
      rippleMat.dispose();
      dustRef.current = null;
      rippleMatRef.current = null;
    };
  }, [isPortrait, qualityProfile, reducedMotion]);

  // GSAP Scene 05 entrance choreography: gravity drop -> bounce -> energy ripple -> ticking.
  useEffect(() => {
    const ctrl = clockCtrlRef.current;
    const anim = sceneAnimRef.current;

    if (reducedMotion) {
      ctrl.x = 0;
      ctrl.y = restY;
      ctrl.z = 0;
      ctrl.rotX = 0.04;
      ctrl.rotY = 0.06;
      ctrl.rotZ = 0;
      ctrl.scale = 1;
      ctrl.opacity = 1;
      ctrl.emissiveGlow = 0.08;
      ctrl.tickActive = true;
      ctrl.spinMultiplier = 1;

      anim.ripple = 0;
      anim.shockwave = 0;
      anim.shadowStrength = 0.9;
      anim.cameraPushZ = 0;
      resetSceneCameraOffset();
      return;
    }

    ctrl.x = 0;
    ctrl.y = 6.2;
    ctrl.z = -0.35;
    ctrl.rotX = 0.16;
    ctrl.rotY = -0.42;
    ctrl.rotZ = -0.05;
    ctrl.scale = 0.94;
    ctrl.opacity = 1;
    ctrl.emissiveGlow = 0.05;
    ctrl.tickActive = false;
    ctrl.spinMultiplier = 1;

    anim.ripple = 0;
    anim.shockwave = 0;
    anim.shadowStrength = 0.06;
    anim.cameraPushZ = 0.45;

    const tl = createManagedTimeline({
      id: 'clock:arrival-sequence',
      sceneId: 'clock',
    });

    // 1. Accelerate down from above
    tl.to(
      ctrl,
      {
        y: restY - 0.36,
        z: 0,
        rotX: 0.03,
        rotY: -0.08,
        rotZ: 0.02,
        scale: 1.02,
        duration: 0.82,
        ease: 'power3.in',
      },
      0.08,
    )
      .to(
        anim,
        {
          shadowStrength: 1.0,
          duration: 0.82,
          ease: 'power3.in',
        },
        0.08,
      )
      // 2. Impact energy ripple + dust shockwave + controlled upward rebound
      .to(
        anim,
        {
          ripple: 1,
          shockwave: 1,
          duration: 1.45,
          ease: 'power2.out',
        },
        0.9,
      )
      .to(
        ctrl,
        {
          y: restY + 0.32,
          rotZ: -0.025,
          scale: 0.99,
          emissiveGlow: 0.38,
          duration: 0.34,
          ease: 'power2.out',
        },
        0.9,
      )
      // 3. Gentle secondary settle into resting poise & start ticking
      .to(
        ctrl,
        {
          y: restY,
          rotX: 0.04,
          rotY: 0.08,
          rotZ: 0,
          scale: 1,
          emissiveGlow: 0.12,
          duration: 0.42,
          ease: 'power2.inOut',
          onStart: () => {
            ctrl.tickActive = true;
          },
        },
        1.24,
      )
      // 4. Slow quiet push-in as environment calms around the ticking clock
      .to(
        anim,
        {
          cameraPushZ: -0.45,
          shadowStrength: 0.85,
          duration: 2.2,
          ease: 'power1.inOut',
        },
        1.45,
      );

    return () => {
      killTimeline('clock:arrival-sequence');
      resetSceneCameraOffset();
    };
  }, [reducedMotion, restY]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;

    dampedDragRef.current = dampValue(
      dampedDragRef.current,
      reducedMotion ? 0 : dragProgress,
      reducedMotion ? 14 : 7,
      dt,
    );

    const exitCurve =
      transitionProgress > 0
        ? THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.48, 1), 0, 1)
        : 0;

    const anim = sceneAnimRef.current;
    const ctrl = clockCtrlRef.current;

    // Gentle meditative poise once settled + responsive drag tilt & forward transition lean
    if (ctrl.tickActive && !reducedMotion) {
      const hover = Math.sin(elapsedRef.current * 1.15) * 0.045;
      ctrl.y = dampValue(ctrl.y, restY + hover, 4, dt);
      ctrl.rotY = dampValue(
        ctrl.rotY,
        0.08 + Math.sin(elapsedRef.current * 0.45) * 0.08 - dampedDragRef.current * 0.45 + exitCurve * 0.25,
        5,
        dt,
      );
      ctrl.z = dampValue(ctrl.z, -exitCurve * 2.2, 5, dt);
    }

    ctrl.opacity = 1 - exitCurve * 0.45;

    setSceneCameraOffset(
      0,
      0.04 * Math.sin(elapsedRef.current * 0.6),
      anim.cameraPushZ - exitCurve * 1.1,
      0,
      restY * 0.45,
      0,
      0,
    );

    const dust = dustRef.current;
    if (dust) {
      const { uniforms } = dust.material;
      uniforms.uTime.value = elapsedRef.current;
      uniforms.uShockwave.value = anim.shockwave;
      uniforms.uDrag.value = dampedDragRef.current;
      uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      uniforms.uOpacity.value = 0.72 * (1 - exitCurve * 0.4);
    }

    const rippleMat = rippleMatRef.current;
    if (rippleMat) {
      rippleMat.uniforms.uRipple.value = anim.ripple;
      rippleMat.uniforms.uShadowStrength.value = anim.shadowStrength * (1 - exitCurve);
      rippleMat.uniforms.uOpacity.value = 1 - exitCurve * 0.85;
    }
  });

  return (
    <SceneAtmosphereRig {...props}>
      {/* Dedicated warm gilded key + soft violet rim light for horological detail */}
      <pointLight position={[-3.2, 2.8, 3.6]} intensity={2.4} color="#FFF4DF" distance={14} />
      <pointLight position={[3.0, -0.8, -2.2]} intensity={2.1} color={COLOR_PALETTE.softViolet} distance={12} />

      <group ref={stageHostRef} name="clock-arrival-stage" />
      <AntiqueClockModel
        controlRef={clockCtrlRef}
        reducedMotion={reducedMotion}
        baseScale={isPortrait ? 0.72 : 0.96}
      />
    </SceneAtmosphereRig>
  );
}

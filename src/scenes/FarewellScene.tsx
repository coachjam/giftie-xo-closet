'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import type { SceneComponentProps } from '@/src/types/scene';

const FAREWELL_TIMELINE_ID = 'farewell:world-dissolution';

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const DISSOLUTION_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aRestPos;
  attribute float aScale;
  attribute float aSeed;

  uniform float uTime;
  uniform float uConverge;
  uniform float uRelease;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    float motion = mix(1.0, 0.1, uReducedMotion);
    float t = uTime * motion;

    // 1. Dissolving purple world particles gather toward radiant center (uConverge: 0 -> 1)
    vec3 gathered = mix(position, vec3(0.0, 0.1, -0.4), smoothstep(0.0, 1.0, uConverge) * 0.92);

    // 2. Then release gently into sparse serene floating motes around the final credits
    vec3 pos = mix(gathered, aRestPos, smoothstep(0.0, 1.0, uRelease));

    pos.x += sin(t * (0.45 + aSeed * 0.4) + aSeed * 19.0) * 0.22 * motion;
    pos.y += cos(t * (0.35 + aSeed * 0.35) + aSeed * 13.0) * 0.18 * motion;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeAtten = 46.0 / max(-mvPosition.z, 1.8);
    gl_PointSize = clamp(aScale * uPixelRatio * sizeAtten, 1.3, 13.0 * uPixelRatio);

    // Keep most particles fading out after convergence, leaving a delicate calm veil of sparks
    float keepAroundCredits = step(0.76, aSeed);
    float fadePhase = mix(1.0, keepAroundCredits * 0.65, smoothstep(0.25, 1.0, uRelease));
    vAlpha = (0.45 + 0.45 * sin(t * 1.8 + aSeed * 17.0)) * fadePhase;
    vSeed = aSeed;
  }
`;

const DISSOLUTION_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float soft = smoothstep(0.5, 0.08, dist);
    float core = smoothstep(0.2, 0.0, dist);
    vec3 col = mix(uPrimaryColor, uSecondaryColor, vSeed);
    float alpha = (soft * 0.72 + core * 0.28) * vAlpha * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(col, alpha);
  }
`;

const WHITE_FLASH_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WHITE_FLASH_FRAGMENT_SHADER = /* glsl */ `
  uniform float uBloom;
  uniform vec3 uCoreColor;
  uniform vec3 uTintColor;
  varying vec2 vUv;

  void main() {
    float dist = length((vUv - 0.5) * 2.0);
    if (dist > 1.0) discard;
    float core = exp(-dist * dist * 3.0);
    vec3 col = mix(uTintColor, uCoreColor, core);
    float alpha = core * uBloom;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));
  }
`;

interface FarewellRigHandles {
  points: THREE.Points;
  particleGeo: THREE.BufferGeometry;
  particleMat: THREE.ShaderMaterial;
  flashMesh: THREE.Mesh;
  flashGeo: THREE.PlaneGeometry;
  flashMat: THREE.ShaderMaterial;
  dispose: () => void;
}

interface FarewellChoreoState {
  converge: number;
  release: number;
  particleOpacity: number;
  flashBloom: number;
  butterflyVis: number;
  butterflyLiftY: number;
}

function updateFarewellRig(
  rig: FarewellRigHandles,
  bfGroup: THREE.Group | null,
  state: FarewellChoreoState,
  elapsed: number,
  pixelRatio: number,
  reducedMotion: boolean,
): void {
  const { uniforms } = rig.particleMat;
  uniforms.uTime.value = elapsed;
  uniforms.uConverge.value = state.converge;
  uniforms.uRelease.value = state.release;
  uniforms.uOpacity.value = state.particleOpacity;
  uniforms.uPixelRatio.value = pixelRatio;
  uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

  rig.flashMat.uniforms.uBloom.value = state.flashBloom;
  rig.flashMesh.visible = state.flashBloom > 0.008;

  if (bfGroup) {
    bfGroup.position.set(1.2, 0.75 + state.butterflyLiftY, 0.6);
  }
}

/**
 * Scenes 16–18 — World Dissolution, Final Message & Credits (Phase 06).
 *
 * Dissolving violet fragments of the purple world travel gracefully toward a
 * radiant pearl-white center before softening into serene floating motes and
 * one departing glowing purple butterfly framing the final credits.
 */
export function FarewellScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const { gl } = useThree();

  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<FarewellRigHandles | null>(null);
  const bfGroupRef = useRef<THREE.Group>(null);
  const bfVisRef = useRef(reducedMotion ? 0.55 : 0.9);
  const elapsedRef = useRef(0);

  const choreoRef = useRef<FarewellChoreoState>({
    converge: reducedMotion ? 1 : 0,
    release: reducedMotion ? 1 : 0,
    particleOpacity: reducedMotion ? 0.65 : 0.92,
    flashBloom: 0,
    butterflyVis: reducedMotion ? 0.55 : 0.9,
    butterflyLiftY: reducedMotion ? 0.4 : 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const count =
      qualityProfile === 'HIGH' ? 720 : qualityProfile === 'BALANCED' ? 480 : 260;
    const rand = seededRandom(161718);

    const startPos = new Float32Array(count * 3);
    const restPos = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const angle = rand() * Math.PI * 2;
      const radius = 1.6 + Math.pow(rand(), 0.7) * 5.2;

      startPos[i3] = Math.cos(angle) * radius * 1.25;
      startPos[i3 + 1] = (rand() - 0.5) * 6.2;
      startPos[i3 + 2] = (rand() - 0.5) * 4.5 - 1.0;

      // Calm airy resting frame around the edges of the final credits
      const restAngle = rand() * Math.PI * 2;
      const restR = 2.2 + rand() * 3.8;
      restPos[i3] = Math.cos(restAngle) * restR * 1.3;
      restPos[i3 + 1] = Math.sin(restAngle) * restR * 0.95;
      restPos[i3 + 2] = (rand() - 0.5) * 3.2 - 0.8;

      scales[i] = 0.12 + Math.pow(rand(), 1.9) * 0.3;
      seeds[i] = rand();
    }

    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(startPos, 3));
    particleGeo.setAttribute('aRestPos', new THREE.BufferAttribute(restPos, 3));
    particleGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    particleGeo.computeBoundingSphere();

    const particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uConverge: { value: reducedMotion ? 1 : 0 },
        uRelease: { value: reducedMotion ? 1 : 0 },
        uOpacity: { value: reducedMotion ? 0.65 : 0.92 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uPrimaryColor: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
        uSecondaryColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      },
      vertexShader: DISSOLUTION_VERTEX_SHADER,
      fragmentShader: DISSOLUTION_FRAGMENT_SHADER,
    });

    const points = new THREE.Points(particleGeo, particleMat);
    points.frustumCulled = false;

    const flashGeo = new THREE.PlaneGeometry(10, 10);
    const flashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uBloom: { value: 0 },
        uCoreColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
        uTintColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
      },
      vertexShader: WHITE_FLASH_VERTEX_SHADER,
      fragmentShader: WHITE_FLASH_FRAGMENT_SHADER,
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    flashMesh.position.set(0, 0.1, -0.5);

    host.add(flashMesh, points);
    const rig: FarewellRigHandles = {
      points,
      particleGeo,
      particleMat,
      flashMesh,
      flashGeo,
      flashMat,
      dispose: () => {
        particleGeo.dispose();
        particleMat.dispose();
        flashGeo.dispose();
        flashMat.dispose();
      },
    };
    rigRef.current = rig;

    return () => {
      host.remove(flashMesh, points);
      rig.dispose();
      rigRef.current = null;
    };
  }, [qualityProfile, reducedMotion, gl]);

  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.converge = 1;
      state.release = 1;
      state.particleOpacity = 0.65;
      state.flashBloom = 0;
      state.butterflyVis = 0.55;
      state.butterflyLiftY = 0.4;
      bfVisRef.current = 0.55;
      return;
    }

    state.converge = 0;
    state.release = 0;
    state.particleOpacity = 0.92;
    state.flashBloom = 0;
    state.butterflyVis = 0.95;
    state.butterflyLiftY = 0;
    bfVisRef.current = 0.95;

    const tl = createManagedTimeline({
      id: FAREWELL_TIMELINE_ID,
      sceneId: 'farewell',
    });

    // 1. Dissolving purple world gathers swiftly toward the radiant center (0.0s -> 0.58s)
    tl.to(
      state,
      {
        converge: 1,
        flashBloom: 0.65,
        duration: 0.58,
        ease: 'power2.out',
      },
      0,
    )
      // 2. Radiant white bloom softens immediately into serene motes framing the credits
      .to(
        state,
        {
          release: 1,
          flashBloom: 0,
          particleOpacity: 0.68,
          duration: 0.95,
          ease: 'power2.out',
        },
        0.52,
      )
      // 3. Final purple butterfly glides peacefully upward and fades into light
      .to(
        state,
        {
          butterflyLiftY: 2.35,
          butterflyVis: 0,
          duration: 4.5,
          ease: 'sine.inOut',
        },
        0.75,
      );

    return () => {
      killTimeline(FAREWELL_TIMELINE_ID);
    };
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const state = choreoRef.current;
    bfVisRef.current = state.butterflyVis;

    if (rigRef.current) {
      updateFarewellRig(
        rigRef.current,
        bfGroupRef.current,
        state,
        elapsedRef.current,
        Math.min(gl.getPixelRatio(), 2),
        reducedMotion,
      );
    }
  });

  return (
    <SceneAtmosphereRig {...props}>
      <group ref={hostRef} name="farewell-dissolution-host" />
      <group ref={bfGroupRef} name="farewell-departing-butterfly">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={0.42}
          visibilityRef={bfVisRef}
          dragProgress={dragProgress}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={3.1}
        />
      </group>
    </SceneAtmosphereRig>
  );
}

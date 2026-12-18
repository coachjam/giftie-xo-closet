'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';
import type { QualityProfile } from '@/src/types/experience';

export interface GeometricParticleControlState {
  /** Blend (0..1) from organic swirl into the circular halo formation. */
  morphCircle: number;
  /** Blend (0..1) from circular halo into the sacred 3D triangle formation. */
  morphTriangle: number;
  /** Blend (0..1) from triangle into the glowing 3D heart formation. */
  morphHeart: number;
  /** Blend (0..1) from heart into the unified 3D Purple Pearl orbital constellation. */
  morphPearl: number;
  /** Outward scatter / upward ascension energy (0..1). */
  ascend: number;
  /** Overall opacity multiplier (0..1). */
  opacity: number;
  /** Rotation speed / orbital spin multiplier. */
  spin: number;
  /** Central convergence / heartbeat pulse (0..1). */
  pulse: number;
}

interface PortraitParticleChoreographyProps {
  controlRef: MutableRefObject<GeometricParticleControlState>;
  qualityProfile: QualityProfile;
  reducedMotion: boolean;
  /** Scales the geometric formations cleanly for narrow mobile portrait viewports. */
  compact?: boolean;
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const GEOMETRY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aCirclePos;
  attribute vec3 aTrianglePos;
  attribute vec3 aHeartPos;
  attribute vec3 aPearlPos;
  attribute float aScale;
  attribute float aSeed;

  uniform float uTime;
  uniform float uMorphCircle;
  uniform float uMorphTriangle;
  uniform float uMorphHeart;
  uniform float uMorphPearl;
  uniform float uAscend;
  uniform float uSpin;
  uniform float uPulse;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  varying float vColorMix;
  varying float vAlpha;

  mat2 rot2d(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
  }

  void main() {
    float motion = mix(1.0, 0.1, uReducedMotion);
    float t = uTime * motion;

    // Morph progressively: organic swirl -> Circle -> Triangle -> Heart -> Purple Pearl
    vec3 pos = mix(position, aCirclePos, smoothstep(0.0, 1.0, uMorphCircle));
    pos = mix(pos, aTrianglePos, smoothstep(0.0, 1.0, uMorphTriangle));
    pos = mix(pos, aHeartPos, smoothstep(0.0, 1.0, uMorphHeart));
    pos = mix(pos, aPearlPos, smoothstep(0.0, 1.0, uMorphPearl));

    // Gentle orbital spin (steadies slightly on the Heart so the silhouette reads clearly!)
    float heartCalm = 1.0 - smoothstep(0.2, 0.9, uMorphHeart) * (1.0 - smoothstep(0.1, 0.9, uMorphPearl)) * 0.72;
    float rotY = t * (0.16 + uSpin * 0.36) * heartCalm;
    pos.xz = rot2d(rotY) * pos.xz;

    // Gentle heartbeat pulse when Heart is active + soft breathing pulse otherwise
    float heartbeat = sin(t * 2.8) * 0.048 * uMorphHeart * (1.0 - uMorphPearl);
    pos *= 1.0 + (sin(t * 1.4 + aSeed * 6.2831) * 0.03 + heartbeat) * motion + uPulse * 0.14;

    // Subtle organic sparkle float
    pos.y += sin(t * 1.1 + aSeed * 15.0) * 0.065 * motion;
    pos.x += cos(t * 0.85 + aSeed * 19.0) * 0.05 * motion;

    // Scene 13 upward fluid ascension against gravity
    float asc = smoothstep(0.0, 1.0, uAscend);
    pos.y += asc * (2.6 + aSeed * 3.4) * motion;
    pos.x += sin(aSeed * 12.0 + asc * 4.0) * asc * 0.8 * motion;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeAtten = 48.0 / max(-mvPosition.z, 1.8);
    float twinkle = 0.78 + 0.35 * sin(t * (2.2 + aSeed * 3.5) + aSeed * 25.0);
    gl_PointSize = clamp(aScale * uPixelRatio * sizeAtten * twinkle, 1.4, 14.0 * uPixelRatio);

    vColorMix = aSeed;
    vAlpha = (0.58 + 0.42 * twinkle) * (1.0 - smoothstep(0.65, 1.0, asc));
  }
`;

const GEOMETRY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform vec3 uPearlColor;
  uniform float uOpacity;

  varying float vColorMix;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float halo = smoothstep(0.5, 0.06, dist);
    float core = smoothstep(0.18, 0.0, dist);

    vec3 color = mix(uPrimaryColor, uSecondaryColor, vColorMix);
    color = mix(color, uPearlColor, core * 0.65);

    float alpha = (halo * 0.74 + core * 0.26) * vAlpha * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

interface GeometryParticleRig {
  points: THREE.Points;
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
}

function updateGeometryParticleRig(
  rig: GeometryParticleRig,
  ctrl: GeometricParticleControlState,
  elapsed: number,
  pixelRatio: number,
  reducedMotion: boolean,
): void {
  const { uniforms } = rig.material;
  uniforms.uTime.value = elapsed;
  uniforms.uMorphCircle.value = ctrl.morphCircle;
  uniforms.uMorphTriangle.value = ctrl.morphTriangle;
  uniforms.uMorphHeart.value = ctrl.morphHeart;
  uniforms.uMorphPearl.value = ctrl.morphPearl;
  uniforms.uAscend.value = ctrl.ascend;
  uniforms.uSpin.value = ctrl.spin;
  uniforms.uPulse.value = ctrl.pulse;
  uniforms.uOpacity.value = ctrl.opacity;
  uniforms.uPixelRatio.value = pixelRatio;
  uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  rig.points.visible = ctrl.opacity > 0.008;
}

/**
 * Single-draw-call GPU geometric particle choreography for Scenes 10–13.
 *
 * Smoothly morphs fine violet fairy-dust particles through:
 * 1. Organic lakeside aura
 * 2. Luminous Circle halo
 * 3. Crisp 3D Triangle sacred prism
 * 4. Glowing parametric Heart shape
 * 5. Unified 3D Purple Pearl orbital constellation (with Scene 13 upward ascension)
 */
export function PortraitParticleChoreography({
  controlRef,
  qualityProfile,
  reducedMotion,
  compact = false,
}: PortraitParticleChoreographyProps) {
  const { gl } = useThree();
  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<GeometryParticleRig | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const count =
      qualityProfile === 'HIGH' ? 1550 : qualityProfile === 'BALANCED' ? 1050 : 560;
    const rand = seededRandom(111213);
    const radiusScale = compact ? 0.72 : 1.0;

    const basePos = new Float32Array(count * 3);
    const circlePos = new Float32Array(count * 3);
    const trianglePos = new Float32Array(count * 3);
    const heartPos = new Float32Array(count * 3);
    const pearlPos = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const seeds = new Float32Array(count);

    // 3D layered sacred triangle vertices (front + back subtle depth prism)
    const triVerts: Array<[number, number, number]> = [
      [0, 2.55, 0], // Top apex
      [-2.85, -1.15, 0.25], // Bottom-left
      [2.85, -1.15, 0.25], // Bottom-right
      [0, 0.45, -1.35], // Rear depth apex for 3D richness
    ];
    const triEdges: Array<[number, number]> = [
      [0, 1],
      [1, 2],
      [2, 0],
      [0, 1], // Double weight on primary equilateral face so the triangle reads unmistakably
      [1, 2],
      [2, 0],
      [0, 3],
      [1, 3],
      [2, 3],
    ];

    for (let i = 0; i < count; i += 1) {
      const i3 = i * 3;
      const u = rand();
      const v = rand();

      // 0. Organic ambient lakeside swirl around portrait anchors
      const swirlAngle = u * Math.PI * 2;
      const swirlR = (0.8 + Math.pow(v, 0.75) * 3.4) * radiusScale;
      basePos[i3] = Math.cos(swirlAngle) * swirlR * 1.25;
      basePos[i3 + 1] = (rand() - 0.35) * 2.8 + 0.55;
      basePos[i3 + 2] = Math.sin(swirlAngle) * swirlR * 0.75 - 0.6;

      // 1. Luminous Circle halo (double concentric ring)
      const ringBand = i % 3 === 0 ? 1.95 : 2.85;
      const ringR = (ringBand + (rand() - 0.5) * 0.22) * radiusScale;
      const ringAngle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.1;
      circlePos[i3] = Math.cos(ringAngle) * ringR;
      circlePos[i3 + 1] = Math.sin(ringAngle) * ringR * 0.9 + 0.65;
      circlePos[i3 + 2] = (rand() - 0.5) * 0.45 - 0.35;

      // 2. Crisp 3D Triangle formation
      const edge = triEdges[i % triEdges.length];
      const a = triVerts[edge[0]];
      const b = triVerts[edge[1]];
      const tEdge = rand();
      const jitter = (rand() - 0.5) * 0.13;
      trianglePos[i3] = (a[0] + (b[0] - a[0]) * tEdge + jitter) * radiusScale;
      trianglePos[i3 + 1] = (a[1] + (b[1] - a[1]) * tEdge + jitter) * radiusScale + 0.28;
      trianglePos[i3 + 2] = (a[2] + (b[2] - a[2]) * tEdge + jitter) * radiusScale - 0.35;

      // 3. Radiant parametric Heart shape (outer glowing contour + delicate inner halo)
      const ht = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const sinT = Math.sin(ht);
      const hx = 16 * sinT * sinT * sinT;
      const hy =
        13 * Math.cos(ht) -
        5 * Math.cos(2 * ht) -
        2 * Math.cos(3 * ht) -
        Math.cos(4 * ht);
      const heartScale = (i % 5 === 0 ? 0.145 : 0.175) * radiusScale;
      const heartJitter = (rand() - 0.5) * 0.14;
      heartPos[i3] = hx * heartScale + heartJitter;
      heartPos[i3 + 1] = hy * heartScale + 0.85 + heartJitter;
      heartPos[i3 + 2] = (rand() - 0.5) * 0.55 - 0.35;

      // 4. Unified 3D Purple Pearl orbital constellation framing the triptych
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const isCoreBand = i % 4 === 0;
      const pearlR = (isCoreBand ? 1.45 + rand() * 0.45 : 2.35 + rand() * 1.15) * radiusScale;
      pearlPos[i3] = Math.sin(phi) * Math.cos(theta) * pearlR * 1.25;
      pearlPos[i3 + 1] = Math.cos(phi) * pearlR * 0.72 + 0.78;
      pearlPos[i3 + 2] = Math.sin(phi) * Math.sin(theta) * pearlR * 0.65 - 0.45;

      // Fine fairy-dust scale distribution
      scales[i] = 0.12 + Math.pow(rand(), 1.9) * 0.32;
      seeds[i] = rand();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
    geometry.setAttribute('aCirclePos', new THREE.BufferAttribute(circlePos, 3));
    geometry.setAttribute('aTrianglePos', new THREE.BufferAttribute(trianglePos, 3));
    geometry.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos, 3));
    geometry.setAttribute('aPearlPos', new THREE.BufferAttribute(pearlPos, 3));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.computeBoundingSphere();

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorphCircle: { value: 0 },
        uMorphTriangle: { value: 0 },
        uMorphHeart: { value: 0 },
        uMorphPearl: { value: 0 },
        uAscend: { value: 0 },
        uSpin: { value: 0.36 },
        uPulse: { value: 0 },
        uOpacity: { value: 0.85 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uPrimaryColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
        uSecondaryColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
        uPearlColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
      },
      vertexShader: GEOMETRY_VERTEX_SHADER,
      fragmentShader: GEOMETRY_FRAGMENT_SHADER,
    });

    const points = new THREE.Points(geometry, material);
    points.name = 'portrait-geometric-particles';
    points.frustumCulled = false;

    host.add(points);
    rigRef.current = { points, geometry, material };

    return () => {
      host.remove(points);
      geometry.dispose();
      material.dispose();
      rigRef.current = null;
    };
  }, [qualityProfile, reducedMotion, compact, gl]);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    updateGeometryParticleRig(
      rig,
      controlRef.current,
      elapsedRef.current,
      Math.min(gl.getPixelRatio(), 2),
      reducedMotion,
    );
  });

  return <group ref={hostRef} name="portrait-particle-choreography" />;
}

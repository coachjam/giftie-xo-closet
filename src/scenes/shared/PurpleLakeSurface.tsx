'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';
import type { QualityProfile } from '@/src/types/experience';

export interface LakeSurfaceControlState {
  /** Progress (0..1) of an event-triggered expanding concentric ripple ring. */
  eventRipple: number;
  /** World-space XZ origin of the event-triggered ripple. */
  rippleOriginX: number;
  rippleOriginZ: number;
  /** Intensity multiplier for moonlight & forest reflections (0..1.4). */
  reflectionIntensity: number;
  /** Opacity multiplier (0..1) for smooth transitions. */
  opacity: number;
}

interface PurpleLakeSurfaceProps {
  /** World position of the lake surface plane. */
  position?: [number, number, number];
  /** Plane width and depth in world units. */
  size?: [number, number];
  /** Optional mutable ref for 60fps GSAP ripple/reflection control without React re-renders. */
  controlRef?: MutableRefObject<LakeSurfaceControlState>;
  qualityProfile: QualityProfile;
  reducedMotion: boolean;
}

const LAKE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float motion = mix(1.0, 0.12, uReducedMotion);

    // Subtle multi-directional surface swell
    float swell =
      sin(pos.x * 0.42 + uTime * 0.65 * motion) * 0.032 +
      cos(pos.y * 0.55 - uTime * 0.52 * motion) * 0.026 +
      sin((pos.x + pos.y) * 0.28 + uTime * 0.38 * motion) * 0.02;

    pos.z += swell;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const LAKE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uReducedMotion;
  uniform float uEventRipple;
  uniform vec2 uRippleOrigin;
  uniform float uReflectionIntensity;
  uniform float uOpacity;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uHighlightColor;
  uniform vec3 uMoonColor;
  uniform vec3 uFogColor;
  uniform float uFogNear;
  uniform float uFogFar;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  // Procedural multi-octave wave height for analytical surface normal perturbation
  float waveHeight(vec2 p, float t) {
    float h = 0.0;
    h += sin(p.x * 1.4 + t * 1.05) * cos(p.y * 1.1 - t * 0.8) * 0.28;
    h += sin(p.x * 2.8 - t * 1.3 + p.y * 1.9) * 0.14;
    h += (noise(p * 1.35 + vec2(t * 0.28, -t * 0.22)) - 0.5) * 0.36;
    h += (noise(p * 3.1 - vec2(t * 0.42, t * 0.35)) - 0.5) * 0.16;
    return h;
  }

  void main() {
    float motion = mix(1.0, 0.1, uReducedMotion);
    float t = uTime * motion;
    vec2 wp = vWorldPos.xz;

    // Compute animated surface normal via finite differences
    float eps = 0.08;
    float hC = waveHeight(wp, t);
    float hX = waveHeight(wp + vec2(eps, 0.0), t);
    float hZ = waveHeight(wp + vec2(0.0, eps), t);

    // Subtle continuous concentric ambient ripples + event-triggered butterfly/portrait ripple
    float ambientDist = length(wp - vec2(0.0, -3.5));
    float ambientPhase = fract(t * 0.11);
    float ambientRing =
      exp(-pow((ambientDist - mix(0.2, 6.2, ambientPhase)) / 0.32, 2.0))
      * (1.0 - ambientPhase)
      * 0.28;

    float evDist = length(wp - uRippleOrigin);
    float evRadius = mix(0.15, 7.8, uEventRipple);
    float evRing1 =
      exp(-pow((evDist - evRadius) / 0.26, 2.0))
      * (1.0 - smoothstep(0.55, 1.0, uEventRipple))
      * step(0.005, uEventRipple);
    float evPhase2 = clamp((uEventRipple - 0.12) / 0.88, 0.0, 1.0);
    float evRing2 =
      exp(-pow((evDist - mix(0.1, 6.2, evPhase2)) / 0.22, 2.0))
      * (1.0 - smoothstep(0.5, 1.0, evPhase2))
      * step(0.12, uEventRipple);
    float eventWave = (evRing1 * 0.85 + evRing2 * 0.5);

    vec2 evDir = normalize(wp - uRippleOrigin + vec2(0.0001));
    float slopeX = (hX - hC) / eps + evDir.x * eventWave * 0.42;
    float slopeZ = (hZ - hC) / eps + evDir.y * eventWave * 0.42;
    vec3 normal = normalize(vec3(-slopeX * 0.34, 1.0, -slopeZ * 0.34));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.1);

    // Rich purple depth gradient with Fresnel-reflected lavender twilight sky
    vec3 waterBase = mix(uDeepColor, uMidColor, clamp(fresnel * 1.15 + 0.18, 0.0, 1.0));
    vec3 skyReflect = mix(uMidColor, uHighlightColor, clamp(fresnel * 1.25, 0.0, 1.0));
    vec3 color = mix(waterBase, skyReflect, fresnel * 0.82 * uReflectionIntensity);

    // Reflected twilight violet tree-canopy band + shimmering moonlight path down the lake
    vec3 moonDir = normalize(vec3(-0.08, 0.42, -0.9));
    vec3 halfVec = normalize(moonDir + viewDir);
    float specWide = pow(max(dot(normal, halfVec), 0.0), 22.0) * 0.42;
    float specSharp = pow(max(dot(normal, halfVec), 0.0), 110.0) * 0.95;

    // Subtle vertical reflected violet glow streaks across the lake center
    float mirrorColumn = exp(-pow((wp.x + normal.x * 1.6) / 3.4, 2.0))
      * smoothstep(6.0, -14.0, wp.y);
    color += uHighlightColor * mirrorColumn * 0.24 * uReflectionIntensity;
    color += uMoonColor * (specWide + specSharp) * uReflectionIntensity;

    // Luminous ripple crest highlights
    color += mix(uHighlightColor, uMoonColor, 0.55) * (eventWave * 0.52 + ambientRing * 0.35);

    // Soft radial shoreline edge fade + atmospheric horizon fog match
    float radialFade = smoothstep(0.5, 0.36, length(vUv - 0.5));
    float camDist = length(cameraPosition - vWorldPos);
    float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
    color = mix(color, uFogColor, fogFactor * 0.92);

    float alpha = radialFade * uOpacity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

function updateLakeUniforms(
  mat: THREE.ShaderMaterial,
  elapsed: number,
  reducedMotion: boolean,
  ctrl: LakeSurfaceControlState | undefined,
): void {
  mat.uniforms.uTime.value = elapsed;
  mat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

  if (ctrl) {
    mat.uniforms.uEventRipple.value = ctrl.eventRipple;
    mat.uniforms.uRippleOrigin.value.set(ctrl.rippleOriginX, ctrl.rippleOriginZ);
    mat.uniforms.uReflectionIntensity.value = ctrl.reflectionIntensity;
    mat.uniforms.uOpacity.value = ctrl.opacity;
  }
}

/**
 * Reusable procedural reflective purple water engine (Master Spec §9.D).
 *
 * Renders animated surface normals, Fresnel reflections, shimmering moonlight
 * streaks, and event-driven concentric ripples in a single lightweight shader
 * pass optimized for mobile GPUs. Reused across Lake, Portrait, Purple Pearl,
 * and Monument scenes.
 */
export function PurpleLakeSurface({
  position = [0, -1.15, -5.5],
  size = [34, 34],
  controlRef,
  qualityProfile,
  reducedMotion,
}: PurpleLakeSurfaceProps) {
  const hostRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const elapsedRef = useRef(0);

  const segments = qualityProfile === 'HIGH' ? 64 : qualityProfile === 'BALANCED' ? 40 : 24;
  const width = size[0];
  const depth = size[1];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const geo = new THREE.PlaneGeometry(width, depth, segments, segments);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uEventRipple: { value: 0 },
        uRippleOrigin: { value: new THREE.Vector2(0, -3.5) },
        uReflectionIntensity: { value: 1.0 },
        uOpacity: { value: 1.0 },
        uDeepColor: { value: new THREE.Color(COLOR_PALETTE.nightViolet) },
        uMidColor: { value: new THREE.Color(COLOR_PALETTE.deepPurple) },
        uHighlightColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
        uMoonColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
        uFogColor: { value: new THREE.Color(COLOR_PALETTE.nightViolet) },
        uFogNear: { value: 6.5 },
        uFogFar: { value: 26.0 },
      },
      vertexShader: LAKE_VERTEX_SHADER,
      fragmentShader: LAKE_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'purple-lake-water-mesh';
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;

    host.add(mesh);
    materialRef.current = mat;

    return () => {
      host.remove(mesh);
      geo.dispose();
      mat.dispose();
      materialRef.current = null;
    };
  }, [width, depth, segments, reducedMotion]);

  useFrame((_, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;

    updateLakeUniforms(mat, elapsedRef.current, reducedMotion, controlRef?.current);
  });

  return <group ref={hostRef} position={position} name="purple-lake-surface" />;
}

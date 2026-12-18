import * as THREE from 'three';
import { COLOR_PALETTE, QUALITY_PROFILES } from '@/src/config/experience';
import type { ParticleSystemConfig } from '@/src/types/animation';
import type { QualityProfile } from '@/src/types/experience';

export interface ParticleBufferLayout {
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  scales: Float32Array;
  seeds: Float32Array;
  count: number;
}

export interface OpeningParticleFieldResources {
  geometry: THREE.BufferGeometry;
  material: THREE.ShaderMaterial;
  count: number;
}

export interface OpeningParticleFieldOptions {
  requestedCount: number;
  profile: QualityProfile;
  reducedMotion: boolean;
  mode: 'awakening-circle' | 'welcome-text';
  viewportAspect?: number;
  primaryColorHex?: string;
  secondaryColorHex?: string;
}

/**
 * Deterministic pseudo-random generator (Mulberry32) so particle layouts
 * are reproducible across frames, Strict Mode remounts, and SSR/CSR.
 */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Resolves a safe particle count constrained by the active quality profile
 * and reduced-motion preference.
 */
export function resolveParticleCount(
  requestedCount: number,
  profile: QualityProfile,
  reducedMotion: boolean,
): number {
  const limit = QUALITY_PROFILES[profile].particleLimit;
  const bounded = Math.min(Math.max(requestedCount, 0), limit);
  return reducedMotion ? Math.min(bounded, Math.max(80, Math.floor(limit * 0.18))) : bounded;
}

/**
 * Samples normalized 3D coordinates forming "WELCOME TO / GIFTIE XO CLOSET"
 * via an offscreen 2D canvas, falling back deterministically to an editorial
 * oval crest if canvas 2D is unavailable.
 */
function sampleWelcomeTypographyTargets(
  count: number,
  rand: () => number,
  viewportAspect: number,
): Float32Array {
  const targets = new Float32Array(count * 3);
  const scaleX = viewportAspect < 0.85 ? 2.65 : 4.25;
  const scaleY = viewportAspect < 0.85 ? 1.5 : 1.75;

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const width = 560;
      const height = 220;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.font = '500 24px Georgia, serif';
        ctx.fillText('W E L C O M E   T O', width / 2, 66);

        ctx.font = '600 46px Georgia, serif';
        ctx.fillText('GIFTIE XO CLOSET', width / 2, 134);

        const imageData = ctx.getImageData(0, 0, width, height).data;
        const hits: Array<[number, number]> = [];
        const step = 2;

        for (let y = 0; y < height; y += step) {
          for (let x = 0; x < width; x += step) {
            const alpha = imageData[(y * width + x) * 4 + 3];
            if (alpha > 95) {
              const nx = (x / width - 0.5) * scaleX;
              const ny = -(y / height - 0.5) * scaleY;
              hits.push([nx, ny]);
            }
          }
        }

        if (hits.length > 60) {
          // 74% of particles outline the lettering; 26% remain as delicate floating halo dust.
          const letterCount = Math.floor(count * 0.74);
          for (let i = 0; i < count; i += 1) {
            const i3 = i * 3;
            if (i < letterCount) {
              const sample = hits[Math.floor(rand() * hits.length)];
              targets[i3] = sample[0] + (rand() - 0.5) * 0.024;
              targets[i3 + 1] = sample[1] + (rand() - 0.5) * 0.024;
              targets[i3 + 2] = (rand() - 0.5) * 0.22;
            } else {
              const angle = rand() * Math.PI * 2;
              const rx = scaleX * 0.62 * (0.62 + rand() * 0.68);
              const ry = scaleY * 0.88 * (0.62 + rand() * 0.78);
              targets[i3] = Math.cos(angle) * rx;
              targets[i3 + 1] = Math.sin(angle) * ry;
              targets[i3 + 2] = (rand() - 0.5) * 2.2;
            }
          }
          return targets;
        }
      }
    } catch {
      // Fall through to deterministic crest fallback.
    }
  }

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const angle = (i / Math.max(count, 1)) * Math.PI * 2;
    const band = 0.72 + rand() * 0.5;
    targets[i3] = Math.cos(angle) * (scaleX * 0.44) * band;
    targets[i3 + 1] = Math.sin(angle) * (scaleY * 0.42) * band;
    targets[i3 + 2] = (rand() - 0.5) * 0.8;
  }
  return targets;
}

/**
 * Generates coordinates for Scene 01's circular lavender-violet convergence halo
 * plus layered foreground/background depth particles.
 */
function sampleAwakeningCircleTargets(
  count: number,
  rand: () => number,
  viewportAspect: number,
): Float32Array {
  const targets = new Float32Array(count * 3);
  const ringRadius = viewportAspect < 0.85 ? 1.38 : 1.78;
  const ringCount = Math.floor(count * 0.68);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const angle = rand() * Math.PI * 2;
    if (i < ringCount) {
      const radialJitter = (rand() - 0.5) * 0.34;
      const r = ringRadius + radialJitter;
      targets[i3] = Math.cos(angle) * r;
      targets[i3 + 1] = Math.sin(angle) * r * 0.94;
      targets[i3 + 2] = (rand() - 0.5) * 0.6;
    } else {
      const r = ringRadius * (0.25 + rand() * 1.9);
      targets[i3] = Math.cos(angle) * r;
      targets[i3 + 1] = Math.sin(angle) * r * 0.75;
      targets[i3 + 2] = (rand() - 0.5) * 3.4;
    }
  }

  return targets;
}

const OPENING_PARTICLE_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uGather;
  uniform float uSwirl;
  uniform float uDissolve;
  uniform float uDrag;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  attribute vec3 aTarget;
  attribute vec3 aScatter;
  attribute float aScale;
  attribute float aSeed;
  attribute float aDepth;

  varying float vAlpha;
  varying float vColorMix;
  varying float vDissolve;

  mat2 rot2d(float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return mat2(c, -s, s, c);
  }

  void main() {
    float motionScale = mix(1.0, 0.14, uReducedMotion);

    // Progressive emergence controlled by uReveal vs per-particle seed
    float emerge = smoothstep(aSeed * 0.72, aSeed * 0.72 + 0.28, uReveal);

    // Smooth convergence from outer screen edges toward target formation
    float gatherCurve = smoothstep(0.0, 1.0, clamp(uGather, 0.0, 1.0));
    vec3 basePos = mix(position, aTarget, gatherCurve);

    // Subtle orbital swirl during gathering & gentle breathing drift at rest
    float swirlAngle = (1.0 - gatherCurve) * uSwirl * (0.4 + aSeed * 0.9) * motionScale;
    basePos.xy = rot2d(swirlAngle) * basePos.xy;

    float driftSpeed = (0.35 + aDepth * 0.65) * motionScale;
    basePos.x += sin(uTime * driftSpeed + aSeed * 18.0) * (0.08 + (1.0 - gatherCurve) * 0.16);
    basePos.y += cos(uTime * (driftSpeed * 0.85) + aSeed * 14.0) * (0.07 + (1.0 - gatherCurve) * 0.14);
    basePos.z += sin(uTime * 0.45 * motionScale + aSeed * 11.0) * 0.08;

    // Proportional physical drag response
    float dragPull = uDrag * (0.85 + aDepth * 0.75) * motionScale;
    basePos.x -= dragPull * 1.45;
    basePos.xy = rot2d(-uDrag * 0.18 * motionScale) * basePos.xy;

    // Scene 04 disintegration: center rotation -> letter/particle scatter -> foreground dust rush
    float d = clamp(uDissolve, 0.0, 1.0);
    float spin = d * d * (2.2 + aSeed * 1.8) * motionScale;
    vec3 pos = basePos;
    pos.xy = rot2d(spin) * pos.xy;

    float burst = smoothstep(0.05, 0.85, d);
    pos += aScatter * burst * mix(1.0, 0.25, uReducedMotion);
    // Pull a subset of particles toward the camera as purple dust fills the view
    pos.z += burst * (aDepth * 3.6 + 0.6) * mix(1.0, 0.2, uReducedMotion);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float sizeAttenuation = 52.0 / max(-mvPosition.z, 1.8);
    float dustBloom = 1.0 + sin(d * 3.14159265) * 0.45;
    gl_PointSize = clamp(aScale * uPixelRatio * sizeAttenuation * dustBloom, 1.5, 15.0 * uPixelRatio);

    float fadeOut = 1.0 - smoothstep(0.74, 1.0, d);
    vAlpha = emerge * fadeOut * (0.45 + aDepth * 0.45);
    vColorMix = clamp(aSeed * 0.7 + aDepth * 0.3 + d * 0.25, 0.0, 1.0);
    vDissolve = d;
  }
`;

const OPENING_PARTICLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uPrimaryColor;
  uniform vec3 uSecondaryColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vColorMix;
  varying float vDissolve;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    // Fine luminous dust mote with crisp pearl-violet glint core
    float softHalo = smoothstep(0.5, 0.08, dist);
    float innerCore = smoothstep(0.22, 0.0, dist);
    vec3 color = mix(uPrimaryColor, uSecondaryColor, vColorMix);
    color = mix(color, vec3(0.99, 0.96, 1.0), innerCore * 0.5);

    float alpha = (softHalo * 0.78 + innerCore * 0.22) * vAlpha * uOpacity * (1.0 + sin(vDissolve * 3.14159265) * 0.2);
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

/**
 * Builds a single-draw-call GPU BufferGeometry + ShaderMaterial particle field
 * supporting edge entry, circular/text formation, drift, drag reaction, and
 * rotational scatter disintegration.
 */
export function createOpeningParticleField(
  options: OpeningParticleFieldOptions,
): OpeningParticleFieldResources {
  const count = resolveParticleCount(
    options.requestedCount,
    options.profile,
    options.reducedMotion,
  );
  const rand = createSeededRandom(options.mode === 'awakening-circle' ? 202601 : 202602);
  const aspect = options.viewportAspect ?? 1.6;

  const edgePositions = new Float32Array(count * 3);
  const scatterDirs = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const seeds = new Float32Array(count);
  const depths = new Float32Array(count);

  const targets =
    options.mode === 'welcome-text'
      ? sampleWelcomeTypographyTargets(count, rand, aspect)
      : sampleAwakeningCircleTargets(count, rand, aspect);

  const edgeRadiusX = aspect < 0.85 ? 3.8 : 6.4;
  const edgeRadiusY = 4.2;

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const edgeAngle = rand() * Math.PI * 2;
    const edgeBoost = 1.05 + rand() * 0.85;

    edgePositions[i3] = Math.cos(edgeAngle) * edgeRadiusX * edgeBoost;
    edgePositions[i3 + 1] = Math.sin(edgeAngle) * edgeRadiusY * edgeBoost;
    edgePositions[i3 + 2] = (rand() - 0.5) * 4.2;

    const scatterAngle = rand() * Math.PI * 2;
    const scatterSpeed = 1.6 + rand() * 4.4;
    scatterDirs[i3] = Math.cos(scatterAngle) * scatterSpeed - 0.9;
    scatterDirs[i3 + 1] = Math.sin(scatterAngle) * scatterSpeed * 0.85;
    scatterDirs[i3 + 2] = (rand() - 0.3) * 3.2;

    const depth = rand();
    depths[i] = depth;
    // Skewed fine-dust size distribution: mostly crisp tiny motes with rare soft bokeh glints.
    scales[i] = (0.14 + Math.pow(rand(), 1.9) * 0.34) * (0.75 + depth * 0.45);
    seeds[i] = rand();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
  geometry.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatterDirs, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute('aDepth', new THREE.BufferAttribute(depths, 1));
  geometry.computeBoundingSphere();

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uReveal: { value: options.reducedMotion ? 1 : 0 },
      uGather: { value: options.reducedMotion ? 1 : 0 },
      uSwirl: { value: 1.45 },
      uDissolve: { value: 0 },
      uDrag: { value: 0 },
      uPixelRatio: {
        value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
      },
      uReducedMotion: { value: options.reducedMotion ? 1 : 0 },
      uPrimaryColor: {
        value: new THREE.Color(options.primaryColorHex ?? COLOR_PALETTE.royalPurple),
      },
      uSecondaryColor: {
        value: new THREE.Color(options.secondaryColorHex ?? COLOR_PALETTE.softViolet),
      },
      uOpacity: { value: 0.88 },
    },
    vertexShader: OPENING_PARTICLE_VERTEX_SHADER,
    fragmentShader: OPENING_PARTICLE_FRAGMENT_SHADER,
  });

  return { geometry, material, count };
}

export function disposeOpeningParticleField(
  resources: OpeningParticleFieldResources | null,
): void {
  if (!resources) return;
  resources.geometry.dispose();
  resources.material.dispose();
}

/**
 * Allocates reusable BufferGeometry attributes for general GPU particle effects.
 */
export function createParticleBufferLayout(
  config: ParticleSystemConfig,
  profile: QualityProfile,
  reducedMotion = false,
): ParticleBufferLayout {
  const count = resolveParticleCount(config.count, profile, reducedMotion);
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const angle = (i / Math.max(count, 1)) * Math.PI * 2;
    const radius = config.spreadRadius * (0.25 + (((i * 7919) % 1000) / 1000) * 0.75);

    positions[i3] = Math.cos(angle) * radius;
    positions[i3 + 1] = (((i * 3571) % 1000) / 1000 - 0.5) * config.spreadRadius;
    positions[i3 + 2] = Math.sin(angle) * radius * 0.5;

    scales[i] = config.baseSize * (0.55 + ((i * 104729) % 100) / 100);
    seeds[i] = ((i * 15485863) % 1000) / 1000;
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geometry.computeBoundingSphere();

  return { geometry, positions, scales, seeds, count };
}

export function disposeParticleLayout(layout: ParticleBufferLayout | null): void {
  if (!layout) return;
  layout.geometry.dispose();
}

export interface CanvasParticleNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

/**
 * Lightweight 2D Canvas particle foundation reserved for Lite devices
 * and WebGL fallback environments.
 */
export class LightweightParticleField {
  private readonly nodes: CanvasParticleNode[] = [];
  private width = 0;
  private height = 0;

  constructor(count: number) {
    const safeCount = Math.min(Math.max(count, 0), 120);
    for (let i = 0; i < safeCount; i += 1) {
      this.nodes.push({
        x: ((i * 37) % 100) / 100,
        y: ((i * 73) % 100) / 100,
        vx: (((i * 19) % 100) / 100 - 0.5) * 0.015,
        vy: -0.008 - (((i * 29) % 100) / 100) * 0.012,
        radius: 1 + ((i * 13) % 3),
        alpha: 0.16 + (((i * 43) % 100) / 100) * 0.34,
      });
    }
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
  }

  render(
    ctx: CanvasRenderingContext2D,
    colorHex: string,
    deltaSec: number,
    reducedMotion: boolean,
  ): void {
    if (this.width <= 0 || this.height <= 0) return;

    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = colorHex;

    for (const node of this.nodes) {
      if (!reducedMotion) {
        node.x = (node.x + node.vx * deltaSec + 1) % 1;
        node.y = (node.y + node.vy * deltaSec + 1) % 1;
      }

      ctx.globalAlpha = node.alpha;
      ctx.beginPath();
      ctx.arc(node.x * this.width, node.y * this.height, node.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

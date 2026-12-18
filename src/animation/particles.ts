import * as THREE from 'three';
import type { ParticleSystemConfig } from '@/src/types/animation';
import type { QualityProfile } from '@/src/types/experience';
import { QUALITY_PROFILES } from '@/src/config/experience';

export interface ParticleBufferLayout {
  geometry: THREE.BufferGeometry;
  positions: Float32Array;
  scales: Float32Array;
  seeds: Float32Array;
  count: number;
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
  return reducedMotion ? Math.min(bounded, Math.floor(limit * 0.2)) : bounded;
}

/**
 * Allocates reusable BufferGeometry attributes for future GPU particle effects.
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
    const radius = config.spreadRadius * (0.25 + ((i * 7919) % 1000) / 1000 * 0.75);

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

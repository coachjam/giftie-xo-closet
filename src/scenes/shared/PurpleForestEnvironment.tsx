'use client';

import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';
import type { QualityProfile } from '@/src/types/experience';

interface PurpleForestEnvironmentProps {
  /** 'corridor' frames a lush forest pathway toward a distant lake; 'lakeshore' frames open water with shoreline groves. */
  variant: 'corridor' | 'lakeshore';
  qualityProfile: QualityProfile;
  reducedMotion: boolean;
  /** Optional fade multiplier (0..1) during exits. */
  fadeMultiplier?: number;
}

interface ForestRigHandles {
  root: THREE.Group;
  canopyInstanced: THREE.InstancedMesh;
  canopyBaseTransforms: Array<{
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rotY: number;
    phase: number;
  }>;
  flowerInstanced: THREE.InstancedMesh;
  flowerBaseTransforms: Array<{
    x: number;
    y: number;
    z: number;
    scale: number;
    phase: number;
  }>;
  fireflyMaterial: THREE.ShaderMaterial;
  rayMaterial: THREE.ShaderMaterial;
  dispose: () => void;
}

// Pre-allocated scratch object for zero-GC matrix updates in useFrame.
const _dummy = new THREE.Object3D();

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
 * Deterministic height function so every tree trunk and lavender flower sits
 * grounded flush on the undulating moss terrain (nothing floating).
 */
export function forestGroundHeightAt(x: number, z: number, variant: 'corridor' | 'lakeshore'): number {
  if (variant === 'lakeshore') {
    // Open depressed basin in center-front for the reflective lake, rising gently into mossy shoreline banks
    const distFromLakeCenter = Math.hypot(x * 0.75, (z + 6.5) * 0.65);
    const bankRise = THREE.MathUtils.smoothstep(distFromLakeCenter, 4.2, 9.5) * 1.45;
    const undulation = Math.sin(x * 0.32) * Math.cos(z * 0.28) * 0.16;
    return -1.45 + bankRise + undulation;
  }

  // Corridor clearing slopes gently downward toward the distant lake while banks rise softly on left/right
  const sideBank = THREE.MathUtils.smoothstep(Math.abs(x), 1.8, 7.5) * 1.15;
  const slopeTowardLake = THREE.MathUtils.clamp((z + 8) * 0.04, -0.5, 0.3);
  const undulation = Math.sin(x * 0.35 + z * 0.22) * 0.14;
  return -1.2 + sideBank + slopeTowardLake + undulation;
}

const FIREFLY_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;

  attribute float aScale;
  attribute float aSeed;

  varying float vTwinkle;
  varying float vSeed;

  void main() {
    float motion = mix(1.0, 0.12, uReducedMotion);
    vec3 pos = position;
    pos.x += sin(uTime * (0.45 + aSeed * 0.4) * motion + aSeed * 18.0) * 0.35;
    pos.y += cos(uTime * (0.38 + aSeed * 0.35) * motion + aSeed * 12.0) * 0.28;
    pos.z += sin(uTime * 0.32 * motion + aSeed * 9.0) * 0.25;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float atten = 46.0 / max(-mvPosition.z, 1.8);
    gl_PointSize = clamp(aScale * uPixelRatio * atten, 1.4, 11.0 * uPixelRatio);

    vTwinkle = 0.45 + 0.55 * sin(uTime * (1.4 + aSeed * 1.8) * motion + aSeed * 25.0);
    vSeed = aSeed;
  }
`;

const FIREFLY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uOpacity;

  varying float vTwinkle;
  varying float vSeed;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    if (d > 0.5) discard;

    float halo = smoothstep(0.5, 0.08, d);
    float core = smoothstep(0.2, 0.0, d);
    vec3 col = mix(uColorA, uColorB, vSeed);
    col = mix(col, vec3(1.0, 0.98, 1.0), core * 0.55);

    float alpha = (halo * 0.72 + core * 0.28) * vTwinkle * uOpacity;
    if (alpha < 0.008) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CANOPY_RAY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CANOPY_RAY_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReducedMotion;
  uniform vec3 uRayColor;

  varying vec2 vUv;

  void main() {
    float t = uTime * mix(0.28, 0.03, uReducedMotion);
    float beam =
      pow(max(0.0, sin((vUv.x * 1.2 - vUv.y * 0.4) * 10.0 + t)), 4.0) * 0.6 +
      pow(max(0.0, sin((vUv.x * 1.6 - vUv.y * 0.35) * 16.0 - t * 0.7 + 1.2)), 5.0) * 0.4;
    float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
    float side = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);

    float alpha = beam * vertical * side * uOpacity * 0.28;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uRayColor, alpha);
  }
`;

function createSculptedTrunkGeometry(): THREE.LatheGeometry {
  // Organic flared roots tapering gracefully up into an arched bough trunk (bottom-center pivot y=0)
  const pts = [
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.24, 0.35),
    new THREE.Vector2(0.18, 1.2),
    new THREE.Vector2(0.15, 2.4),
    new THREE.Vector2(0.12, 3.6),
    new THREE.Vector2(0.08, 4.6),
    new THREE.Vector2(0.03, 5.2),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function createLavenderBlossomGeometry(): THREE.LatheGeometry {
  // Soft teardrop lavender flower spike (bottom-center pivot y=0)
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.018, 0.16),
    new THREE.Vector2(0.055, 0.32),
    new THREE.Vector2(0.072, 0.48),
    new THREE.Vector2(0.048, 0.64),
    new THREE.Vector2(0.001, 0.74),
  ];
  return new THREE.LatheGeometry(pts, 7);
}

function buildForestRig(
  variant: 'corridor' | 'lakeshore',
  qualityProfile: QualityProfile,
  reducedMotion: boolean,
): ForestRigHandles {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const rand = createSeededRandom(variant === 'corridor' ? 202608 : 202609);

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();
  root.name = `purple-forest-${variant}`;

  // 1. Undulating violet-moss terrain extending smoothly into horizon fog
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(44, 48, 42, 42));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i) - 6;
    posAttr.setZ(i, z);
    posAttr.setY(i, forestGroundHeightAt(x, z, variant));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: variant === 'corridor' ? '#25113C' : '#1E0E33',
      roughness: 0.92,
      metalness: 0.04,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 2. Layered purple & lavender trees (Instanced trunks + multi-tier sculpted canopies with subtle sway)
  const treeCount =
    qualityProfile === 'HIGH'
      ? variant === 'corridor'
        ? 44
        : 34
      : qualityProfile === 'BALANCED'
        ? variant === 'corridor'
          ? 32
          : 24
        : 18;

  const trunkGeo = trackGeo(createSculptedTrunkGeometry());
  const trunkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#341A4E',
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  // Sculpted organic canopy cluster (icosahedron detail 1 stretched into graceful weeping bough crown)
  const canopyGeo = trackGeo(new THREE.IcosahedronGeometry(1.15, 1));
  canopyGeo.scale(1.18, 0.72, 1.12);
  const canopyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF', // Tinted per instance via setColorAt
      emissive: COLOR_PALETTE.deepPurple,
      emissiveIntensity: 0.28,
      roughness: 0.68,
      metalness: 0.06,
    }),
  );

  const trunkInstanced = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  trunkInstanced.castShadow = true;
  trunkInstanced.receiveShadow = true;
  trunkInstanced.frustumCulled = false;

  // 3 canopy tiers per tree for rich botanical silhouettes
  const canopyTotal = treeCount * 3;
  const canopyInstanced = new THREE.InstancedMesh(canopyGeo, canopyMat, canopyTotal);
  canopyInstanced.frustumCulled = false;

  const canopyPalette = [
    new THREE.Color('#6F36A8'),
    new THREE.Color(COLOR_PALETTE.royalPurple),
    new THREE.Color('#A772E0'),
    new THREE.Color(COLOR_PALETTE.softViolet),
    new THREE.Color(COLOR_PALETTE.deepPurple),
  ];

  const canopyBaseTransforms: ForestRigHandles['canopyBaseTransforms'] = [];
  let canopyIdx = 0;

  for (let i = 0; i < treeCount; i += 1) {
    let tx = 0;
    let tz = 0;

    if (variant === 'corridor') {
      // Frame a dramatic winding woodland avenue leading toward the distant purple lake
      const side = i % 2 === 0 ? -1 : 1;
      const laneOffset = 2.35 + Math.pow(rand(), 0.72) * 10.5;
      tx = side * laneOffset + (rand() - 0.5) * 0.9;
      tz = 5.5 - (i / treeCount) * 26.5 + (rand() - 0.5) * 2.4;
    } else {
      // Natural curved perimeter grove ringing the distant and side shores of the lake
      const arcAngle = Math.PI * 0.08 + (i / Math.max(treeCount - 1, 1)) * Math.PI * 0.84;
      const radius = 8.4 + rand() * 8.5;
      tx = Math.cos(arcAngle) * radius * 1.45;
      tz = -4.5 - Math.sin(arcAngle) * radius * 1.15;
    }

    const ty = forestGroundHeightAt(tx, tz, variant) - 0.08;
    const heightScale = 0.85 + rand() * 0.72;
    const widthScale = 0.8 + rand() * 0.45;
    const rotY = rand() * Math.PI * 2;
    const leanX = (rand() - 0.5) * 0.08;
    const leanZ = (rand() - 0.5) * 0.08;

    _dummy.position.set(tx, ty, tz);
    _dummy.rotation.set(leanX, rotY, leanZ);
    _dummy.scale.set(widthScale, heightScale, widthScale);
    _dummy.updateMatrix();
    trunkInstanced.setMatrixAt(i, _dummy.matrix);

    const trunkTopY = ty + 4.4 * heightScale;
    const phase = rand() * Math.PI * 2;

    for (let tier = 0; tier < 3; tier += 1) {
      const tierAngle = rotY + tier * 2.1;
      const ox = tier === 0 ? 0 : Math.cos(tierAngle) * (0.72 * widthScale);
      const oz = tier === 0 ? 0 : Math.sin(tierAngle) * (0.68 * widthScale);
      const oy = tier === 0 ? 0.55 : -0.25 - tier * 0.22;
      const cs = (tier === 0 ? 1.25 : 0.92 + rand() * 0.25) * widthScale;

      const cx = tx + ox;
      const cy = trunkTopY + oy * heightScale;
      const cz = tz + oz;

      _dummy.position.set(cx, cy, cz);
      _dummy.rotation.set(0, tierAngle, 0);
      _dummy.scale.set(cs, cs * (0.85 + rand() * 0.25), cs);
      _dummy.updateMatrix();

      canopyInstanced.setMatrixAt(canopyIdx, _dummy.matrix);
      const tint = canopyPalette[Math.floor(rand() * canopyPalette.length)];
      canopyInstanced.setColorAt(canopyIdx, tint);

      canopyBaseTransforms.push({
        x: cx,
        y: cy,
        z: cz,
        sx: cs,
        sy: cs * 0.95,
        sz: cs,
        rotY: tierAngle,
        phase: phase + tier * 0.7,
      });
      canopyIdx += 1;
    }
  }

  trunkInstanced.instanceMatrix.needsUpdate = true;
  canopyInstanced.instanceMatrix.needsUpdate = true;
  if (canopyInstanced.instanceColor) {
    canopyInstanced.instanceColor.needsUpdate = true;
  }
  root.add(trunkInstanced, canopyInstanced);

  // 3. Instanced luminous lavender flowers & woodland vegetation grounded flush on banks
  const flowerCount =
    qualityProfile === 'HIGH' ? 160 : qualityProfile === 'BALANCED' ? 105 : 55;
  const flowerGeo = trackGeo(createLavenderBlossomGeometry());
  const flowerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: COLOR_PALETTE.royalPurple,
      emissiveIntensity: 0.45,
      roughness: 0.48,
      metalness: 0.05,
    }),
  );
  const flowerInstanced = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  flowerInstanced.frustumCulled = false;

  const flowerPalette = [
    new THREE.Color(COLOR_PALETTE.lavenderMist),
    new THREE.Color(COLOR_PALETTE.softViolet),
    new THREE.Color(COLOR_PALETTE.royalPurple),
  ];
  const flowerBaseTransforms: ForestRigHandles['flowerBaseTransforms'] = [];

  for (let i = 0; i < flowerCount; i += 1) {
    let fx = 0;
    let fz = 0;

    if (variant === 'corridor') {
      const side = i % 2 === 0 ? -1 : 1;
      fx = side * (1.2 + Math.pow(rand(), 0.75) * 6.8);
      fz = 6.2 - rand() * 20.5;
    } else {
      // Cluster along the near shoreline banks flanking the water
      const side = i % 2 === 0 ? -1 : 1;
      fx = side * (2.8 + rand() * 7.2);
      fz = 5.4 - rand() * 11.5;
    }

    const fy = forestGroundHeightAt(fx, fz, variant) - 0.02;
    const scale = 0.72 + rand() * 0.68;
    const phase = rand() * Math.PI * 2;

    _dummy.position.set(fx, fy, fz);
    _dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    _dummy.scale.setScalar(scale);
    _dummy.updateMatrix();

    flowerInstanced.setMatrixAt(i, _dummy.matrix);
    flowerInstanced.setColorAt(i, flowerPalette[Math.floor(rand() * flowerPalette.length)]);

    flowerBaseTransforms.push({ x: fx, y: fy, z: fz, scale, phase });
  }

  flowerInstanced.instanceMatrix.needsUpdate = true;
  if (flowerInstanced.instanceColor) {
    flowerInstanced.instanceColor.needsUpdate = true;
  }
  root.add(flowerInstanced);

  // 4. Fine glowing forest firefly / pollen particles (single draw call)
  const fireflyCount =
    qualityProfile === 'HIGH' ? 680 : qualityProfile === 'BALANCED' ? 420 : 180;
  const fPos = new Float32Array(fireflyCount * 3);
  const fScale = new Float32Array(fireflyCount);
  const fSeed = new Float32Array(fireflyCount);

  for (let i = 0; i < fireflyCount; i += 1) {
    const i3 = i * 3;
    fPos[i3] = (rand() - 0.5) * 18;
    fPos[i3 + 1] = -0.7 + rand() * 5.8;
    fPos[i3 + 2] = 5.5 - rand() * 24;
    fScale[i] = 0.14 + Math.pow(rand(), 1.8) * 0.28;
    fSeed[i] = rand();
  }

  const fireflyGeo = trackGeo(new THREE.BufferGeometry());
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fireflyGeo.setAttribute('aScale', new THREE.BufferAttribute(fScale, 1));
  fireflyGeo.setAttribute('aSeed', new THREE.BufferAttribute(fSeed, 1));
  fireflyGeo.computeBoundingSphere();

  const fireflyMaterial = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: {
          value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1,
        },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uColorA: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
        uColorB: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
        uOpacity: { value: 0.78 },
      },
      vertexShader: FIREFLY_VERTEX_SHADER,
      fragmentShader: FIREFLY_FRAGMENT_SHADER,
    }),
  );

  const fireflies = new THREE.Points(fireflyGeo, fireflyMaterial);
  fireflies.name = 'purple-forest-fireflies';
  fireflies.frustumCulled = false;
  root.add(fireflies);

  // 5. Soft volumetric light rays filtering through the purple canopy
  const rayGeo = trackGeo(new THREE.PlaneGeometry(18, 11));
  const rayMaterial = trackMat(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.65 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uRayColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
      },
      vertexShader: CANOPY_RAY_VERTEX_SHADER,
      fragmentShader: CANOPY_RAY_FRAGMENT_SHADER,
    }),
  );
  const rayMesh = new THREE.Mesh(rayGeo, rayMaterial);
  rayMesh.position.set(0, 3.4, -7.5);
  root.add(rayMesh);

  return {
    root,
    canopyInstanced,
    canopyBaseTransforms,
    flowerInstanced,
    flowerBaseTransforms,
    fireflyMaterial,
    rayMaterial,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

function animateForestRig(
  rig: ForestRigHandles,
  time: number,
  reducedMotion: boolean,
  fadeMultiplier: number,
): void {
  rig.fireflyMaterial.uniforms.uTime.value = time;
  rig.fireflyMaterial.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  rig.fireflyMaterial.uniforms.uOpacity.value = 0.78 * fadeMultiplier;

  rig.rayMaterial.uniforms.uTime.value = time;
  rig.rayMaterial.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  rig.rayMaterial.uniforms.uOpacity.value = 0.65 * fadeMultiplier;

  if (reducedMotion) return;

  // Subtle botanical breeze across tree canopies and lavender flowers
  for (let i = 0; i < rig.canopyBaseTransforms.length; i += 1) {
    const b = rig.canopyBaseTransforms[i];
    const sway = Math.sin(time * 0.65 + b.phase) * 0.09;
    _dummy.position.set(b.x + sway, b.y, b.z);
    _dummy.rotation.set(sway * 0.25, b.rotY, -sway * 0.22);
    _dummy.scale.set(b.sx, b.sy, b.sz);
    _dummy.updateMatrix();
    rig.canopyInstanced.setMatrixAt(i, _dummy.matrix);
  }
  rig.canopyInstanced.instanceMatrix.needsUpdate = true;

  for (let i = 0; i < rig.flowerBaseTransforms.length; i += 1) {
    const f = rig.flowerBaseTransforms[i];
    const bend = Math.sin(time * 1.1 + f.phase) * 0.14;
    _dummy.position.set(f.x, f.y, f.z);
    _dummy.rotation.set(bend * 0.5, f.phase, bend);
    _dummy.scale.setScalar(f.scale);
    _dummy.updateMatrix();
    rig.flowerInstanced.setMatrixAt(i, _dummy.matrix);
  }
  rig.flowerInstanced.instanceMatrix.needsUpdate = true;
}

/**
 * Reusable procedural Purple Forest botanical environment (Master Spec §9.C).
 *
 * Combines undulating violet-moss terrain, instanced multi-tier lavender/violet
 * trees with gentle wind sway, grounded lavender flower clusters, volumetric
 * canopy rays, and fine glowing firefly dust.
 */
export function PurpleForestEnvironment({
  variant,
  qualityProfile,
  reducedMotion,
  fadeMultiplier = 1,
}: PurpleForestEnvironmentProps) {
  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<ForestRigHandles | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const rig = buildForestRig(variant, qualityProfile, reducedMotion);
    host.add(rig.root);
    rigRef.current = rig;

    return () => {
      host.remove(rig.root);
      rig.dispose();
      rigRef.current = null;
    };
  }, [variant, qualityProfile, reducedMotion]);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    animateForestRig(rig, elapsedRef.current, reducedMotion, fadeMultiplier);
  });

  return <group ref={hostRef} name={`purple-forest-host-${variant}`} />;
}

'use client';

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { resetSceneCameraOffset, setSceneCameraOffset } from '@/src/animation/camera';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { audioEngine } from '@/src/engine/AudioEngine';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import { PurpleForestEnvironment } from '@/src/scenes/shared/PurpleForestEnvironment';
import {
  PurpleLakeSurface,
  type LakeSurfaceControlState,
} from '@/src/scenes/shared/PurpleLakeSurface';
import type { SceneComponentProps } from '@/src/types/scene';

const MONUMENT_TIMELINE_ID = 'monument:emergence-and-engraving';

const WATERFALL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReducedMotion;
  uniform vec3 uBaseColor;
  uniform vec3 uFoamColor;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float motion = mix(1.0, 0.12, uReducedMotion);
    float flow = uTime * 1.65 * motion;
    float streak1 = noise(vec2(vUv.x * 9.0, vUv.y * 5.0 + flow));
    float streak2 = noise(vec2(vUv.x * 16.0 + 3.0, vUv.y * 9.0 + flow * 1.4));
    float water = streak1 * 0.6 + streak2 * 0.4;

    float edgeFade = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
    float topBottom = smoothstep(1.0, 0.82, vUv.y) * smoothstep(0.0, 0.16, vUv.y);
    float foamBase = smoothstep(0.28, 0.0, vUv.y) * 0.55;

    vec3 col = mix(uBaseColor, uFoamColor, clamp(water * 0.85 + foamBase, 0.0, 1.0));
    float alpha = (water * 0.65 + foamBase) * edgeFade * topBottom * uOpacity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
  }
`;

const ENGRAVING_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ENGRAVING_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTextMap;
  uniform float uProgress;
  uniform float uSweep;
  uniform float uOpacity;
  uniform vec3 uGlowColor;
  uniform vec3 uGoldColor;
  varying vec2 vUv;

  void main() {
    vec4 maskSample = texture2D(uTextMap, vUv);
    float letterMask = maskSample.a;

    // Progressive top-to-bottom & left-to-right engraving reveal
    float row = 1.0 - vUv.y;
    float writeCoord = row * 0.78 + vUv.x * 0.22;
    float revealed = smoothstep(writeCoord - 0.08, writeCoord + 0.03, uProgress * 1.12);

    // Bright tracing spark right along the active engraving front
    float frontGlow = exp(-pow((writeCoord - uProgress * 1.08) / 0.045, 2.0))
      * step(0.02, uProgress)
      * (1.0 - smoothstep(0.95, 1.0, uProgress));

    // Post-engraving light sweep across the carved tablet
    float sweepBand = exp(-pow((vUv.x - uSweep) / 0.14, 2.0)) * 0.55;

    vec3 col = mix(uGlowColor, uGoldColor, clamp(0.45 + frontGlow * 0.65 + sweepBand, 0.0, 1.0));
    float alpha = letterMask * revealed * (0.85 + frontGlow * 0.45 + sweepBand * 0.35) * uOpacity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  }
`;

function createWoodGrainTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep ancient cedar/walnut wood base with twilight purple undertone
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#301E2E');
  grad.addColorStop(0.25, '#462B3A');
  grad.addColorStop(0.55, '#3A2334');
  grad.addColorStop(0.85, '#4E3140');
  grad.addColorStop(1, '#2B1A2A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Organic vertical wood grain fibers & knots
  for (let i = 0; i < 190; i += 1) {
    const x = ((i * 73) % 512);
    const width = 1 + (i % 4);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(20, 10, 24, 0.32)' : 'rgba(138, 96, 132, 0.14)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= 512; y += 32) {
      const sway = Math.sin(y * 0.025 + i * 0.6) * 5.5;
      ctx.lineTo(x + sway, y);
    }
    ctx.stroke();
  }

  // Subtle weathered plank join lines
  ctx.strokeStyle = 'rgba(16, 7, 22, 0.45)';
  ctx.lineWidth = 2;
  for (const seamX of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(seamX, 0);
    ctx.lineTo(seamX, 512);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createEngravingMaskTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 768, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Delicate engraved ornamental border rule
  ctx.strokeStyle = 'rgba(255, 244, 255, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(42, 42, 684, 428);

  // Carved serif quotation on the ancient wooden monument face
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(210, 175, 255, 0.9)';
  ctx.shadowBlur = 12;

  ctx.font = 'italic 500 50px Georgia, "Times New Roman", serif';
  ctx.fillText('“Don’t watch the clock;', 384, 178);
  ctx.fillText('do what it does.', 384, 258);

  ctx.font = '600 58px Georgia, "Times New Roman", serif';
  ctx.fillText('Keep going.”', 384, 348);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface MonumentRigHandles {
  root: THREE.Group;
  waterfallMat: THREE.ShaderMaterial;
  engravingMat: THREE.ShaderMaterial;
  dispose: () => void;
}

function buildWoodenMonumentRig(): MonumentRigHandles {
  const root = new THREE.Group();
  root.name = 'ancient-wooden-monument-rig';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const woodTex = createWoodGrainTexture();
  if (woodTex) textures.push(woodTex);

  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#A98A9F',
    roughness: 0.76,
    metalness: 0.08,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    color: '#6C4F67',
    roughness: 0.82,
    metalness: 0.1,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: '#4B2168',
    emissive: COLOR_PALETTE.deepPurple,
    emissiveIntensity: 0.32,
    roughness: 0.65,
  });
  const blossomMat = new THREE.MeshStandardMaterial({
    color: COLOR_PALETTE.lavenderMist,
    emissive: COLOR_PALETTE.softViolet,
    emissiveIntensity: 1.05,
    roughness: 0.35,
  });
  materials.push(woodMat, darkWoodMat, vineMat, blossomMat);

  // 1. Stepped ancient base emerging from the lake
  const baseLowerGeo = new THREE.BoxGeometry(3.85, 0.55, 1.55);
  const baseUpperGeo = new THREE.BoxGeometry(3.35, 0.45, 1.32);
  geometries.push(baseLowerGeo, baseUpperGeo);
  const baseLower = new THREE.Mesh(baseLowerGeo, darkWoodMat);
  baseLower.position.set(0, -1.45, 0);
  const baseUpper = new THREE.Mesh(baseUpperGeo, woodMat);
  baseUpper.position.set(0, -1.0, 0);
  root.add(baseLower, baseUpper);

  // 2. Massive central wooden monolith slab + flanking carved timber pillars
  const slabGeo = new THREE.BoxGeometry(2.72, 3.35, 0.78);
  const pillarGeo = new THREE.CylinderGeometry(0.24, 0.29, 3.6, 12);
  const crownGeo = new THREE.BoxGeometry(3.5, 0.34, 1.12);
  const archCapGeo = new THREE.CylinderGeometry(0.45, 1.55, 0.52, 4);
  geometries.push(slabGeo, pillarGeo, crownGeo, archCapGeo);

  const slab = new THREE.Mesh(slabGeo, woodMat);
  slab.position.set(0, 0.88, 0);
  const leftPillar = new THREE.Mesh(pillarGeo, darkWoodMat);
  leftPillar.position.set(-1.38, 0.92, 0.12);
  const rightPillar = new THREE.Mesh(pillarGeo, darkWoodMat);
  rightPillar.position.set(1.38, 0.92, 0.12);
  const crown = new THREE.Mesh(crownGeo, darkWoodMat);
  crown.position.set(0, 2.68, 0.04);
  const archCap = new THREE.Mesh(archCapGeo, woodMat);
  archCap.position.set(0, 3.06, 0.04);
  archCap.rotation.y = Math.PI / 4;
  root.add(slab, leftPillar, rightPillar, crown, archCap);

  // 3. Recessed darker wooden tablet framing the glowing quote engraving
  const recessGeo = new THREE.BoxGeometry(2.18, 1.56, 0.08);
  geometries.push(recessGeo);
  const recess = new THREE.Mesh(recessGeo, darkWoodMat);
  recess.position.set(0, 1.05, 0.39);
  root.add(recess);

  // 4. Engraved quote luminous shader plane mounted cleanly on the recessed tablet
  const engravingTex = createEngravingMaskTexture();
  if (engravingTex) textures.push(engravingTex);
  const engravingGeo = new THREE.PlaneGeometry(2.1, 1.45);
  geometries.push(engravingGeo);
  const engravingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTextMap: { value: engravingTex },
      uProgress: { value: 0 },
      uSweep: { value: -0.5 },
      uOpacity: { value: 1 },
      uGlowColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
      uGoldColor: { value: new THREE.Color('#FFF1D6') },
    },
    vertexShader: ENGRAVING_VERTEX_SHADER,
    fragmentShader: ENGRAVING_FRAGMENT_SHADER,
  });
  materials.push(engravingMat);
  const engravingMesh = new THREE.Mesh(engravingGeo, engravingMat);
  engravingMesh.position.set(0, 1.05, 0.445);
  root.add(engravingMesh);

  // 5. Spiraling purple vines wrapping the wooden pillars + blooming base flowers
  const vinePaths: THREE.Vector3[][] = [
    [
      new THREE.Vector3(-1.62, -1.1, 0.45),
      new THREE.Vector3(-1.12, -0.1, 0.48),
      new THREE.Vector3(-1.65, 0.95, 0.36),
      new THREE.Vector3(-1.22, 1.95, 0.44),
      new THREE.Vector3(-1.55, 2.55, 0.25),
    ],
    [
      new THREE.Vector3(1.62, -1.1, 0.45),
      new THREE.Vector3(1.14, 0.1, 0.48),
      new THREE.Vector3(1.64, 1.15, 0.36),
      new THREE.Vector3(1.2, 2.05, 0.44),
      new THREE.Vector3(1.48, 2.6, 0.28),
    ],
  ];

  const blossomGeo = new THREE.DodecahedronGeometry(0.085, 0);
  geometries.push(blossomGeo);

  for (const pts of vinePaths) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.042, 7, false);
    geometries.push(tubeGeo);
    root.add(new THREE.Mesh(tubeGeo, vineMat));

    // Place small glowing lavender flowers along each vine
    for (let s = 0.12; s <= 0.92; s += 0.2) {
      const p = curve.getPoint(s);
      const flower = new THREE.Mesh(blossomGeo, blossomMat);
      flower.position.set(p.x, p.y, p.z + 0.06);
      flower.scale.setScalar(0.85 + s * 0.35);
      root.add(flower);
    }
  }

  // Blooming lakeside flowers along the submerged stone/wood base
  const baseFlowerCoords: Array<[number, number, number]> = [
    [-1.45, -0.78, 0.65],
    [-0.92, -0.8, 0.72],
    [-0.35, -0.82, 0.68],
    [0.42, -0.82, 0.7],
    [1.02, -0.78, 0.68],
    [1.52, -0.76, 0.62],
  ];
  for (const [fx, fy, fz] of baseFlowerCoords) {
    const fl = new THREE.Mesh(blossomGeo, blossomMat);
    fl.position.set(fx, fy, fz);
    fl.scale.setScalar(1.25);
    root.add(fl);
  }

  // 6. Cascading waterfalls pouring down both carved sides into the purple lake
  const wfGeo = new THREE.PlaneGeometry(0.46, 3.4);
  geometries.push(wfGeo);
  const waterfallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.78 },
      uReducedMotion: { value: 0 },
      uBaseColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      uFoamColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
    },
    vertexShader: WATERFALL_VERTEX_SHADER,
    fragmentShader: WATERFALL_FRAGMENT_SHADER,
  });
  materials.push(waterfallMat);

  const leftWaterfall = new THREE.Mesh(wfGeo, waterfallMat);
  leftWaterfall.position.set(-1.12, 0.65, 0.42);
  const rightWaterfall = new THREE.Mesh(wfGeo, waterfallMat);
  rightWaterfall.position.set(1.12, 0.65, 0.42);
  root.add(leftWaterfall, rightWaterfall);

  return {
    root,
    waterfallMat,
    engravingMat,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

interface MonumentChoreoState {
  monumentY: number;
  lakeRipple: number;
  engraveProgress: number;
  lightSweep: number;
  waterfallOpacity: number;
  camPosZ: number;
  camPosY: number;
  bfX: number;
  bfY: number;
  bfZ: number;
  bfVis: number;
}

function updateMonumentRigFrame(
  rig: MonumentRigHandles,
  bfGroup: THREE.Group | null,
  state: MonumentChoreoState,
  elapsed: number,
  exitFade: number,
  reducedMotion: boolean,
): void {
  rig.root.position.set(0, state.monumentY, -1.65);

  rig.waterfallMat.uniforms.uTime.value = elapsed;
  rig.waterfallMat.uniforms.uOpacity.value = state.waterfallOpacity * exitFade;
  rig.waterfallMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

  rig.engravingMat.uniforms.uProgress.value = state.engraveProgress;
  rig.engravingMat.uniforms.uSweep.value = state.lightSweep;
  rig.engravingMat.uniforms.uOpacity.value = exitFade;

  if (bfGroup) {
    bfGroup.position.set(state.bfX, state.bfY, state.bfZ);
  }
}

/**
 * Scenes 14–15 — Ancient Wooden Monument & Quote Engraving (Phase 06).
 *
 * A sculpted wooden monument wrapped in glowing purple vines rises majestically
 * out of the purple lake with cascading water streams on both sides, while the
 * central message is engraved into the wood in glowing violet-gold light and a
 * purple butterfly comes to rest beside the inscription.
 */
export function MonumentScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const compact = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<MonumentRigHandles | null>(null);
  const bfGroupRef = useRef<THREE.Group>(null);
  const bfVisRef = useRef(reducedMotion ? 0.95 : 0);
  const elapsedRef = useRef(0);

  const lakeCtrlRef = useRef<LakeSurfaceControlState>({
    eventRipple: 0,
    rippleOriginX: 0,
    rippleOriginZ: -1.65,
    reflectionIntensity: 1.15,
    opacity: 1,
  });

  const choreoRef = useRef<MonumentChoreoState>({
    monumentY: reducedMotion ? 0.15 : -4.2,
    lakeRipple: 0,
    engraveProgress: reducedMotion ? 1 : 0,
    lightSweep: -0.5,
    waterfallOpacity: reducedMotion ? 0.65 : 0.85,
    camPosZ: reducedMotion ? 0.1 : 1.75,
    camPosY: reducedMotion ? 0.1 : 0.35,
    bfX: reducedMotion ? 1.15 : -2.6,
    bfY: reducedMotion ? 2.45 : 3.2,
    bfZ: reducedMotion ? -1.05 : 1.8,
    bfVis: reducedMotion ? 0.95 : 0,
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const rig = buildWoodenMonumentRig();
    rig.root.scale.setScalar(compact ? 0.78 : 0.96);
    host.add(rig.root);
    rigRef.current = rig;

    return () => {
      host.remove(rig.root);
      rig.dispose();
      rigRef.current = null;
    };
  }, [compact]);

  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.monumentY = 0.15;
      state.engraveProgress = 1;
      state.lightSweep = 0.5;
      state.waterfallOpacity = 0.65;
      state.camPosZ = 0.1;
      state.camPosY = 0.1;
      state.bfX = compact ? 0.95 : 1.18;
      state.bfY = compact ? 2.1 : 2.48;
      state.bfZ = -1.05;
      state.bfVis = 0.95;
      bfVisRef.current = 0.95;
      resetSceneCameraOffset();
      return () => {
        resetSceneCameraOffset();
      };
    }

    state.monumentY = -4.2;
    state.lakeRipple = 0;
    state.engraveProgress = 0;
    state.lightSweep = -0.5;
    state.waterfallOpacity = 0.92;
    state.camPosZ = 1.75;
    state.camPosY = 0.35;
    state.bfX = -2.6;
    state.bfY = 3.2;
    state.bfZ = 1.8;
    state.bfVis = 0;
    bfVisRef.current = 0;

    const tl = createManagedTimeline({
      id: MONUMENT_TIMELINE_ID,
      sceneId: 'monument',
    });

    // 1. Monument rises majestically out of the still purple lake (0.0s -> 2.4s)
    tl.call(() => audioEngine.playSfx('monument-emerge'), undefined, 0.18)
      .to(state, { lakeRipple: 1, duration: 2.8, ease: 'power1.out' }, 0.15)
      .to(
        state,
        {
          monumentY: compact ? 0.25 : 0.18,
          duration: 2.45,
          ease: 'power3.out',
        },
        0.1,
      )
      // 2. Slow reverent camera approach toward the wooden monolith
      .to(
        state,
        {
          camPosZ: compact ? 0.65 : -0.15,
          camPosY: 0.08,
          waterfallOpacity: 0.68,
          duration: 4.2,
          ease: 'sine.inOut',
        },
        0.3,
      )
      // 3. Glowing invisible-hand quote engraving across the carved wood tablet (2.6s -> 5.6s)
      .call(() => audioEngine.playSfx('magical-chimes'), undefined, 2.65)
      .to(
        state,
        {
          engraveProgress: 1,
          duration: 2.95,
          ease: 'power1.inOut',
        },
        2.6,
      )
      // 4. Warm golden-violet light sweep across the finished inscription
      .to(
        state,
        {
          lightSweep: 1.55,
          duration: 1.45,
          ease: 'power2.inOut',
        },
        5.55,
      )
      // 5. Glowing purple butterfly glides in & lands gently beside the inscription
      .to(state, { bfVis: 1, duration: 0.6, ease: 'power2.out' }, 4.6)
      .to(
        state,
        {
          bfX: compact ? 0.95 : 1.18,
          bfY: compact ? 2.08 : 2.48,
          bfZ: -1.05,
          duration: 2.1,
          ease: 'power2.out',
        },
        4.65,
      );

    return () => {
      killTimeline(MONUMENT_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion, compact]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = choreoRef.current;
    bfVisRef.current = state.bfVis;

    const exitFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.15, 0.78);
    if (rigRef.current) {
      updateMonumentRigFrame(
        rigRef.current,
        bfGroupRef.current,
        state,
        t,
        exitFade,
        reducedMotion,
      );
    }

    const lake = lakeCtrlRef.current;
    lake.eventRipple = state.lakeRipple;
    lake.reflectionIntensity = 1.15 * exitFade + 0.25;
    lake.opacity = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.5, 1.0) * 0.4;

    const swayX = reducedMotion ? 0 : Math.sin(t * 0.3) * 0.16 - dragProgress * 0.55;
    const exitDriftZ = reducedMotion ? 0 : -transitionProgress * 1.8;
    setSceneCameraOffset(
      swayX,
      state.camPosY,
      state.camPosZ + exitDriftZ,
      -dragProgress * 0.2,
      0.35,
      -0.8,
      -transitionProgress * 1.5,
    );
  });

  const worldFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.45, 1.0) * 0.55;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Warm golden-lavender spotlight illuminating the ancient carved wood grain */}
      <pointLight
        position={[0, 3.2, 2.8]}
        intensity={2.2}
        distance={16}
        decay={1.6}
        color="#FFEEDB"
      />
      <pointLight
        position={[0, 1.4, -3.5]}
        intensity={2.1}
        distance={22}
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
        position={[0, -1.28, -5.8]}
        size={[36, 34]}
        controlRef={lakeCtrlRef}
        qualityProfile={qualityProfile}
        reducedMotion={reducedMotion}
      />

      <group ref={hostRef} name="monument-structure-host" />

      {/* Butterfly landing beside the carved monument inscription */}
      <group ref={bfGroupRef} name="monument-landing-butterfly">
        <PurpleButterflyMotif
          anchor={[0, 0, 0]}
          scale={compact ? 0.32 : 0.4}
          visibilityRef={bfVisRef}
          dragProgress={dragProgress * 0.35}
          transitionProgress={transitionProgress}
          reducedMotion={reducedMotion}
          phaseOffset={1.5}
        />
      </group>
    </SceneAtmosphereRig>
  );
}

'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';

export interface AntiqueClockControlState {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  opacity: number;
  emissiveGlow: number;
  /** True once Scene 05 lands and mechanical 1Hz ticking begins. */
  tickActive: boolean;
  /** 1 = authentic 1Hz mechanical ticking; >1 = Scene 07 rapid spinning hands. */
  spinMultiplier: number;
}

interface AntiqueClockModelProps {
  controlRef: MutableRefObject<AntiqueClockControlState>;
  reducedMotion?: boolean;
  baseScale?: number;
}

interface ClockRigHandles {
  root: THREE.Group;
  hourPivot: THREE.Group;
  minutePivot: THREE.Group;
  secondPivot: THREE.Group;
  gearPivot: THREE.Group;
  bowPivot: THREE.Group;
  fadeMaterials: Array<{ mat: THREE.Material; baseOpacity: number }>;
  glowMaterials: Array<{ mat: THREE.MeshPhysicalMaterial; baseIntensity: number }>;
  dispose: () => void;
}

/**
 * Generates a 1024x1024 procedural porcelain-lavender horological dial texture
 * with guilloché shading, railroad minute track, and classic Roman numerals.
 */
function createAntiqueDialTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  // Porcelain pearl-white to soft lavender radial enamel face
  const bg = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.14, r * 0.05, cx, cy, r);
  bg.addColorStop(0, '#FDFBFF');
  bg.addColorStop(0.58, '#F6EEFF');
  bg.addColorStop(0.86, '#E9DBFA');
  bg.addColorStop(1, '#D5BDF2');

  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle sunburst guilloché rays
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(144, 80, 207, 0.06)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 72; i += 1) {
    const angle = (i / 72) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * r * 0.16, Math.sin(angle) * r * 0.16);
    ctx.lineTo(Math.cos(angle) * r * 0.66, Math.sin(angle) * r * 0.66);
    ctx.stroke();
  }
  ctx.restore();

  // Outer gilded & deep-violet concentric chapter rings
  const drawRing = (radius: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  };

  drawRing(r * 0.96, '#8A6732', 4);
  drawRing(r * 0.92, '#2B1547', 2.5);
  drawRing(r * 0.855, '#2B1547', 1.8);
  drawRing(r * 0.635, 'rgba(84, 33, 127, 0.42)', 2);
  drawRing(r * 0.615, 'rgba(166, 124, 62, 0.55)', 1.2);

  // 60 precision railroad minute ticks + 12 bold hour diamonds
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const inner = r * (isHour ? 0.84 : 0.865);
    const outer = r * 0.915;

    ctx.strokeStyle = isHour ? '#190D2B' : 'rgba(25, 13, 43, 0.58)';
    ctx.lineWidth = isHour ? 4.5 : 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();

  // Classic Roman numerals radially oriented around chapter ring
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#190D2B';
  ctx.font = '600 66px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const nr = r * 0.742;
    const x = cx + Math.cos(angle) * nr;
    const y = cy + Math.sin(angle) * nr;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(numerals[i], 0, 0);
    ctx.restore();
  }

  // Bespoke horological signature & ornamental star
  ctx.fillStyle = '#54217F';
  ctx.font = '500 26px Georgia, serif';
  ctx.fillText('GIFTIE XO', cx, cy - r * 0.31);

  ctx.fillStyle = 'rgba(84, 33, 127, 0.62)';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('The Purple Pearl', cx, cy - r * 0.24);

  // Subtle decorative 8-point filigree star at 6 o'clock
  ctx.save();
  ctx.translate(cx, cy + r * 0.32);
  ctx.strokeStyle = 'rgba(138, 103, 50, 0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const len = i % 2 === 0 ? 34 : 18;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.fillStyle = '#9050CF';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy || 4, 8);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates an ornamental engraved antique gold backplate texture so orbiting
 * behind the clock in Scene 07 reveals authentic craftsmanship.
 */
function createBackplateTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  const grad = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
  grad.addColorStop(0, '#DFC086');
  grad.addColorStop(0.65, '#B68E4D');
  grad.addColorStop(1, '#7D5C2B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(52, 34, 14, 0.45)';
  ctx.lineWidth = 3;
  for (const frac of [0.88, 0.72, 0.48, 0.24]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Compass rosette engraving
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.25, Math.sin(a) * r * 0.25);
    ctx.lineTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(maxAnisotropy || 4, 8);
  texture.needsUpdate = true;
  return texture;
}

function createTurnedCaseGeometry(): THREE.LatheGeometry {
  // Profile rotated around Y, then rotated +90deg on X so the clock faces +Z
  const pts = [
    new THREE.Vector2(0.01, -0.34),
    new THREE.Vector2(1.06, -0.34),
    new THREE.Vector2(1.24, -0.26),
    new THREE.Vector2(1.36, -0.1),
    new THREE.Vector2(1.39, 0.04),
    new THREE.Vector2(1.36, 0.19),
    new THREE.Vector2(1.27, 0.3),
    new THREE.Vector2(1.16, 0.32),
    new THREE.Vector2(1.12, 0.22),
    new THREE.Vector2(1.12, 0.08),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createClockHandGeometry(
  length: number,
  tailLength: number,
  baseWidth: number,
  tipWidth: number,
  depth: number,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-baseWidth * 0.65, -tailLength);
  shape.lineTo(baseWidth * 0.65, -tailLength);
  shape.lineTo(baseWidth, 0.06);
  shape.lineTo(tipWidth, length * 0.78);
  shape.lineTo(0, length);
  shape.lineTo(-tipWidth, length * 0.78);
  shape.lineTo(-baseWidth, 0.06);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.35,
    bevelSize: baseWidth * 0.14,
    bevelSegments: 2,
    curveSegments: 8,
  });
  return geo;
}

function createBalanceGearGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const teeth = 16;
  const innerR = 0.21;
  const outerR = 0.255;

  for (let i = 0; i < teeth * 2; i += 1) {
    const angle = (i / (teeth * 2)) * Math.PI * 2;
    const rad = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.13, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
}

function buildAntiqueClockRig(maxAnisotropy: number): ClockRigHandles {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const fadeMaterials: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
  const glowMaterials: Array<{ mat: THREE.MeshPhysicalMaterial; baseIntensity: number }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T, baseOpacity = 1): T => {
    materials.push(m);
    fadeMaterials.push({ mat: m, baseOpacity });
    return m;
  };

  const dialTexture = createAntiqueDialTexture(maxAnisotropy);
  if (dialTexture) textures.push(dialTexture);

  const backTexture = createBackplateTexture(maxAnisotropy);
  if (backTexture) textures.push(backTexture);

  // Materials with real PBR roughness/metalness contrast
  const antiqueGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#C8A05C',
      metalness: 0.9,
      roughness: 0.24,
      anisotropy: 0.65,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
      emissive: COLOR_PALETTE.deepPurple,
      emissiveIntensity: 0.04,
      transparent: true,
      opacity: 1,
    }),
    1,
  );
  glowMaterials.push({ mat: antiqueGoldMat, baseIntensity: 0.04 });

  const brightGoldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#E7C888',
      metalness: 0.94,
      roughness: 0.15,
      clearcoat: 0.55,
      emissive: COLOR_PALETTE.royalPurple,
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 1,
    }),
    1,
  );
  glowMaterials.push({ mat: brightGoldMat, baseIntensity: 0.08 });

  const backplateMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#D4B06C',
      map: backTexture ?? undefined,
      metalness: 0.86,
      roughness: 0.32,
      transparent: true,
      opacity: 1,
    }),
    1,
  );

  const dialMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: dialTexture ?? undefined,
      roughness: 0.44,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    }),
    1,
  );

  const bluedSteelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: COLOR_PALETTE.nightViolet,
      metalness: 0.85,
      roughness: 0.22,
      clearcoat: 0.6,
      emissive: COLOR_PALETTE.deepPurple,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 1,
    }),
    1,
  );
  glowMaterials.push({ mat: bluedSteelMat, baseIntensity: 0.14 });

  const secondHandMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: COLOR_PALETTE.royalPurple,
      metalness: 0.55,
      roughness: 0.2,
      emissive: COLOR_PALETTE.softViolet,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 1,
    }),
    1,
  );
  glowMaterials.push({ mat: secondHandMat, baseIntensity: 0.35 });

  const amethystJewelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: COLOR_PALETTE.royalPurple,
      emissive: COLOR_PALETTE.softViolet,
      emissiveIntensity: 0.55,
      metalness: 0.12,
      roughness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.96,
    }),
    0.96,
  );
  glowMaterials.push({ mat: amethystJewelMat, baseIntensity: 0.55 });

  const crystalGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: '#F7F0FF',
      metalness: 0.05,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
    }),
    0.15,
  );

  const root = new THREE.Group();
  root.name = 'antique-clock-rig';

  // 1. Turned outer antique-gold case
  const caseMesh = new THREE.Mesh(trackGeo(createTurnedCaseGeometry()), antiqueGoldMat);
  caseMesh.castShadow = true;
  caseMesh.receiveShadow = true;
  root.add(caseMesh);

  // 2. Stepped gilded bezel & outer trim rings
  const frontBezel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.21, 0.075, 20, 64)),
    brightGoldMat,
  );
  frontBezel.position.z = 0.285;
  root.add(frontBezel);

  const innerTrim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.12, 0.025, 14, 64)),
    antiqueGoldMat,
  );
  innerTrim.position.z = 0.265;
  root.add(innerTrim);

  // 3. Engraved backplate medallion (visible during Scene 07 orbit)
  const backDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(1.07, 48)),
    backplateMat,
  );
  backDisc.position.z = -0.345;
  backDisc.rotation.y = Math.PI;
  root.add(backDisc);

  const backRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(1.09, 0.05, 16, 56)),
    brightGoldMat,
  );
  backRim.position.z = -0.32;
  root.add(backRim);

  // 4. Porcelain horological dial plate
  const dialDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.13, 64)), dialMat);
  dialDisc.position.z = 0.125;
  root.add(dialDisc);

  // 5. Recessed subtle brass escapement balance wheel at lower dial
  const gearPivot = new THREE.Group();
  gearPivot.position.set(0, -0.36, 0.142);
  const gearMesh = new THREE.Mesh(trackGeo(createBalanceGearGeometry()), brightGoldMat);
  gearPivot.add(gearMesh);
  root.add(gearPivot);

  // 6. Articulated sculpted hands with clean Z-layering (zero Z-fighting)
  const hourPivot = new THREE.Group();
  hourPivot.position.z = 0.185;
  const hourMesh = new THREE.Mesh(
    trackGeo(createClockHandGeometry(0.58, 0.14, 0.046, 0.018, 0.014)),
    bluedSteelMat,
  );
  hourPivot.add(hourMesh);
  root.add(hourPivot);

  const minutePivot = new THREE.Group();
  minutePivot.position.z = 0.215;
  const minuteMesh = new THREE.Mesh(
    trackGeo(createClockHandGeometry(0.84, 0.17, 0.036, 0.013, 0.012)),
    bluedSteelMat,
  );
  minutePivot.add(minuteMesh);
  root.add(minutePivot);

  const secondPivot = new THREE.Group();
  secondPivot.position.z = 0.242;
  const secondMesh = new THREE.Mesh(
    trackGeo(createClockHandGeometry(0.92, 0.23, 0.016, 0.005, 0.008)),
    secondHandMat,
  );
  const counterRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.042, 0.01, 10, 24)),
    secondHandMat,
  );
  counterRing.position.set(0, -0.17, 0.004);
  secondPivot.add(secondMesh, counterRing);
  root.add(secondPivot);

  // 7. Central gilded pinion dome & amethyst gem
  const pinionGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.001, 0.055),
        new THREE.Vector2(0.05, 0.045),
        new THREE.Vector2(0.082, 0.015),
        new THREE.Vector2(0.082, 0),
      ],
      24,
    ),
  );
  pinionGeo.rotateX(Math.PI / 2);
  const pinionMesh = new THREE.Mesh(pinionGeo, brightGoldMat);
  pinionMesh.position.z = 0.245;
  root.add(pinionMesh);

  // 8. Top turned pendant stem, fluted crown, amethyst cabochon & arched bow
  const stemPts = [
    new THREE.Vector2(0.16, 0),
    new THREE.Vector2(0.14, 0.08),
    new THREE.Vector2(0.105, 0.18),
    new THREE.Vector2(0.13, 0.28),
    new THREE.Vector2(0.11, 0.34),
  ];
  const stemMesh = new THREE.Mesh(
    trackGeo(new THREE.LatheGeometry(stemPts, 28)),
    antiqueGoldMat,
  );
  stemMesh.position.set(0, 1.32, 0);
  root.add(stemMesh);

  const crownMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.175, 0.165, 0.14, 24)),
    brightGoldMat,
  );
  crownMesh.position.set(0, 1.71, 0);
  root.add(crownMesh);

  const crownJewel = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.088, 20, 16)),
    amethystJewelMat,
  );
  crownJewel.position.set(0, 1.78, 0);
  crownJewel.scale.set(1, 0.65, 1);
  root.add(crownJewel);

  const bowPivot = new THREE.Group();
  bowPivot.position.set(0, 1.62, 0);
  const bowMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.042, 16, 48)),
    brightGoldMat,
  );
  bowMesh.position.set(0, 0.22, 0);
  bowPivot.add(bowMesh);
  root.add(bowPivot);

  // 9. Shallow domed sapphire crystal glass (renderOrder 5, depthWrite: false)
  const glassGeo = trackGeo(
    new THREE.SphereGeometry(2.6, 40, 24, 0, Math.PI * 2, 0, 0.46),
  );
  glassGeo.rotateX(Math.PI / 2);
  const glassMesh = new THREE.Mesh(glassGeo, crystalGlassMat);
  glassMesh.position.z = -2.02;
  glassMesh.renderOrder = 5;
  root.add(glassMesh);

  return {
    root,
    hourPivot,
    minutePivot,
    secondPivot,
    gearPivot,
    bowPivot,
    fadeMaterials,
    glowMaterials,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}

function updateAntiqueClockRig(
  rig: ClockRigHandles,
  ctrl: AntiqueClockControlState,
  totalSec: number,
  reducedMotion: boolean,
  baseScale: number,
): void {
  const clampedOpacity = THREE.MathUtils.clamp(ctrl.opacity, 0, 1);
  rig.root.visible = clampedOpacity > 0.01;
  if (!rig.root.visible) return;

  rig.root.position.set(ctrl.x, ctrl.y, ctrl.z);
  rig.root.rotation.set(ctrl.rotX, ctrl.rotY, ctrl.rotZ);
  rig.root.scale.setScalar(ctrl.scale * baseScale);

  // Subtle bow swing during rapid arrival/motion
  rig.bowPivot.rotation.x = Math.sin(totalSec * 1.4) * (reducedMotion ? 0.02 : 0.06);

  // Update opacity & violet emissive glow across all clock materials
  for (const entry of rig.fadeMaterials) {
    entry.mat.opacity = entry.baseOpacity * clampedOpacity;
  }
  for (const entry of rig.glowMaterials) {
    entry.mat.emissiveIntensity = entry.baseIntensity + ctrl.emissiveGlow * 0.55;
  }

  if (ctrl.spinMultiplier <= 1.25 && !reducedMotion) {
    // Authentic 1 Hz mechanical escapement step + crisp micro-overshoot impulse
    const wholeSec = Math.floor(totalSec);
    const frac = totalSec - wholeSec;
    const overshoot =
      ctrl.tickActive && frac < 0.18
        ? Math.exp(-22 * frac) * Math.sin(frac * 36) * 0.14
        : 0;
    const steppedSec = wholeSec + overshoot;
    rig.secondPivot.rotation.z = -(steppedSec / 60) * Math.PI * 2;
    rig.gearPivot.rotation.z = Math.sin(totalSec * Math.PI * 4) * 0.32;
  } else {
    // Smooth continuous high-speed spinning for Scene 07
    rig.secondPivot.rotation.z = -(totalSec / 60) * Math.PI * 2;
    rig.gearPivot.rotation.z = -totalSec * 3.5;
  }

  const minutes = (totalSec / 60) % 60;
  const hours = (totalSec / 3600) % 12;
  rig.minutePivot.rotation.z = -(minutes / 60) * Math.PI * 2;
  rig.hourPivot.rotation.z = -(hours / 12) * Math.PI * 2;
}

/**
 * Reusable composite 3D antique pocket clock centerpiece for Act II (Scenes 05–07).
 *
 * Built and disposed strictly inside useEffect for React 19 Strict Mode safety,
 * with ref-driven 60fps positioning, authentic 1Hz mechanical escapement ticking,
 * rapid Scene 07 hand spinning, and smooth opacity/emissive transitions.
 */
export function AntiqueClockModel({
  controlRef,
  reducedMotion = false,
  baseScale = 1,
}: AntiqueClockModelProps) {
  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<ClockRigHandles | null>(null);
  const gl = useThree((state) => state.gl);
  const clockSecondsRef = useRef(10 * 3600 + 10 * 60 + 24); // Classic 10:10:24 horological showcase poise

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const maxAnisotropy = gl.capabilities.getMaxAnisotropy();
    const rig = buildAntiqueClockRig(maxAnisotropy);
    host.add(rig.root);
    rigRef.current = rig;

    return () => {
      host.remove(rig.root);
      rig.dispose();
      rigRef.current = null;
    };
  }, [gl]);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    const ctrl = controlRef.current;

    if (ctrl.tickActive) {
      const effectiveSpeed = reducedMotion
        ? Math.min(ctrl.spinMultiplier, 1.5)
        : ctrl.spinMultiplier;
      clockSecondsRef.current += dt * effectiveSpeed;
    }

    updateAntiqueClockRig(rig, ctrl, clockSecondsRef.current, reducedMotion, baseScale);
  });

  return <group ref={hostRef} name="antique-clock-host" />;
}

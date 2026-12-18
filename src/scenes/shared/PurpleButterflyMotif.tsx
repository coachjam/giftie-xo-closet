'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';

interface PurpleButterflyMotifProps {
  /** Base 3D anchor position around which the butterfly gracefully glides. */
  anchor?: [number, number, number];
  /** Uniform scale multiplier for scene composition. */
  scale?: number;
  /** Visibility opacity (0..1) when driven declaratively. */
  visibility?: number;
  /** Optional mutable ref for 60fps GSAP visibility animation without React re-renders. */
  visibilityRef?: MutableRefObject<number>;
  /** Drag progress (-1..1) so the butterfly reacts subtly to user interaction. */
  dragProgress?: number;
  /** Transition progress (0..1) so the butterfly can lift gently during exits. */
  transitionProgress?: number;
  /** Reduces flapping and orbital speed when prefers-reduced-motion is enabled. */
  reducedMotion?: boolean;
  /** Phase offset so multiple scenes feel organically distinct. */
  phaseOffset?: number;
}

interface ButterflyRigHandles {
  rootGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  leftHindPivot: THREE.Group;
  rightHindPivot: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  forewingMat: THREE.MeshPhysicalMaterial;
  hindwingMat: THREE.MeshPhysicalMaterial;
  pearlAccentMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createForewingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.14, 0.24, 0.42, 0.44, 0.62, 0.34);
  shape.bezierCurveTo(0.74, 0.27, 0.68, 0.04, 0.5, -0.06);
  shape.bezierCurveTo(0.32, -0.14, 0.14, -0.08, 0, -0.02);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geometry.center();
  // Shift pivot to inner thorax edge so rotation.y flaps organically from the body.
  geometry.translate(0.33, 0.11, 0);
  return geometry;
}

function createHindwingGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.02);
  shape.bezierCurveTo(0.16, -0.04, 0.38, -0.1, 0.42, -0.24);
  shape.bezierCurveTo(0.45, -0.35, 0.28, -0.46, 0.14, -0.38);
  shape.bezierCurveTo(0.05, -0.32, 0.02, -0.16, 0, -0.02);
  shape.closePath();

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.007,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geometry.center();
  geometry.translate(0.21, -0.21, 0);
  return geometry;
}

function createBodyGeometry(): THREE.LatheGeometry {
  const profile = [
    new THREE.Vector2(0.001, -0.22),
    new THREE.Vector2(0.022, -0.14),
    new THREE.Vector2(0.032, -0.02),
    new THREE.Vector2(0.038, 0.08),
    new THREE.Vector2(0.028, 0.16),
    new THREE.Vector2(0.024, 0.21),
    new THREE.Vector2(0.001, 0.24),
  ];
  return new THREE.LatheGeometry(profile, 12);
}

function createAntennaGeometry(side: 1 | -1): THREE.TubeGeometry {
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(side * 0.012, 0.21, 0.01),
    new THREE.Vector3(side * 0.06, 0.33, 0.05),
    new THREE.Vector3(side * 0.12, 0.39, 0.02),
  );
  return new THREE.TubeGeometry(curve, 10, 0.0045, 6, false);
}

function buildButterflyRig(): ButterflyRigHandles {
  const forewingGeo = createForewingGeometry();
  const hindwingGeo = createHindwingGeometry();
  const bodyGeo = createBodyGeometry();
  const leftAntennaGeo = createAntennaGeometry(-1);
  const rightAntennaGeo = createAntennaGeometry(1);
  const accentDotGeo = new THREE.SphereGeometry(0.036, 10, 10);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: COLOR_PALETTE.nightViolet,
    roughness: 0.62,
    metalness: 0.15,
    emissive: COLOR_PALETTE.deepPurple,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0,
  });

  const forewingMat = new THREE.MeshPhysicalMaterial({
    color: COLOR_PALETTE.royalPurple,
    emissive: COLOR_PALETTE.softViolet,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });

  const hindwingMat = new THREE.MeshPhysicalMaterial({
    color: COLOR_PALETTE.deepPurple,
    emissive: COLOR_PALETTE.royalPurple,
    emissiveIntensity: 0.48,
    roughness: 0.34,
    metalness: 0.18,
    clearcoat: 0.45,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });

  const pearlAccentMat = new THREE.MeshStandardMaterial({
    color: COLOR_PALETTE.pearlWhite,
    emissive: COLOR_PALETTE.lavenderMist,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.1,
    transparent: true,
    opacity: 0,
  });

  const rootGroup = new THREE.Group();
  rootGroup.name = 'purple-butterfly-rig';
  rootGroup.visible = false;

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  const leftAntenna = new THREE.Mesh(leftAntennaGeo, bodyMat);
  const rightAntenna = new THREE.Mesh(rightAntennaGeo, bodyMat);
  rootGroup.add(bodyMesh, leftAntenna, rightAntenna);

  const rightWingPivot = new THREE.Group();
  const rightForewing = new THREE.Mesh(forewingGeo, forewingMat);
  const rightAccent = new THREE.Mesh(accentDotGeo, pearlAccentMat);
  rightAccent.position.set(0.46, 0.21, 0.014);
  rightAccent.scale.set(1.1, 0.85, 0.35);
  rightWingPivot.add(rightForewing, rightAccent);

  const leftWingPivot = new THREE.Group();
  const leftForewingMirror = new THREE.Group();
  leftForewingMirror.scale.set(-1, 1, 1);
  const leftForewing = new THREE.Mesh(forewingGeo, forewingMat);
  const leftAccent = new THREE.Mesh(accentDotGeo, pearlAccentMat);
  leftAccent.position.set(0.46, 0.21, 0.014);
  leftAccent.scale.set(1.1, 0.85, 0.35);
  leftForewingMirror.add(leftForewing, leftAccent);
  leftWingPivot.add(leftForewingMirror);

  const rightHindPivot = new THREE.Group();
  rightHindPivot.add(new THREE.Mesh(hindwingGeo, hindwingMat));

  const leftHindPivot = new THREE.Group();
  const leftHindMirror = new THREE.Group();
  leftHindMirror.scale.set(-1, 1, 1);
  leftHindMirror.add(new THREE.Mesh(hindwingGeo, hindwingMat));
  leftHindPivot.add(leftHindMirror);

  rootGroup.add(rightWingPivot, leftWingPivot, rightHindPivot, leftHindPivot);

  return {
    rootGroup,
    leftWingPivot,
    rightWingPivot,
    leftHindPivot,
    rightHindPivot,
    bodyMat,
    forewingMat,
    hindwingMat,
    pearlAccentMat,
    dispose: () => {
      forewingGeo.dispose();
      hindwingGeo.dispose();
      bodyGeo.dispose();
      leftAntennaGeo.dispose();
      rightAntennaGeo.dispose();
      accentDotGeo.dispose();
      bodyMat.dispose();
      forewingMat.dispose();
      hindwingMat.dispose();
      pearlAccentMat.dispose();
    },
  };
}

/**
 * Recurring glowing purple butterfly creative signature motif (Master Spec §18).
 *
 * Procedurally sculpted multi-part Three.js Group (forewings, hindwings, tapered
 * body, arched antennae, and pearlescent accent inlays) built and disposed cleanly
 * inside useEffect so React 19 Strict Mode mount-cleanup-remount never reuses
 * disposed GPU resources.
 */
export function PurpleButterflyMotif({
  anchor = [1.25, 0.55, 0.6],
  scale = 0.52,
  visibility = 1,
  visibilityRef,
  dragProgress = 0,
  transitionProgress = 0,
  reducedMotion = false,
  phaseOffset = 0,
}: PurpleButterflyMotifProps) {
  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<ButterflyRigHandles | null>(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const rig = buildButterflyRig();
    host.add(rig.rootGroup);
    rigRef.current = rig;

    return () => {
      host.remove(rig.rootGroup);
      rig.dispose();
      rigRef.current = null;
    };
  }, []);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current + phaseOffset;

    const rawVis = visibilityRef ? visibilityRef.current : visibility;
    const exitFade = 1 - THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.45, 1), 0, 1);
    const vis = THREE.MathUtils.clamp(rawVis * exitFade, 0, 1);

    rig.bodyMat.opacity = vis;
    rig.forewingMat.opacity = vis * 0.92;
    rig.hindwingMat.opacity = vis * 0.88;
    rig.pearlAccentMat.opacity = vis * 0.95;

    const root = rig.rootGroup;
    root.visible = vis > 0.01;
    if (!root.visible) return;

    // Gentle organic figure-eight flight path around the scene anchor
    const speed = reducedMotion ? 0.12 : 0.55;
    const orbitX = Math.sin(t * speed) * (reducedMotion ? 0.14 : 0.62);
    const orbitY = Math.sin(t * speed * 1.8) * (reducedMotion ? 0.08 : 0.26);
    const orbitZ = Math.cos(t * speed) * (reducedMotion ? 0.08 : 0.38);

    const dragShiftX = reducedMotion ? 0 : -dragProgress * 1.15;
    const exitLiftY = reducedMotion ? 0 : transitionProgress * 1.65;
    const exitDriftX = reducedMotion ? 0 : -transitionProgress * 1.2;

    root.position.set(
      anchor[0] + orbitX + dragShiftX + exitDriftX,
      anchor[1] + orbitY + exitLiftY,
      anchor[2] + orbitZ,
    );

    // Subtle banking along flight curve
    const tangentX = Math.cos(t * speed) * speed;
    root.rotation.set(
      0.28 + Math.sin(t * speed * 1.8) * 0.12,
      -0.38 + tangentX * 0.65,
      -tangentX * 0.45,
    );

    const currentScale = scale * (0.72 + vis * 0.28);
    root.scale.setScalar(currentScale);

    // Delicate wing-beat kinematics with slight hindwing lag
    const flapFreq = reducedMotion ? 1.4 : 6.8;
    const flapAmp = reducedMotion ? 0.22 : 0.68;
    const foreAngle = Math.sin(t * flapFreq) * flapAmp + 0.18;
    const hindAngle = Math.sin(t * flapFreq - 0.35) * (flapAmp * 0.85) + 0.14;

    rig.rightWingPivot.rotation.y = -foreAngle;
    rig.leftWingPivot.rotation.y = foreAngle;
    rig.rightHindPivot.rotation.y = -hindAngle;
    rig.leftHindPivot.rotation.y = hindAngle;
  });

  return <group ref={hostRef} name="purple-butterfly-motif" />;
}

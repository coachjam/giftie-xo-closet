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
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { audioEngine } from '@/src/engine/AudioEngine';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import {
  OrganicPortraitPlane,
  type PortraitPlaneControlState,
} from '@/src/scenes/shared/OrganicPortraitPlane';
import { PurpleButterflyMotif } from '@/src/scenes/shared/PurpleButterflyMotif';
import type { SceneComponentProps } from '@/src/types/scene';

const CLOSET_TIMELINE_ID = 'closet:memory-reveal';

const INTERIOR_GLOW_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const INTERIOR_GLOW_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uGlow;
  uniform float uReducedMotion;
  uniform vec3 uWarmCore;
  uniform vec3 uVioletEdge;
  varying vec2 vUv;

  void main() {
    float motion = mix(1.0, 0.1, uReducedMotion);
    vec2 c = (vUv - vec2(0.5, 0.52)) * vec2(1.4, 1.05);
    float dist = length(c);
    float breath = 1.0 + sin(uTime * 1.2 * motion) * 0.06;
    float radial = smoothstep(1.15, 0.0, dist) * breath;
    vec3 color = mix(uVioletEdge, uWarmCore, clamp(radial * 1.15, 0.0, 1.0));
    float alpha = clamp(radial * uGlow, 0.0, 0.96);
    gl_FragColor = vec4(color, alpha);
  }
`;

interface ClosetRigHandles {
  root: THREE.Group;
  leftDoorPivot: THREE.Group;
  rightDoorPivot: THREE.Group;
  interiorGlowMat: THREE.ShaderMaterial;
  interiorLight: THREE.PointLight;
  dispose: () => void;
}

function buildLuxuryPurpleCloset(): ClosetRigHandles {
  const root = new THREE.Group();
  root.name = 'purple-memory-closet-rig';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Deep satin-lacquered plum-violet wood + warm antique champagne gold trim
  const cabinetMat = new THREE.MeshPhysicalMaterial({
    color: '#34174E',
    emissive: '#170826',
    emissiveIntensity: 0.35,
    roughness: 0.36,
    metalness: 0.14,
    clearcoat: 0.55,
    clearcoatRoughness: 0.28,
  });
  const doorMat = new THREE.MeshPhysicalMaterial({
    color: '#431F64',
    emissive: '#1D0A30',
    emissiveIntensity: 0.3,
    roughness: 0.32,
    metalness: 0.16,
    clearcoat: 0.65,
    clearcoatRoughness: 0.24,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#E5CA9B',
    emissive: '#6E502C',
    emissiveIntensity: 0.22,
    roughness: 0.26,
    metalness: 0.85,
  });
  const interiorBackMat = new THREE.MeshStandardMaterial({
    color: '#2A1242',
    emissive: '#4E2478',
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });
  materials.push(cabinetMat, doorMat, goldTrimMat, interiorBackMat);

  const width = 2.6;
  const height = 3.55;
  const depth = 1.1;

  // Back wall, side walls, floor & top shelf forming hollow cabinet interior
  const backGeo = new THREE.BoxGeometry(width, height, 0.12);
  const sideGeo = new THREE.BoxGeometry(0.16, height, depth);
  const shelfGeo = new THREE.BoxGeometry(width, 0.16, depth);
  const plinthGeo = new THREE.BoxGeometry(width + 0.26, 0.28, depth + 0.22);
  const corniceGeo = new THREE.BoxGeometry(width + 0.36, 0.24, depth + 0.26);
  const archGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.24, 24, 1, false, 0, Math.PI);
  geometries.push(backGeo, sideGeo, shelfGeo, plinthGeo, corniceGeo, archGeo);

  const backMesh = new THREE.Mesh(backGeo, interiorBackMat);
  backMesh.position.set(0, 0.65, -depth * 0.5);

  const leftSide = new THREE.Mesh(sideGeo, cabinetMat);
  leftSide.position.set(-width * 0.5 + 0.08, 0.65, 0);

  const rightSide = new THREE.Mesh(sideGeo, cabinetMat);
  rightSide.position.set(width * 0.5 - 0.08, 0.65, 0);

  const floorSlab = new THREE.Mesh(shelfGeo, cabinetMat);
  floorSlab.position.set(0, 0.65 - height * 0.5 + 0.08, 0);

  const topSlab = new THREE.Mesh(shelfGeo, cabinetMat);
  topSlab.position.set(0, 0.65 + height * 0.5 - 0.08, 0);

  const plinth = new THREE.Mesh(plinthGeo, cabinetMat);
  plinth.position.set(0, 0.65 - height * 0.5 - 0.14, 0.04);

  const cornice = new THREE.Mesh(corniceGeo, cabinetMat);
  cornice.position.set(0, 0.65 + height * 0.5 + 0.12, 0.06);

  // Decorative arched crown pediment with champagne-gold rim accent
  const archCrown = new THREE.Mesh(archGeo, cabinetMat);
  archCrown.rotation.z = Math.PI / 2;
  archCrown.rotation.y = Math.PI / 2;
  archCrown.scale.set(1, 0.45, 1);
  archCrown.position.set(0, 0.65 + height * 0.5 + 0.22, 0.08);

  const goldArchTrimGeo = new THREE.TorusGeometry(1.16, 0.026, 8, 28, Math.PI);
  geometries.push(goldArchTrimGeo);
  const goldArchTrim = new THREE.Mesh(goldArchTrimGeo, goldTrimMat);
  goldArchTrim.scale.set(1, 0.45, 1);
  goldArchTrim.position.set(0, 0.65 + height * 0.5 + 0.22, 0.22);

  // Interior keepsake wooden shelves (warm memory alcoves)
  const innerShelfGeo = new THREE.BoxGeometry(width - 0.34, 0.055, depth - 0.24);
  geometries.push(innerShelfGeo);
  const lowerInnerShelf = new THREE.Mesh(innerShelfGeo, cabinetMat);
  lowerInnerShelf.position.set(0, -0.35, -0.06);

  root.add(
    backMesh,
    leftSide,
    rightSide,
    floorSlab,
    topSlab,
    plinth,
    cornice,
    archCrown,
    goldArchTrim,
    lowerInnerShelf,
  );

  // Warm luminous interior glow shader plane + point light
  const glowGeo = new THREE.PlaneGeometry(width - 0.36, height - 0.32);
  geometries.push(glowGeo);
  const interiorGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uGlow: { value: 0.2 },
      uReducedMotion: { value: 0 },
      uWarmCore: { value: new THREE.Color('#FFF2E6') },
      uVioletEdge: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
    },
    vertexShader: INTERIOR_GLOW_VERTEX_SHADER,
    fragmentShader: INTERIOR_GLOW_FRAGMENT_SHADER,
  });
  materials.push(interiorGlowMat);

  const glowPlane = new THREE.Mesh(glowGeo, interiorGlowMat);
  glowPlane.position.set(0, 0.65, -depth * 0.5 + 0.09);
  root.add(glowPlane);

  const interiorLight = new THREE.PointLight('#FFE8D6', 0.4, 9, 1.6);
  interiorLight.position.set(0, 0.78, 0.05);
  root.add(interiorLight);

  // Hinged Double Doors with molded gold trim frames & antique ring handles
  const doorWidth = (width - 0.34) * 0.5;
  const doorHeight = height - 0.32;
  const doorGeo = new THREE.BoxGeometry(doorWidth, doorHeight, 0.08);
  const trimVertGeo = new THREE.BoxGeometry(0.032, doorHeight - 0.38, 0.03);
  const trimHorizGeo = new THREE.BoxGeometry(doorWidth - 0.32, 0.032, 0.03);
  const handleGeo = new THREE.TorusGeometry(0.075, 0.016, 10, 20);
  const knobGeo = new THREE.SphereGeometry(0.032, 10, 10);
  geometries.push(doorGeo, trimVertGeo, trimHorizGeo, handleGeo, knobGeo);

  const buildDoorLeaf = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    const hingeX = side * (width * 0.5 - 0.16);
    pivot.position.set(hingeX, 0.65, depth * 0.5 - 0.04);

    const leafOffsetX = -side * (doorWidth * 0.5);
    const doorMesh = new THREE.Mesh(doorGeo, doorMat);
    doorMesh.position.set(leafOffsetX, 0, 0);
    pivot.add(doorMesh);

    // Molded champagne-gold rectangular panel inset on front of each door
    const frameW = doorWidth - 0.32;
    const frameH = doorHeight - 0.38;
    const leftBar = new THREE.Mesh(trimVertGeo, goldTrimMat);
    leftBar.position.set(leafOffsetX - frameW * 0.5, 0, 0.045);
    const rightBar = new THREE.Mesh(trimVertGeo, goldTrimMat);
    rightBar.position.set(leafOffsetX + frameW * 0.5, 0, 0.045);
    const topBar = new THREE.Mesh(trimHorizGeo, goldTrimMat);
    topBar.position.set(leafOffsetX, frameH * 0.5, 0.045);
    const botBar = new THREE.Mesh(trimHorizGeo, goldTrimMat);
    botBar.position.set(leafOffsetX, -frameH * 0.5, 0.045);

    // Sculpted gold ring pull near the center meeting edge
    const handleX = leafOffsetX - side * (doorWidth * 0.5 - 0.16);
    const knob = new THREE.Mesh(knobGeo, goldTrimMat);
    knob.position.set(handleX, -0.02, 0.065);
    const ring = new THREE.Mesh(handleGeo, goldTrimMat);
    ring.position.set(handleX, -0.1, 0.078);

    pivot.add(leftBar, rightBar, topBar, botBar, knob, ring);
    return pivot;
  };

  const leftDoorPivot = buildDoorLeaf(-1);
  const rightDoorPivot = buildDoorLeaf(1);
  root.add(leftDoorPivot, rightDoorPivot);

  return {
    root,
    leftDoorPivot,
    rightDoorPivot,
    interiorGlowMat,
    interiorLight,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}

interface ClosetChoreoState {
  doorOpen: number;
  interiorGlow: number;
  keepsakeOpacity: number;
  keepsakeFloatForward: number;
  camPosZ: number;
  camPosY: number;
  butterflyVis: number;
}

interface DustRig {
  resources: AtmosphericDustFieldResources;
  points: THREE.Points;
}

function createKeepsakeCtrl(): PortraitPlaneControlState {
  return {
    posX: 0,
    posY: 0.7,
    posZ: -0.2,
    rotX: 0,
    rotY: 0,
    scale: 1,
    opacity: 0,
    reveal: 1,
    edgeDissolve: 0,
    fluidWave: 0,
    sheen: -0.6,
    rimGlow: 1.15,
  };
}

function updateClosetRigFrame(
  rig: ClosetRigHandles,
  dust: DustRig | null,
  state: ClosetChoreoState,
  elapsed: number,
  pixelRatio: number,
  exitFade: number,
  drag: number,
  reducedMotion: boolean,
): void {
  const maxSwing = 1.82; // Graceful wide-open double armoire swing
  rig.leftDoorPivot.rotation.y = -state.doorOpen * maxSwing;
  rig.rightDoorPivot.rotation.y = state.doorOpen * maxSwing;

  rig.interiorGlowMat.uniforms.uTime.value = elapsed;
  rig.interiorGlowMat.uniforms.uGlow.value = state.interiorGlow * exitFade;
  rig.interiorGlowMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
  rig.interiorLight.intensity = (0.35 + state.interiorGlow * 3.1) * exitFade;

  if (dust) {
    dust.resources.material.uniforms.uTime.value = elapsed;
    dust.resources.material.uniforms.uPixelRatio.value = pixelRatio;
    dust.resources.material.uniforms.uOpacity.value =
      (0.28 + state.interiorGlow * 0.42) * exitFade;
    dust.resources.material.uniforms.uDrag.value = drag;
    dust.points.visible = exitFade > 0.01;
  }
}

/**
 * Scene 10 (Architecture Update) — The Memory Closet (Phase 06).
 *
 * The camera glides intimately toward an elegant arched purple closet. Its double
 * doors gently open to reveal a warm pearlescent interior filled not with clothes,
 * but with cherished glowing portrait keepsakes and floating violet memory sparks.
 * After lingering so the visitor can appreciate the keepsakes, the doors slowly
 * close before the final Memory Closet message unfolds.
 */
export function ClosetScene(props: SceneComponentProps) {
  const { qualityProfile, reducedMotion, dragProgress, transitionProgress } = props;
  const { gl } = useThree();
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const compact = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const closetHostRef = useRef<THREE.Group>(null);
  const closetRigRef = useRef<ClosetRigHandles | null>(null);
  const dustHostRef = useRef<THREE.Group>(null);
  const dustRigRef = useRef<DustRig | null>(null);
  const butterflyVisRef = useRef(reducedMotion ? 0.88 : 0);
  const elapsedRef = useRef(0);

  const k1CtrlRef = useRef<PortraitPlaneControlState>(createKeepsakeCtrl());
  const k2CtrlRef = useRef<PortraitPlaneControlState>(createKeepsakeCtrl());
  const k3CtrlRef = useRef<PortraitPlaneControlState>(createKeepsakeCtrl());

  const choreoRef = useRef<ClosetChoreoState>({
    doorOpen: reducedMotion ? 0.85 : 0,
    interiorGlow: reducedMotion ? 0.85 : 0.14,
    keepsakeOpacity: reducedMotion ? 1 : 0,
    keepsakeFloatForward: reducedMotion ? 0.45 : 0,
    camPosZ: reducedMotion ? 0.2 : 1.95,
    camPosY: reducedMotion ? 0.12 : 0.24,
    butterflyVis: reducedMotion ? 0.88 : 0,
  });

  // Strict Mode–safe 3D purple closet & floating interior memory sparks
  useEffect(() => {
    const host = closetHostRef.current;
    if (!host) return;

    const rig = buildLuxuryPurpleCloset();
    rig.root.scale.setScalar(compact ? 0.8 : 0.96);
    rig.root.position.set(0, compact ? 0.25 : 0.08, -0.5);
    host.add(rig.root);
    closetRigRef.current = rig;

    return () => {
      host.remove(rig.root);
      rig.dispose();
      closetRigRef.current = null;
    };
  }, [compact]);

  useEffect(() => {
    const host = dustHostRef.current;
    if (!host) return;

    const requestedCount = qualityProfile === 'HIGH' ? 320 : qualityProfile === 'BALANCED' ? 210 : 120;
    const resources = createAtmosphericDustField({
      mode: 'clock-drift',
      requestedCount,
      profile: qualityProfile,
      reducedMotion,
      primaryColorHex: COLOR_PALETTE.lavenderMist,
      secondaryColorHex: COLOR_PALETTE.softViolet,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(resources.geometry, resources.material);
    points.position.set(0, 0.8, 0.2);
    host.add(points);
    dustRigRef.current = { resources, points };

    return () => {
      host.remove(points);
      disposeAtmosphericDustField(resources);
      dustRigRef.current = null;
    };
  }, [qualityProfile, reducedMotion]);

  // GSAP Memory Closet sequence: approach -> open doors -> savor keepsakes -> softly close doors
  useEffect(() => {
    const state = choreoRef.current;

    if (reducedMotion) {
      state.doorOpen = 0.85;
      state.interiorGlow = 0.85;
      state.keepsakeOpacity = 1;
      state.keepsakeFloatForward = 0.45;
      state.camPosZ = 0.25;
      state.camPosY = 0.12;
      state.butterflyVis = 0.88;
      butterflyVisRef.current = 0.88;
      resetSceneCameraOffset();
      return () => {
        resetSceneCameraOffset();
      };
    }

    state.doorOpen = 0;
    state.interiorGlow = 0.12;
    state.keepsakeOpacity = 0;
    state.keepsakeFloatForward = 0;
    state.camPosZ = 1.95;
    state.camPosY = 0.24;
    state.butterflyVis = 0;
    butterflyVisRef.current = 0;

    const tl = createManagedTimeline({
      id: CLOSET_TIMELINE_ID,
      sceneId: 'closet',
    });

    // 1. Intimate camera approach toward the arched purple closet (0.0s -> 1.85s)
    tl.to(
      state,
      {
        camPosZ: compact ? 0.45 : -0.15,
        camPosY: 0.12,
        butterflyVis: 0.88,
        duration: 1.95,
        ease: 'power2.out',
      },
      0,
    )
      // 2. Doors gently swing open -> warm pearlescent interior light emerges (1.8s -> 3.6s)
      .call(() => audioEngine.playSfx('closet-door-open'), undefined, 1.82)
      .to(
        state,
        {
          doorOpen: 1,
          interiorGlow: 0.92,
          duration: 1.85,
          ease: 'power2.inOut',
        },
        1.8,
      )
      // 3. Cherished portrait keepsakes float forward inside the luminous closet (2.5s -> 4.2s)
      .to(
        state,
        {
          keepsakeOpacity: 1,
          keepsakeFloatForward: 1,
          duration: 1.55,
          ease: 'power2.out',
        },
        2.5,
      )
      // 4. Hold openly for appreciation (4.05s -> 7.25s), then gently tuck keepsakes back & close doors
      .to(
        state,
        {
          keepsakeFloatForward: 0.1,
          keepsakeOpacity: 0,
          duration: 1.1,
          ease: 'power2.in',
        },
        7.15,
      )
      .call(() => audioEngine.playSfx('closet-door-close'), undefined, 7.5)
      .to(
        state,
        {
          doorOpen: 0,
          interiorGlow: 0.22,
          camPosZ: compact ? 1.15 : 0.65,
          camPosY: 0.28,
          duration: 1.75,
          ease: 'power2.inOut',
        },
        7.45,
      );

    return () => {
      killTimeline(CLOSET_TIMELINE_ID);
      resetSceneCameraOffset();
    };
  }, [reducedMotion, compact]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    const state = choreoRef.current;
    butterflyVisRef.current = state.butterflyVis;

    const exitFade = 1 - THREE.MathUtils.smoothstep(transitionProgress, 0.1, 0.72);
    if (closetRigRef.current) {
      updateClosetRigFrame(
        closetRigRef.current,
        dustRigRef.current,
        state,
        t,
        Math.min(gl.getPixelRatio(), 2),
        exitFade,
        dragProgress,
        reducedMotion,
      );
    }

    // Position the three cherished portrait keepsakes delicately inside the open closet arch
    const scaleFactor = compact ? 0.8 : 0.96;
    const baseY = compact ? 0.92 : 0.82;
    const fwdZ = -0.35 + state.keepsakeFloatForward * 0.65;
    const vis = state.keepsakeOpacity * exitFade;

    const k1 = k1CtrlRef.current;
    k1.posX = -0.62 * scaleFactor;
    k1.posY = baseY - 0.14 + (reducedMotion ? 0 : Math.sin(t * 1.3) * 0.035);
    k1.posZ = fwdZ - 0.08;
    k1.rotY = 0.14;
    k1.opacity = vis;
    k1.sheen = ((t * 0.35) % 2.4) - 0.6;

    const k2 = k2CtrlRef.current;
    k2.posX = 0;
    k2.posY = baseY + 0.36 + (reducedMotion ? 0 : Math.sin(t * 1.3 + 1.8) * 0.04);
    k2.posZ = fwdZ + 0.08;
    k2.rotY = 0;
    k2.scale = 1.08;
    k2.opacity = vis;
    k2.sheen = (((t + 0.8) * 0.35) % 2.4) - 0.6;

    const k3 = k3CtrlRef.current;
    k3.posX = 0.62 * scaleFactor;
    k3.posY = baseY - 0.14 + (reducedMotion ? 0 : Math.sin(t * 1.3 + 3.6) * 0.035);
    k3.posZ = fwdZ - 0.08;
    k3.rotY = -0.14;
    k3.opacity = vis;
    k3.sheen = (((t + 1.6) * 0.35) % 2.4) - 0.6;

    const swayX = reducedMotion ? 0 : Math.sin(t * 0.28) * 0.12 - dragProgress * 0.45;
    setSceneCameraOffset(
      swayX,
      state.camPosY,
      state.camPosZ - transitionProgress * 1.4,
      -dragProgress * 0.18,
      0.32,
      -0.45,
      -transitionProgress * 1.6,
    );
  });

  const keepsakeWidth = compact ? 0.54 : 0.68;

  return (
    <SceneAtmosphereRig {...props}>
      {/* Intimate warm-violet studio lighting framing the carved purple armoire */}
      <pointLight
        position={[0, 3.6, 3.2]}
        intensity={1.75}
        distance={16}
        decay={1.7}
        color="#FFF0FA"
      />
      <pointLight
        position={[-2.6, 1.4, 2.2]}
        intensity={1.15}
        distance={14}
        decay={1.8}
        color={COLOR_PALETTE.softViolet}
      />
      <pointLight
        position={[2.6, 1.4, 2.2]}
        intensity={1.15}
        distance={14}
        decay={1.8}
        color={COLOR_PALETTE.lavenderMist}
      />

      {/* Sculpted Luxury Purple Closet with Hinged Doors */}
      <group ref={closetHostRef} name="closet-cabinet-host" />

      {/* Cherished keepsake portraits glowing inside the open closet */}
      <OrganicPortraitPlane
        assetId="image-giftie-01"
        baseWidth={keepsakeWidth}
        controlRef={k1CtrlRef}
        reducedMotion={reducedMotion}
        seed={6.1}
      />
      <OrganicPortraitPlane
        assetId="image-giftie-02"
        baseWidth={keepsakeWidth * 1.08}
        controlRef={k2CtrlRef}
        reducedMotion={reducedMotion}
        seed={7.3}
      />
      <OrganicPortraitPlane
        assetId="image-giftie-03"
        baseWidth={keepsakeWidth}
        controlRef={k3CtrlRef}
        reducedMotion={reducedMotion}
        seed={8.5}
      />

      {/* Floating violet-pearl memory sparks */}
      <group ref={dustHostRef} name="closet-memory-dust" />

      {/* Subtle continuity purple butterfly above the crown arch */}
      <PurpleButterflyMotif
        anchor={compact ? [0.85, 2.3, 0.2] : [1.45, 2.45, 0.15]}
        scale={compact ? 0.3 : 0.36}
        visibilityRef={butterflyVisRef}
        dragProgress={dragProgress}
        transitionProgress={transitionProgress}
        reducedMotion={reducedMotion}
        phaseOffset={2.8}
      />
    </SceneAtmosphereRig>
  );
}

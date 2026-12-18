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
import { dampValue } from '@/src/animation/physics';
import { createManagedTimeline, killTimeline } from '@/src/animation/timelines';
import { COLOR_PALETTE } from '@/src/config/experience';
import { SceneAtmosphereRig } from '@/src/scenes/SceneAtmosphereRig';
import {
  AntiqueClockModel,
  type AntiqueClockControlState,
} from '@/src/scenes/shared/AntiqueClockModel';
import type { SceneComponentProps } from '@/src/types/scene';

const CLOUD_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  uniform float uReducedMotion;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;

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

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float radialMask = smoothstep(1.05, 0.18, length(centered));

    float t = uTime * mix(0.24, 0.03, uReducedMotion);
    vec2 q = vUv * 2.6 + vec2(t + uSeed, -t * 0.45 + uSeed * 0.7);
    float n = fbm(q);
    float wispy = smoothstep(0.32, 0.82, n) * radialMask;

    vec3 color = mix(uColorA, uColorB, clamp(n * 1.15, 0.0, 1.0));
    float alpha = wispy * uOpacity;
    if (alpha < 0.006) discard;

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.65));
  }
`;

const GOD_RAYS_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const GOD_RAYS_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uReducedMotion;
  uniform vec3 uRayColor;

  varying vec2 vUv;

  void main() {
    // Diagonal volumetric shafts descending from upper-left across the purple dust cloud
    float t = uTime * mix(0.38, 0.05, uReducedMotion);
    float diag = vUv.x * 1.15 - vUv.y * 0.55;
    float rays =
      pow(max(0.0, sin(diag * 11.0 + t)), 4.0) * 0.55 +
      pow(max(0.0, sin(diag * 19.0 - t * 0.7 + 1.4)), 5.0) * 0.45;

    float verticalFade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
    float sideFade = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);

    float alpha = rays * verticalFade * sideFade * uIntensity * 0.36;
    if (alpha < 0.005) discard;

    gl_FragColor = vec4(uRayColor, alpha);
  }
`;

const TRAIL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TRAIL_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;

  void main() {
    float head = fract(vUv.x - uTime * 0.65);
    float streak = smoothstep(0.0, 0.25, head) * smoothstep(1.0, 0.35, head);
    float edgeFade = sin(vUv.y * 3.14159265);
    vec3 color = mix(uColorA, uColorB, streak);
    float alpha = (0.18 + streak * 0.82) * edgeFade * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

interface PurpleDustAnimState {
  dustSpeed: number;
  dustSwirl: number;
  foregroundCloudOpacity: number;
  backdropCloudOpacity: number;
  rayIntensity: number;
  trailOpacity: number;
  camOffsetX: number;
  camOffsetY: number;
  camOffsetZ: number;
  orbitWeight: number;
}

/**
 * Scenes 06–07 — Through the Purple Dust & The Clock's Second Journey (Phase 03).
 *
 * Beat A (Scene 06): Tracking shot alongside the advancing antique clock as it
 * pierces a dense volumetric purple dust cloud with diagonal light rays and
 * foreground dust briefly obscuring and parting behind it.
 *
 * Beat B (Scene 07): The clock begins rotating, its hands spin rapidly, a
 * glowing purple energy trail orbits its path, the camera circles smoothly
 * around it, and on swipe-left it advances toward the camera and dissolves into
 * a rushing curtain of purple particles ready for Scene 08 (Forest).
 */
export function PurpleDustScene(props: SceneComponentProps) {
  const { dragProgress, transitionProgress, reducedMotion, qualityProfile } = props;
  const viewportWidth = useThree((state) => state.size.width);
  const viewportHeight = useThree((state) => state.size.height);
  const isPortrait = viewportWidth / Math.max(viewportHeight, 1) < 0.85;

  const stageHostRef = useRef<THREE.Group>(null);
  const dustRef = useRef<AtmosphericDustFieldResources | null>(null);
  const bgCloudMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const fgCloudMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const rayMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const trailMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const trailGroupRef = useRef<THREE.Group | null>(null);
  const elapsedRef = useRef(0);
  const dampedDragRef = useRef(0);

  const restY = isPortrait ? 0.36 : 0.24;

  const clockCtrlRef = useRef<AntiqueClockControlState>({
    x: 0,
    y: restY,
    z: reducedMotion ? 0 : -2.2,
    rotX: 0.05,
    rotY: reducedMotion ? 0.14 : -0.4,
    rotZ: 0,
    scale: 1,
    opacity: 1,
    emissiveGlow: 0.18,
    tickActive: true,
    spinMultiplier: 1,
  });

  const animRef = useRef<PurpleDustAnimState>({
    dustSpeed: reducedMotion ? 0.25 : 2.3,
    dustSwirl: reducedMotion ? 0.05 : 0.2,
    foregroundCloudOpacity: reducedMotion ? 0.22 : 0.35,
    backdropCloudOpacity: 0.52,
    rayIntensity: reducedMotion ? 0.45 : 0.25,
    trailOpacity: reducedMotion ? 0.25 : 0,
    camOffsetX: reducedMotion ? 0 : 1.55,
    camOffsetY: reducedMotion ? 0 : 0.22,
    camOffsetZ: reducedMotion ? 0 : 0.9,
    orbitWeight: 0,
  });

  // Strict Mode–safe construction/disposal of dust tunnel, volumetric clouds, god rays & energy trail.
  useEffect(() => {
    const host = stageHostRef.current;
    if (!host) return;

    const dust = createAtmosphericDustField({
      mode: 'purple-dust-tunnel',
      requestedCount: 2200,
      profile: qualityProfile,
      reducedMotion,
      primaryColorHex: COLOR_PALETTE.softViolet,
      secondaryColorHex: COLOR_PALETTE.lavenderMist,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(dust.geometry, dust.material);
    points.name = 'purple-dust-tunnel';
    points.frustumCulled = false;

    // Volumetric purple dust cloud curtains (background & foreground passing veil)
    const cloudGeo = new THREE.PlaneGeometry(13.5, 9.2);
    const bgCloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.52 },
        uSeed: { value: 1.7 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uColorA: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
        uColorB: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      },
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
    });
    const bgCloudMesh = new THREE.Mesh(cloudGeo, bgCloudMat);
    bgCloudMesh.position.set(0, 0.2, -2.5);

    const fgCloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: reducedMotion ? 0.2 : 0.35 },
        uSeed: { value: 6.4 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uColorA: { value: new THREE.Color(COLOR_PALETTE.deepPurple) },
        uColorB: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
      },
      vertexShader: CLOUD_VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT_SHADER,
    });
    const fgCloudMesh = new THREE.Mesh(cloudGeo, fgCloudMat);
    fgCloudMesh.position.set(0, 0.15, 2.35);
    fgCloudMesh.renderOrder = 6;

    // Volumetric diagonal god-ray shafts inside the cloud
    const rayGeo = new THREE.PlaneGeometry(12.5, 8.6);
    const rayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: reducedMotion ? 0.45 : 0.25 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uRayColor: { value: new THREE.Color(COLOR_PALETTE.lavenderMist) },
      },
      vertexShader: GOD_RAYS_VERTEX_SHADER,
      fragmentShader: GOD_RAYS_FRAGMENT_SHADER,
    });
    const rayMesh = new THREE.Mesh(rayGeo, rayMat);
    rayMesh.position.set(0, 0.45, -1.1);

    // Scene 07 glowing spiral purple energy trail orbiting the clock
    const trailPts1: THREE.Vector3[] = [];
    const trailPts2: THREE.Vector3[] = [];
    const segs = 72;
    for (let i = 0; i <= segs; i += 1) {
      const t = (i / segs) * Math.PI * 2;
      const r1 = 1.68 + Math.sin(t * 2) * 0.14;
      trailPts1.push(new THREE.Vector3(Math.cos(t) * r1, Math.sin(t) * r1 * 0.72, Math.sin(t * 2) * 0.45));
      const r2 = 2.02 + Math.cos(t * 2) * 0.16;
      trailPts2.push(
        new THREE.Vector3(
          Math.cos(t + Math.PI) * r2,
          Math.sin(t + Math.PI) * r2 * 0.65,
          Math.cos(t * 2) * 0.55,
        ),
      );
    }
    const curve1 = new THREE.CatmullRomCurve3(trailPts1, true);
    const curve2 = new THREE.CatmullRomCurve3(trailPts2, true);
    const trailGeo1 = new THREE.TubeGeometry(curve1, 84, 0.028, 8, true);
    const trailGeo2 = new THREE.TubeGeometry(curve2, 84, 0.02, 8, true);

    const trailMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: reducedMotion ? 0.25 : 0 },
        uColorA: { value: new THREE.Color(COLOR_PALETTE.royalPurple) },
        uColorB: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
      },
      vertexShader: TRAIL_VERTEX_SHADER,
      fragmentShader: TRAIL_FRAGMENT_SHADER,
    });

    const trailGroup = new THREE.Group();
    trailGroup.name = 'clock-energy-trail';
    trailGroup.position.set(0, restY, 0);
    const trailMesh1 = new THREE.Mesh(trailGeo1, trailMat);
    const trailMesh2 = new THREE.Mesh(trailGeo2, trailMat);
    trailMesh2.rotation.x = 0.55;
    trailMesh2.rotation.y = 0.45;
    trailGroup.add(trailMesh1, trailMesh2);

    host.add(bgCloudMesh, rayMesh, trailGroup, points, fgCloudMesh);
    dustRef.current = dust;
    bgCloudMatRef.current = bgCloudMat;
    fgCloudMatRef.current = fgCloudMat;
    rayMatRef.current = rayMat;
    trailMatRef.current = trailMat;
    trailGroupRef.current = trailGroup;

    return () => {
      host.remove(bgCloudMesh, rayMesh, trailGroup, points, fgCloudMesh);
      disposeAtmosphericDustField(dust);
      cloudGeo.dispose();
      bgCloudMat.dispose();
      fgCloudMat.dispose();
      rayGeo.dispose();
      rayMat.dispose();
      trailGeo1.dispose();
      trailGeo2.dispose();
      trailMat.dispose();
      dustRef.current = null;
      bgCloudMatRef.current = null;
      fgCloudMatRef.current = null;
      rayMatRef.current = null;
      trailMatRef.current = null;
      trailGroupRef.current = null;
    };
  }, [qualityProfile, reducedMotion, restY]);

  // GSAP two-beat Act II journey: Scene 06 (Through the Purple Dust) -> Scene 07 (Second Journey).
  useEffect(() => {
    const ctrl = clockCtrlRef.current;
    const anim = animRef.current;

    if (reducedMotion) {
      ctrl.x = 0;
      ctrl.y = restY;
      ctrl.z = 0;
      ctrl.rotX = 0.04;
      ctrl.rotY = 0.14;
      ctrl.rotZ = 0;
      ctrl.scale = 1;
      ctrl.opacity = 1;
      ctrl.emissiveGlow = 0.35;
      ctrl.tickActive = true;
      ctrl.spinMultiplier = 1.2;

      anim.dustSpeed = 0.25;
      anim.dustSwirl = 0.05;
      anim.foregroundCloudOpacity = 0.16;
      anim.backdropCloudOpacity = 0.48;
      anim.rayIntensity = 0.55;
      anim.trailOpacity = 0.32;
      anim.camOffsetX = 0;
      anim.camOffsetY = 0;
      anim.camOffsetZ = 0;
      anim.orbitWeight = 0;
      resetSceneCameraOffset();
      return;
    }

    ctrl.x = -0.55;
    ctrl.y = restY - 0.12;
    ctrl.z = -2.35;
    ctrl.rotX = 0.08;
    ctrl.rotY = -0.38;
    ctrl.rotZ = -0.04;
    ctrl.scale = 0.95;
    ctrl.opacity = 1;
    ctrl.emissiveGlow = 0.18;
    ctrl.tickActive = true;
    ctrl.spinMultiplier = 1;

    anim.dustSpeed = 2.6;
    anim.dustSwirl = 0.22;
    anim.foregroundCloudOpacity = 0.32;
    anim.backdropCloudOpacity = 0.56;
    anim.rayIntensity = 0.22;
    anim.trailOpacity = 0;
    anim.camOffsetX = 1.55;
    anim.camOffsetY = 0.22;
    anim.camOffsetZ = 0.85;
    anim.orbitWeight = 0;

    const tl = createManagedTimeline({
      id: 'clock:purple-dust-journey',
      sceneId: 'purple-dust',
    });

    // Beat A (Scene 06): Tracking shot advancing into & emerging from the purple dust cloud
    tl.to(
      ctrl,
      {
        x: 0,
        y: restY,
        z: 0.15,
        rotX: 0.04,
        rotY: 0.12,
        rotZ: 0,
        scale: 1,
        emissiveGlow: 0.42,
        duration: 4.1,
        ease: 'power2.inOut',
      },
      0,
    )
      .to(
        anim,
        {
          camOffsetX: -0.35,
          camOffsetY: 0.08,
          camOffsetZ: -0.35,
          duration: 4.1,
          ease: 'power2.inOut',
        },
        0,
      )
      // Foreground dust veil thickens mid-cloud (~1.6s) then disperses behind the clock
      .to(
        anim,
        {
          foregroundCloudOpacity: 0.72,
          rayIntensity: 0.95,
          dustSpeed: 3.6,
          duration: 1.7,
          ease: 'power2.inOut',
        },
        0.2,
      )
      .to(
        anim,
        {
          foregroundCloudOpacity: 0.14,
          backdropCloudOpacity: 0.36,
          rayIntensity: 0.55,
          dustSpeed: 1.9,
          duration: 2.2,
          ease: 'power2.out',
        },
        2.1,
      )
      // Beat B (Scene 07): Clock rotates, hands spin rapidly, energy trail blooms, camera orbits
      .to(
        ctrl,
        {
          spinMultiplier: 42,
          emissiveGlow: 0.88,
          duration: 2.4,
          ease: 'power2.inOut',
        },
        4.5,
      )
      .to(
        anim,
        {
          trailOpacity: 0.9,
          dustSwirl: 1.15,
          orbitWeight: 1,
          camOffsetX: 0,
          camOffsetY: 0.12,
          camOffsetZ: -0.55,
          duration: 2.6,
          ease: 'power2.inOut',
        },
        4.5,
      );

    return () => {
      killTimeline('clock:purple-dust-journey');
      resetSceneCameraOffset();
    };
  }, [reducedMotion, restY]);

  useFrame((_, delta) => {
    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;

    dampedDragRef.current = dampValue(
      dampedDragRef.current,
      reducedMotion ? 0 : dragProgress,
      reducedMotion ? 14 : 7,
      dt,
    );

    // Scene 07 -> Scene 08 exit: clock moves toward camera and dissolves into particles
    const dissolve =
      transitionProgress > 0
        ? THREE.MathUtils.smoothstep(Math.min(transitionProgress / 0.48, 1), 0, 1)
        : 0;

    const anim = animRef.current;
    const ctrl = clockCtrlRef.current;
    const t = elapsedRef.current;

    // Scene 07 smooth clock rotation & controlled camera orbit
    if (!reducedMotion && anim.orbitWeight > 0.01) {
      ctrl.rotY += dt * 0.65 * anim.orbitWeight;
      ctrl.rotX = 0.04 + Math.sin(t * 0.7) * 0.08 * anim.orbitWeight;
    }

    const orbitAngle = t * 0.36;
    const orbitX = Math.sin(orbitAngle) * 1.45 * anim.orbitWeight;
    const orbitZ = (Math.cos(orbitAngle) - 1) * 0.85 * anim.orbitWeight;

    // Advance clock gently toward camera during Scene 07 dissolve exit
    const baseZ = ctrl.z;
    if (dissolve > 0.001) {
      ctrl.z = dampValue(baseZ, 2.25 * dissolve, 6, dt);
      ctrl.opacity = 1 - dissolve;
      ctrl.scale = 1 + dissolve * 0.18;
    } else {
      ctrl.opacity = 1;
    }

    setSceneCameraOffset(
      anim.camOffsetX + orbitX,
      anim.camOffsetY + Math.sin(t * 0.5) * 0.06,
      anim.camOffsetZ + orbitZ - dissolve * 1.35,
      0,
      restY * 0.45,
      0,
      dissolve * 5,
    );

    const dust = dustRef.current;
    if (dust) {
      const { uniforms } = dust.material;
      uniforms.uTime.value = t;
      uniforms.uSpeed.value = anim.dustSpeed + dissolve * 3.8;
      uniforms.uSwirl.value = anim.dustSwirl + dissolve * 0.9;
      uniforms.uDissolve.value = dissolve;
      uniforms.uDrag.value = dampedDragRef.current;
      uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
      uniforms.uOpacity.value = 0.82 + dissolve * 0.16;
    }

    if (bgCloudMatRef.current) {
      bgCloudMatRef.current.uniforms.uTime.value = t;
      bgCloudMatRef.current.uniforms.uOpacity.value = anim.backdropCloudOpacity * (1 - dissolve * 0.55);
    }
    if (fgCloudMatRef.current) {
      fgCloudMatRef.current.uniforms.uTime.value = t;
      fgCloudMatRef.current.uniforms.uOpacity.value =
        Math.min(0.85, anim.foregroundCloudOpacity + dissolve * 0.45);
    }
    if (rayMatRef.current) {
      rayMatRef.current.uniforms.uTime.value = t;
      rayMatRef.current.uniforms.uIntensity.value = anim.rayIntensity * (1 - dissolve * 0.7);
    }
    if (trailMatRef.current && trailGroupRef.current) {
      trailMatRef.current.uniforms.uTime.value = t;
      trailMatRef.current.uniforms.uOpacity.value = anim.trailOpacity * (1 - dissolve);
      trailGroupRef.current.position.set(ctrl.x, ctrl.y, ctrl.z);
      trailGroupRef.current.rotation.z = t * (reducedMotion ? 0.08 : 0.72);
      trailGroupRef.current.rotation.y = -t * (reducedMotion ? 0.05 : 0.45);
      trailGroupRef.current.scale.setScalar((isPortrait ? 0.72 : 0.96) * (1 + dissolve * 0.35));
    }
  });

  return (
    <SceneAtmosphereRig {...props}>
      {/* Dramatic twilight key + soft violet backlight rim for volumetric separation */}
      <pointLight position={[-3.4, 3.0, 2.8]} intensity={3.2} color="#F7E8FF" distance={16} />
      <pointLight position={[3.2, -1.2, -2.5]} intensity={3.6} color={COLOR_PALETTE.softViolet} distance={15} />
      <pointLight position={[0, 1.5, 4.2]} intensity={1.8} color="#FFEED6" distance={12} />

      <group ref={stageHostRef} name="purple-dust-stage" />
      <AntiqueClockModel
        controlRef={clockCtrlRef}
        reducedMotion={reducedMotion}
        baseScale={isPortrait ? 0.72 : 0.96}
      />
    </SceneAtmosphereRig>
  );
}

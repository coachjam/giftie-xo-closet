'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COLOR_PALETTE } from '@/src/config/experience';
import { experienceController } from '@/src/engine/ExperienceController';

export interface PortraitPlaneControlState {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  scale: number;
  opacity: number;
  /** Organic reveal mask (0 = hidden, 1 = fully materialized). */
  reveal: number;
  /** Edge particle dissolution amount (0 = soft feathered edge, 1 = eroded into violet light). */
  edgeDissolve: number;
  /** Liquid ripple wave intensity (used for lake emergence & upward fluid ascension). */
  fluidWave: number;
  /** Diagonal pearl light-sweep position (-0.6..1.6). */
  sheen: number;
  /** Violet atmospheric rim halo intensity (0..1.5). */
  rimGlow: number;
}

interface OrganicPortraitPlaneProps {
  /** Asset manifest id ('image-giftie-01' | 'image-giftie-02' | 'image-giftie-03'). */
  assetId: 'image-giftie-01' | 'image-giftie-02' | 'image-giftie-03';
  /** Base plane width in world units (height scales to a 3:4 editorial portrait frame). */
  baseWidth?: number;
  /** Mutable control ref driven at 60fps by GSAP timelines with zero React re-renders. */
  controlRef: MutableRefObject<PortraitPlaneControlState>;
  reducedMotion: boolean;
  /** Unique seed so each portrait has distinct organic noise edges. */
  seed?: number;
}

const PORTRAIT_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uFluidWave;
  uniform float uReducedMotion;
  uniform float uSeed;

  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float motion = mix(1.0, 0.1, uReducedMotion);

    // Subtle organic liquid ripple when rising from lake reflection or ascending against gravity
    float wave =
      sin(uv.y * 7.5 - uTime * 2.8 * motion + uSeed * 6.0) * 0.065 +
      cos(uv.x * 5.2 + uTime * 2.1 * motion + uSeed * 4.0) * 0.045;

    pos.z += wave * uFluidWave * motion;
    pos.x += sin(uv.y * 4.5 + uTime * 1.9 * motion + uSeed) * 0.04 * uFluidWave * motion;

    // Gentle living hover breath
    pos.z += sin(uv.x * 2.5 + uTime * 0.9 * motion + uSeed * 3.0) * 0.014 * motion;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PORTRAIT_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasTexture;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uEdgeDissolve;
  uniform float uFluidWave;
  uniform float uSheen;
  uniform float uRimGlow;
  uniform float uReducedMotion;
  uniform float uSeed;
  uniform float uImageAspect;
  uniform float uPlaneAspect;
  uniform vec3 uAuraColor;
  uniform vec3 uPearlColor;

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
    for (int i = 0; i < 3; i++) {
      v += amp * noise(p);
      p = p * 2.04 + vec2(11.3, 7.1);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float motion = mix(1.0, 0.12, uReducedMotion);
    float t = uTime * motion;

    // Preserve natural portrait proportions (object-cover, subtly biased toward upper portrait framing)
    vec2 coverUv = vUv;
    if (uImageAspect > uPlaneAspect) {
      float scaleX = uPlaneAspect / max(uImageAspect, 0.01);
      coverUv.x = (vUv.x - 0.5) * scaleX + 0.5;
    } else {
      float scaleY = uImageAspect / max(uPlaneAspect, 0.01);
      coverUv.y = (vUv.y - 0.54) * scaleY + 0.54;
    }

    // Subtle liquid refraction distortion during lake rise / ascension
    vec2 refractOffset = vec2(
      sin(vUv.y * 10.0 - t * 2.6 + uSeed) * 0.016,
      cos(vUv.x * 8.0 + t * 2.2 + uSeed) * 0.012
    ) * uFluidWave;
    vec2 sampleUv = clamp(coverUv + refractOffset, 0.002, 0.998);

    // Sample portrait (sRGB texture decoded automatically when colorSpace = SRGBColorSpace)
    vec3 imgColor = texture2D(uMap, sampleUv).rgb;
    if (uHasTexture < 0.5) {
      // Graceful violet-pearl fallback shimmer while loading
      float g = smoothstep(0.0, 1.0, vUv.y);
      imgColor = mix(uAuraColor * 0.55, uPearlColor * 0.85, g);
    }

    // Organic feathered cloud-oval silhouette (zero hard rectangular frame edges!)
    vec2 centered = (vUv - 0.5) * 2.0;
    float radial = length(centered * vec2(1.06, 0.96));
    float organicNoise = fbm(vUv * 4.2 + vec2(uSeed * 3.1, t * 0.14));
    float softEdgeDist = radial + (organicNoise - 0.5) * (0.24 + uEdgeDissolve * 0.34);

    // Reveal expands smoothly from center outward; edgeDissolve erodes gently inward
    float revealRadius = mix(0.02, 1.08, smoothstep(0.0, 1.0, uReveal));
    float effectiveRadius = revealRadius - uEdgeDissolve * 0.42;
    float mask = smoothstep(effectiveRadius, effectiveRadius - 0.34, softEdgeDist);

    // Luminous violet-pearl halo rim hugging the organic silhouette
    float rimBand = exp(-pow((softEdgeDist - (effectiveRadius - 0.14)) / 0.13, 2.0))
      * smoothstep(0.05, 0.3, uReveal);

    // Diagonal pearl light sweep across the portrait surface
    float diag = vUv.x * 0.82 + vUv.y * 0.48;
    float sheenBand = exp(-pow((diag - uSheen) / 0.13, 2.0)) * mask * 0.42;

    // Gentle violet sanctuary color harmony (keeps portrait tones natural & radiant)
    vec3 color = imgColor;
    color = mix(color, color * vec3(1.02, 0.98, 1.05), 0.18);
    color += mix(uAuraColor, uPearlColor, 0.45) * rimBand * 0.48 * uRimGlow;
    color += uPearlColor * sheenBand;
    color += uAuraColor * uFluidWave * 0.16;

    float alpha = clamp(mask + rimBand * 0.32 * uRimGlow, 0.0, 1.0) * uOpacity;
    if (alpha < 0.008) discard;

    gl_FragColor = vec4(color, alpha);
  }
`;

interface PortraitRigHandles {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  material: THREE.ShaderMaterial;
  fallbackTexture: THREE.DataTexture;
  loadedTexture: THREE.Texture | null;
}

function applyPortraitRigFrame(
  rig: PortraitRigHandles,
  ctrl: PortraitPlaneControlState,
  elapsed: number,
  reducedMotion: boolean,
): void {
  const { mesh, material } = rig;
  mesh.position.set(ctrl.posX, ctrl.posY, ctrl.posZ);
  mesh.rotation.set(ctrl.rotX, ctrl.rotY, 0);
  mesh.scale.setScalar(Math.max(ctrl.scale, 0.001));
  mesh.visible = ctrl.opacity > 0.008 && ctrl.reveal > 0.008;

  material.uniforms.uTime.value = elapsed;
  material.uniforms.uOpacity.value = ctrl.opacity;
  material.uniforms.uReveal.value = ctrl.reveal;
  material.uniforms.uEdgeDissolve.value = ctrl.edgeDissolve;
  material.uniforms.uFluidWave.value = ctrl.fluidWave;
  material.uniforms.uSheen.value = ctrl.sheen;
  material.uniforms.uRimGlow.value = ctrl.rimGlow;
  material.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;
}

function attachLoadedImageToRig(rig: PortraitRigHandles, img: HTMLImageElement): void {
  if (rig.loadedTexture) {
    rig.loadedTexture.dispose();
  }
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;

  rig.loadedTexture = tex;
  rig.material.uniforms.uMap.value = tex;
  rig.material.uniforms.uHasTexture.value = 1;
  const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.75;
  rig.material.uniforms.uImageAspect.value = aspect;
}

/**
 * Reusable organic light-infused portrait renderer (Master Spec §9.C).
 *
 * Pulls cached portraits from AssetManager without duplicate fetches, preserves
 * natural portrait proportions, and renders frameless feathered violet-aura
 * edges with fluid ripple and pearl sheen shaders.
 */
export function OrganicPortraitPlane({
  assetId,
  baseWidth = 1.72,
  controlRef,
  reducedMotion,
  seed = 1.0,
}: OrganicPortraitPlaneProps) {
  const hostRef = useRef<THREE.Group>(null);
  const rigRef = useRef<PortraitRigHandles | null>(null);
  const elapsedRef = useRef(0);

  const planeAspect = 0.76; // Elegant 3:4 vertical portrait proportion
  const planeHeight = baseWidth / planeAspect;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;

    // Minimal 1x1 neutral lavender placeholder texture before async image resolves
    const placeholderData = new Uint8Array([197, 160, 245, 255]);
    const fallbackTexture = new THREE.DataTexture(placeholderData, 1, 1);
    fallbackTexture.colorSpace = THREE.SRGBColorSpace;
    fallbackTexture.needsUpdate = true;

    const geometry = new THREE.PlaneGeometry(baseWidth, planeHeight, 24, 24);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uMap: { value: fallbackTexture },
        uHasTexture: { value: 0 },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uReveal: { value: 0 },
        uEdgeDissolve: { value: 0 },
        uFluidWave: { value: 0 },
        uSheen: { value: -0.6 },
        uRimGlow: { value: 0.9 },
        uReducedMotion: { value: reducedMotion ? 1 : 0 },
        uSeed: { value: seed },
        uImageAspect: { value: planeAspect },
        uPlaneAspect: { value: planeAspect },
        uAuraColor: { value: new THREE.Color(COLOR_PALETTE.softViolet) },
        uPearlColor: { value: new THREE.Color(COLOR_PALETTE.pearlWhite) },
      },
      vertexShader: PORTRAIT_VERTEX_SHADER,
      fragmentShader: PORTRAIT_FRAGMENT_SHADER,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `organic-portrait-${assetId}`;
    mesh.visible = false;

    const rig: PortraitRigHandles = {
      mesh,
      geometry,
      material,
      fallbackTexture,
      loadedTexture: null,
    };

    host.add(mesh);
    rigRef.current = rig;

    // Bind immediately if AssetManager already cached the portrait during scene preload
    const cached = experienceController.assetManager.getRecord(assetId);
    if (cached?.status === 'LOADED' && cached.data instanceof HTMLImageElement) {
      attachLoadedImageToRig(rig, cached.data);
    } else {
      void experienceController.assetManager.loadAsset(assetId).then((record) => {
        if (cancelled) return;
        if (record.status === 'LOADED' && record.data instanceof HTMLImageElement) {
          attachLoadedImageToRig(rig, record.data);
        }
      });
    }

    return () => {
      cancelled = true;
      host.remove(mesh);
      geometry.dispose();
      material.dispose();
      fallbackTexture.dispose();
      if (rig.loadedTexture) {
        rig.loadedTexture.dispose();
      }
      rigRef.current = null;
    };
  }, [assetId, baseWidth, planeHeight, planeAspect, reducedMotion, seed]);

  useFrame((_, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(Math.max(delta, 0), 0.1);
    elapsedRef.current += dt;
    applyPortraitRigFrame(rig, controlRef.current, elapsedRef.current, reducedMotion);
  });

  return <group ref={hostRef} name={`portrait-host-${assetId}`} />;
}

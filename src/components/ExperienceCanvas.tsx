'use client';

import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { applyDampedCameraPreset } from '@/src/animation/camera';
import { QUALITY_PROFILES } from '@/src/config/experience';
import { getSceneById } from '@/src/config/scenes';
import { SCENE_COMPONENTS } from '@/src/scenes';
import { useExperienceStore } from '@/src/store/useExperienceStore';
import type { QualityProfile } from '@/src/types/experience';
import type { SceneDefinition } from '@/src/types/scene';

// Pre-allocated color instances to avoid per-frame allocations.
const _targetBgColor = new THREE.Color();
const _targetFogColor = new THREE.Color();

interface CanvasErrorBoundaryProps {
  children: ReactNode;
  fallbackBackground: string;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<CanvasErrorBoundaryProps, CanvasErrorBoundaryState> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="h-full w-full transition-colors duration-700"
          style={{ backgroundColor: this.props.fallbackBackground }}
          aria-hidden="true"
        />
      );
    }
    return this.props.children;
  }
}

function attachStudioEnvironment(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
): () => void {
  const pmremGenerator = new THREE.PMREMGenerator(gl);
  const environment = new RoomEnvironment();
  const renderTarget = pmremGenerator.fromScene(environment, 0.04);
  environment.dispose();
  pmremGenerator.dispose();

  scene.environment = renderTarget.texture;

  return () => {
    if (scene.environment === renderTarget.texture) {
      scene.environment = null;
    }
    renderTarget.dispose();
  };
}

function StudioEnvironment({
  onContextLost,
  onContextRestored,
}: {
  onContextLost: () => void;
  onContextRestored: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const getThree = useThree((state) => state.get);

  useEffect(() => {
    const detachEnvironment = attachStudioEnvironment(gl, getThree().scene);

    const canvas = gl.domElement;
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    const handleContextRestored = () => {
      onContextRestored();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
      detachEnvironment();
    };
  }, [gl, getThree, onContextLost, onContextRestored]);

  return null;
}

interface SceneStageProps {
  definition: SceneDefinition;
  dragProgress: number;
  reducedMotion: boolean;
  qualityProfile: QualityProfile;
  onContextLost: () => void;
  onContextRestored: () => void;
}

function SceneStage({
  definition,
  dragProgress,
  reducedMotion,
  qualityProfile,
  onContextLost,
  onContextRestored,
}: SceneStageProps) {
  const bgColorRef = useRef<THREE.Color>(null);
  const fogRef = useRef<THREE.Fog>(null);
  const ActiveSceneComponent = SCENE_COMPONENTS[definition.id];

  useFrame((state, delta) => {
    const safeDelta = Math.min(Math.max(delta, 0), 0.1);
    const colorLerpFactor = reducedMotion ? 1 : 1 - Math.exp(-3.5 * safeDelta);

    if (bgColorRef.current) {
      _targetBgColor.set(definition.atmosphere.backgroundHex);
      bgColorRef.current.lerp(_targetBgColor, colorLerpFactor);
    }

    if (fogRef.current) {
      _targetFogColor.set(definition.atmosphere.fogHex);
      fogRef.current.color.lerp(_targetFogColor, colorLerpFactor);
      fogRef.current.near = THREE.MathUtils.lerp(
        fogRef.current.near,
        definition.atmosphere.fogNear,
        colorLerpFactor,
      );
      fogRef.current.far = THREE.MathUtils.lerp(
        fogRef.current.far,
        definition.atmosphere.fogFar,
        colorLerpFactor,
      );
    }

    if (state.camera instanceof THREE.PerspectiveCamera) {
      applyDampedCameraPreset(
        state.camera,
        definition.camera,
        dragProgress,
        safeDelta,
        reducedMotion,
      );
    }
  });

  return (
    <>
      <color ref={bgColorRef} attach="background" args={[definition.atmosphere.backgroundHex]} />
      <fog
        ref={fogRef}
        attach="fog"
        args={[
          definition.atmosphere.fogHex,
          definition.atmosphere.fogNear,
          definition.atmosphere.fogFar,
        ]}
      />
      <StudioEnvironment
        onContextLost={onContextLost}
        onContextRestored={onContextRestored}
      />
      <ActiveSceneComponent
        definition={definition}
        isActive={true}
        dragProgress={dragProgress}
        reducedMotion={reducedMotion}
        qualityProfile={qualityProfile}
      />
    </>
  );
}

export function ExperienceCanvas() {
  const currentSceneId = useExperienceStore((state) => state.currentSceneId);
  const dragProgress = useExperienceStore((state) => state.dragProgress);
  const performanceProfile = useExperienceStore((state) => state.performanceProfile);
  const deviceCapabilities = useExperienceStore((state) => state.deviceCapabilities);
  const isReducedMotion = useExperienceStore((state) => state.isReducedMotion);
  const isWebGLContextLost = useExperienceStore((state) => state.isWebGLContextLost);
  const setWebGLContextLost = useExperienceStore((state) => state.setWebGLContextLost);

  const activeDefinition = useMemo(() => getSceneById(currentSceneId), [currentSceneId]);
  const qualitySettings = QUALITY_PROFILES[performanceProfile];
  const hasWebGL = deviceCapabilities ? deviceCapabilities.hasWebGL : true;
  const isSoftwareWebGL = deviceCapabilities ? deviceCapabilities.isSoftwareWebGL : false;

  const handleContextLost = useMemo(
    () => () => setWebGLContextLost(true),
    [setWebGLContextLost],
  );
  const handleContextRestored = useMemo(
    () => () => setWebGLContextLost(false),
    [setWebGLContextLost],
  );

  if (!hasWebGL || isWebGLContextLost) {
    return (
      <div
        className="fixed inset-0 z-0 h-dvh w-screen transition-colors duration-700"
        style={{ backgroundColor: activeDefinition.atmosphere.backgroundHex }}
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-0 h-dvh w-screen"
      style={{ backgroundColor: activeDefinition.atmosphere.backgroundHex }}
      aria-hidden="true"
    >
      <CanvasErrorBoundary fallbackBackground={activeDefinition.atmosphere.backgroundHex}>
        <Canvas
          dpr={[1, qualitySettings.maxDpr]}
          shadows={qualitySettings.shadows && !isSoftwareWebGL}
          camera={{
            fov: activeDefinition.camera.fov,
            near: 0.1,
            far: 120,
            position: [
              activeDefinition.camera.position.x,
              activeDefinition.camera.position.y,
              activeDefinition.camera.position.z,
            ],
          }}
          gl={{
            antialias: qualitySettings.antialias && !isSoftwareWebGL,
            alpha: false,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.05,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
        >
          <Suspense fallback={null}>
            <SceneStage
              definition={activeDefinition}
              dragProgress={dragProgress}
              reducedMotion={isReducedMotion}
              qualityProfile={performanceProfile}
              onContextLost={handleContextLost}
              onContextRestored={handleContextRestored}
            />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

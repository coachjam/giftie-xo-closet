import {
  PERFORMANCE_THRESHOLDS,
  QUALITY_PROFILES,
} from '@/src/config/experience';
import type {
  DeviceCapabilities,
  PerformanceMetrics,
  QualityProfile,
  QualitySettings,
} from '@/src/types/experience';

interface NavigatorWithDeviceMemory extends Navigator {
  deviceMemory?: number;
}

type ProfileChangeListener = (profile: QualityProfile, metrics: PerformanceMetrics) => void;

export class PerformanceManager {
  private capabilities: DeviceCapabilities | null = null;
  private currentProfile: QualityProfile = 'BALANCED';
  private frameTimes: number[] = [];
  private consecutiveDegradedWindows = 0;
  private lastTimestamp = 0;
  private rafId: number | null = null;
  private isMonitoring = false;
  private readonly listeners = new Set<ProfileChangeListener>();

  assessDevice(): DeviceCapabilities {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      const fallback: DeviceCapabilities = {
        isMobile: false,
        isTouchDevice: false,
        hardwareConcurrency: 4,
        deviceMemoryGb: null,
        devicePixelRatio: 1,
        hasWebGL2: true,
        hasWebGL: true,
        isSoftwareWebGL: false,
        maxTextureSize: 4096,
        recommendedProfile: 'BALANCED',
      };
      this.capabilities = fallback;
      this.currentProfile = fallback.recommendedProfile;
      return fallback;
    }

    const nav = window.navigator as NavigatorWithDeviceMemory;
    const isMobile =
      window.innerWidth < PERFORMANCE_THRESHOLDS.mobileBreakpointPx ||
      window.matchMedia('(pointer: coarse)').matches;
    const isTouchDevice =
      'ontouchstart' in window || (typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 0);
    const hardwareConcurrency =
      typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
    const deviceMemoryGb = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null;
    const devicePixelRatio = window.devicePixelRatio || 1;

    const webglProbe = this.probeWebGL();
    const recommendedProfile = this.computeRecommendedProfile({
      isMobile,
      hardwareConcurrency,
      deviceMemoryGb,
      hasWebGL2: webglProbe.hasWebGL2,
      hasWebGL: webglProbe.hasWebGL,
      isSoftwareWebGL: webglProbe.isSoftwareWebGL,
    });

    this.capabilities = {
      isMobile,
      isTouchDevice,
      hardwareConcurrency,
      deviceMemoryGb,
      devicePixelRatio,
      hasWebGL2: webglProbe.hasWebGL2,
      hasWebGL: webglProbe.hasWebGL,
      isSoftwareWebGL: webglProbe.isSoftwareWebGL,
      maxTextureSize: webglProbe.maxTextureSize,
      recommendedProfile,
    };

    this.currentProfile = recommendedProfile;
    return this.capabilities;
  }

  private probeWebGL(): {
    hasWebGL2: boolean;
    hasWebGL: boolean;
    isSoftwareWebGL: boolean;
    maxTextureSize: number;
  } {
    try {
      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      const gl = gl2 ?? canvas.getContext('webgl');

      if (!gl) {
        return {
          hasWebGL2: false,
          hasWebGL: false,
          isSoftwareWebGL: true,
          maxTextureSize: 0,
        };
      }

      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererParam = debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpuName = String(gl.getParameter(rendererParam) ?? '');
      const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 2048);
      const isSoftwareWebGL = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);

      gl.getExtension('WEBGL_lose_context')?.loseContext();

      return {
        hasWebGL2: Boolean(gl2),
        hasWebGL: true,
        isSoftwareWebGL,
        maxTextureSize,
      };
    } catch {
      return {
        hasWebGL2: false,
        hasWebGL: false,
        isSoftwareWebGL: true,
        maxTextureSize: 0,
      };
    }
  }

  private computeRecommendedProfile(input: {
    isMobile: boolean;
    hardwareConcurrency: number;
    deviceMemoryGb: number | null;
    hasWebGL2: boolean;
    hasWebGL: boolean;
    isSoftwareWebGL: boolean;
  }): QualityProfile {
    if (!input.hasWebGL || input.isSoftwareWebGL) {
      return 'LITE';
    }

    const lowMemory = input.deviceMemoryGb !== null && input.deviceMemoryGb <= 3;
    const lowCores = input.hardwareConcurrency <= 4;

    if (!input.hasWebGL2 || (input.isMobile && (lowMemory || lowCores))) {
      return 'LITE';
    }

    if (input.isMobile || lowCores || (input.deviceMemoryGb !== null && input.deviceMemoryGb <= 4)) {
      return 'BALANCED';
    }

    return 'HIGH';
  }

  getCapabilities(): DeviceCapabilities | null {
    return this.capabilities;
  }

  getProfile(): QualityProfile {
    return this.currentProfile;
  }

  getQualitySettings(profile: QualityProfile = this.currentProfile): QualitySettings {
    return QUALITY_PROFILES[profile];
  }

  setProfile(profile: QualityProfile): void {
    if (this.currentProfile === profile) return;
    this.currentProfile = profile;
    this.emitMetrics();
  }

  subscribe(listener: ProfileChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  startMonitoring(): void {
    if (typeof window === 'undefined' || this.isMonitoring) return;
    this.isMonitoring = true;
    this.frameTimes = [];
    this.lastTimestamp = performance.now();

    const sampleFrame = (now: number) => {
      if (!this.isMonitoring) return;

      const delta = now - this.lastTimestamp;
      this.lastTimestamp = now;

      if (delta > 0 && delta < 250) {
        this.frameTimes.push(delta);
        if (this.frameTimes.length >= PERFORMANCE_THRESHOLDS.sampleWindowFrames) {
          this.evaluateWindow();
          this.frameTimes = [];
        }
      }

      this.rafId = window.requestAnimationFrame(sampleFrame);
    };

    this.rafId = window.requestAnimationFrame(sampleFrame);
  }

  stopMonitoring(): void {
    this.isMonitoring = false;
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private evaluateWindow(): void {
    if (this.frameTimes.length === 0) return;

    const avgFrameTime =
      this.frameTimes.reduce((sum, value) => sum + value, 0) / this.frameTimes.length;
    const fps = Math.round(1000 / Math.max(avgFrameTime, 1));
    const isDegraded = fps < PERFORMANCE_THRESHOLDS.downgradeFpsThreshold;

    if (isDegraded) {
      this.consecutiveDegradedWindows += 1;
      // Require 2 consecutive degraded sample windows so one shader compile never drops quality prematurely.
      if (this.consecutiveDegradedWindows >= 2) {
        if (this.currentProfile === 'HIGH') {
          this.currentProfile = 'BALANCED';
        } else if (this.currentProfile === 'BALANCED') {
          this.currentProfile = 'LITE';
        }
        this.consecutiveDegradedWindows = 0;
      }
    } else {
      this.consecutiveDegradedWindows = 0;
    }

    const metrics: PerformanceMetrics = {
      fps,
      frameTimeMs: Number(avgFrameTime.toFixed(2)),
      sampleCount: this.frameTimes.length,
      isDegraded,
    };

    for (const listener of this.listeners) {
      listener(this.currentProfile, metrics);
    }
  }

  private emitMetrics(): void {
    const metrics: PerformanceMetrics = {
      fps: PERFORMANCE_THRESHOLDS.targetFps,
      frameTimeMs: 16.67,
      sampleCount: 0,
      isDegraded: false,
    };
    for (const listener of this.listeners) {
      listener(this.currentProfile, metrics);
    }
  }

  dispose(): void {
    this.stopMonitoring();
    this.listeners.clear();
  }
}

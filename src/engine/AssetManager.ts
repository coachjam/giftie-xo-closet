import * as THREE from 'three';
import { ASSET_MANIFEST, ASSET_MAP, getAssetsForScene } from '@/src/config/assets';
import type {
  AssetDefinition,
  AssetLoadProgress,
  LoadedAssetRecord,
} from '@/src/types/experience';
import type { SceneId } from '@/src/types/scene';

type ProgressCallback = (progress: AssetLoadProgress) => void;

export class AssetManager {
  private readonly cache = new Map<string, LoadedAssetRecord>();
  private readonly inFlight = new Map<string, Promise<LoadedAssetRecord>>();

  getRecord(assetId: string): LoadedAssetRecord | undefined {
    return this.cache.get(assetId);
  }

  isLoaded(assetId: string): boolean {
    return this.cache.get(assetId)?.status === 'LOADED';
  }

  /**
   * Loads only assets marked `requiredForBoot: true`.
   * During repository initialization, no binary assets are required for boot,
   * avoiding blocking the initial experience on later scenes' assets.
   */
  async preloadBootAssets(onProgress?: ProgressCallback): Promise<LoadedAssetRecord[]> {
    const bootAssets = ASSET_MANIFEST.filter((asset) => asset.requiredForBoot);
    return this.loadBatch(bootAssets, onProgress);
  }

  /**
   * Progressively loads only the assets associated with a specific upcoming scene.
   * Reuses cached records (including cached missing optional assets), deduplicates
   * in-flight requests, and throws only when a required (non-optional) asset fails.
   *
   * When `nonBlockingOptional` is true, optional non-image assets (such as optional
   * `.glb` models or `.mp3` files that have immediate procedural/Web Audio fallbacks)
   * are warmed in the background so scene transitions start with zero network stall.
   */
  async preloadSceneAssets(
    sceneId: SceneId,
    onProgress?: ProgressCallback,
    options?: { nonBlockingOptional?: boolean },
  ): Promise<LoadedAssetRecord[]> {
    const assets = getAssetsForScene(sceneId);
    const nonBlockingOptional = options?.nonBlockingOptional ?? false;

    if (!nonBlockingOptional) {
      const records = await this.loadBatch(assets, onProgress);
      const requiredFailure = records.find(
        (record) => !record.definition.optional && record.status !== 'LOADED',
      );
      if (requiredFailure) {
        throw new Error(
          requiredFailure.errorMessage ??
            `Required asset "${requiredFailure.definition.id}" failed to load for scene "${sceneId}".`,
        );
      }
      return records;
    }

    const blockingAssets = assets.filter(
      (asset) => !asset.optional || asset.type === 'image',
    );
    const backgroundAssets = assets.filter(
      (asset) => asset.optional && asset.type !== 'image',
    );

    if (backgroundAssets.length > 0) {
      void this.loadBatch(backgroundAssets).catch(() => {
        // Optional background probes are non-fatal.
      });
    }

    const records = await this.loadBatch(blockingAssets, onProgress);
    const requiredFailure = records.find(
      (record) => !record.definition.optional && record.status !== 'LOADED',
    );
    if (requiredFailure) {
      throw new Error(
        requiredFailure.errorMessage ??
          `Required asset "${requiredFailure.definition.id}" failed to load for scene "${sceneId}".`,
      );
    }

    return records;
  }

  async loadAsset(assetId: string): Promise<LoadedAssetRecord> {
    const definition = ASSET_MAP[assetId];
    if (!definition) {
      return {
        definition: {
          id: assetId,
          type: 'image',
          url: '',
          sceneIds: [],
          requiredForBoot: false,
          optional: true,
        },
        status: 'ERROR',
        data: null,
        loadedAt: null,
        errorMessage: `Unknown asset identifier: ${assetId}`,
      };
    }

    const existing = this.cache.get(assetId);
    if (existing && (existing.status === 'LOADED' || existing.status === 'MISSING')) {
      return existing;
    }

    const pending = this.inFlight.get(assetId);
    if (pending) {
      return pending;
    }

    const loadPromise = this.executeLoad(definition).finally(() => {
      this.inFlight.delete(assetId);
    });

    this.inFlight.set(assetId, loadPromise);
    return loadPromise;
  }

  private async loadBatch(
    assets: readonly AssetDefinition[],
    onProgress?: ProgressCallback,
  ): Promise<LoadedAssetRecord[]> {
    if (assets.length === 0) {
      onProgress?.({ loaded: 0, total: 0, ratio: 1, currentAssetId: null });
      return [];
    }

    const uniqueAssets: AssetDefinition[] = [];
    const seen = new Set<string>();
    for (const asset of assets) {
      if (!seen.has(asset.id)) {
        seen.add(asset.id);
        uniqueAssets.push(asset);
      }
    }

    const total = uniqueAssets.length;
    let completed = 0;

    onProgress?.({
      loaded: 0,
      total,
      ratio: 0,
      currentAssetId: uniqueAssets[0]?.id ?? null,
    });

    const results = await Promise.all(
      uniqueAssets.map(async (asset) => {
        const record = await this.loadAsset(asset.id);
        completed += 1;
        onProgress?.({
          loaded: completed,
          total,
          ratio: completed / total,
          currentAssetId: asset.id,
        });
        return record;
      }),
    );

    return results;
  }

  private async executeLoad(definition: AssetDefinition): Promise<LoadedAssetRecord> {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') {
      const idleRecord: LoadedAssetRecord = {
        definition,
        status: definition.optional ? 'MISSING' : 'IDLE',
        data: null,
        loadedAt: null,
        errorMessage: null,
      };
      if (definition.optional) {
        this.cache.set(definition.id, idleRecord);
      }
      return idleRecord;
    }

    try {
      const response = await fetch(definition.url, { method: 'HEAD' });
      const contentType = response.headers?.get('content-type') ?? '';
      const isHtmlFallback = contentType.toLowerCase().includes('text/html');
      if (!response.ok || isHtmlFallback) {
        const missingRecord: LoadedAssetRecord = {
          definition,
          status: definition.optional ? 'MISSING' : 'ERROR',
          data: null,
          loadedAt: null,
          errorMessage: `Asset not available at ${definition.url} (HTTP ${response.status})`,
        };
        if (definition.optional) {
          this.cache.set(definition.id, missingRecord);
        }
        return missingRecord;
      }

      let data: unknown = null;

      if (definition.type === 'image') {
        data = await this.loadImage(definition.url);
      } else if (definition.type === 'model') {
        data = await this.loadGltfModel(definition.url);
      } else if (definition.type === 'audio') {
        data = await this.loadAudioBuffer(definition.url);
      }

      const loadedRecord: LoadedAssetRecord = {
        definition,
        status: 'LOADED',
        data,
        loadedAt: Date.now(),
        errorMessage: null,
      };
      this.cache.set(definition.id, loadedRecord);
      return loadedRecord;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Asset loading failed';
      const failedRecord: LoadedAssetRecord = {
        definition,
        status: definition.optional ? 'MISSING' : 'ERROR',
        data: null,
        loadedAt: null,
        errorMessage: message,
      };
      if (definition.optional) {
        this.cache.set(definition.id, failedRecord);
      }
      return failedRecord;
    }
  }

  private loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Unable to decode image: ${url}`));
      img.src = url;
    });
  }

  private async loadGltfModel(url: string): Promise<unknown> {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    return new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, (error) => {
        reject(error instanceof Error ? error : new Error(`Unable to load GLTF model: ${url}`));
      });
    });
  }

  private async loadAudioBuffer(url: string): Promise<ArrayBuffer> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Unable to fetch audio asset: ${url}`);
    }
    return response.arrayBuffer();
  }

  disposeAsset(assetId: string): void {
    const record = this.cache.get(assetId);
    if (!record || record.status !== 'LOADED') {
      // Preserve cached MISSING entries so revisits do not repeat unnecessary network requests.
      return;
    }

    if (record.data instanceof THREE.Texture) {
      record.data.dispose();
    } else if (record.data instanceof THREE.BufferGeometry) {
      record.data.dispose();
    } else if (
      typeof record.data === 'object' &&
      record.data !== null &&
      'scene' in record.data &&
      record.data.scene instanceof THREE.Object3D
    ) {
      record.data.scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((material) => material.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }

    this.cache.set(assetId, {
      ...record,
      status: 'DISPOSED',
      data: null,
    });
  }

  disposeSceneAssets(sceneId: SceneId, retainSharedWith?: SceneId): void {
    for (const [assetId, record] of this.cache.entries()) {
      // Keep the three lightweight decoded portrait images warm across the session
      // so navigating between Portrait, Purple Pearl, and Closet never re-decodes them.
      if (record.definition.type === 'image' && record.definition.sceneIds.length > 1) {
        continue;
      }

      const belongsToScene = record.definition.sceneIds.includes(sceneId);
      const sharedWithTarget =
        retainSharedWith !== undefined && record.definition.sceneIds.includes(retainSharedWith);

      if (belongsToScene && !sharedWithTarget) {
        this.disposeAsset(assetId);
      }
    }
  }

  disposeAll(): void {
    for (const assetId of this.cache.keys()) {
      this.disposeAsset(assetId);
    }
    this.cache.clear();
    this.inFlight.clear();
  }
}

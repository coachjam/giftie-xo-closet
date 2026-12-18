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
   * ensuring zero 404 requests until actual assets are supplied.
   */
  async preloadBootAssets(onProgress?: ProgressCallback): Promise<LoadedAssetRecord[]> {
    const bootAssets = ASSET_MANIFEST.filter((asset) => asset.requiredForBoot);
    return this.loadBatch(bootAssets, onProgress);
  }

  /**
   * Progressively loads assets associated with a specific scene.
   * Optional missing assets resolve cleanly with `status: 'MISSING'`.
   */
  async preloadSceneAssets(
    sceneId: SceneId,
    onProgress?: ProgressCallback,
  ): Promise<LoadedAssetRecord[]> {
    const assets = getAssetsForScene(sceneId);
    return this.loadBatch(assets, onProgress);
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

    const results: LoadedAssetRecord[] = [];
    let completed = 0;

    for (const asset of assets) {
      onProgress?.({
        loaded: completed,
        total: assets.length,
        ratio: completed / assets.length,
        currentAssetId: asset.id,
      });

      const record = await this.loadAsset(asset.id);
      results.push(record);
      completed += 1;

      onProgress?.({
        loaded: completed,
        total: assets.length,
        ratio: completed / assets.length,
        currentAssetId: asset.id,
      });
    }

    return results;
  }

  private async executeLoad(definition: AssetDefinition): Promise<LoadedAssetRecord> {
    if (typeof window === 'undefined') {
      return {
        definition,
        status: 'IDLE',
        data: null,
        loadedAt: null,
        errorMessage: null,
      };
    }

    try {
      const response = await fetch(definition.url, { method: 'HEAD' });
      if (!response.ok) {
        const missingRecord: LoadedAssetRecord = {
          definition,
          status: 'MISSING',
          data: null,
          loadedAt: null,
          errorMessage: `Asset not yet supplied at ${definition.url}`,
        };
        this.cache.set(definition.id, missingRecord);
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
      this.cache.set(definition.id, failedRecord);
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
    if (!record) return;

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

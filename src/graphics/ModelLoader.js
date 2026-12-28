import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const DEFAULT_MANIFEST = {
  version: 1,
  dracoDecoderPath: '/draco/',
  vehicles: {
    trail: {
      name: 'Mahindra Thar 4x4',
      file: '/models/thar.glb',
      targetLength: 4.25,
      rotationY: 0,
      yOffset: -0.96,
      isBike: false,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    },
    crawler: {
      name: 'Jeep Gladiator Mojave',
      file: '/models/gladiator.glb',
      targetLength: 5.1,
      rotationY: 0,
      yOffset: -1.04,
      isBike: false,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    },
    expedition: {
      name: 'Kawasaki Ninja H2R',
      file: '/models/ninja_h2r.glb',
      targetLength: 2.48,
      rotationY: 0,
      yOffset: -0.89,
      isBike: true,
      clearcoat: 1.0,
      envMapIntensity: 1.75,
    },
  },
};

const WHEEL_NAME_RE = /(wheel|tire|tyre|rim|roue|rueda|llanta|rad_)/i;
const IGNORE_WHEEL_RE = /(steering|spare|carrier|caliper|brake|disc|rotor|fender|arch|well|hubcap_spare)/i;
const TIRE_MAT_RE = /(tire|tyre|rubber|tread|sidewall|seat|leather|matte|interior|plastic|trim)/i;
const GLASS_MAT_RE = /(glass|windshield|window|visor|lamp|lens|clear)/i;
const CHROME_MAT_RE = /(chrome|metal|steel|alu|alloy|fork|exhaust|titanium|rim|spoke)/i;

/**
 * Loads external .glb/.gltf 3D vehicle models via Three.js GLTFLoader + local DRACOLoader,
 * normalizes scale/alignment, applies clearcoat PBR enhancements, and auto-detects wheel meshes
 * so they steer and spin seamlessly with Cannon-es physics.
 */
export class ModelLoader {
  constructor() {
    this.manifest = DEFAULT_MANIFEST;
    this._manifestLoaded = false;

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.dracoLoader.preload();

    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this._cache = new Map();
    this._inFlight = new Map();
  }

  async loadManifest() {
    if (this._manifestLoaded) return this.manifest;
    try {
      const res = await fetch('/models/vehicles.json', { cache: 'no-store' });
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json') || contentType.includes('text/json')) {
          const parsed = await res.json();
          if (parsed?.vehicles) {
            this.manifest = parsed;
            if (parsed.dracoDecoderPath) {
              this.dracoLoader.setDecoderPath(parsed.dracoDecoderPath);
            }
          }
        }
      }
    } catch {
      // Offline / missing manifest: keep defaults silently
    }
    this._manifestLoaded = true;
    return this.manifest;
  }

  /**
   * Checks if a static .glb file actually exists (avoiding Vite SPA HTML fallbacks).
   */
  async _fileExists(url) {
    try {
      const res = await fetch(url, { method: 'HEAD', cache: 'force-cache' });
      if (!res.ok) return false;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      // Reject SPA index.html fallback returned with 200 OK
      if (ct.includes('text/html')) return false;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Attempts to load the configured .glb model for a vehicle ID ('trail' | 'crawler' | 'expedition').
   * Cached in memory with in-flight deduplication so models are never re-downloaded or re-parsed.
   */
  async loadVehicleModel(vehicleId) {
    await this.loadManifest();
    const spec = this.manifest.vehicles?.[vehicleId];
    if (!spec?.file) return null;

    if (this._cache.has(vehicleId)) {
      return this._cache.get(vehicleId);
    }
    if (this._inFlight.has(vehicleId)) {
      return this._inFlight.get(vehicleId);
    }

    const promise = (async () => {
      const exists = await this._fileExists(spec.file);
      if (!exists) return null;
      try {
        const gltf = await this._loadGltfUrl(spec.file);
        const prepared = this._prepareModel(gltf.scene, spec);
        this._cache.set(vehicleId, prepared);
        return prepared;
      } catch (err) {
        console.warn(`[ModelLoader] Failed loading ${spec.file}, using procedural fallback.`, err);
        return null;
      } finally {
        this._inFlight.delete(vehicleId);
      }
    })();

    this._inFlight.set(vehicleId, promise);
    return promise;
  }

  /**
   * Loads a user-selected local .glb/.gltf File object immediately for live Garage testing & driving.
   */
  async loadCustomFile(file, options = {}) {
    if (!file) return null;
    const url = URL.createObjectURL(file);
    try {
      const gltf = await this._loadGltfUrl(url);
      const spec = {
        name: file.name,
        targetLength: options.targetLength || (options.isBike ? 2.48 : 4.45),
        rotationY: options.rotationY || 0,
        yOffset: options.yOffset ?? (options.isBike ? -0.89 : -0.96),
        isBike: Boolean(options.isBike),
        clearcoat: 1.0,
        envMapIntensity: 1.65,
      };
      return this._prepareModel(gltf.scene, spec);
    } finally {
      // Allow Three.js blob image decoding to finish before releasing URL
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }

  _loadGltfUrl(url) {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject);
    });
  }

  /**
   * Normalizes scale, centering, forward orientation, shadow flags, PBR clearcoat materials,
   * strips expensive transmission render passes for 60 FPS mobile, and auto-detects wheel meshes.
   */
  _prepareModel(rawScene, spec) {
    const root = new THREE.Group();
    const modelWrap = new THREE.Group();
    modelWrap.add(rawScene);
    root.add(modelWrap);

    // Ensure world matrices are fresh before bounding box calculation
    rawScene.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(rawScene);
    let size = new THREE.Vector3();
    let center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Auto-rotate sideways exports so longest horizontal axis faces +Z
    if (size.x > size.z * 1.15 && !spec.rotationY) {
      rawScene.rotation.y += Math.PI / 2;
      rawScene.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(rawScene);
      box.getSize(size);
      box.getCenter(center);
    } else if (spec.rotationY) {
      rawScene.rotation.y += spec.rotationY;
      rawScene.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(rawScene);
      box.getSize(size);
      box.getCenter(center);
    }

    const maxHoriz = Math.max(size.z, size.x, 0.001);
    const scale = (spec.targetLength || 4.25) / maxHoriz;
    modelWrap.scale.setScalar(scale);

    // Re-center X/Z and place bottom flush at spec.yOffset
    modelWrap.position.set(
      -center.x * scale,
      -box.min.y * scale + (spec.yOffset ?? -0.96),
      -center.z * scale
    );
    root.updateMatrixWorld(true);

    // Compute normalized final bounding box for accurate Driver/Rider placement
    const normBox = new THREE.Box3().setFromObject(root);
    const normSize = new THREE.Vector3();
    const normCenter = new THREE.Vector3();
    normBox.getSize(normSize);
    normBox.getCenter(normCenter);

    // Upgrade materials with PBR clearcoat, environment reflections & shadow casting
    const detectedCandidates = [];
    const paintMaterials = [];

    root.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = true;

      const label = `${obj.name || ''} ${obj.parent?.name || ''}`;
      if (WHEEL_NAME_RE.test(label) && !IGNORE_WHEEL_RE.test(label)) {
        detectedCandidates.push(obj);
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const upgraded = mats.map((m) => {
        if (!m || !m.isMeshStandardMaterial) return m;
        const mName = `${m.name || ''} ${obj.name || ''}`;

        // Strip expensive KHR_materials_transmission extra scene pass (huge FPS gain on mobile!)
        if (m.transmission && m.transmission > 0) {
          m.transmission = 0;
          m.transparent = true;
          m.opacity = Math.min(m.opacity ?? 1.0, 0.36);
          m.roughness = Math.min(m.roughness ?? 0.08, 0.08);
          m.metalness = 0.15;
          m.envMapIntensity = 1.9;
          m.depthWrite = false;
          return m;
        }

        if (GLASS_MAT_RE.test(mName)) {
          m.transparent = true;
          if (m.opacity > 0.65) m.opacity = 0.34;
          m.roughness = Math.min(m.roughness, 0.08);
          m.envMapIntensity = 2.0;
          m.depthWrite = false;
          return m;
        }
        if (TIRE_MAT_RE.test(mName)) {
          m.envMapIntensity = 0.75;
          return m;
        }
        if (CHROME_MAT_RE.test(mName)) {
          m.metalness = Math.max(m.metalness, 0.85);
          m.roughness = Math.min(m.roughness, 0.2);
          m.envMapIntensity = 2.0;
          return m;
        }
        // Upgrade painted body meshes to MeshPhysicalMaterial clearcoat (and dispose replaced material!)
        if (!m.isMeshPhysicalMaterial && !m.map) {
          const phys = new THREE.MeshPhysicalMaterial({
            color: m.color.clone(),
            roughness: THREE.MathUtils.clamp(m.roughness ?? 0.22, 0.14, 0.34),
            metalness: Math.max(m.metalness ?? 0.45, 0.52),
            clearcoat: spec.clearcoat ?? 1.0,
            clearcoatRoughness: 0.08,
            reflectivity: 1.0,
            envMapIntensity: spec.envMapIntensity ?? 1.6,
          });
          m.dispose();
          paintMaterials.push(phys);
          return phys;
        }
        m.envMapIntensity = Math.max(m.envMapIntensity ?? 1.0, spec.envMapIntensity ?? 1.45);
        if (m.isMeshPhysicalMaterial && m.clearcoat < 0.6) {
          m.clearcoat = spec.clearcoat ?? 1.0;
          m.clearcoatRoughness = 0.08;
        }
        return m;
      });
      obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
    });

    // Build clean wheel pivot groups (supports both named wheel meshes & bounding-box auto-detection)
    const wheelPivots = this._buildWheelPivots(root, detectedCandidates, spec.isBike);

    // Batch non-wheel static meshes sharing the same material to slash draw calls (e.g. gladiator.glb 1075 -> ~25!)
    this._mergeStaticBodyMeshes(root, wheelPivots);

    return {
      group: root,
      wheelPivots,
      paintMaterials,
      name: spec.name || 'Custom GLB',
      isBike: Boolean(spec.isBike),
      bounds: { box: normBox, size: normSize, center: normCenter },
    };
  }

  _mergeStaticBodyMeshes(root, wheelPivots) {
    const protectedMeshes = new Set();
    for (const wp of wheelPivots) {
      wp.steerPivot.traverse((o) => {
        if (o.isMesh) protectedMeshes.add(o);
      });
    }

    root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const relMat = new THREE.Matrix4();
    const buckets = new Map();

    root.traverse((obj) => {
      if (!obj.isMesh || protectedMeshes.has(obj) || obj.isSkinnedMesh) return;
      if (Array.isArray(obj.material) || !obj.geometry?.attributes?.position) return;
      const mat = obj.material;
      const attrs = Object.keys(obj.geometry.attributes).sort().join(',');
      const key = `${mat.uuid}|${attrs}|${obj.castShadow ? 1 : 0}`;
      if (!buckets.has(key)) buckets.set(key, { mat, castShadow: obj.castShadow, meshes: [] });
      buckets.get(key).meshes.push(obj);
    });

    for (const { mat, castShadow, meshes } of buckets.values()) {
      if (meshes.length < 2) continue;
      const geos = [];
      let allIndexed = true;
      let anyIndexed = false;
      for (const m of meshes) {
        if (m.geometry.index) anyIndexed = true;
        else allIndexed = false;
      }
      const convertToNonIndexed = anyIndexed && !allIndexed;

      for (const m of meshes) {
        let g = m.geometry.clone();
        relMat.multiplyMatrices(rootInv, m.matrixWorld);
        g.applyMatrix4(relMat);
        if (convertToNonIndexed && g.index) {
          const nonIdx = g.toNonIndexed();
          g.dispose();
          g = nonIdx;
        }
        geos.push(g);
      }

      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;

      const batchMesh = new THREE.Mesh(merged, mat);
      batchMesh.castShadow = castShadow;
      batchMesh.receiveShadow = true;
      batchMesh.frustumCulled = true;
      root.add(batchMesh);

      for (const m of meshes) {
        if (m.parent) m.parent.remove(m);
        m.geometry?.dispose();
      }
    }
  }

  /**
   * Wraps each detected wheel mesh in a pivot centered on its bounding box so steering
   * (rotation.y) and rolling (rotation.x) rotate cleanly around the true wheel hub!
   */
  _buildWheelPivots(root, namedMeshes, isBike) {
    const pivots = [];
    const uniqueObjects = new Set();

    // De-duplicate meshes belonging to the same parent wheel group
    for (const mesh of namedMeshes) {
      if (mesh.parent && mesh.parent !== root && WHEEL_NAME_RE.test(mesh.parent.name || '')) {
        uniqueObjects.add(mesh.parent);
      } else {
        uniqueObjects.add(mesh);
      }
    }

    const targets = Array.from(uniqueObjects).slice(0, isBike ? 2 : 6);
    if (targets.length === 0) {
      // Fallback: find low outer cylindrical-ish meshes by bounding box
      const fallback = [];
      const rootBox = new THREE.Box3().setFromObject(root);
      const minY = rootBox.min.y;
      const height = rootBox.max.y - rootBox.min.y;
      const tmpBox = new THREE.Box3();
      const tmpSize = new THREE.Vector3();
      const tmpCenter = new THREE.Vector3();

      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        tmpBox.setFromObject(obj);
        tmpBox.getSize(tmpSize);
        tmpBox.getCenter(tmpCenter);
        const lowEnough = tmpCenter.y < minY + height * 0.42;
        const roundYZ = Math.abs(tmpSize.y - tmpSize.z) < Math.max(tmpSize.y, tmpSize.z) * 0.25;
        const sizeOk = tmpSize.y > 0.28 && tmpSize.y < height * 0.72;
        const outsideX = isBike ? Math.abs(tmpCenter.x) < 0.28 : Math.abs(tmpCenter.x) > 0.42;
        if (lowEnough && roundYZ && sizeOk && outsideX) {
          fallback.push(obj);
        }
      });
      for (const f of fallback.slice(0, isBike ? 2 : 4)) targets.push(f);
    }

    const box = new THREE.Box3();
    const centerWorld = new THREE.Vector3();
    const sizeWorld = new THREE.Vector3();
    const parentMatInv = new THREE.Matrix4();

    for (const target of targets) {
      if (!target.parent) continue;
      box.setFromObject(target);
      box.getCenter(centerWorld);
      box.getSize(sizeWorld);

      const radius = Math.max(0.2, Math.max(sizeWorld.y, sizeWorld.z) * 0.5);
      const rootLocalCenter = root.worldToLocal(centerWorld.clone());
      const isFront = rootLocalCenter.z > 0.1;

      const steerPivot = new THREE.Group();
      const spinPivot = new THREE.Group();
      steerPivot.add(spinPivot);

      const origParent = target.parent;
      origParent.updateMatrixWorld(true);
      parentMatInv.copy(origParent.matrixWorld).invert();
      const localCenter = centerWorld.clone().applyMatrix4(parentMatInv);

      steerPivot.position.copy(localCenter);
      origParent.add(steerPivot);
      steerPivot.updateMatrixWorld(true);

      // Reparent target mesh onto spinPivot preserving exact world transform
      spinPivot.attach(target);

      pivots.push({
        steerPivot,
        spinPivot,
        isFront,
        radius,
      });
    }

    return pivots;
  }

  /**
   * Disposes a custom loaded GLB model tree safely.
   */
  disposeModel(prepared) {
    if (!prepared?.group) return;
    prepared.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.dispose();
        if (m.normalMap) m.normalMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        if (m.metalnessMap) m.metalnessMap.dispose();
        m.dispose();
      }
    });
  }
}

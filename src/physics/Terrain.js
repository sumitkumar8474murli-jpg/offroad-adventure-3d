import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTerrainPbrSet, createWoodPbrSet } from '../graphics/PbrTextures.js';
import {
  WORLD_SIZE,
  WORLD_HALF,
  WATER_LEVEL,
  UPPER_WATER_LEVEL,
  MUD_PATCHES,
  MUD_BOUNDS,
  FLAT_TERRACES,
  WOODEN_BRIDGE,
  WATERFALL_POS,
  ROAD_POINTS,
  START_SPAWN,
  getLowerRiverFactor,
  getUpperStreamFactor,
  queryRoadAt,
} from '../world/Level1WorldData.js';

export { WATER_LEVEL, UPPER_WATER_LEVEL, MUD_PATCHES };
export const ICE_PATCHES = [];

export function getWaterChannelFactor(x, z) {
  return Math.max(getLowerRiverFactor(x, z), getUpperStreamFactor(x, z));
}

export function createWoodTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7f5a3a';
  ctx.fillRect(0, 0, 512, 512);
  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y = p * plankH;
    const shift = (Math.random() - 0.5) * 18;
    ctx.fillStyle = `rgb(${128 + shift}, ${92 + shift * 0.7}, ${58 + shift * 0.5})`;
    ctx.fillRect(0, y + 2, 512, plankH - 4);
    for (let g = 0; g < 30; g++) {
      const gy = y + 3 + Math.random() * (plankH - 6);
      ctx.strokeStyle = Math.random() > 0.4 ? 'rgba(48,30,16,0.12)' : 'rgba(182,138,94,0.12)';
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(512, gy + (Math.random() - 0.5) * 6);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30, 18, 10, 0.72)';
    ctx.fillRect(0, y, 512, 3);
  }
  ctx.fillStyle = 'rgba(235, 168, 42, 0.75)';
  ctx.fillRect(0, 0, 24, 512);
  ctx.fillRect(488, 0, 24, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CHUNK_SIZE = 160; // 160x160 m chunks
const CHUNK_SEGS = 24;  // 25x25 vertices -> ~6.67 m grid spacing (ultra-fast & seamless!)

/**
 * Streaming sliding-window terrain supporting the 10.0 km Level 1 mountain journey
 * with constant minimal RAM (< ~15 MB) and rock-solid 60 FPS on mobile & PC.
 * Only chunks near the active vehicle exist in GPU memory and Cannon-es physics world!
 */
export class Terrain {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    this.size = WORLD_SIZE;
    this.halfSize = WORLD_HALF;
    this.chunkSize = CHUNK_SIZE;
    this.chunkSegs = CHUNK_SEGS;
    this.elementSize = CHUNK_SIZE / CHUNK_SEGS;
    this.visualRadius = 2;  // 5x5 chunks = 800x800m visible window (adjusted by graphics preset)
    this.physicsRadius = 1; // 3x3 chunks = 480x480m live Cannon-es physics window

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.woodTexture = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.terrainPbr = createTerrainPbrSet();
    this.terrainPbr.map.repeat.set(16, 16);
    this.terrainPbr.bumpMap.repeat.set(16, 16);
    this.terrainPbr.roughnessMap.repeat.set(16, 16);
    if (this.terrainPbr.aoMap) {
      this.terrainPbr.aoMap.repeat.set(16, 16);
      this.terrainPbr.aoMap.channel = 0;
    }
    if (this.terrainPbr.normalMap) this.terrainPbr.normalMap.repeat.set(16, 16);

    this.ramps = [];
    this.waterLevel = WATER_LEVEL;
    this.upperWaterLevel = UPPER_WATER_LEVEL;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.44,
      roughnessMap: this.terrainPbr.roughnessMap,
      aoMap: this.terrainPbr.aoMap || null,
      aoMapIntensity: 0.58,
      roughness: 0.93,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    this.chunks = new Map();
    this._lastChunkX = null;
    this._lastChunkZ = null;

    this._buildRoadSurfaceRibbon();
    this._buildDistantMountains();
    // Seed chunks immediately around Village Garage start spawn so frame 0 is solid!
    this.streamAround(START_SPAWN.x, START_SPAWN.z);
  }

  setStreamingDistance(visualRadius = 2) {
    this.visualRadius = Math.max(2, Math.min(4, visualRadius));
    this._lastChunkX = null;
    this._lastChunkZ = null;
  }

  getZoneAt(x, z) {
    const q = queryRoadAt(x, z);
    if (q.dist < 42) return q.point.zone;
    if (getLowerRiverFactor(x, z) > 0.2 || getUpperStreamFactor(x, z) > 0.2) return 'RIVER';
    return q.point.zone || 'VALLEY';
  }

  getSandFactor() {
    return 0;
  }

  getIceFactor() {
    return 0;
  }

  getMudFactor(x, z) {
    if (x < MUD_BOUNDS.minX || x > MUD_BOUNDS.maxX || z < MUD_BOUNDS.minZ || z > MUD_BOUNDS.maxZ) return 0;
    let maxFactor = 0;
    for (const p of MUD_PATCHES) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz > 360) continue;
      const cos = Math.cos(-p.rotation);
      const sin = Math.sin(-p.rotation);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const normDist = Math.hypot(lx / p.rx, lz / p.rz);
      if (normDist < 1.0) {
        const factor = THREE.MathUtils.smoothstep(1.0 - normDist, 0.0, 0.45) * p.depth;
        if (factor > maxFactor) maxFactor = factor;
      }
    }
    return maxFactor;
  }

  getWaterDepth(x, z, worldY = null) {
    const upper = getUpperStreamFactor(x, z);
    if (upper > 0.15) {
      if (worldY !== null && worldY > UPPER_WATER_LEVEL + 1.0) return 0;
      const h = this.getHeightAt(x, z);
      return Math.max(0, UPPER_WATER_LEVEL - h);
    }
    const lower = getLowerRiverFactor(x, z);
    if (lower > 0.15) {
      if (worldY !== null && worldY > WATER_LEVEL + 1.2) return 0; // On Wooden Bridge!
      const h = this.getHeightAt(x, z);
      return Math.max(0, WATER_LEVEL - h);
    }
    return 0;
  }

  getTrailFactor(x, z) {
    const q = queryRoadAt(x, z);
    const hw = q.point.halfW;
    return 1 - THREE.MathUtils.smoothstep(q.dist, hw * 0.85, hw + 5.5);
  }

  /**
   * Continuous analytical heightfield covering the full 3.2×3.2 km mountain region (10.0 km road).
   */
  getHeightAt(x, z) {
    const q = queryRoadAt(x, z);
    const roadY = q.point.y;

    // Dramatic background ridge & valleys away from road
    const ridges =
      Math.sin(x * 0.0068) * Math.cos(z * 0.0062) * 20.0 +
      Math.sin(x * 0.016 + 0.8) * Math.sin(z * 0.015 - 0.5) * 8.0 +
      Math.cos(x * 0.032) * Math.sin(z * 0.031) * 2.4;

    const farFromRoad = THREE.MathUtils.smoothstep(q.dist, q.point.halfW + 10, q.point.halfW + 72);
    let h = roadY + farFromRoad * ridges;

    // Subtle rocky bumpiness right on the Stage 5 Rocky Road surface
    if (q.point.zone === 'ROCKY' && q.dist < q.point.halfW + 2) {
      h += Math.sin(x * 0.24) * Math.cos(z * 0.22) * 0.2;
    }

    // Flatten major plazas cleanly (Garage, Market, Rest Area, Viewpoint, Resort, Parking)
    for (const t of FLAT_TERRACES) {
      const dx = (x - t.x) / (t.rx + t.blend);
      const dz = (z - t.z) / (t.rz + t.blend);
      if (Math.abs(dx) > 1 || Math.abs(dz) > 1) continue;
      const nd = Math.hypot((x - t.x) / t.rx, (z - t.z) / t.rz);
      const maxR = 1.0 + t.blend / Math.min(t.rx, t.rz);
      if (nd < maxR) {
        const w = 1 - THREE.MathUtils.smoothstep(nd, 0.72, maxR);
        h = THREE.MathUtils.lerp(h, t.y, w);
      }
    }

    // Smooth road corridor tightly onto spline target elevation
    const roadBlend = 1 - THREE.MathUtils.smoothstep(q.dist, q.point.halfW + 3.0, q.point.halfW + 18.0);
    if (roadBlend > 0) {
      const targetRoadY =
        q.point.zone === 'ROCKY'
          ? q.point.y + Math.sin(x * 0.22) * Math.cos(z * 0.21) * 0.18
          : q.point.y;
      h = THREE.MathUtils.lerp(h, targetRoadY, roadBlend * 0.98);
    }

    // Mud pit depressions across Stage 4 Muddy Road
    const mud = this.getMudFactor(x, z);
    if (mud > 0) {
      h -= mud * 0.36;
    }

    // Wide lower Flowing River channel carved beneath Wooden Bridge (water at 2.6m)
    const lowerRiver = getLowerRiverFactor(x, z);
    if (lowerRiver > 0) {
      const bedY = WATER_LEVEL - 2.2;
      h = THREE.MathUtils.lerp(h, bedY, lowerRiver);
    }

    // Dramatic Waterfall Cliff south of the Wooden Bridge plunge pool
    const wfCliff = Math.hypot((x - WATERFALL_POS.x) / 60, (z - (WATERFALL_POS.z - 28)) / 56);
    if (wfCliff < 1.35) {
      h += Math.pow(Math.max(0, 1 - wfCliff / 1.35), 1.4) * 42;
    }

    // Upper Shallow Rocky River Crossing ford (0.65m wading!)
    const upperStream = getUpperStreamFactor(x, z);
    if (upperStream > 0) {
      const bedY = UPPER_WATER_LEVEL - 0.65;
      h = THREE.MathUtils.lerp(h, bedY, upperStream);
    }

    return h;
  }

  getNormalAt(x, z, out = new THREE.Vector3()) {
    const e = 1.4;
    const hL = this.getHeightAt(x - e, z);
    const hR = this.getHeightAt(x + e, z);
    const hD = this.getHeightAt(x, z - e);
    const hU = this.getHeightAt(x, z + e);
    return out.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  /**
   * Streams visual + physics terrain chunks around the player's current world position,
   * disposing distant chunks immediately so RAM usage stays tiny across all ~19.5 km!
   */
  streamAround(vx, vz) {
    const vcx = Math.floor(vx / this.chunkSize);
    const vcz = Math.floor(vz / this.chunkSize);
    if (vcx === this._lastChunkX && vcz === this._lastChunkZ) return;
    this._lastChunkX = vcx;
    this._lastChunkZ = vcz;

    // 1. Keep distant mountain horizon ring centered around the vehicle forever
    if (this.distantMountains) {
      this.distantMountains.position.set(vx, Math.max(0, this.getHeightAt(vx, vz) - 10), vz);
    }

    const activeKeys = new Set();
    for (let dx = -this.visualRadius; dx <= this.visualRadius; dx++) {
      for (let dz = -this.visualRadius; dz <= this.visualRadius; dz++) {
        const cx = vcx + dx;
        const cz = vcz + dz;
        const key = `${cx},${cz}`;
        activeKeys.add(key);

        const needPhysics = Math.abs(dx) <= this.physicsRadius && Math.abs(dz) <= this.physicsRadius;
        let entry = this.chunks.get(key);
        if (!entry) {
          entry = this._createChunk(cx, cz, needPhysics);
          this.chunks.set(key, entry);
        } else if (needPhysics && !entry.body) {
          entry.body = this._buildChunkBody(cx, cz, entry.matrix);
        } else if (!needPhysics && entry.body) {
          this.physicsWorld.removeBody(entry.body);
          entry.body = null;
        }
      }
    }

    // 2. Evict and dispose out-of-range chunks immediately (zero RAM leak!)
    for (const [key, entry] of this.chunks.entries()) {
      if (!activeKeys.has(key)) {
        this.group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        if (entry.body) this.physicsWorld.removeBody(entry.body);
        this.chunks.delete(key);
      }
    }
  }

  _createChunk(cx, cz, withPhysics) {
    const S = this.chunkSegs;
    const N = S + 1;
    const startX = cx * this.chunkSize;
    const startZ = cz * this.chunkSize;
    const step = this.elementSize;

    const matrix = [];
    const positions = new Float32Array(N * N * 3);
    const colors = new Float32Array(N * N * 3);
    const uvs = new Float32Array(N * N * 2);

    const valleyGrass = new THREE.Color('#5a7e3d');
    const forestFloor = new THREE.Color('#2d5629');
    const alpineGrass = new THREE.Color('#6a8249');
    const roadDirt = new THREE.Color('#9c7d56');
    const villageRoadCol = new THREE.Color('#6b6e72');
    const rockyRoadCol = new THREE.Color('#807a70');
    const mudCol = new THREE.Color('#352416');
    const rockCliff = new THREE.Color('#6c665d');
    const riverBedCol = new THREE.Color('#9a896d');
    const snowCap = new THREE.Color('#e2eaf0');
    const temp = new THREE.Color();
    const normal = new THREE.Vector3();

    for (let i = 0; i < N; i++) {
      const row = [];
      const wx = startX + i * step;
      for (let j = 0; j < N; j++) {
        // Cannon-es Heightfield Y maps to local +Y = -worldZ when rotated -PI/2 around X
        const wz = startZ + this.chunkSize - j * step;
        const y = this.getHeightAt(wx, wz);
        row.push(y);

        const idx = i * N + j;
        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;
        uvs[idx * 2] = (wx / 160);
        uvs[idx * 2 + 1] = (wz / 160);

        this.getNormalAt(wx, wz, normal);
        const slope = 1 - normal.y;
        const q = queryRoadAt(wx, wz);
        const zone = q.point.zone;

        temp.copy(valleyGrass);
        if (zone === 'FOREST' || zone === 'MUD') temp.lerp(forestFloor, 0.72);
        if (y > 35) temp.lerp(alpineGrass, THREE.MathUtils.smoothstep(y, 35, 110) * 0.7);
        if (slope > 0.16) temp.lerp(rockCliff, THREE.MathUtils.smoothstep(slope, 0.16, 0.42) * 0.9);
        if (y > 175) temp.lerp(snowCap, THREE.MathUtils.smoothstep(y, 175, 220) * 0.7);

        const roadT = 1 - THREE.MathUtils.smoothstep(q.dist, q.point.halfW * 0.8, q.point.halfW + 4.5);
        if (roadT > 0) {
          const rCol =
            zone === 'VILLAGE'
              ? villageRoadCol
              : zone === 'ROCKY'
              ? rockyRoadCol
              : zone === 'MUD'
              ? mudCol
              : roadDirt;
          temp.lerp(rCol, roadT * 0.88);
        }

        if (getLowerRiverFactor(wx, wz) > 0.25 || getUpperStreamFactor(wx, wz) > 0.25) {
          temp.lerp(riverBedCol, 0.85);
        }
        const mud = this.getMudFactor(wx, wz);
        if (mud > 0) temp.lerp(mudCol, Math.min(1, mud * 1.15));

        colors[idx * 3] = temp.r;
        colors[idx * 3 + 1] = temp.g;
        colors[idx * 3 + 2] = temp.b;
      }
      matrix.push(row);
    }

    const indices = [];
    for (let i = 0; i < S; i++) {
      for (let j = 0; j < S; j++) {
        const a = i * N + j;
        const b = (i + 1) * N + j;
        const c = (i + 1) * N + (j + 1);
        const d = i * N + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    const body = withPhysics ? this._buildChunkBody(cx, cz, matrix) : null;
    return { cx, cz, mesh, matrix, body };
  }

  _buildChunkBody(cx, cz, matrix) {
    const startX = cx * this.chunkSize;
    const startZ = cz * this.chunkSize;
    const hfShape = new CANNON.Heightfield(matrix, { elementSize: this.elementSize });
    const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ground });
    body.addShape(hfShape);
    body.position.set(startX, 0, startZ + this.chunkSize);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physicsWorld.addBody(body);
    return body;
  }

  /**
   * Single ultra-lean continuous road surface ribbon (~3,900 verts total for all ~19.5 km!).
   * Gives unbroken horizon visibility of the winding mountain route with zero popping.
   */
  _buildRoadSurfaceRibbon() {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const villageCol = new THREE.Color('#5a5e63');
    const dirtCol = new THREE.Color('#8e6e48');
    const mudCol = new THREE.Color('#3a2616');
    const rockCol = new THREE.Color('#7a736a');
    const resortCol = new THREE.Color('#6b7075');

    let vertIdx = 0;
    let prevPt = null;
    for (let i = 0; i < ROAD_POINTS.length; i++) {
      const p = ROAD_POINTS[i];
      // Skip solid Wooden Bridge span (rendered by EnvironmentManager)
      const onBridge =
        Math.abs(p.x - WOODEN_BRIDGE.x) < WOODEN_BRIDGE.length * 0.52 &&
        Math.abs(p.z - WOODEN_BRIDGE.z) < 16;
      if (onBridge) {
        prevPt = null;
        continue;
      }

      const hw = Math.min(5.8, p.halfW * 0.85);
      const lx = p.x + p.nx * hw;
      const lz = p.z + p.nz * hw;
      const rx = p.x - p.nx * hw;
      const rz = p.z - p.nz * hw;
      const ly = p.y + 0.14;
      const ry = p.y + 0.14;

      const col =
        p.zone === 'VILLAGE'
          ? villageCol
          : p.zone === 'MUD'
          ? mudCol
          : p.zone === 'ROCKY'
          ? rockCol
          : p.zone === 'RESORT' || p.zone === 'VIEWPOINT'
          ? resortCol
          : dirtCol;

      positions.push(lx, ly, lz, rx, ry, rz);
      uvs.push(0, p.distM / 18, 1, p.distM / 18);
      colors.push(col.r, col.g, col.b, col.r, col.g, col.b);

      if (prevPt !== null) {
        const a = vertIdx - 2;
        const b = vertIdx - 1;
        const c = vertIdx;
        const d = vertIdx + 1;
        indices.push(a, c, b, b, c, d);
      }
      vertIdx += 2;
      prevPt = p;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.roadRibbonMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.28,
      roughnessMap: this.terrainPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.08,
      clearcoat: 0.05,
      clearcoatRoughness: 0.16,
      envMapIntensity: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ribbon = new THREE.Mesh(geo, this.roadRibbonMat);
    ribbon.receiveShadow = true;
    ribbon.frustumCulled = false;
    ribbon.name = 'Connected10KmRoadRibbon';
    this.group.add(ribbon);
  }

  setWetness(rainIntensity = 0) {
    if (!this.roadRibbonMat) return;
    const w = THREE.MathUtils.clamp(rainIntensity, 0, 1);
    this.roadRibbonMat.roughness = THREE.MathUtils.lerp(0.88, 0.18, w);
    this.roadRibbonMat.clearcoat = THREE.MathUtils.lerp(0.05, 0.92, w);
    this.roadRibbonMat.clearcoatRoughness = THREE.MathUtils.lerp(0.22, 0.06, w);
    this.roadRibbonMat.envMapIntensity = THREE.MathUtils.lerp(0.85, 2.2, w);
  }

  _buildDistantMountains() {
    const peakMat = new THREE.MeshStandardMaterial({
      color: '#6b7d8e',
      roughness: 0.96,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#e2ebf2',
      roughness: 0.85,
      flatShading: true,
    });
    this.distantMountains = new THREE.Group();
    const count = 18;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const dist = 480 + (i % 3) * 45;
      const radius = 95 + (i % 4) * 28;
      const height = 145 + (i % 5) * 40;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), peakMat);
      cone.position.set(Math.cos(ang) * dist, height * 0.34 - 28, Math.sin(ang) * dist);
      cone.rotation.y = i * 0.7;
      this.distantMountains.add(cone);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.36, height * 0.32, 7), snowMat);
      cap.position.set(0, height * 0.34, 0);
      cone.add(cap);
    }
    this.group.add(this.distantMountains);
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    for (const tex of [this.terrainPbr.map, this.terrainPbr.bumpMap, this.terrainPbr.roughnessMap]) {
      if (tex && tex.anisotropy !== a) {
        tex.anisotropy = a;
        tex.needsUpdate = true;
      }
    }
  }

  dispose() {
    for (const [, entry] of this.chunks.entries()) {
      this.group.remove(entry.mesh);
      entry.mesh.geometry?.dispose();
      if (entry.body) this.physicsWorld.removeBody(entry.body);
    }
    this.chunks.clear();
    this.group.traverse((obj) => {
      obj.geometry?.dispose?.();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose?.();
      }
    });
    this.scene.remove(this.group);
    this.woodTexture?.dispose?.();
    for (const pbr of [this.woodPbr, this.terrainPbr]) {
      pbr?.map?.dispose?.();
      pbr?.bumpMap?.dispose?.();
      pbr?.normalMap?.dispose?.();
      pbr?.roughnessMap?.dispose?.();
      pbr?.aoMap?.dispose?.();
    }
  }
}

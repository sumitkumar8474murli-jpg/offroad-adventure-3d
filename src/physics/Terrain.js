import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTerrainPbrSet, createWoodPbrSet } from '../graphics/PbrTextures.js';
import {
  WORLD_SIZE,
  WORLD_HALF,
  WATER_LEVEL,
  UPPER_WATER_LEVEL,
  MUD_PATCHES,
  FLAT_TERRACES,
  WOODEN_BRIDGE,
  ROAD_POINTS,
  getLowerRiverFactor,
  getUpperStreamFactor,
  queryRoadAt,
} from '../world/Level1WorldData.js';

export { WATER_LEVEL, UPPER_WATER_LEVEL, MUD_PATCHES };
export const ICE_PATCHES = [];

/**
 * Combined analytical 0..1 water channel factor (lower Flowing River or upper Shallow Crossing).
 */
export function getWaterChannelFactor(x, z) {
  return Math.max(getLowerRiverFactor(x, z), getUpperStreamFactor(x, z));
}

/**
 * Weathered wooden plank texture for ramps and bridges.
 */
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
    const hueShift = (Math.random() - 0.5) * 18;
    ctx.fillStyle = `rgb(${128 + hueShift}, ${92 + hueShift * 0.7}, ${58 + hueShift * 0.5})`;
    ctx.fillRect(0, y + 2, 512, plankH - 4);

    for (let g = 0; g < 36; g++) {
      const gy = y + 3 + Math.random() * (plankH - 6);
      const alpha = 0.06 + Math.random() * 0.1;
      ctx.strokeStyle = Math.random() > 0.4 ? `rgba(48,30,16,${alpha})` : `rgba(182,138,94,${alpha})`;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(512, gy + (Math.random() - 0.5) * 6);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(30, 18, 10, 0.75)';
    ctx.fillRect(0, y, 512, 3);
    ctx.fillStyle = 'rgba(62, 48, 36, 0.18)';
    ctx.fillRect(90, y + 2, 95, plankH - 4);
    ctx.fillRect(325, y + 2, 95, plankH - 4);
  }

  ctx.fillStyle = 'rgba(235, 168, 42, 0.72)';
  ctx.fillRect(0, 0, 26, 512);
  ctx.fillRect(486, 0, 26, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Continuous 520x520m heightfield terrain for Level 1: THE GREAT MOUNTAIN JOURNEY.
 * Connects all 15 locations along one smooth drivable spline road with zero gaps or jumps.
 */
export class Terrain {
  /**
   * @param {THREE.Scene} scene
   * @param {import('./PhysicsWorld.js').PhysicsWorld} physicsWorld
   */
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    this.size = WORLD_SIZE;
    this.segments = 136; // 137x137 vertices -> ~3.82m grid spacing (smooth & mobile friendly)
    this.gridCount = this.segments + 1;
    this.elementSize = this.size / this.segments;
    this.halfSize = WORLD_HALF;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.woodTexture = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.terrainPbr = createTerrainPbrSet();
    this.terrainPbr.map.repeat.set(34, 34);
    this.terrainPbr.bumpMap.repeat.set(34, 34);
    this.terrainPbr.roughnessMap.repeat.set(34, 34);
    this.ramps = [];
    this.waterLevel = WATER_LEVEL;
    this.upperWaterLevel = UPPER_WATER_LEVEL;

    this._buildHeightfield();
    this._buildMudPuddles();
    this._buildRoadSurfaceRibbon();
    this._buildDistantMountains();
  }

  /**
   * Returns named location/biome label for HUD badge.
   */
  getZoneAt(x, z) {
    const q = queryRoadAt(x, z);
    if (q.dist < 18) {
      return q.point.zone;
    }
    if (getLowerRiverFactor(x, z) > 0.25 || getUpperStreamFactor(x, z) > 0.25) {
      return 'RIVER';
    }
    if (x < -30 && z < -90) return 'VILLAGE';
    if (x > 25 && z < -10) return 'FOREST';
    if (z > 40) return 'MOUNTAIN';
    if (x < -100 && z < 10) return 'RESORT';
    return 'VALLEY';
  }

  getSandFactor() {
    return 0;
  }

  getIceFactor() {
    return 0;
  }

  /**
   * Returns 0..1 indicating how deeply (x, z) sits inside a Muddy Road bog patch.
   */
  getMudFactor(x, z) {
    let maxFactor = 0;
    for (const p of MUD_PATCHES) {
      const dx = x - p.x;
      const dz = z - p.z;
      const cos = Math.cos(-p.rotation);
      const sin = Math.sin(-p.rotation);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const normDist = Math.hypot(lx / p.rx, lz / p.rz);
      if (normDist < 1.0) {
        const t = 1.0 - normDist;
        const factor = THREE.MathUtils.smoothstep(t, 0.0, 0.45) * p.depth;
        if (factor > maxFactor) maxFactor = factor;
      }
    }
    return maxFactor;
  }

  /**
   * Returns shallow water depth in meters at (x, z) for BOTH the lower Flowing River
   * and the upper Shallow River Crossing (returns 0 when driving on the elevated Wooden Bridge).
   */
  getWaterDepth(x, z, worldY = null) {
    const upper = getUpperStreamFactor(x, z);
    if (upper > 0.15) {
      const h = this.getHeightAt(x, z);
      if (worldY !== null && worldY > UPPER_WATER_LEVEL + 0.9) return 0;
      return Math.max(0, UPPER_WATER_LEVEL - h);
    }

    const lower = getLowerRiverFactor(x, z);
    if (lower > 0.15) {
      if (worldY !== null && worldY > WATER_LEVEL + 0.85) return 0; // On Wooden Bridge deck
      const h = this.getHeightAt(x, z);
      return Math.max(0, WATER_LEVEL - h);
    }
    return 0;
  }

  /**
   * Returns 0..1 indicating proximity to the connected 15-location spline road.
   */
  getTrailFactor(x, z) {
    const q = queryRoadAt(x, z);
    const hw = q.point.halfW;
    return 1 - THREE.MathUtils.smoothstep(q.dist, hw * 0.82, hw + 4.2);
  }

  /**
   * Continuous analytical heightfield shared identically by Three.js mesh and Cannon-es Heightfield.
   */
  getHeightAt(x, z) {
    // 1. Base scenic rolling valley -> rising mountain slope north & west
    const northRise = THREE.MathUtils.smoothstep(z, -25, 145) * 18.5;
    const westPlateau =
      THREE.MathUtils.smoothstep(-x, 95, 175) *
      THREE.MathUtils.smoothstep(z, -78, -5) *
      (1 - THREE.MathUtils.smoothstep(z, 35, 95)) *
      15.5;

    let h =
      2.1 +
      northRise +
      westPlateau +
      Math.sin(x * 0.022) * Math.cos(z * 0.021) * 2.2 +
      Math.sin(x * 0.048 + 0.9) * Math.cos(z * 0.042 - 0.5) * 0.95;

    // Dramatic alpine backdrop peak behind the Viewpoint & Waterfall cliff
    const northPeak = Math.hypot((x - 10) / 85, (z - 195) / 60);
    if (northPeak < 1.35) {
      h += Math.pow(Math.max(0, 1 - northPeak / 1.35), 1.45) * 28;
    }

    // Waterfall cliff at east side of lower river plunge pool (x≈18, z≈-158)
    const wfCliff = Math.hypot((x - 18) / 22, (z + 184) / 20);
    if (wfCliff < 1.3) {
      h += Math.pow(Math.max(0, 1 - wfCliff / 1.3), 1.4) * 19.5;
    }

    // 2. Flatten plazas for Village Garage, Market, Houses, Rest Area, Viewpoint, Resort & Final Parking
    for (const t of FLAT_TERRACES) {
      const nd = Math.hypot((x - t.x) / t.rx, (z - t.z) / t.rz);
      if (nd < 1.0 + t.blend / Math.min(t.rx, t.rz)) {
        const w = 1 - THREE.MathUtils.smoothstep(nd, 0.72, 1.0 + t.blend / Math.min(t.rx, t.rz));
        h = THREE.MathUtils.lerp(h, t.y, w);
      }
    }

    // 3. Carve exact continuous drivable road bed along all 15 locations
    const q = queryRoadAt(x, z);
    const hw = q.point.halfW;
    const roadBlend = 1 - THREE.MathUtils.smoothstep(q.dist, hw + 1.8, hw + 13.5);
    if (roadBlend > 0) {
      // Keep mountain outer embankments sculpted smoothly without walls blocking the road
      h = THREE.MathUtils.lerp(h, q.point.y, roadBlend * 0.96);
    }

    // 4. Carve subtle Muddy Road bog depressions (Location 8)
    const mud = this.getMudFactor(x, z);
    if (mud > 0) {
      h -= mud * 0.34;
    }

    // 5. Carve Lower Flowing River channel cleanly beneath the Wooden Bridge (y=0.35 bed < 1.6 water)
    const lowerRiver = getLowerRiverFactor(x, z);
    if (lowerRiver > 0) {
      const bedY = WATER_LEVEL - 1.25;
      h = THREE.MathUtils.lerp(h, bedY, lowerRiver);
    }

    // 6. Carve Upper Shallow River Crossing basin cleanly at Location 12 (bed ~11.35 < 11.95 water)
    const upperStream = getUpperStreamFactor(x, z);
    if (upperStream > 0) {
      const bedY = UPPER_WATER_LEVEL - 0.62;
      h = THREE.MathUtils.lerp(h, bedY, upperStream);
    }

    // 7. Natural outer mountain canyon walls keeping vehicles safely inside the 520x520m world
    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    if (edgeDist > this.halfSize - 36) {
      const t = THREE.MathUtils.clamp((edgeDist - (this.halfSize - 36)) / 36, 0, 1);
      h += t * t * 32.0;
    }

    return h;
  }

  getNormalAt(x, z, out = new THREE.Vector3()) {
    const e = 0.85;
    const hL = this.getHeightAt(x - e, z);
    const hR = this.getHeightAt(x + e, z);
    const hD = this.getHeightAt(x, z - e);
    const hU = this.getHeightAt(x, z + e);
    return out.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  _buildHeightfield() {
    const N = this.gridCount;
    const matrix = [];
    const positions = new Float32Array(N * N * 3);
    const colors = new Float32Array(N * N * 3);
    const uvs = new Float32Array(N * N * 2);

    const valleyGrass = new THREE.Color('#5a7e3d');
    const forestFloor = new THREE.Color('#325b2d');
    const alpineGrass = new THREE.Color('#6a8249');
    const roadDirt = new THREE.Color('#9c7d56');
    const villageRoadCol = new THREE.Color('#6e706d');
    const rockyRoadCol = new THREE.Color('#827c72');
    const mudCol = new THREE.Color('#362516');
    const rockCliff = new THREE.Color('#6e685f');
    const riverBedCol = new THREE.Color('#9a896d');
    const resortGrass = new THREE.Color('#4f7842');
    const snowCap = new THREE.Color('#e2eaf0');
    const temp = new THREE.Color();
    const normal = new THREE.Vector3();

    for (let i = 0; i < N; i++) {
      const row = [];
      const wx = -this.halfSize + i * this.elementSize;
      for (let j = 0; j < N; j++) {
        const wz = this.halfSize - j * this.elementSize;
        const y = this.getHeightAt(wx, wz);
        row.push(y);

        const idx = i * N + j;
        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;
        uvs[idx * 2] = i / this.segments;
        uvs[idx * 2 + 1] = j / this.segments;

        this.getNormalAt(wx, wz, normal);
        const slope = 1 - normal.y;
        const q = queryRoadAt(wx, wz);
        const zone = q.point.zone;

        // Lush sunny morning base tint
        temp.copy(valleyGrass);
        if (wx > 25 && wz < 25) temp.lerp(forestFloor, 0.72);
        if (wz > 20) temp.lerp(alpineGrass, THREE.MathUtils.smoothstep(wz, 20, 95) * 0.65);
        if (wx < -110 && wz > -75 && wz < 10) temp.lerp(resortGrass, 0.7);

        // Exposed rock on steeper mountain slopes
        if (slope > 0.16) {
          temp.lerp(rockCliff, THREE.MathUtils.smoothstep(slope, 0.16, 0.42) * 0.92);
        }

        // High distant mountain ridge dusting
        if (y > 30) {
          temp.lerp(snowCap, THREE.MathUtils.smoothstep(y, 30, 42) * 0.75);
        }

        // Road surface coloring matched to location zone
        const roadT = 1 - THREE.MathUtils.smoothstep(q.dist, q.point.halfW * 0.75, q.point.halfW + 3.8);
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

        // River beds
        if (getLowerRiverFactor(wx, wz) > 0.25 || getUpperStreamFactor(wx, wz) > 0.25) {
          temp.lerp(riverBedCol, 0.82);
        }

        // Muddy road patches
        const mud = this.getMudFactor(wx, wz);
        if (mud > 0) {
          temp.lerp(mudCol, Math.min(1, mud * 1.15));
        }

        const grain = Math.sin(wx * 0.29) * Math.cos(wz * 0.25) * 0.022;
        colors[idx * 3] = THREE.MathUtils.clamp(temp.r + grain, 0, 1);
        colors[idx * 3 + 1] = THREE.MathUtils.clamp(temp.g + grain, 0, 1);
        colors[idx * 3 + 2] = THREE.MathUtils.clamp(temp.b + grain * 0.9, 0, 1);
      }
      matrix.push(row);
    }

    const indices = [];
    for (let i = 0; i < N - 1; i++) {
      for (let j = 0; j < N - 1; j++) {
        const a = i * N + j;
        const b = (i + 1) * N + j;
        const c = (i + 1) * N + (j + 1);
        const d = i * N + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.48,
      roughnessMap: this.terrainPbr.roughnessMap,
      roughness: 0.93,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    mesh.name = 'Level1MountainTerrain';
    this.group.add(mesh);

    const hfShape = new CANNON.Heightfield(matrix, { elementSize: this.elementSize });
    const hfBody = new CANNON.Body({
      mass: 0,
      material: this.physicsWorld.materials.ground,
    });
    hfBody.addShape(hfShape);
    hfBody.position.set(-this.halfSize, 0, this.halfSize);
    hfBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physicsWorld.addBody(hfBody);
    this.terrainBody = hfBody;
  }

  /**
   * Subtle PBR road ribbon hugging the exact terrain surface across all 15 locations
   * so drivers always see a super crisp continuous drivable path (skips wooden bridge span).
   */
  _buildRoadSurfaceRibbon() {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const villageCol = new THREE.Color('#5a5e63');
    const dirtCol = new THREE.Color('#8e6e48');
    const mudCol = new THREE.Color('#3b2716');
    const rockCol = new THREE.Color('#777168');
    const resortCol = new THREE.Color('#6b7075');

    let vertIdx = 0;
    let prevPt = null;
    for (let i = 0; i < ROAD_POINTS.length; i++) {
      const p = ROAD_POINTS[i];
      // Leave clean gap across the Wooden Bridge (EnvironmentManager renders solid deck + ramps!)
      const onBridge = Math.abs(p.x - WOODEN_BRIDGE.x) < 16 && Math.abs(p.z - WOODEN_BRIDGE.z) < 9;
      if (onBridge) {
        prevPt = null;
        continue;
      }
      // Also leave clean water visibility right through the Shallow River Crossing ford
      const inFord = getUpperStreamFactor(p.x, p.z) > 0.65;

      const hw = Math.min(4.6, p.halfW * 0.85);
      const lx = p.x + p.nx * hw;
      const lz = p.z + p.nz * hw;
      const rx = p.x - p.nx * hw;
      const rz = p.z - p.nz * hw;
      const ly = this.getHeightAt(lx, lz) + 0.08;
      const ry = this.getHeightAt(rx, rz) + 0.08;

      const col =
        inFord
          ? new THREE.Color('#8f8470')
          : p.zone === 'VILLAGE'
          ? villageCol
          : p.zone === 'MUD'
          ? mudCol
          : p.zone === 'ROCKY'
          ? rockCol
          : p.zone === 'RESORT' || p.zone === 'VIEWPOINT'
          ? resortCol
          : dirtCol;

      positions.push(lx, ly, lz, rx, ry, rz);
      uvs.push(0, p.t * 90, 1, p.t * 90);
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

    this.roadRibbonMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.18,
      roughness: 0.9,
      metalness: 0.05,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ribbon = new THREE.Mesh(geo, this.roadRibbonMat);
    ribbon.receiveShadow = true;
    ribbon.name = 'ConnectedRoadRibbon';
    this.group.add(ribbon);
  }

  _buildMudPuddles() {
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: '#2a1c10',
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
      transparent: true,
      opacity: 0.72,
    });

    for (const p of MUD_PATCHES) {
      const centerY = this.getHeightAt(p.x, p.z);
      const puddleGeo = new THREE.CircleGeometry(1, 28);
      puddleGeo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(puddleGeo, puddleMat);
      mesh.position.set(p.x, centerY + 0.16, p.z);
      mesh.scale.set(p.rx * 0.78, 1, p.rz * 0.78);
      mesh.rotation.y = p.rotation;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  /**
   * Monumental distant mountain ring surrounding the valley for breathtaking horizon scale.
   */
  _buildDistantMountains() {
    const peakMat = new THREE.MeshStandardMaterial({
      color: '#6b7884',
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: '#dde6ee',
      roughness: 0.86,
      flatShading: true,
    });
    const mtnGroup = new THREE.Group();
    const count = 18;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const dist = 315 + (i % 3) * 28;
      const radius = 58 + (i % 4) * 18;
      const height = 75 + (i % 5) * 22;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 7), peakMat);
      cone.position.set(Math.cos(ang) * dist, height * 0.36 - 12, Math.sin(ang) * dist);
      cone.rotation.y = i * 0.7;
      mtnGroup.add(cone);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.36, height * 0.32, 7), snowMat);
      cap.position.set(0, height * 0.34, 0);
      cone.add(cap);
    }
    this.group.add(mtnGroup);
  }

  /**
   * Updates texture anisotropy for crisp 4K-style detail on ULTRA / ULTRA-HIGH presets.
   */
  setTextureAnisotropy(aniso = 4) {
    const maxA = Math.max(1, aniso);
    for (const tex of [
      this.terrainPbr.map,
      this.terrainPbr.bumpMap,
      this.terrainPbr.roughnessMap,
      this.woodPbr.map,
    ]) {
      if (tex && tex.anisotropy !== maxA) {
        tex.anisotropy = maxA;
        tex.needsUpdate = true;
      }
    }
  }
}

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { createTerrainPbrSet, createWoodPbrSet } from '../graphics/PbrTextures.js';

/**
 * Water surface elevation shared between Terrain depression, EnvironmentManager water planes,
 * and JeepVehicle shallow-water splash physics.
 */
export const WATER_LEVEL = -0.35;

/**
 * Mud patch definitions across the Village Trail & Dense Jungle zone.
 */
export const MUD_PATCHES = [
  // Starter mud bog near the Village Hub
  { x: 16, z: 34, rx: 11, rz: 13, rotation: 0.25, depth: 0.92 },
  // Dense Jungle (SW) deep mud tracks
  { x: -48, z: -56, rx: 15, rz: 13, rotation: -0.3, depth: 1.0 },
  { x: -88, z: -78, rx: 18, rz: 14, rotation: 0.2, depth: 1.0 },
  { x: -116, z: -42, rx: 13, rz: 16, rotation: -0.45, depth: 0.95 },
  { x: -64, z: -114, rx: 16, rz: 12, rotation: 0.15, depth: 0.95 },
  // Valley edge mud pocket
  { x: -18, z: 74, rx: 11, rz: 10, rotation: -0.25, depth: 0.85 },
];

/**
 * Slippery ice sheet definitions inside the Snow Peak (NE) zone.
 */
export const ICE_PATCHES = [
  { x: 76, z: 78, rx: 22, rz: 18, rotation: 0.22 },
  { x: 118, z: 104, rx: 24, rz: 16, rotation: -0.3 },
  { x: 56, z: 118, rx: 16, rz: 14, rotation: 0.45 },
];

/**
 * Scenic Lake basin centered inside the River Valley (SE).
 */
export const LAKE_CENTER = { x: 86, z: -64, rx: 32, rz: 24 };

/**
 * Analytical river centerline running East-West across the southern half of the map.
 */
export function getRiverCenterZ(x) {
  return -58 + Math.sin(x * 0.03) * 14;
}

/**
 * Returns 0..1 indicating river/lake water presence at (x, z).
 */
export function getWaterChannelFactor(x, z) {
  // Scenic SE Lake
  const lx = (x - LAKE_CENTER.x) / LAKE_CENTER.rx;
  const lz = (z - LAKE_CENTER.z) / LAKE_CENTER.rz;
  const lakeDist = Math.hypot(lx, lz);
  const lakeFactor = lakeDist < 1.25 ? 1 - THREE.MathUtils.smoothstep(lakeDist, 0.72, 1.25) : 0;

  // Winding River feeding into the lake & continuing west past the Village bridge
  let riverFactor = 0;
  if (x > -24 && x < 178) {
    const rz = getRiverCenterZ(x);
    const halfWidth = 9.5 + Math.sin(x * 0.08) * 1.8;
    const d = Math.abs(z - rz);
    if (d < halfWidth + 7) {
      riverFactor = 1 - THREE.MathUtils.smoothstep(d, halfWidth * 0.65, halfWidth + 6.5);
    }
    // Fade neatly at west and east ends
    riverFactor *= THREE.MathUtils.smoothstep(x, -24, -6);
    riverFactor *= 1 - THREE.MathUtils.smoothstep(x, 152, 178);
  }

  return Math.max(lakeFactor, riverFactor);
}

/**
 * Seamless procedural ground grain texture so terrain feels gritty and organic.
 */
function createGroundDetailTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 2.2 + 0.5;
    const shade = 175 + Math.floor(Math.random() * 68) - 34;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.08 + Math.random() * 0.14})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 220; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() * 14 + 5;
    const dark = Math.random() > 0.5 ? 145 : 235;
    ctx.fillStyle = `rgba(${dark},${dark},${dark},0.06)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 42);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Weathered wooden plank texture for jump ramps and bridges.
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
 * Generates a rustic start banner texture with clean horizontal padding.
 */
function createBannerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#202327';
  ctx.fillRect(0, 0, 768, 160);
  ctx.fillStyle = '#e59a28';
  ctx.fillRect(0, 0, 768, 12);
  ctx.fillRect(0, 148, 768, 12);
  ctx.fillStyle = 'rgba(229, 154, 40, 0.35)';
  ctx.fillRect(22, 28, 6, 104);
  ctx.fillRect(740, 28, 6, 104);

  ctx.fillStyle = '#f7f4ee';
  ctx.font = '900 46px "Arial Narrow", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFROAD ADVENTURE 3D', 384, 68, 670);

  ctx.fillStyle = '#e59a28';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('OPEN WORLD 4×4', 384, 114, 620);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Expanded 420×420m open-world heightfield terrain with 5 interconnected biomes:
 * Village Hub, Rocky Mountains (NW), Snow Peak (NE), Dense Jungle (SW), and River Valley (SE).
 */
export class Terrain {
  /**
   * @param {THREE.Scene} scene
   * @param {import('./PhysicsWorld.js').PhysicsWorld} physicsWorld
   */
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;

    this.size = 420;
    this.segments = 112; // 113x113 vertices -> 3.75m grid spacing (smooth & fast on mobile)
    this.gridCount = this.segments + 1;
    this.elementSize = this.size / this.segments;
    this.halfSize = this.size / 2;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.woodTexture = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.groundTexture = createGroundDetailTexture();
    this.terrainPbr = createTerrainPbrSet();
    this.ramps = [];
    this.waterLevel = WATER_LEVEL;

    this._buildHeightfield();
    this._buildMudPuddles();
    this._buildRamps();
    this._buildStartGate();
  }

  /**
   * Identifies the named biome/zone for HUD badges and flora placement.
   */
  getZoneAt(x, z) {
    if (Math.hypot(x, z) < 34) return 'VILLAGE';
    if (this.getSandFactor(x, z) > 0.35) return 'DESERT';
    if (getWaterChannelFactor(x, z) > 0.25 || (x > 20 && z < -20 && z > -135)) return 'RIVER';
    if (x >= 18 && z >= 18) return 'SNOW PEAK';
    if (x <= -18 && z >= 18) return 'MOUNTAINS';
    if (x <= -18 && z <= -18) return 'JUNGLE';
    return 'TRAIL';
  }

  /**
   * Returns 0..1 indicating Desert sand dune coverage across the East Valley & Southern Dunes.
   */
  getSandFactor(x, z) {
    // Primary East Desert Dunes band between Snow Peak (NE) and River/Lake (SE)
    const eastX = THREE.MathUtils.smoothstep(x, 30, 56);
    const eastZ =
      THREE.MathUtils.smoothstep(z, -30, -12) *
      (1 - THREE.MathUtils.smoothstep(z, 26, 46));
    const eastBand = eastX * eastZ;

    // Wide Southern Sand Basin below the river/lake
    const southX =
      THREE.MathUtils.smoothstep(x, -26, 6) *
      (1 - THREE.MathUtils.smoothstep(x, 148, 178));
    const southZ = 1 - THREE.MathUtils.smoothstep(z, -116, -94);
    const southBand = southX * southZ;

    return Math.max(eastBand, southBand);
  }

  /**
   * Returns 0..1 indicating how deeply (x, z) lies inside a mud patch.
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
   * Returns 0..1 indicating icy slipperiness in the Snow Peak biome.
   */
  getIceFactor(x, z, knownY = null) {
    let maxIce = 0;
    for (const p of ICE_PATCHES) {
      const dx = x - p.x;
      const dz = z - p.z;
      const cos = Math.cos(-p.rotation);
      const sin = Math.sin(-p.rotation);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const normDist = Math.hypot(lx / p.rx, lz / p.rz);
      if (normDist < 1.0) {
        const factor = THREE.MathUtils.smoothstep(1.0 - normDist, 0.0, 0.35);
        if (factor > maxIce) maxIce = factor;
      }
    }
    // High snow ridges also have a gentle icy sheen
    if (x > 34 && z > 34) {
      const y = knownY !== null ? knownY : this.getHeightAt(x, z);
      if (y > 9.5) {
        maxIce = Math.max(maxIce, THREE.MathUtils.smoothstep(y, 9.5, 14.5) * 0.45);
      }
    }
    return maxIce;
  }

  /**
   * Returns shallow water depth in meters at (x, z) (0 when dry).
   * Accounts for elevated bridges via optional vehicleY check.
   */
  getWaterDepth(x, z, worldY = null) {
    const channel = getWaterChannelFactor(x, z);
    if (channel <= 0.15) return 0;
    if (worldY !== null && worldY > WATER_LEVEL + 0.85) return 0; // On a bridge above water
    const h = this.getHeightAt(x, z);
    return Math.max(0, WATER_LEVEL - h);
  }

  /**
   * Returns 0..1 indicating whether (x, z) sits on the connecting dirt / village road network.
   */
  getTrailFactor(x, z) {
    let factor = 0;

    // 1. Main North-South Spine Road through Village Hub
    const spineX = Math.sin(z * 0.018) * 10;
    if (Math.abs(z) < 165) {
      factor = Math.max(factor, 1 - THREE.MathUtils.smoothstep(Math.abs(x - spineX), 4.6, 8.8));
    }

    // 2. East-West Cross Road connecting Jungle/Mountains side to River/Snow side
    const crossZ = Math.sin(x * 0.018) * 8;
    if (Math.abs(x) < 165) {
      factor = Math.max(factor, 1 - THREE.MathUtils.smoothstep(Math.abs(z - crossZ), 4.4, 8.5));
    }

    // 3. Outer Scenic Ring Road connecting all 4 biomes
    const ringRadius = Math.hypot(x / 108, z / 104);
    factor = Math.max(factor, (1 - THREE.MathUtils.smoothstep(Math.abs(ringRadius - 1.0), 0.045, 0.085)) * 0.94);

    // 4. Village Hub clearing around (0, 0)
    const hubDist = Math.hypot(x, z);
    factor = Math.max(factor, 1 - THREE.MathUtils.smoothstep(hubDist, 14, 26));

    return THREE.MathUtils.clamp(factor, 0, 1);
  }

  /**
   * Continuous analytical heightfield shared identically by Three.js mesh & Cannon-es Heightfield.
   */
  getHeightAt(x, z) {
    // 1. Flat Village Hub clearing around spawn (0, 0)
    const spawnDist = Math.hypot(x, z - 2);
    const spawnFlatten = THREE.MathUtils.smoothstep(spawnDist, 14, 34);

    // 2. Base rolling off-road undulations
    let h =
      Math.sin(x * 0.022) * Math.cos(z * 0.022) * 2.4 +
      Math.sin(x * 0.048 + 1.1) * Math.sin(z * 0.042 + 0.5) * 1.15;

    // 3. Rocky Mountains Zone (NW: x < -20, z > 20)
    const nwWeight =
      THREE.MathUtils.smoothstep(-x, 12, 52) * THREE.MathUtils.smoothstep(z, 12, 52);
    if (nwWeight > 0) {
      const peaks =
        Math.abs(Math.sin(x * 0.036 + 0.4)) * Math.abs(Math.cos(z * 0.034 - 0.3)) * 12.5 +
        Math.sin(x * 0.075) * Math.cos(z * 0.07) * 2.8;
      h += nwWeight * (peaks + 2.8);
    }

    // 4. Snow Peak Zone (NE: x > 20, z > 20)
    const neWeight =
      THREE.MathUtils.smoothstep(x, 12, 52) * THREE.MathUtils.smoothstep(z, 12, 52);
    if (neWeight > 0) {
      const alpine =
        Math.sin(x * 0.024 - 0.3) * Math.sin(z * 0.024 - 0.2) * 9.5 + 5.2;
      h += neWeight * alpine;
    }

    // 5. Dense Jungle Zone (SW: x < -20, z < -20) — lower lush basin with fun rollers
    const swWeight =
      THREE.MathUtils.smoothstep(-x, 14, 48) * THREE.MathUtils.smoothstep(-z, 14, 48);
    if (swWeight > 0) {
      h += swWeight * (Math.sin(x * 0.05) * Math.cos(z * 0.055) * 1.65 - 0.35);
    }

    // 6. Desert Dunes Zone (East Valley & South Basin) — smooth wind-swept golden dunes
    const sandW = this.getSandFactor(x, z);
    if (sandW > 0) {
      const dunes =
        Math.sin(x * 0.085 + Math.cos(z * 0.05) * 1.2) * 2.35 +
        Math.cos(z * 0.075 - x * 0.03) * 1.1;
      h += sandW * (dunes + 0.6);
    }

    // Gently flatten roads so driving between biomes feels smooth & deliberate
    const trail = this.getTrailFactor(x, z);
    if (trail > 0) {
      const roadMax = x > 18 && z > 18 ? 6.5 : x < -18 && z > 18 ? 5.8 : 2.6;
      const clamped = Math.min(h, roadMax);
      h = THREE.MathUtils.lerp(h, clamped, trail * 0.72);
    }

    // Flatten Village Hub & Hero Ramp approach corridor (z = 12..62)
    h *= spawnFlatten;
    const rampCorridor =
      (1 - THREE.MathUtils.smoothstep(Math.abs(x + 2), 6, 14)) *
      THREE.MathUtils.smoothstep(z, 10, 18) *
      (1 - THREE.MathUtils.smoothstep(z, 54, 68));
    h *= 1 - rampCorridor * 0.85;

    // Flatten slippery ice lakes inside Snow Peak so players can spin/drift cleanly
    const ice = this.getIceFactor(x, z, h);
    if (ice > 0.25 && x > 42 && z > 52) {
      h = THREE.MathUtils.lerp(h, Math.min(h, 5.2), ice * 0.65);
    }

    // Carve mud patch depressions
    const mud = this.getMudFactor(x, z);
    if (mud > 0) {
      h -= mud * 0.42;
    }

    // Carve River channel & scenic Lake basin (SE)
    const waterChan = getWaterChannelFactor(x, z);
    if (waterChan > 0) {
      const targetBed = WATER_LEVEL - 0.82; // shallow drivable river/lake (~0.8m deep)
      h = THREE.MathUtils.lerp(h, targetBed, waterChan);
    }

    // Dramatic rocky cliff behind the Lake for the Waterfall (x≈124, z≈-68)
    const cliffDist = Math.hypot((x - 132) / 26, (z + 68) / 34);
    if (cliffDist < 1.35) {
      const cT = Math.pow(Math.max(0, 1 - cliffDist / 1.35), 1.45);
      h += cT * 19.5;
    }

    // Natural perimeter canyon/mountain walls keeping the Jeep inside the 420×420m world
    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    if (edgeDist > this.halfSize - 32) {
      const t = THREE.MathUtils.clamp((edgeDist - (this.halfSize - 32)) / 32, 0, 1);
      h += t * t * 24.0;
    }

    return h;
  }

  getNormalAt(x, z, out = new THREE.Vector3()) {
    const e = 0.8;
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

    const meadowColor = new THREE.Color('#648244');
    const dirtColor = new THREE.Color('#9f7e56');
    const rockColor = new THREE.Color('#777168');
    const rockDark = new THREE.Color('#5a554e');
    const snowColor = new THREE.Color('#e6edf2');
    const iceColor = new THREE.Color('#9fd3eb');
    const jungleGrass = new THREE.Color('#2d592d');
    const mudColor = new THREE.Color('#3b2a1c');
        const sandBed = new THREE.Color('#a8926d');
        const desertSand = new THREE.Color('#d8b06d');
        const desertDust = new THREE.Color('#bf8f54');
        const temp = new THREE.Color();
        const normal = new THREE.Vector3();

        for (let i = 0; i < N; i++) {
          const row = [];
          const worldX = -this.halfSize + i * this.elementSize;
          for (let j = 0; j < N; j++) {
            const worldZ = this.halfSize - j * this.elementSize;
            const y = this.getHeightAt(worldX, worldZ);
            row.push(y);

            const idx = i * N + j;
            positions[idx * 3] = worldX;
            positions[idx * 3 + 1] = y;
            positions[idx * 3 + 2] = worldZ;

            uvs[idx * 2] = i / this.segments;
            uvs[idx * 2 + 1] = j / this.segments;

            this.getNormalAt(worldX, worldZ, normal);
            const slope = 1 - normal.y;

            // Zone blending base colors
            temp.copy(meadowColor);

            // SW Dense Jungle deep emerald tint
            const jungleW = THREE.MathUtils.smoothstep(-worldX, 10, 46) * THREE.MathUtils.smoothstep(-worldZ, 10, 46);
            if (jungleW > 0) temp.lerp(jungleGrass, jungleW * 0.9);

            // NW Rocky Mountains slate granite tint
            const mountainW = THREE.MathUtils.smoothstep(-worldX, 14, 52) * THREE.MathUtils.smoothstep(worldZ, 14, 52);
            if (mountainW > 0) temp.lerp(rockColor, mountainW * 0.85);

            // NE Snow Peak crisp white snow tint
            const snowW = THREE.MathUtils.smoothstep(worldX, 14, 52) * THREE.MathUtils.smoothstep(worldZ, 14, 52);
            if (snowW > 0) temp.lerp(snowColor, snowW * 0.92);

            // Desert Dunes warm golden sand
            const sandW = this.getSandFactor(worldX, worldZ);
            if (sandW > 0) temp.lerp(desertSand, sandW * 0.96);

            // Dirt / Village / Dusty Desert road network
            const trail = this.getTrailFactor(worldX, worldZ);
            if (trail > 0) {
              const roadColor = sandW > 0.45 ? desertDust : snowW > 0.6 ? new THREE.Color('#b6c2cb') : dirtColor;
              temp.lerp(roadColor, trail * 0.86);
            }

            // Exposed steep rock faces across cliffs & mountains
            if (slope > 0.16 && sandW < 0.5) {
              temp.lerp(rockDark, THREE.MathUtils.smoothstep(slope, 0.16, 0.44) * 0.9);
            }

            // Slippery blue-white ice sheets on Snow Peak
            const ice = this.getIceFactor(worldX, worldZ, y);
            if (ice > 0) {
              temp.lerp(iceColor, Math.min(1, ice * 0.95));
            }

            // Riverbed sand beneath water surface
            if (y < WATER_LEVEL + 0.35) {
              temp.lerp(sandBed, THREE.MathUtils.smoothstep(WATER_LEVEL + 0.35 - y, 0, 0.9));
            }

        // Wet dark mud patches
        const mud = this.getMudFactor(worldX, worldZ);
        if (mud > 0) {
          temp.lerp(mudColor, Math.min(1, mud * 1.15));
        }

        // High mountain ridge snow-caps
        if (y > 14 && worldZ > 0) {
          temp.lerp(snowColor, THREE.MathUtils.smoothstep(y, 14, 21) * 0.8);
        }

        const micro = Math.sin(worldX * 0.31) * Math.cos(worldZ * 0.27) * 0.025;
        colors[idx * 3] = THREE.MathUtils.clamp(temp.r + micro, 0, 1);
        colors[idx * 3 + 1] = THREE.MathUtils.clamp(temp.g + micro, 0, 1);
        colors[idx * 3 + 2] = THREE.MathUtils.clamp(temp.b + micro * 0.9, 0, 1);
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

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.52,
      roughnessMap: this.terrainPbr.roughnessMap,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.68,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.name = 'OpenWorldTerrainMesh';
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

  _buildMudPuddles() {
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: '#2a1c10',
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
      transparent: true,
      opacity: 0.68,
    });

    for (const p of MUD_PATCHES) {
      const centerY = this.getHeightAt(p.x, p.z);
      const puddleGeo = new THREE.CircleGeometry(1, 32);
      puddleGeo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(puddleGeo, puddleMat);
      mesh.position.set(p.x, centerY + 0.18, p.z);
      mesh.scale.set(p.rx * 0.78, 1, p.rz * 0.78);
      mesh.rotation.y = p.rotation;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  _addRamp({ x, z, width, length, angle, yaw = 0, heightOffset = 0, doubleSided = false }) {
    this.ramps.push({ x, z, width, length: doubleSided ? length * 2.5 : length, yaw });
    const thickness = 1.6;
    const baseY = this.getHeightAt(x, z) + heightOffset;

    const geo = new THREE.BoxGeometry(width, thickness, length);
    const mat = new THREE.MeshStandardMaterial({
      map: this.woodPbr.map,
      bumpMap: this.woodPbr.bumpMap,
      bumpScale: 0.18,
      roughness: 0.84,
      metalness: 0.05,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-angle, yaw, 0, 'YXZ'));
    const centerY = baseY + Math.sin(angle) * (length * 0.5) - thickness * 0.52;
    mesh.position.set(x, centerY, z);
    mesh.quaternion.copy(quat);
    this.group.add(mesh);

    const body = new CANNON.Body({
      mass: 0,
      material: this.physicsWorld.materials.ramp,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
    body.position.set(x, centerY, z);
    body.quaternion.set(quat.x, quat.y, quat.z, quat.w);
    this.physicsWorld.addBody(body);

    const railGeo = new THREE.BoxGeometry(0.22, 0.34, length);
    const railMat = new THREE.MeshStandardMaterial({ color: '#d48d28', roughness: 0.6 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(side * (width / 2 - 0.14), thickness / 2 + 0.06, 0);
      mesh.add(rail);
    }

    if (doubleSided) {
      const topZ = Math.cos(angle) * (length * 0.5);
      const topY = baseY + Math.sin(angle) * length - 0.8;
      const deckLen = 8.5;
      const deckDirX = Math.sin(yaw);
      const deckDirZ = Math.cos(yaw);
      const dx = x + deckDirX * (topZ + deckLen * 0.45);
      const dz = z + deckDirZ * (topZ + deckLen * 0.45);
      const deckQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));

      const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(width, 1.6, deckLen), mat);
      deckMesh.position.set(dx, topY, dz);
      deckMesh.quaternion.copy(deckQuat);
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      this.group.add(deckMesh);

      const deckBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      deckBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, 0.8, deckLen / 2)));
      deckBody.position.set(dx, topY, dz);
      deckBody.quaternion.set(deckQuat.x, deckQuat.y, deckQuat.z, deckQuat.w);
      this.physicsWorld.addBody(deckBody);

      const exitX = x + deckDirX * (topZ * 2 + deckLen * 0.9);
      const exitZ = z + deckDirZ * (topZ * 2 + deckLen * 0.9);
      const exitQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(angle, yaw, 0, 'YXZ'));
      const exitMesh = new THREE.Mesh(geo, mat);
      exitMesh.position.set(exitX, centerY, exitZ);
      exitMesh.quaternion.copy(exitQuat);
      exitMesh.castShadow = true;
      exitMesh.receiveShadow = true;
      this.group.add(exitMesh);

      const exitBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      exitBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
      exitBody.position.set(exitX, centerY, exitZ);
      exitBody.quaternion.set(exitQuat.x, exitQuat.y, exitQuat.z, exitQuat.w);
      this.physicsWorld.addBody(exitBody);
    }
  }

  _buildRamps() {
    // Hero ramp right ahead of Village start gate
    this._addRamp({ x: -2, z: 28, width: 6.6, length: 9.5, angle: 0.24, yaw: 0, heightOffset: -0.05 });
    // Big tabletop jump further north
    this._addRamp({ x: -2, z: 54, width: 7.4, length: 10.5, angle: 0.22, yaw: 0, heightOffset: -0.05, doubleSided: true });
    // Snow Peak ski jump kicker
    this._addRamp({ x: 64, z: 68, width: 7.0, length: 10.0, angle: 0.26, yaw: 0.65, heightOffset: -0.04 });
    // Jungle log jump ramp
    this._addRamp({ x: -64, z: -42, width: 6.2, length: 8.5, angle: 0.23, yaw: -0.5, heightOffset: -0.04 });
    // River valley jump facing east toward the lake
    this._addRamp({ x: 38, z: -26, width: 6.4, length: 9.0, angle: 0.23, yaw: Math.PI * 0.62, heightOffset: -0.05 });
  }

  _buildStartGate() {
    const z = 12;
    const baseY = this.getHeightAt(0, z);
    const gate = new THREE.Group();
    gate.position.set(0, baseY, z);

    const postMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.88 });
    const postGeo = new THREE.CylinderGeometry(0.28, 0.34, 7.4, 8);
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-5.6, 3.6, 0);
    leftPost.castShadow = true;
    leftPost.receiveShadow = true;
    gate.add(leftPost);

    const rightPost = leftPost.clone();
    rightPost.position.x = 5.6;
    gate.add(rightPost);

    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.52, 0.52), postMat);
    crossBeam.position.set(0, 7.1, 0);
    crossBeam.castShadow = true;
    gate.add(crossBeam);

    const bannerTex = createBannerTexture();
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissive: '#ffffff',
      emissiveMap: bannerTex,
      emissiveIntensity: 0.24,
      roughness: 0.55,
      metalness: 0.08,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.75, 0.18), bannerMat);
    banner.position.set(0, 6.18, 0);
    banner.castShadow = true;
    gate.add(banner);

    this.group.add(gate);

    for (const side of [-5.6, 5.6]) {
      const postBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      postBody.addShape(new CANNON.Cylinder(0.32, 0.34, 7.4, 8));
      postBody.position.set(side, baseY + 3.6, z);
      this.physicsWorld.addBody(postBody);
    }
  }
}

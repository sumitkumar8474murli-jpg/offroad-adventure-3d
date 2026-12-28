import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createRockPbrSet,
  createWoodPbrSet,
  createTerrainPbrSet,
  createAsphaltPbrSet,
  createPaintedWallPbrSet,
  createNeonSignTexture,
  createSoftParticleTexture,
} from '../graphics/PbrTextures.js';

export const DESERT_WORLD_SIZE = 3800; // Fits 11.00 km route inside [-1900, +1900] for crisp float32 precision
export const DESERT_WORLD_HALF = DESERT_WORLD_SIZE / 2;

function createRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const S = 1.2172; // Scales base 9.04 km desert loop cleanly to exact ~11.00 km!
function dNode(x, y, z) {
  return new THREE.Vector3(Math.round(x * S), y, Math.round(z * S));
}

/**
 * Continuous 11.00 km Catmull-Rom Desert Canyon spline connecting all 16 locations across 6 stages:
 *  - Stage 1 (Desert Departure):   Garage -> Village -> Market -> Gate (~1.05 km)
 *  - Stage 2 (Sand Dunes):         Sand Valley -> Large Sand Dunes -> Valley Exit (~2.45 km)
 *  - Stage 3 (Rocky Canyon):       Cliff Roads -> Canyon Bridge -> Watchtower -> Exit (~2.15 km)
 *  - Stage 4 (Dust Storm):         Dust Storm Zone -> Storm Shelter (~1.85 km)
 *  - Stage 5 (Dry River Crossing): Dry River -> Rocky River Bed -> Desert Hill (~1.90 km)
 *  - Stage 6 (Research Camp):      Desert Hill Descent -> Camp Gate -> Parking Area (~1.60 km)
 */
const DESERT_CONTROL_NODES = [
  // STAGE 1: Desert Departure
  dNode(-1300, 12.0, -1080), // 0: Desert Garage Start
  dNode(-1180, 12.0, -1020), // 1: Desert Village Center
  dNode(-980,  12.5, -940),  // 2: Desert Market Plaza
  dNode(-780,  13.0, -860),  // 3: Outer Adobe Homes
  dNode(-560,  14.0, -840),  // 4: Desert Gate (Stage 1 Checkpoint)

  // STAGE 2: Sand Valley & Large Sand Dunes
  dNode(-320,  18.0, -760),  // 5: Sand Valley Entry
  dNode(-80,   28.0, -900),  // 6: Large Sand Dune Crest 1
  dNode(160,   42.0, -760),  // 7: Large Sand Dune Peak 2
  dNode(360,   22.0, -580),  // 8: Dune Trough Basin
  dNode(580,   38.0, -740),  // 9: Large Sand Dune Crest 3
  dNode(820,   24.0, -560),  // 10: High Dune Descent
  dNode(1040,  28.0, -400),  // 11: Sand Valley Exit (Stage 2 Checkpoint)

  // STAGE 3: Rocky Canyon, Narrow Cliff Roads, Canyon Bridge & Watchtower
  dNode(1240,  36.0, -180),  // 12: Rocky Canyon Entry
  dNode(1180,  44.0, 100),   // 13: Narrow Cliff Switchback
  dNode(940,   48.0, 220),   // 14: Canyon Bridge East Bank
  dNode(720,   48.0, 220),   // 15: Canyon Bridge West Bank
  dNode(440,   50.0, 240),   // 16: Desert Watchtower Overlook
  dNode(180,   52.0, 160),   // 17: Canyon Exit (Stage 3 Checkpoint)

  // STAGE 4: Dust Storm Zone -> Storm Shelter
  dNode(-120,  46.0, 200),   // 18: Dust Storm Zone Entry
  dNode(-360,  40.0, 420),   // 19: Swirling Basin Track
  dNode(-180,  34.0, 680),   // 20: Low-Visibility Sand Flat
  dNode(140,   32.0, 760),   // 21: Beacon Approach
  dNode(420,   30.0, 880),   // 22: Storm Shelter (Stage 4 Checkpoint)

  // STAGE 5: Dry River & Rocky River Bed -> Desert Hill
  dNode(220,   22.0, 1120),  // 23: Dry River Descent
  dNode(-120,  20.0, 1140),  // 24: Rocky River Bed West
  dNode(-480,  22.0, 1080),  // 25: Boulder Wash Channel
  dNode(-820,  28.0, 960),   // 26: River Exit / Hill Base (Stage 5 Checkpoint)
  dNode(-1120, 44.0, 760),   // 27: Desert Hill Climb

  // STAGE 6: Desert Hill Descent -> Research Camp Gate -> Parking Area
  dNode(-1240, 54.0, 460),   // 28: Desert Hill Summit Ridge
  dNode(-1180, 36.0, 160),   // 29: Hill Descent Switchback
  dNode(-1080, 22.0, -140),  // 30: Camp Approach Road
  dNode(-920,  16.0, -260),  // 31: Research Camp Gate
  dNode(-740,  16.0, -260),  // 32: Research Camp Parking Area
];

export const DESERT_ROAD_CURVE = new THREE.CatmullRomCurve3(DESERT_CONTROL_NODES, false, 'catmullrom', 0.35);
export const DESERT_ROAD_LENGTH = DESERT_ROAD_CURVE.getLength();
export const DESERT_SAMPLE_COUNT = 1100; // ~10 m resolution across full 11.00 km route
export const DESERT_ROAD_POINTS = [];

for (let i = 0; i <= DESERT_SAMPLE_COUNT; i++) {
  const t = i / DESERT_SAMPLE_COUNT;
  const distM = t * DESERT_ROAD_LENGTH;
  const pt = DESERT_ROAD_CURVE.getPointAt(t);
  const tan = DESERT_ROAD_CURVE.getTangentAt(t);
  const tLen = Math.hypot(tan.x, tan.z) || 1;
  const ux = tan.x / tLen;
  const uz = tan.z / tLen;

  let zone = 'DUNES';
  let halfW = 7.6;
  if (t < 0.095) {
    zone = 'DESERT_VILLAGE';
    halfW = 7.4;
  } else if (t < 0.325) {
    zone = 'SAND_DUNES';
    halfW = 9.0; // Wide sweeping dunes for Gladiator drifting & articulation
  } else if (t < 0.515) {
    zone = 'ROCKY_CANYON';
    halfW = 6.2; // Narrow cliff canyon tracks!
  } else if (t < 0.685) {
    zone = 'DUST_STORM';
    halfW = 7.8;
  } else if (t < 0.855) {
    zone = 'DRY_RIVER';
    halfW = 8.2;
  } else if (t < 0.945) {
    zone = 'DESERT_HILL';
    halfW = 7.2;
  } else {
    zone = 'RESEARCH_CAMP';
    halfW = 9.2;
  }

  DESERT_ROAD_POINTS.push({
    i,
    t,
    distM,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    tx: ux,
    tz: uz,
    nx: -uz,
    nz: ux,
    halfW,
    zone,
  });
}

export function getDesertBoundaryHalfWidth(p) {
  if (!p) return 8.8;
  if (p.distM < 38) return p.halfW + 3.4; // Wide Desert Garage apron
  if (p.distM > DESERT_ROAD_LENGTH - 70) return p.halfW + 4.8; // Wide Research Camp parking courtyard
  if (p.zone === 'SAND_DUNES') return p.halfW + 1.8;
  return p.halfW + 1.0;
}

// Fast O(1) spatial hash grid for queryDesertRoadAt()
const D_GRID_CELL = 95;
const D_ROAD_HASH = new Map();
for (let i = 0; i < DESERT_ROAD_POINTS.length; i++) {
  const p = DESERT_ROAD_POINTS[i];
  const cx = Math.floor(p.x / D_GRID_CELL);
  const cz = Math.floor(p.z / D_GRID_CELL);
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const k = `${cx + ox},${cz + oz}`;
      let list = D_ROAD_HASH.get(k);
      if (!list) {
        list = [];
        D_ROAD_HASH.set(k, list);
      }
      list.push(i);
    }
  }
}

export function queryDesertRoadAt(x, z) {
  const cx = Math.floor(x / D_GRID_CELL);
  const cz = Math.floor(z / D_GRID_CELL);
  const bucket = D_ROAD_HASH.get(`${cx},${cz}`);
  if (bucket && bucket.length > 0) {
    let bestDistSq = Infinity;
    let best = DESERT_ROAD_POINTS[bucket[0]];
    for (let k = 0; k < bucket.length; k++) {
      const p = DESERT_ROAD_POINTS[bucket[k]];
      const dx = x - p.x;
      const dz = z - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = p;
      }
    }
    return { dist: Math.sqrt(bestDistSq), point: best, idx: best.i };
  }
  let bestDistSq = Infinity;
  let best = DESERT_ROAD_POINTS[0];
  for (let i = 0; i < DESERT_ROAD_POINTS.length; i += 10) {
    const p = DESERT_ROAD_POINTS[i];
    const dSq = (x - p.x) ** 2 + (z - p.z) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = p;
    }
  }
  return { dist: Math.sqrt(bestDistSq), point: best, idx: best.i };
}

export function getDesertRoadPointAtKm(km) {
  const idx = Math.max(0, Math.min(DESERT_SAMPLE_COUNT, Math.round(((km * 1000) / DESERT_ROAD_LENGTH) * DESERT_SAMPLE_COUNT)));
  return DESERT_ROAD_POINTS[idx];
}

// Single-source-of-truth landmark coordinates
const dn = (i) => DESERT_CONTROL_NODES[i];
const startYaw = Math.atan2(dn(1).x - dn(0).x, dn(1).z - dn(0).z);
const startDirX = Math.sin(startYaw);
const startDirZ = Math.cos(startYaw);

export const DESERT_START_SPAWN = {
  x: dn(0).x + startDirX * 14,
  z: dn(0).z + startDirZ * 14,
  yaw: startYaw,
};

export const DESERT_GARAGE_POS = {
  x: dn(0).x + startDirX * 11,
  z: dn(0).z + startDirZ * 11,
  yaw: startYaw,
};

const bridgeMidX = Math.round((dn(14).x + dn(15).x) * 0.5);
const bridgeMidZ = dn(14).z;
export const CANYON_BRIDGE = {
  x: bridgeMidX,
  z: bridgeMidZ,
  yaw: Math.PI / 2, // East-west span matching nodes 14 -> 15
  length: 112,
  width: 9.2,
  deckY: 48.0,
  canyonFloorY: 22.0,
  rampLen: 26,
};

function dKm(x, z) {
  return Number((queryDesertRoadAt(x, z).point.distM / 1000).toFixed(2));
}

export const DESERT_KEY_NODES = {
  garage: { x: DESERT_START_SPAWN.x, z: DESERT_START_SPAWN.z, y: dn(0).y },
  village: { x: dn(1).x, z: dn(1).z, y: dn(1).y },
  market: { x: dn(2).x, z: dn(2).z, y: dn(2).y },
  desertGate: { x: dn(4).x, z: dn(4).z, y: dn(4).y },
  sandValley: { x: dn(5).x, z: dn(5).z, y: dn(5).y },
  largeDunes: { x: dn(7).x, z: dn(7).z, y: dn(7).y },
  sandValleyExit: { x: dn(11).x, z: dn(11).z, y: dn(11).y },
  rockyCanyon: { x: dn(12).x, z: dn(12).z, y: dn(12).y },
  bridgeExit: { x: bridgeMidX - 66, z: bridgeMidZ, y: 48.0 },
  watchtower: { x: dn(16).x, z: dn(16).z, y: dn(16).y },
  canyonExit: { x: dn(17).x, z: dn(17).z, y: dn(17).y },
  stormEntry: { x: dn(18).x, z: dn(18).z, y: dn(18).y },
  stormShelter: { x: dn(22).x, z: dn(22).z, y: dn(22).y },
  dryRiver: { x: dn(23).x, z: dn(23).z, y: dn(23).y },
  rockyRiverBed: { x: dn(24).x, z: dn(24).z, y: dn(24).y },
  riverExit: { x: dn(26).x, z: dn(26).z, y: dn(26).y },
  desertHill: { x: dn(28).x, z: dn(28).z, y: dn(28).y },
  campGate: { x: dn(31).x, z: dn(31).z, y: dn(31).y },
  campParking: { x: dn(32).x, z: dn(32).z, y: dn(32).y },
};

/**
 * All 16 named locations connecting Desert Garage -> Research Camp Parking Area.
 */
export const DESERT_LOCATIONS = [
  { id: 1, key: 'desert_garage', name: 'Desert Garage', short: 'Garage', x: DESERT_KEY_NODES.garage.x, z: DESERT_KEY_NODES.garage.z, km: 0.0 },
  { id: 2, key: 'desert_village', name: 'Desert Village', short: 'Village', x: DESERT_KEY_NODES.village.x, z: DESERT_KEY_NODES.village.z, km: dKm(DESERT_KEY_NODES.village.x, DESERT_KEY_NODES.village.z) },
  { id: 3, key: 'desert_market', name: 'Desert Market', short: 'Market', x: DESERT_KEY_NODES.market.x, z: DESERT_KEY_NODES.market.z, km: dKm(DESERT_KEY_NODES.market.x, DESERT_KEY_NODES.market.z) },
  { id: 4, key: 'desert_gate', name: 'Desert Gate', short: 'Gate', x: DESERT_KEY_NODES.desertGate.x, z: DESERT_KEY_NODES.desertGate.z, km: dKm(DESERT_KEY_NODES.desertGate.x, DESERT_KEY_NODES.desertGate.z) },
  { id: 5, key: 'sand_valley', name: 'Sand Valley', short: 'Sand Vly', x: DESERT_KEY_NODES.sandValley.x, z: DESERT_KEY_NODES.sandValley.z, km: dKm(DESERT_KEY_NODES.sandValley.x, DESERT_KEY_NODES.sandValley.z) },
  { id: 6, key: 'large_dunes', name: 'Large Sand Dunes', short: 'Dunes', x: DESERT_KEY_NODES.largeDunes.x, z: DESERT_KEY_NODES.largeDunes.z, km: dKm(DESERT_KEY_NODES.largeDunes.x, DESERT_KEY_NODES.largeDunes.z) },
  { id: 7, key: 'rocky_canyon', name: 'Rocky Canyon', short: 'Canyon', x: DESERT_KEY_NODES.rockyCanyon.x, z: DESERT_KEY_NODES.rockyCanyon.z, km: dKm(DESERT_KEY_NODES.rockyCanyon.x, DESERT_KEY_NODES.rockyCanyon.z) },
  { id: 8, key: 'canyon_bridge', name: 'Canyon Bridge', short: 'Bridge', x: CANYON_BRIDGE.x, z: CANYON_BRIDGE.z, km: dKm(CANYON_BRIDGE.x, CANYON_BRIDGE.z) },
  { id: 9, key: 'desert_watchtower', name: 'Desert Watchtower', short: 'Tower', x: DESERT_KEY_NODES.watchtower.x, z: DESERT_KEY_NODES.watchtower.z, km: dKm(DESERT_KEY_NODES.watchtower.x, DESERT_KEY_NODES.watchtower.z) },
  { id: 10, key: 'dust_storm_zone', name: 'Dust Storm Zone', short: 'Storm', x: DESERT_KEY_NODES.stormEntry.x, z: DESERT_KEY_NODES.stormEntry.z, km: dKm(DESERT_KEY_NODES.stormEntry.x, DESERT_KEY_NODES.stormEntry.z) },
  { id: 11, key: 'storm_shelter', name: 'Storm Shelter', short: 'Shelter', x: DESERT_KEY_NODES.stormShelter.x, z: DESERT_KEY_NODES.stormShelter.z, km: dKm(DESERT_KEY_NODES.stormShelter.x, DESERT_KEY_NODES.stormShelter.z) },
  { id: 12, key: 'dry_river', name: 'Dry River', short: 'Dry River', x: DESERT_KEY_NODES.dryRiver.x, z: DESERT_KEY_NODES.dryRiver.z, km: dKm(DESERT_KEY_NODES.dryRiver.x, DESERT_KEY_NODES.dryRiver.z) },
  { id: 13, key: 'rocky_river_bed', name: 'Rocky River Bed', short: 'River Bed', x: DESERT_KEY_NODES.rockyRiverBed.x, z: DESERT_KEY_NODES.rockyRiverBed.z, km: dKm(DESERT_KEY_NODES.rockyRiverBed.x, DESERT_KEY_NODES.rockyRiverBed.z) },
  { id: 14, key: 'desert_hill', name: 'Desert Hill', short: 'Hill', x: DESERT_KEY_NODES.desertHill.x, z: DESERT_KEY_NODES.desertHill.z, km: dKm(DESERT_KEY_NODES.desertHill.x, DESERT_KEY_NODES.desertHill.z) },
  { id: 15, key: 'camp_gate', name: 'Research Camp Gate', short: 'Camp Gate', x: DESERT_KEY_NODES.campGate.x, z: DESERT_KEY_NODES.campGate.z, km: dKm(DESERT_KEY_NODES.campGate.x, DESERT_KEY_NODES.campGate.z) },
  { id: 16, key: 'camp_parking', name: 'Research Camp Parking Area', short: 'Parking', x: DESERT_KEY_NODES.campParking.x, z: DESERT_KEY_NODES.campParking.z, km: dKm(DESERT_KEY_NODES.campParking.x, DESERT_KEY_NODES.campParking.z) },
];

export const DESERT_NPC_SPOTS = {
  mechanic: { x: DESERT_START_SPAWN.x + 6, z: DESERT_START_SPAWN.z + 5, yaw: -2.2, name: 'Mechanic (Desert Garage)' },
  cargoZone: { x: DESERT_START_SPAWN.x + startDirX * 10, z: DESERT_START_SPAWN.z + startDirZ * 10, radius: 9.5 },
  campScientist: { x: dn(31).x + 6, z: dn(31).z + 8, yaw: -1.4, name: 'Dr. Mehta (Research Camp)' },
  campSecurity: { x: dn(31).x - 8, z: dn(31).z - 7, yaw: 1.5, name: 'Camp Security' },
  parkingZone: {
    x: dn(32).x,
    z: dn(32).z,
    yaw: Math.PI / 2,
    width: 7.4,
    length: 11.2,
    radius: 7.2,
  },
};

export const DESERT_FUEL_STATIONS = [
  { x: DESERT_START_SPAWN.x, z: DESERT_START_SPAWN.z, label: 'Desert Garage Fuel Bay', radius: 14 },
  { x: DESERT_KEY_NODES.watchtower.x, z: DESERT_KEY_NODES.watchtower.z, label: 'Watchtower Supply Post', radius: 16 },
  { x: DESERT_KEY_NODES.stormShelter.x, z: DESERT_KEY_NODES.stormShelter.z, label: 'Storm Shelter Service Bay', radius: 18 },
];

// Flat pads for Desert Garage, Watchtower, Storm Shelter & Research Camp
const DESERT_FLAT_TERRACES = [
  { x: DESERT_START_SPAWN.x, z: DESERT_START_SPAWN.z, rx: 38, rz: 32, y: dn(0).y, blend: 22 },
  { x: dn(2).x, z: dn(2).z, rx: 32, rz: 28, y: dn(2).y, blend: 18 },
  { x: dn(16).x, z: dn(16).z, rx: 30, rz: 26, y: dn(16).y, blend: 20 },
  { x: dn(22).x, z: dn(22).z, rx: 36, rz: 32, y: dn(22).y, blend: 22 },
  { x: dn(31).x, z: dn(31).z, rx: 46, rz: 42, y: dn(31).y, blend: 24 },
  { x: dn(32).x, z: dn(32).z, rx: 42, rz: 38, y: dn(32).y, blend: 22 },
];

/**
 * Carves the deep Rocky Canyon chasm beneath the solid 112 m Canyon Bridge.
 */
export function getCanyonChasmFactor(x, z) {
  const dx = x - CANYON_BRIDGE.x;
  const dz = z - CANYON_BRIDGE.z;
  if (Math.abs(dz) > 260) return 0;
  const curved = dx - Math.sin(dz * 0.018) * 14;
  const halfW = 36;
  let f = Math.abs(curved) < halfW + 18 ? 1 - THREE.MathUtils.smoothstep(Math.abs(curved), halfW * 0.65, halfW + 16) : 0;
  f *= 1 - THREE.MathUtils.smoothstep(Math.abs(dz), 185, 260);
  return f;
}

export function getDesertSandFactor(x, z) {
  const rq = queryDesertRoadAt(x, z);
  if (rq.point.zone === 'SAND_DUNES') return 1.0 - THREE.MathUtils.smoothstep(rq.dist, rq.point.halfW + 10, rq.point.halfW + 45);
  if (rq.point.zone === 'DUST_STORM') return 0.65;
  if (rq.point.zone === 'DESERT_HILL') return 0.35;
  return 0.12;
}

function disposeObjectTree(root, sharedSet = new Set()) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && !sharedSet.has(obj.geometry)) {
      obj.geometry.dispose?.();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!sharedSet.has(m)) {
          for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'emissiveMap']) {
            if (m[key] && !sharedSet.has(m[key])) m[key].dispose?.();
          }
          m.dispose?.();
        }
      }
    }
  });
}

const CHUNK_SIZE = 160;
const CHUNK_SEGS = 24;

/**
 * Streaming Desert Terrain for Level 2: Desert Canyon Rescue (11.00 km continuous route).
 * Matches Terrain's public interface and cleanly disposes all GPU/physics resources on dispose().
 */
export class DesertTerrain {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.level = 2;

    this.size = DESERT_WORLD_SIZE;
    this.halfSize = DESERT_WORLD_HALF;
    this.chunkSize = CHUNK_SIZE;
    this.chunkSegs = CHUNK_SEGS;
    this.elementSize = CHUNK_SIZE / CHUNK_SEGS;
    this.visualRadius = 2;
    this.physicsRadius = 1;

    this.group = new THREE.Group();
    this.scene.add(this.group);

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
    this.waterLevel = -999; // Dry desert!
    this.upperWaterLevel = -999;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.48,
      roughnessMap: this.terrainPbr.roughnessMap,
      aoMap: this.terrainPbr.aoMap || null,
      aoMapIntensity: 0.56,
      roughness: 0.94,
      metalness: 0.03,
    });

    this.chunks = new Map();
    this._lastChunkX = null;
    this._lastChunkZ = null;

    this._buildDesertRoadRibbon();
    this._buildDistantMesas();
    this.streamAround(DESERT_START_SPAWN.x, DESERT_START_SPAWN.z);
  }

  getMinimapData() {
    return {
      theme: 'desert',
      roadPoints: DESERT_ROAD_POINTS,
      bridge: CANYON_BRIDGE,
      fuelStations: DESERT_FUEL_STATIONS,
      locations: DESERT_LOCATIONS,
      patches: DESERT_ROAD_POINTS.filter((p, i) => p.zone === 'SAND_DUNES' && i % 16 === 0).map((p) => ({
        x: p.x, z: p.z, rx: 24,
      })),
      getWaterFactor: () => 0,
    };
  }

  setStreamingDistance(visualRadius = 2) {
    this.visualRadius = Math.max(2, Math.min(4, visualRadius));
    this._lastChunkX = null;
    this._lastChunkZ = null;
  }

  getZoneAt(x, z) {
    return queryDesertRoadAt(x, z).point.zone || 'SAND_DUNES';
  }

  getSandFactor(x, z) {
    return getDesertSandFactor(x, z);
  }

  getMudFactor() {
    return 0;
  }

  getIceFactor() {
    return 0;
  }

  getWaterDepth() {
    return 0;
  }

  getTrailFactor(x, z) {
    const q = queryDesertRoadAt(x, z);
    return 1 - THREE.MathUtils.smoothstep(q.dist, q.point.halfW * 0.85, q.point.halfW + 6.0);
  }

  getHeightAt(x, z) {
    const q = queryDesertRoadAt(x, z);
    let h = q.point.y;

    // Dramatic sweeping dunes & sandstone mesas outside road
    const ridges =
      Math.sin(x * 0.0062) * Math.cos(z * 0.0058) * 18.0 +
      Math.sin(x * 0.014 + 1.1) * Math.sin(z * 0.013 - 0.3) * 8.5;
    const farFromRoad = THREE.MathUtils.smoothstep(q.dist, q.point.halfW + 10, q.point.halfW + 78);
    h += farFromRoad * ridges;

    // Rolling dune crests on Stage 2 Sand Dunes road for real suspension articulation!
    if (q.point.zone === 'SAND_DUNES' && q.dist < q.point.halfW + 18) {
      h += Math.sin(q.point.distM * 0.055) * 1.15 + Math.cos(x * 0.09 + z * 0.08) * 0.35;
    }

    // Dry River Bed potholes & rocky ripples in Stage 5!
    if (q.point.zone === 'DRY_RIVER' && q.dist < q.point.halfW + 10) {
      h += Math.sin(x * 0.36) * Math.cos(z * 0.34) * 0.38 - Math.max(0, Math.sin(q.point.distM * 0.14)) * 0.42;
    }

    // Flatten major plazas (Garage, Market, Watchtower, Storm Shelter, Camp, Parking)
    for (const t of DESERT_FLAT_TERRACES) {
      const nd = Math.hypot((x - t.x) / t.rx, (z - t.z) / t.rz);
      const maxR = 1.0 + t.blend / Math.min(t.rx, t.rz);
      if (nd < maxR) {
        const w = 1 - THREE.MathUtils.smoothstep(nd, 0.72, maxR);
        h = THREE.MathUtils.lerp(h, t.y, w);
      }
    }

    // Deep Rocky Canyon chasm beneath the solid 112 m Canyon Bridge
    const canyon = getCanyonChasmFactor(x, z);
    if (canyon > 0) {
      h = THREE.MathUtils.lerp(h, CANYON_BRIDGE.canyonFloorY, canyon);
    }

    return h;
  }

  getNormalAt(x, z, out = new THREE.Vector3()) {
    const e = 1.5;
    const hL = this.getHeightAt(x - e, z);
    const hR = this.getHeightAt(x + e, z);
    const hD = this.getHeightAt(x, z - e);
    const hU = this.getHeightAt(x, z + e);
    return out.set(hL - hR, 2 * e, hD - hU).normalize();
  }

  streamAround(vx, vz) {
    if (this.distantMesas) {
      this.distantMesas.position.set(vx, 0, vz);
    }
    const vcx = Math.floor(vx / this.chunkSize);
    const vcz = Math.floor(vz / this.chunkSize);
    if (vcx === this._lastChunkX && vcz === this._lastChunkZ) return;
    this._lastChunkX = vcx;
    this._lastChunkZ = vcz;

    const activeKeys = new Set();
    for (let dx = -this.visualRadius; dx <= this.visualRadius; dx++) {
      for (let dz = -this.visualRadius; dz <= this.visualRadius; dz++) {
        const cx = vcx + dx;
        const cz = vcz + dz;
        const key = `${cx},${cz}`;
        activeKeys.add(key);
        const needPhys = Math.abs(dx) <= this.physicsRadius && Math.abs(dz) <= this.physicsRadius;
        const existing = this.chunks.get(key);
        if (!existing) {
          this.chunks.set(key, this._createChunk(cx, cz, needPhys));
        } else if (needPhys && !existing.body) {
          existing.body = this._buildChunkBody(cx, cz, existing.matrix);
        } else if (!needPhys && existing.body) {
          this.physicsWorld.removeBody(existing.body);
          existing.body = null;
        }
      }
    }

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

    const goldSand = new THREE.Color('#d8a86a');
    const paleDune = new THREE.Color('#e6c289');
    const canyonRed = new THREE.Color('#a45a3a');
    const dryBed = new THREE.Color('#9a8974');
    const roadOchre = new THREE.Color('#b68b56');
    const temp = new THREE.Color();
    const normal = new THREE.Vector3();

    for (let i = 0; i < N; i++) {
      const row = [];
      const wx = startX + i * step;
      for (let j = 0; j < N; j++) {
        const wz = startZ + this.chunkSize - j * step;
        const y = this.getHeightAt(wx, wz);
        row.push(y);

        const idx = i * N + j;
        positions[idx * 3] = wx;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = wz;
        uvs[idx * 2] = wx / 160;
        uvs[idx * 2 + 1] = wz / 160;

        this.getNormalAt(wx, wz, normal);
        const q = queryDesertRoadAt(wx, wz);
        if (q.dist < q.point.halfW + 1.5) {
          temp.copy(q.point.zone === 'DRY_RIVER' ? dryBed : q.point.zone === 'ROCKY_CANYON' ? canyonRed.clone().lerp(roadOchre, 0.5) : roadOchre);
        } else if (normal.y < 0.78 || q.point.zone === 'ROCKY_CANYON') {
          temp.copy(canyonRed).lerp(goldSand, Math.max(0, normal.y - 0.55));
        } else if (q.point.zone === 'DRY_RIVER') {
          temp.copy(dryBed);
        } else {
          temp.copy(goldSand).lerp(paleDune, Math.min(1, Math.max(0, (y - 18) / 36)));
        }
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
        const b = a + 1;
        const c = (i + 1) * N + j;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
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
    return { mesh, body, matrix };
  }

  _buildChunkBody(cx, cz, matrix) {
    const startX = cx * this.chunkSize;
    const startZ = cz * this.chunkSize + this.chunkSize;
    const shape = new CANNON.Heightfield(matrix, { elementSize: this.elementSize });
    const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ground });
    body.addShape(shape);
    body.position.set(startX, 0, startZ);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.physicsWorld.addBody(body);
    return body;
  }

  _buildDesertRoadRibbon() {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    const villageCol = new THREE.Color('#786c5c');
    const sandCol = new THREE.Color('#c89c62');
    const canyonCol = new THREE.Color('#9c6344');
    const dryBedCol = new THREE.Color('#8c7f6f');
    const campCol = new THREE.Color('#6b6e72');

    let vertIdx = 0;
    let prevPt = null;
    for (let i = 0; i < DESERT_ROAD_POINTS.length; i++) {
      const p = DESERT_ROAD_POINTS[i];
      const onBridge =
        Math.abs(p.x - CANYON_BRIDGE.x) < CANYON_BRIDGE.length * 0.52 &&
        Math.abs(p.z - CANYON_BRIDGE.z) < 18;
      if (onBridge) {
        prevPt = null;
        continue;
      }

      const hw = Math.min(6.4, p.halfW * 0.85);
      const lx = p.x + p.nx * hw;
      const lz = p.z + p.nz * hw;
      const rx = p.x - p.nx * hw;
      const rz = p.z - p.nz * hw;
      const ly = this.getHeightAt(lx, lz) + 0.16;
      const ry = this.getHeightAt(rx, rz) + 0.16;

      const col =
        p.zone === 'DESERT_VILLAGE'
          ? villageCol
          : p.zone === 'ROCKY_CANYON'
          ? canyonCol
          : p.zone === 'DRY_RIVER'
          ? dryBedCol
          : p.zone === 'RESEARCH_CAMP'
          ? campCol
          : sandCol;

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
      bumpScale: 0.25,
      roughnessMap: this.terrainPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ribbon = new THREE.Mesh(geo, this.roadRibbonMat);
    ribbon.receiveShadow = true;
    ribbon.frustumCulled = false;
    ribbon.name = 'Desert11KmRoadRibbon';
    this.group.add(ribbon);
  }

  _buildDistantMesas() {
    const mesaMat = new THREE.MeshStandardMaterial({ color: '#b57249', roughness: 0.96, flatShading: true });
    this.distantMesas = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 480 + (i % 3) * 55;
      const topR = 45 + (i % 4) * 20;
      const botR = topR + 40;
      const h = 85 + (i % 4) * 32;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, h, 7), mesaMat);
      m.position.set(Math.cos(ang) * dist, h * 0.35, Math.sin(ang) * dist);
      m.rotation.y = i * 0.8;
      this.distantMesas.add(m);
    }
    this.group.add(this.distantMesas);
  }

  setWetness() {
    // Dry desert terrain keeps crisp matte sand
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
    disposeObjectTree(this.group);
    this.scene.remove(this.group);
    this.terrainMat?.dispose();
    this.roadRibbonMat?.dispose();
    for (const t of [this.terrainPbr?.map, this.terrainPbr?.bumpMap, this.terrainPbr?.roughnessMap]) t?.dispose?.();
  }
}

const PROP_CELL_SIZE = 200;
const COLLIDER_CELL_SIZE = 60;
const COLLIDER_ACTIVE_RADIUS = 64;

function createDesertSignTexture(title, sub = '') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 88;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a2d16';
  ctx.fillRect(0, 0, 256, 88);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 80);
  ctx.fillStyle = '#fff8eb';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, sub ? 34 : 44, 232);
  if (sub) {
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(sub, 128, 66, 232);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Streaming Desert EnvironmentManager for Level 2: Desert Canyon Rescue.
 * Builds ALL 16 landmarks (Desert Garage, Village, Market, Gate, Dunes, Canyon Bridge, Watchtower,
 * Storm Shelter, Dry River boulders, and complete Research Camp with labs, water tanks, medical tent,
 * solar panels & communication tower), plus solid Cannon-es colliders & clean dispose()!
 */
export class DesertEnvironmentManager {
  constructor(scene, physicsWorld, terrain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bridges = [CANYON_BRIDGE];
    this.windowMats = [];
    this.lampMats = [];
    this.neonMats = [];
    this.permanentBodies = [];
    this.streamRadiusCells = 1;
    this._lastCellX = null;
    this._lastCellZ = null;
    this._cells = new Map();
    this._loadedCells = new Map();

    this._colliderGrid = new Map();
    this._activeColliders = new Map();
    this._nextColliderId = 1;
    this._lastColSyncX = null;
    this._lastColSyncZ = null;
    this.colliderCount = 0;

    this.woodPbr = createWoodPbrSet();
    this.rockPbr = createRockPbrSet();
    if (this.rockPbr.aoMap) this.rockPbr.aoMap.channel = 0;
    this.asphaltPbr = createAsphaltPbrSet(1, 3);
    this.softSprite = createSoftParticleTexture();
    this.beaconMats = [];
    this.practicalLightSources = [];

    this._initSharedAssets();
    this._buildMajorLandmarks();
    this._registerDesertPracticalLights();
    this._planStreamedDesertProps();
    this.streamAround(DESERT_START_SPAWN.x, DESERT_START_SPAWN.z);
  }

  _registerDesertPracticalLights() {
    const push = (pt, dy, color, intensity, distance, blink = false) => {
      if (!pt) return;
      const y = (this.terrain?.getHeightAt?.(pt.x, pt.z) ?? 0) + dy;
      this.practicalLightSources.push({ x: pt.x, y, z: pt.z, color, intensity, distance, blink });
    };
    push(DESERT_GARAGE_POS, 5.4, '#ffba66', 24, 34);
    push(DESERT_KEY_NODES.village, 5.8, '#ffb254', 20, 30);
    push(DESERT_KEY_NODES.market, 5.6, '#ffa940', 22, 32);
    push(DESERT_KEY_NODES.desertGate, 7.2, '#fbbf24', 22, 34);
    push({ x: CANYON_BRIDGE.x - 42, z: CANYON_BRIDGE.z }, 8.0, '#ffae4c', 18, 30);
    push({ x: CANYON_BRIDGE.x + 42, z: CANYON_BRIDGE.z }, 8.0, '#ffae4c', 18, 30);
    push(DESERT_KEY_NODES.watchtower, 16.5, '#ef4444', 26, 40, true);
    push(DESERT_KEY_NODES.stormShelter, 5.2, '#ffb65c', 26, 36);
    push(DESERT_KEY_NODES.campGate, 6.8, '#7dd3fc', 24, 36);
    push(DESERT_KEY_NODES.campParking, 5.5, '#34d399', 24, 36);
  }

  _initSharedAssets() {
    this.adobeWallSet = createPaintedWallPbrSet('#d7b18a');
    this.adobeMat = new THREE.MeshStandardMaterial({ map: this.adobeWallSet.map, bumpMap: this.adobeWallSet.bumpMap, roughness: 0.92 });
    this.adobeDarkMat = new THREE.MeshStandardMaterial({ color: '#9c6e46', roughness: 0.9 });
    this.rockMat = new THREE.MeshStandardMaterial({
      color: '#a86743',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.35,
      roughnessMap: this.rockPbr.roughnessMap || null,
      aoMap: this.rockPbr.aoMap || null,
      aoMapIntensity: 0.72,
      roughness: 0.94,
    });
    this.cactusMat = new THREE.MeshStandardMaterial({ color: '#3b6b3a', roughness: 0.88 });
    this.railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.42 });
    this.postMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5, roughness: 0.6 });
    this.fenceMat = new THREE.MeshStandardMaterial({ color: '#9c7148', map: this.woodPbr.map, roughness: 0.9 });
    this.curbMat = new THREE.MeshStandardMaterial({ color: '#cbb190', map: this.rockPbr.map, roughness: 0.9 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.78, roughness: 0.36 });
    this.winMat = new THREE.MeshPhysicalMaterial({ color: '#fff3cc', emissive: '#ffaa38', emissiveIntensity: 0.3, roughness: 0.08, metalness: 0.2, clearcoat: 1.0 });
    this.windowMats.push(this.winMat);
    this.lampBulbMat = new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffbf5e', emissiveIntensity: 0.45 });
    this.lampMats.push(this.lampBulbMat);

    this.rockGeo = new THREE.DodecahedronGeometry(1, 1);
    this.spireGeo = new THREE.ConeGeometry(1.4, 4.6, 7);
    this.cactusTrunkGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.6, 7);
    this.cactusArmGeo = new THREE.CylinderGeometry(0.18, 0.2, 1.5, 6);
    this.railBeamGeo = new THREE.BoxGeometry(0.2, 0.3, 1);
    this.railPostGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16);
    this.fenceRailGeo = new THREE.BoxGeometry(0.14, 0.14, 1);
    this.curbGeo = new THREE.BoxGeometry(0.45, 0.42, 1);
    this.lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 6.0, 8);
    this.lampBulbGeo = new THREE.BoxGeometry(0.34, 0.12, 0.56);
    this.awningMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.8 });
    this.stallMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.85 });
  }

  _addToCell(x, z, type, data) {
    const cx = Math.floor(x / PROP_CELL_SIZE);
    const cz = Math.floor(z / PROP_CELL_SIZE);
    const k = `${cx},${cz}`;
    let cell = this._cells.get(k);
    if (!cell) {
      cell = { rocks: [], spires: [], cacti: [], boundaries: [], houses: [], stalls: [], streetLamps: [], kmSigns: [] };
      this._cells.set(k, cell);
    }
    cell[type].push(data);
  }

  _registerCollider(spec) {
    spec.id = this._nextColliderId++;
    const cx = Math.floor(spec.x / COLLIDER_CELL_SIZE);
    const cz = Math.floor(spec.z / COLLIDER_CELL_SIZE);
    const k = `${cx},${cz}`;
    let list = this._colliderGrid.get(k);
    if (!list) {
      list = [];
      this._colliderGrid.set(k, list);
    }
    list.push(spec);
  }

  _addPermanentBox(x, y, z, hw, hh, hd, quat = null, mat = null) {
    const b = new CANNON.Body({ mass: 0, material: mat || this.physicsWorld.materials.rock });
    b.addShape(new CANNON.Box(new CANNON.Vec3(hw, hh, hd)));
    b.position.set(x, y, z);
    if (quat) b.quaternion.set(quat.x, quat.y, quat.z, quat.w);
    this.physicsWorld.addBody(b);
    this.permanentBodies.push(b);
    return b;
  }

  _buildMajorLandmarks() {
    this._buildDesertGarage();
    this._buildDesertGate();
    this._buildCanyonBridge();
    this._buildWatchtower();
    this._buildStormShelter();
    this._buildResearchCamp();
  }

  _buildDesertGarage() {
    const { x: gx, z: gz, yaw } = DESERT_GARAGE_POS;
    const gy = this.terrain.getHeightAt(gx, gz);
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    g.rotation.y = yaw;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.2, 14.5), new THREE.MeshStandardMaterial({ color: '#8f7d64', roughness: 0.9 }));
    floor.position.set(0, 0.05, 1.8);
    g.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(12.2, 5.4, 0.5), this.adobeMat);
    back.position.set(0, 2.7, -5.0);
    g.add(back);
    for (const sx of [-5.9, 5.9]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 14.0), this.adobeMat);
      side.position.set(sx, 2.7, 1.5);
      g.add(side);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.45, 15.2), new THREE.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.78 }));
    roof.position.set(0, 5.55, 1.6);
    g.add(roof);
    const sTex = createNeonSignTexture('DESERT GARAGE', '11.0 KM TO RESEARCH CAMP', '#f59e0b');
    const sMat = new THREE.MeshStandardMaterial({ map: sTex, emissive: '#ffffff', emissiveMap: sTex, emissiveIntensity: 0.75 });
    this.neonMats.push(sMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.6, 0.2), sMat);
    sign.position.set(0, 5.1, 9.2);
    g.add(sign);
    this.group.add(g);

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const addCol = (lx, ly, lz, hw, hh, hd) => {
      const off = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addPermanentBox(gx + off.x, gy + off.y, gz + off.z, hw, hh, hd, q);
    };
    addCol(0, 2.7, -5.0, 6.1, 2.7, 0.3);
    addCol(-5.9, 2.7, 1.5, 0.3, 2.7, 7.0);
    addCol(5.9, 2.7, 1.5, 0.3, 2.7, 7.0);
  }

  _buildArchGate(x, z, yaw, title, sub, colorHex) {
    const y = this.terrain.getHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    const mat = new THREE.MeshStandardMaterial({ color: '#8f6142', roughness: 0.88 });
    for (const sx of [-9.5, 9.5]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 1.4), mat);
      col.position.set(sx, 4.1, 0);
      g.add(col);
      const off = new THREE.Vector3(sx, 4.1, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addPermanentBox(x + off.x, y + off.y, z + off.z, 0.75, 4.1, 0.75);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(21, 1.2, 1.0), this.ironMat);
    bar.position.set(0, 7.8, 0);
    g.add(bar);
    const tex = createNeonSignTexture(title, sub, colorHex);
    const sMat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.8 });
    this.neonMats.push(sMat);
    const board = new THREE.Mesh(new THREE.BoxGeometry(11.0, 1.7, 0.25), sMat);
    board.position.set(0, 7.8, 0.6);
    g.add(board);
    this.group.add(g);
  }

  _buildDesertGate() {
    const rq = queryDesertRoadAt(DESERT_KEY_NODES.desertGate.x, DESERT_KEY_NODES.desertGate.z);
    this._buildArchGate(DESERT_KEY_NODES.desertGate.x, DESERT_KEY_NODES.desertGate.z, Math.atan2(rq.point.tx, rq.point.tz), 'DESERT GATE', 'CAUTION · LARGE SAND DUNES AHEAD', '#fbbf24');
  }

  _buildCanyonBridge() {
    const { x, z, yaw, length, width, deckY, canyonFloorY, rampLen } = CANYON_BRIDGE;
    const thickness = 0.85;
    const g = new THREE.Group();
    g.position.set(x, deckY, z);
    g.rotation.y = yaw;

    const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.45 });
    const deckMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.88 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, length), deckMat);
    deck.receiveShadow = true;
    g.add(deck);

    // Steel truss side railings & deep canyon piers
    for (const side of [-1, 1]) {
      const rx = side * (width / 2 - 0.18);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, length + 2), steelMat);
      rail.position.set(rx, 0.85, 0);
      g.add(rail);
      for (const pz of [-length * 0.36, 0, length * 0.36]) {
        const pierH = deckY - canyonFloorY + 4;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(1.1, pierH, 1.1), steelMat);
        pier.position.set(rx * 0.85, -pierH * 0.5, pz);
        g.add(pier);
      }
    }

    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    this._addPermanentBox(x, deckY, z, width / 2, thickness / 2, length / 2, qDeck, this.physicsWorld.materials.ramp);
    for (const side of [-1, 1]) {
      const off = new THREE.Vector3(side * (width / 2 - 0.18), 1.0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addPermanentBox(x + off.x, deckY + off.y, z + off.z, 0.32, 1.25, length / 2 + 0.5, qDeck);
    }

    // Approach ramps + sloped guardrails
    for (const dir of [-1, 1]) {
      const localZ = dir * (length / 2 + rampLen / 2 - 0.3);
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, rampLen), deckMat);
      rMesh.position.set(0, 0, localZ);
      g.add(rMesh);
      const wp = new THREE.Vector3(0, 0, localZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addPermanentBox(x + wp.x, deckY + wp.y, z + wp.z, width / 2, thickness / 2, rampLen / 2, qDeck, this.physicsWorld.materials.ramp);
      for (const side of [-1, 1]) {
        const ro = new THREE.Vector3(side * (width / 2 - 0.18), 1.0, localZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        this._addPermanentBox(x + ro.x, deckY + ro.y, z + ro.z, 0.32, 1.25, rampLen / 2, qDeck);
      }
    }

    this.group.add(g);
  }

  _buildWatchtower() {
    const rq = queryDesertRoadAt(DESERT_KEY_NODES.watchtower.x, DESERT_KEY_NODES.watchtower.z);
    const wx = rq.point.x + rq.point.nx * (rq.point.halfW + 10);
    const wz = rq.point.z + rq.point.nz * (rq.point.halfW + 10);
    const wy = this.terrain.getHeightAt(wx, wz);
    const g = new THREE.Group();
    g.position.set(wx, wy, wz);
    for (const [lx, lz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 16, 0.45), this.ironMat);
      leg.position.set(lx, 8, lz);
      g.add(leg);
    }
    const cab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.6, 6.2), this.adobeDarkMat);
    cab.position.y = 17.5;
    g.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.4, 7.4), this.ironMat);
    roof.position.y = 19.6;
    g.add(roof);
    const beaconMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ff5722', emissiveIntensity: 3.0 });
    this.beaconMats.push(beaconMat);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), beaconMat);
    beacon.position.y = 21.0;
    g.add(beacon);
    this.group.add(g);
    this._addPermanentBox(wx, wy + 8.0, wz, 3.1, 8.0, 3.1);
  }

  _buildStormShelter() {
    const rq = queryDesertRoadAt(DESERT_KEY_NODES.stormShelter.x, DESERT_KEY_NODES.stormShelter.z);
    const sx = rq.point.x - rq.point.nx * (rq.point.halfW + 9.5);
    const sz = rq.point.z - rq.point.nz * (rq.point.halfW + 9.5);
    const sy = this.terrain.getHeightAt(sx, sz);
    const g = new THREE.Group();
    g.position.set(sx, sy, sz);
    const conc = new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.85 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 11), conc);
    canopy.position.y = 6.2;
    g.add(canopy);
    for (const [px, pz] of [[-7, -4.5], [7, -4.5], [-7, 4.5], [7, 4.5]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6.2, 0.8), conc);
      p.position.set(px, 3.1, pz);
      g.add(p);
      this._addPermanentBox(sx + px, sy + 3.1, sz + pz, 0.45, 3.1, 0.45);
    }
    const tex = createNeonSignTexture('STORM SHELTER', 'REFUEL & 50% REPAIR BAY', '#38bdf8');
    const sMat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 1.0 });
    this.neonMats.push(sMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.5, 0.25), sMat);
    sign.position.set(0, 6.2, 5.65);
    g.add(sign);
    this.group.add(g);
  }

  _buildResearchCamp() {
    const cg = DESERT_KEY_NODES.campGate;
    const rq = queryDesertRoadAt(cg.x, cg.z);
    this._buildArchGate(cg.x, cg.z, Math.atan2(rq.point.tx, rq.point.tz), 'RESEARCH CAMP', 'EMERGENCY SUPPLY ZONE', '#34d399');

    const px = DESERT_KEY_NODES.campParking.x;
    const pz = DESERT_KEY_NODES.campParking.z;
    const py = this.terrain.getHeightAt(px, pz);

    const campGroup = new THREE.Group();
    campGroup.position.set(px, py, pz);

    const whiteLab = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.72 });
    const slate = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.4 });
    const solarMat = new THREE.MeshPhysicalMaterial({ color: '#1e3a8a', metalness: 0.7, roughness: 0.14, clearcoat: 1.0 });
    const tankMat = new THREE.MeshStandardMaterial({ color: '#93c5fd', metalness: 0.35, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 });

    // 1. Two modular Research Lab Buildings
    for (const [bx, bz] of [[2, -24], [26, -18]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(16, 5.2, 9.5), whiteLab);
      b.position.set(bx, 2.6, bz);
      campGroup.add(b);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.5, 9.7), new THREE.MeshStandardMaterial({ color: '#f59e0b' }));
      stripe.position.set(bx, 4.4, bz);
      campGroup.add(stripe);
      for (const wx of [-4.5, 0, 4.5]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.2), this.winMat);
        w.position.set(bx + wx, 2.6, bz + 4.8);
        campGroup.add(w);
      }
      this._addPermanentBox(px + bx, py + 2.6, pz + bz, 8.2, 2.6, 5.0);
    }

    // 2. Twin Water Storage Tanks
    for (const [tx, tz] of [[-18, -22], [-10, -22]]) {
      const frame = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 3.2, 8), slate);
      frame.position.set(tx, 1.6, tz);
      campGroup.add(frame);
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 4.2, 16), tankMat);
      tank.position.set(tx, 5.2, tz);
      campGroup.add(tank);
      this._addPermanentBox(px + tx, py + 3.5, pz + tz, 2.6, 3.5, 2.6);
    }

    // 3. Medical Tent with Red Cross
    const tent = new THREE.Mesh(new THREE.BoxGeometry(11, 3.6, 7.6), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }));
    tent.position.set(-14, 1.8, 22);
    campGroup.add(tent);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 2.5, 4), new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
    roof.rotation.y = Math.PI / 4; roof.scale.set(1.1, 1, 0.78); roof.position.set(-14, 4.8, 22);
    campGroup.add(roof);
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.2), redMat); c1.position.set(-14, 2.4, 18.1);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.2), redMat); c2.position.set(-14, 2.4, 18.1);
    campGroup.add(c1, c2);
    this._addPermanentBox(px - 14, py + 2.0, pz + 22, 5.7, 2.0, 4.0);

    // 4. Solar Panel Array Rows
    for (let i = 0; i < 4; i++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 3.2), solarMat);
      panel.position.set(10 + i * 7.8, 1.6, 22);
      panel.rotation.x = -0.35;
      campGroup.add(panel);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.5, 0.28), slate);
      leg.position.set(10 + i * 7.8, 0.75, 22);
      campGroup.add(leg);
    }

    // 5. Tall Communication Tower with Blinking Beacon
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.6, 32, 6), slate);
    tower.position.set(34, 16, 2);
    campGroup.add(tower);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(1.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), whiteLab);
    dish.position.set(34, 22, 2);
    dish.rotation.x = Math.PI * 0.65;
    campGroup.add(dish);
    const topBeaconMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ff1f2d', emissiveIntensity: 3.5 });
    this.beaconMats.push(topBeaconMat);
    const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), topBeaconMat);
    topBeacon.position.set(34, 32.5, 2);
    campGroup.add(topBeacon);
    this._addPermanentBox(px + 34, py + 16, pz + 2, 1.8, 16, 1.8);

    // 6. Parking Area asphalt pad + crisp white lines
    const pad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.16, 18), new THREE.MeshStandardMaterial({ map: this.asphaltPbr.map, roughness: 0.85 }));
    pad.position.set(0, 0.1, 0);
    pad.rotation.y = Math.PI / 2;
    campGroup.add(pad);
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (const sz of [-3.6, 3.6]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 0.28), lineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(0, 0.2, sz);
      campGroup.add(l);
    }

    this.group.add(campGroup);
  }

  _planStreamedDesertProps() {
    const rng = createRng(4042026);

    // Continuous BOTH-SIDE Road Boundaries along entire 11.00 km route!
    for (let i = 2; i < DESERT_ROAD_POINTS.length - 1; i += 2) {
      const p = DESERT_ROAD_POINTS[i];
      const pNext = DESERT_ROAD_POINTS[Math.min(DESERT_ROAD_POINTS.length - 1, i + 2)];
      const midX = (p.x + pNext.x) * 0.5;
      const midZ = (p.z + pNext.z) * 0.5;
      if (
        Math.abs(midX - CANYON_BRIDGE.x) < CANYON_BRIDGE.length * 0.5 + CANYON_BRIDGE.rampLen - 4 &&
        Math.abs(midZ - CANYON_BRIDGE.z) < 22
      ) continue;

      const style = p.zone === 'ROCKY_CANYON' || p.zone === 'DESERT_HILL' ? 'rail' : p.zone === 'DESERT_VILLAGE' || p.zone === 'RESEARCH_CAMP' ? 'curb_fence' : 'fence';
      const offA = getDesertBoundaryHalfWidth(p);
      const offB = getDesertBoundaryHalfWidth(pNext);

      for (const side of [-1, 1]) {
        const ax = p.x + p.nx * side * offA;
        const az = p.z + p.nz * side * offA;
        const bx = pNext.x + pNext.nx * side * offB;
        const bz = pNext.z + pNext.nz * side * offB;
        const ay = this.terrain.getHeightAt(ax, az);
        const by = this.terrain.getHeightAt(bx, bz);
        if (Math.hypot((ax + bx) * 0.5 - DESERT_START_SPAWN.x, (az + bz) * 0.5 - DESERT_START_SPAWN.z) < 12) continue;

        this._addToCell((ax + bx) * 0.5, (az + bz) * 0.5, 'boundaries', { ax, ay, az, bx, by, bz, style });
        const len = Math.hypot(bx - ax, by - ay, bz - az);
        this._registerCollider({
          kind: 'box',
          x: (ax + bx) * 0.5,
          y: (ay + by) * 0.5 + 0.85,
          z: (az + bz) * 0.5,
          hw: 0.28,
          hh: 1.05,
          hd: len * 0.5 + 0.35,
          pitch: -Math.atan2(by - ay, Math.hypot(bx - ax, bz - az) || 1),
          yaw: Math.atan2(bx - ax, bz - az),
        });
      }
    }

    let nextKm = 1;
    for (let i = 4; i < DESERT_ROAD_POINTS.length - 4; i++) {
      const p = DESERT_ROAD_POINTS[i];
      const bw = getDesertBoundaryHalfWidth(p);

      if (p.distM >= nextKm * 1000 && nextKm <= 10) {
        const sx = p.x + p.nx * (bw + 2.5);
        const sz = p.z + p.nz * (bw + 2.5);
        const sy = this.terrain.getHeightAt(sx, sz);
        this._addToCell(sx, sz, 'kmSigns', { x: sx, z: sz, yaw: Math.atan2(-p.tx, -p.tz), title: `${nextKm} KM`, sub: `${Math.max(0, Math.round(DESERT_ROAD_LENGTH / 1000 - nextKm))} KM LEFT` });
        this._registerCollider({ kind: 'box', x: sx, y: sy + 1.4, z: sz, hw: 0.32, hh: 1.5, hd: 0.32, pitch: 0, yaw: 0 });
        nextKm++;
      }

      if (Math.abs(p.x - CANYON_BRIDGE.x) < CANYON_BRIDGE.length * 0.65 && Math.abs(p.z - CANYON_BRIDGE.z) < 28) continue;

      // Adobe Desert Village Houses & Market Stalls
      if (p.zone === 'DESERT_VILLAGE' && i % 5 === 0) {
        const side = i % 10 === 0 ? 1 : -1;
        const bx = p.x + p.nx * side * (bw + 11);
        const bz = p.z + p.nz * side * (bw + 11);
        const qc = queryDesertRoadAt(bx, bz);
        if (Math.hypot(bx - DESERT_START_SPAWN.x, bz - DESERT_START_SPAWN.z) > 28 && qc.dist > getDesertBoundaryHalfWidth(qc.point) + 5) {
          const by = this.terrain.getHeightAt(bx, bz);
          if (p.distM > 320 && p.distM < 620) {
            const yaw = Math.atan2(p.tx, p.tz);
            this._addToCell(bx, bz, 'stalls', { x: bx, z: bz, yaw });
            this._registerCollider({ kind: 'box', x: bx, y: by + 1.4, z: bz, hw: 1.9, hh: 1.5, hd: 1.0, pitch: 0, yaw });
          } else {
            const yaw = Math.atan2(-p.nx * side, -p.nz * side);
            this._addToCell(bx, bz, 'houses', { x: bx, z: bz, yaw });
            this._registerCollider({ kind: 'box', x: bx, y: by + 2.6, z: bz, hw: 4.2, hh: 2.8, hd: 3.4, pitch: 0, yaw });
          }
        }
      }

      // Street Lamps along Village & Research Camp
      if ((p.zone === 'DESERT_VILLAGE' || p.zone === 'RESEARCH_CAMP') && i % 4 === 0 && p.distM > 28) {
        const side = i % 8 === 0 ? 1 : -1;
        const lx = p.x + p.nx * side * (bw + 1.5);
        const lz = p.z + p.nz * side * (bw + 1.5);
        if (Math.hypot(lx - DESERT_START_SPAWN.x, lz - DESERT_START_SPAWN.z) > 18 && Math.hypot(lx - DESERT_KEY_NODES.campParking.x, lz - DESERT_KEY_NODES.campParking.z) > 18) {
          const ly = this.terrain.getHeightAt(lx, lz);
          this._addToCell(lx, lz, 'streetLamps', { x: lx, y: ly, z: lz, yaw: Math.atan2(-p.nx * side, -p.nz * side) });
          this._registerCollider({ kind: 'box', x: lx, y: ly + 3, z: lz, hw: 0.22, hh: 3, hd: 0.22, pitch: 0, yaw: 0 });
        }
      }

      // Saguaro Cacti
      if ((p.zone === 'SAND_DUNES' || p.zone === 'DESERT_VILLAGE' || p.zone === 'DUST_STORM') && i % 2 === 0) {
        const side = rng() > 0.5 ? 1 : -1;
        const cx = p.x + p.nx * side * (bw + 5.5 + rng() * 32);
        const cz = p.z + p.nz * side * (bw + 5.5 + rng() * 32);
        const qc = queryDesertRoadAt(cx, cz);
        if (qc.dist > getDesertBoundaryHalfWidth(qc.point) + 3.0) {
          const sc = 0.85 + rng() * 0.85;
          const cy = this.terrain.getHeightAt(cx, cz);
          this._addToCell(cx, cz, 'cacti', { x: cx, y: cy, z: cz, scale: sc, rot: rng() * Math.PI });
          this._registerCollider({ kind: 'box', x: cx, y: cy + 1.8 * sc, z: cz, hw: 0.36 * sc, hh: 2.0 * sc, hd: 0.36 * sc, pitch: 0, yaw: 0 });
        }
      }

      // Boulders & Sandstone Spires (heavier in Rocky Canyon & Dry River Bed!)
      const rockCount = p.zone === 'ROCKY_CANYON' || p.zone === 'DRY_RIVER' ? 2 : i % 3 === 0 ? 1 : 0;
      for (let r = 0; r < rockCount; r++) {
        const side = rng() > 0.5 ? 1 : -1;
        const rx = p.x + p.nx * side * (bw + 3.8 + rng() * 26);
        const rz = p.z + p.nz * side * (bw + 3.8 + rng() * 26);
        const qc = queryDesertRoadAt(rx, rz);
        if (qc.dist <= getDesertBoundaryHalfWidth(qc.point) + 2.4) continue;
        const sc = (p.zone === 'ROCKY_CANYON' ? 1.8 : 1.1) + rng() * 2.2;
        const ry = this.terrain.getHeightAt(rx, rz);
        if (p.zone === 'ROCKY_CANYON' && rng() > 0.6) {
          this._addToCell(rx, rz, 'spires', { x: rx, y: ry, z: rz, scale: sc * 1.15, rot: rng() * Math.PI });
          this._registerCollider({ kind: 'box', x: rx, y: ry + 2.5 * sc, z: rz, hw: 1.2 * sc, hh: 2.8 * sc, hd: 1.2 * sc, pitch: 0, yaw: 0 });
        } else {
          this._addToCell(rx, rz, 'rocks', { x: rx, y: ry, z: rz, scale: sc, rot: rng() * Math.PI });
          this._registerCollider({ kind: 'sphere', x: rx, y: ry + sc * 0.28, z: rz, radius: Math.max(0.6, sc * 0.72) });
        }
      }
    }
  }

  _syncNearColliders(vx, vz) {
    if (this._lastColSyncX !== null && Math.hypot(vx - this._lastColSyncX, vz - this._lastColSyncZ) < 6.0) return;
    this._lastColSyncX = vx;
    this._lastColSyncZ = vz;

    const r = COLLIDER_ACTIVE_RADIUS;
    const rSq = r * r;
    const needed = new Set();
    for (let cx = Math.floor((vx - r) / COLLIDER_CELL_SIZE); cx <= Math.floor((vx + r) / COLLIDER_CELL_SIZE); cx++) {
      for (let cz = Math.floor((vz - r) / COLLIDER_CELL_SIZE); cz <= Math.floor((vz + r) / COLLIDER_CELL_SIZE); cz++) {
        const bucket = this._colliderGrid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (const spec of bucket) {
          if ((spec.x - vx) ** 2 + (spec.z - vz) ** 2 > rSq) continue;
          needed.add(spec.id);
          if (!this._activeColliders.has(spec.id)) {
            const b = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
            if (spec.kind === 'sphere') b.addShape(new CANNON.Sphere(spec.radius));
            else {
              b.addShape(new CANNON.Box(new CANNON.Vec3(spec.hw, spec.hh, spec.hd)));
              if (spec.pitch || spec.yaw) b.quaternion.setFromEuler(spec.pitch || 0, spec.yaw || 0, 0, 'YXZ');
            }
            b.position.set(spec.x, spec.y, spec.z);
            this.physicsWorld.addBody(b);
            this._activeColliders.set(spec.id, b);
          }
        }
      }
    }
    for (const [id, b] of this._activeColliders.entries()) {
      if (!needed.has(id)) {
        this.physicsWorld.removeBody(b);
        this._activeColliders.delete(id);
      }
    }
    this.colliderCount = this._activeColliders.size;
  }

  streamAround(vx, vz) {
    this._syncNearColliders(vx, vz);
    const vcx = Math.floor(vx / PROP_CELL_SIZE);
    const vcz = Math.floor(vz / PROP_CELL_SIZE);
    if (vcx === this._lastCellX && vcz === this._lastCellZ) return;
    this._lastCellX = vcx;
    this._lastCellZ = vcz;

    const r = this.streamRadiusCells;
    const needed = new Set();
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const k = `${vcx + dx},${vcz + dz}`;
        needed.add(k);
        if (!this._loadedCells.has(k) && this._cells.has(k)) {
          this._loadedCells.set(k, this._mountCell(this._cells.get(k)));
        }
      }
    }
    for (const [k, mounted] of this._loadedCells.entries()) {
      if (!needed.has(k)) {
        this.group.remove(mounted.group);
        for (const t of mounted.tempTextures) t.dispose();
        for (const m of mounted.tempMaterials) m.dispose();
        this._loadedCells.delete(k);
      }
    }
  }

  _mountCell(data) {
    const g = new THREE.Group();
    const dummy = new THREE.Object3D();
    const tempTextures = [];
    const tempMaterials = [];

    if (data.rocks.length > 0) {
      const rm = new THREE.InstancedMesh(this.rockGeo, this.rockMat, data.rocks.length);
      data.rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y + r.scale * 0.28, r.z);
        dummy.rotation.set(r.rot, r.rot * 0.7, 0);
        dummy.scale.set(r.scale, r.scale * 0.65, r.scale);
        dummy.updateMatrix();
        rm.setMatrixAt(i, dummy.matrix);
      });
      rm.instanceMatrix.needsUpdate = true;
      rm.computeBoundingSphere();
      rm.frustumCulled = true;
      g.add(rm);
    }

    if (data.spires.length > 0) {
      const sm = new THREE.InstancedMesh(this.spireGeo, this.rockMat, data.spires.length);
      data.spires.forEach((s, i) => {
        dummy.position.set(s.x, s.y + s.scale * 2.1, s.z);
        dummy.rotation.set(0, s.rot, 0);
        dummy.scale.set(s.scale, s.scale, s.scale);
        dummy.updateMatrix();
        sm.setMatrixAt(i, dummy.matrix);
      });
      sm.instanceMatrix.needsUpdate = true;
      sm.computeBoundingSphere();
      sm.frustumCulled = true;
      g.add(sm);
    }

    if (data.cacti.length > 0) {
      const showArms = this.lodDetail !== 'low';
      const tr = new THREE.InstancedMesh(this.cactusTrunkGeo, this.cactusMat, data.cacti.length);
      const ar = showArms ? new THREE.InstancedMesh(this.cactusArmGeo, this.cactusMat, data.cacti.length) : null;
      data.cacti.forEach((c, i) => {
        dummy.position.set(c.x, c.y + 1.8 * c.scale, c.z);
        dummy.rotation.set(0, c.rot, 0);
        dummy.scale.setScalar(c.scale);
        dummy.updateMatrix();
        tr.setMatrixAt(i, dummy.matrix);
        if (ar) {
          dummy.position.set(c.x + Math.cos(c.rot) * 0.55 * c.scale, c.y + 2.1 * c.scale, c.z - Math.sin(c.rot) * 0.55 * c.scale);
          dummy.rotation.set(0, c.rot, Math.PI / 3);
          dummy.updateMatrix();
          ar.setMatrixAt(i, dummy.matrix);
        }
      });
      tr.instanceMatrix.needsUpdate = true;
      tr.computeBoundingSphere();
      tr.frustumCulled = true;
      g.add(tr);
      if (ar) {
        ar.instanceMatrix.needsUpdate = true;
        ar.computeBoundingSphere();
        ar.frustumCulled = true;
        g.add(ar);
      }
    }

    if (data.boundaries.length > 0) {
      const place = (list, bGeo, bMat, bY, pGeo, pMat, b2Y = null, curb = false) => {
        if (!list.length) return;
        const bm = new THREE.InstancedMesh(bGeo, bMat, list.length);
        const pm = new THREE.InstancedMesh(pGeo, pMat, list.length);
        const bm2 = b2Y !== null ? new THREE.InstancedMesh(this.fenceRailGeo, this.fenceMat, list.length) : null;
        const cm = curb ? new THREE.InstancedMesh(this.curbGeo, this.curbMat, list.length) : null;
        list.forEach((s, i) => {
          const mx = (s.ax + s.bx) * 0.5, my = (s.ay + s.by) * 0.5, mz = (s.az + s.bz) * 0.5;
          const len = Math.hypot(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
          const yaw = Math.atan2(s.bx - s.ax, s.bz - s.az);
          const pitch = -Math.atan2(s.by - s.ay, Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);
          dummy.position.set(mx, my + bY, mz); dummy.rotation.set(pitch, yaw, 0, 'YXZ'); dummy.scale.set(1, 1, len + 0.3); dummy.updateMatrix(); bm.setMatrixAt(i, dummy.matrix);
          if (bm2) { dummy.position.set(mx, my + b2Y, mz); dummy.updateMatrix(); bm2.setMatrixAt(i, dummy.matrix); }
          if (cm) { dummy.position.set(mx, my + 0.2, mz); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); }
          dummy.position.set(s.ax, s.ay + 0.52, s.az); dummy.rotation.set(0, yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); pm.setMatrixAt(i, dummy.matrix);
        });
        bm.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true; g.add(bm, pm);
        if (bm2) { bm2.instanceMatrix.needsUpdate = true; g.add(bm2); }
        if (cm) { cm.instanceMatrix.needsUpdate = true; g.add(cm); }
      };
      place(data.boundaries.filter((b) => b.style === 'rail'), this.railBeamGeo, this.railMat, 0.78, this.railPostGeo, this.postMat);
      place(data.boundaries.filter((b) => b.style === 'fence'), this.fenceRailGeo, this.fenceMat, 1.0, this.railPostGeo, this.fenceMat, 0.55);
      place(data.boundaries.filter((b) => b.style === 'curb_fence'), this.fenceRailGeo, this.fenceMat, 1.05, this.railPostGeo, this.fenceMat, 0.6, true);
    }

    // Modern Adobe Desert Houses
    for (const h of data.houses) {
      const y = this.terrain.getHeightAt(h.x, h.z);
      const hg = new THREE.Group();
      hg.position.set(h.x, y, h.z);
      hg.rotation.y = h.yaw;
      const body = new THREE.Mesh(new THREE.BoxGeometry(8.2, 4.4, 6.4), this.adobeMat);
      body.position.y = 2.2;
      hg.add(body);
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.6, 6.9), this.adobeDarkMat);
      parapet.position.y = 4.6;
      hg.add(parapet);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.18, 1.8), this.awningMat);
      canopy.position.set(0, 2.8, 3.8);
      hg.add(canopy);
      for (const wx of [-2.2, 2.2]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.2, 0.18), this.winMat);
        w.position.set(wx, 2.1, 3.25);
        hg.add(w);
      }
      g.add(hg);
    }

    for (const s of data.stalls) {
      const y = this.terrain.getHeightAt(s.x, s.z);
      const sg = new THREE.Group();
      sg.position.set(s.x, y, s.z); sg.rotation.y = s.yaw;
      const c = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.6), this.stallMat); c.position.y = 0.5;
      const a = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.18, 2.4), this.awningMat); a.position.y = 2.6;
      sg.add(c, a); g.add(sg);
    }

    if (data.streetLamps.length > 0) {
      const n = data.streetLamps.length;
      const poles = new THREE.InstancedMesh(this.lampPoleGeo, this.postMat, n);
      const bulbs = new THREE.InstancedMesh(this.lampBulbGeo, this.lampBulbMat, n);
      data.streetLamps.forEach((l, i) => {
        dummy.position.set(l.x, l.y + 3.0, l.z); dummy.rotation.set(0, l.yaw, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); poles.setMatrixAt(i, dummy.matrix);
        dummy.position.set(l.x + Math.sin(l.yaw) * 0.9, l.y + 5.9, l.z + Math.cos(l.yaw) * 0.9); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true; bulbs.instanceMatrix.needsUpdate = true;
      g.add(poles, bulbs);
    }

    for (const ks of data.kmSigns) {
      const y = this.terrain.getHeightAt(ks.x, ks.z);
      const kg = new THREE.Group();
      kg.position.set(ks.x, y, ks.z); kg.rotation.y = ks.yaw;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 6), this.postMat); post.position.y = 1.4;
      const tex = createDesertSignTexture(ks.title, ks.sub);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
      tempTextures.push(tex); tempMaterials.push(mat);
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.96, 0.14), mat); board.position.y = 2.6;
      kg.add(post, board); g.add(kg);
    }

    this.group.add(g);
    return { group: g, tempTextures, tempMaterials };
  }

  setGraphicsPreset(preset, isMobile = false) {
    this._activePreset = preset;
    if (isMobile) {
      this.streamRadiusCells = preset === 'ultra_high' ? 2 : 1;
      this.terrain?.setStreamingDistance(preset === 'ultra' || preset === 'ultra_high' ? 2 : 1);
      this.lodDetail = preset === 'low' ? 'low' : 'mid';
    } else {
      this.streamRadiusCells =
        preset === 'low' ? 1 : preset === 'medium' || preset === 'high' ? 1 : 2;
      this.terrain?.setStreamingDistance(
        preset === 'low' ? 1 : preset === 'medium' ? 2 : preset === 'high' ? 2 : 3
      );
      this.lodDetail = preset === 'low' ? 'low' : preset === 'medium' ? 'mid' : 'high';
    }
    this._lastCellX = null;
    this._lastCellZ = null;
    // Frustum culling enabled on all distant mesas & streamed cell meshes (road ribbon excluded)
    if (this.terrain?.distantMesas) {
      this.terrain.distantMesas.visible = preset !== 'low';
      this.terrain.distantMesas.traverse((obj) => {
        if (obj.isMesh) obj.frustumCulled = true;
      });
    }
    this.group.traverse((obj) => {
      if (obj.isMesh && obj.name !== 'Desert11KmRoadRibbon') obj.frustumCulled = true;
    });
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    for (const t of [this.rockPbr.map, this.woodPbr.map, this.asphaltPbr.map, this.adobeWallSet.map]) {
      if (t && t.anisotropy !== a) { t.anisotropy = a; t.needsUpdate = true; }
    }
  }

  update(dt, elapsed, isDark = false, rainIntensity = 0, vehiclePos = null) {
    if (vehiclePos) {
      this._syncNearColliders(vehiclePos.x, vehiclePos.z);
      this.streamAround(vehiclePos.x, vehiclePos.z);
      this.terrain?.streamAround(vehiclePos.x, vehiclePos.z);
    }
    const winGlow = isDark ? 2.8 : 0.25;
    for (const wm of this.windowMats) wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, winGlow, Math.min(1, dt * 3));
    const lampGlow = isDark ? 3.5 : 0.4;
    for (const lm of this.lampMats) lm.emissiveIntensity = THREE.MathUtils.lerp(lm.emissiveIntensity, lampGlow, Math.min(1, dt * 3));
    const blink = 1.6 + Math.abs(Math.sin(elapsed * 3.8)) * 2.4;
    for (const bm of this.beaconMats) bm.emissiveIntensity = blink;
  }

  dispose() {
    for (const [, b] of this._activeColliders.entries()) this.physicsWorld.removeBody(b);
    this._activeColliders.clear();
    for (const b of this.permanentBodies) this.physicsWorld.removeBody(b);
    this.permanentBodies.length = 0;
    for (const [, mounted] of this._loadedCells.entries()) {
      this.group.remove(mounted.group);
      for (const t of mounted.tempTextures) t.dispose();
      for (const m of mounted.tempMaterials) m.dispose();
    }
    this._loadedCells.clear();
    this._cells.clear();
    this._colliderGrid.clear();
    disposeObjectTree(this.group);
    this.scene.remove(this.group);
    for (const pbr of [this.woodPbr, this.rockPbr, this.asphaltPbr, this.adobeWallSet]) {
      pbr?.map?.dispose?.();
      pbr?.bumpMap?.dispose?.();
      pbr?.normalMap?.dispose?.();
      pbr?.roughnessMap?.dispose?.();
      pbr?.aoMap?.dispose?.();
    }
    this.softSprite?.dispose?.();
  }
}

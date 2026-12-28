import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createWaterShaderMaterial } from '../graphics/WaterShader.js';
import {
  createTerrainPbrSet,
  createMudPbrSet,
  createWetRockPbrSet,
  createBarkPbrSet,
  createWoodPbrSet,
  createFoliageBumpMap,
  createSoftParticleTexture,
  createNeonSignTexture,
} from '../graphics/PbrTextures.js';

export const JUNGLE_WORLD_SIZE = 5400; // Fits 13.0 km route comfortably inside [-2700, +2700]
export const JUNGLE_WORLD_HALF = JUNGLE_WORLD_SIZE / 2;

function createRng(seed = 3032026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const S = 1.6185; // Scales base ~8.03 km loop cleanly into ~13.00 km (12-14 km target)
function jNode(x, y, z) {
  return new THREE.Vector3(Math.round(x * S), y, Math.round(z * S));
}

/**
 * Continuous ~13.0 km Catmull-Rom tropical jungle spline connecting all 12 locations across 6 stages:
 *  - Stage 1 (Jungle Entry):          Jungle Garage -> Dense Forest -> Forest Gate
 *  - Stage 2 (Muddy Forest Road):     Deep mud, protruding roots & rocks -> Forest Rest Area
 *  - Stage 3 (Broken Wooden Bridge):  Chasm river & broken bridge -> Bridge Exit
 *  - Stage 4 (Waterfall Valley):      Giant waterfall & heavy rain -> Waterfall Camp
 *  - Stage 5 (River Crossing):        Flowing shallow river current + submerged rocks -> River Exit
 *  - Stage 6 (Rescue Camp):           Mountain Trails -> Small Jungle Villages -> Research Camp -> Rescue Base
 */
const JUNGLE_CONTROL_NODES = [
  // STAGE 1: Jungle Entry (~1.5 km)
  jNode(-1500, 18.0, -1240), // 0: Jungle Garage Start
  jNode(-1320, 18.0, -1180), // 1: Dense Forest Canopy Entry
  jNode(-1100, 19.0, -1080), // 2: Winding Fern Trail
  jNode(-860,  20.0, -980),  // 3: Forest Gate (Stage 1 Exit)

  // STAGE 2: Muddy Forest Road (~2.4 km)
  jNode(-580,  20.5, -1020), // 4: Muddy Track Entry
  jNode(-260,  19.5, -880),  // 5: Rooted Mud Bog 1
  jNode(40,    20.0, -1020), // 6: Deep Mud Trench
  jNode(340,   21.5, -860),  // 7: Mossy Boulder Bend
  jNode(620,   23.0, -700),  // 8: Forest Rest Area (Refuel + 50% Repair)

  // STAGE 3: Broken Wooden Bridge (~1.8 km)
  jNode(860,   29.0, -520),  // 9: River Gorge Climb
  jNode(1080,  34.0, -300),  // 10: Bridge Approach Plateau
  jNode(1020,  34.0, -40),   // 11: Broken Wooden Bridge North Bank
  jNode(1020,  34.0, 200),   // 12: Broken Wooden Bridge South Bank (Bridge Exit)
  jNode(840,   28.0, 420),   // 13: Gorge Descent Road

  // STAGE 4: Waterfall Valley (~2.1 km)
  jNode(600,   22.0, 620),   // 14: Waterfall Valley Entry (Triggers Heavy Rain)
  jNode(300,   20.5, 760),   // 15: Giant Waterfall Overlook Basin
  jNode(-20,   21.0, 820),   // 16: Misty Fern Pass
  jNode(-340,  22.5, 740),   // 17: Waterfall Camp (Refuel + 50% Repair)

  // STAGE 5: Flowing River Crossing (~2.0 km)
  jNode(-620,  24.0, 640),   // 18: Riverbank Approach
  jNode(-860,  24.0, 480),   // 19: Shallow River Crossing East Entry
  jNode(-1080, 24.0, 440),   // 20: Mid-River Current & Submerged Rocks
  jNode(-1280, 24.0, 380),   // 21: River Crossing West Exit

  // STAGE 6: Mountain Trails -> Small Jungle Villages -> Research Camp -> Rescue Base (~3.2 km)
  jNode(-1460, 36.0, 140),   // 22: Mountain Trail Switchback 1
  jNode(-1360, 48.0, -140),  // 23: Mountain Trail High Ridge
  jNode(-1100, 42.0, -320),  // 24: Small Jungle Village East
  jNode(-820,  32.0, -400),  // 25: Small Jungle Village Plaza
  jNode(-560,  24.0, -320),  // 26: Research Camp Outpost
  jNode(-320,  20.0, -180),  // 27: Rescue Base Gate
  jNode(-110,  20.0, -180),  // 28: Rescue Base Helipad & Parking Area
];

export const JUNGLE_ROAD_CURVE = new THREE.CatmullRomCurve3(JUNGLE_CONTROL_NODES, false, 'catmullrom', 0.34);
export const JUNGLE_ROAD_LENGTH = JUNGLE_ROAD_CURVE.getLength();
export const JUNGLE_SAMPLE_COUNT = 1300; // ~10 m resolution across ~13 km
export const JUNGLE_ROAD_POINTS = [];

for (let i = 0; i <= JUNGLE_SAMPLE_COUNT; i++) {
  const t = i / JUNGLE_SAMPLE_COUNT;
  const distM = t * JUNGLE_ROAD_LENGTH;
  const pt = JUNGLE_ROAD_CURVE.getPointAt(t);
  const tan = JUNGLE_ROAD_CURVE.getTangentAt(t);
  const tLen = Math.hypot(tan.x, tan.z) || 1;
  const ux = tan.x / tLen;
  const uz = tan.z / tLen;

  let zone = 'DENSE_FOREST';
  let halfW = 7.4;
  if (t < 0.105) {
    zone = 'JUNGLE_ENTRY';
    halfW = 7.4;
  } else if (t < 0.295) {
    zone = 'MUDDY_FOREST';
    halfW = 7.8;
  } else if (t < 0.455) {
    zone = 'BROKEN_BRIDGE';
    halfW = 6.5;
  } else if (t < 0.615) {
    zone = 'WATERFALL_VALLEY';
    halfW = 7.6;
  } else if (t < 0.755) {
    zone = 'RIVER_CROSSING';
    halfW = 8.8;
  } else if (t < 0.865) {
    zone = 'MOUNTAIN_TRAILS';
    halfW = 6.6;
  } else if (t < 0.935) {
    zone = 'JUNGLE_VILLAGE';
    halfW = 7.8;
  } else {
    zone = 'RESCUE_BASE';
    halfW = 9.4;
  }

  JUNGLE_ROAD_POINTS.push({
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

export function getJungleBoundaryHalfWidth(p) {
  if (!p) return 8.5;
  if (p.distM < 42) return p.halfW + 3.6; // Wide Jungle Garage bay
  if (p.distM > JUNGLE_ROAD_LENGTH - 75) return p.halfW + 5.0; // Wide Rescue Base helipad courtyard
  if (p.zone === 'RIVER_CROSSING') return p.halfW + 2.8;
  return p.halfW + 1.0;
}

const J_GRID_CELL = 95;
const J_ROAD_HASH = new Map();
for (let i = 0; i < JUNGLE_ROAD_POINTS.length; i++) {
  const p = JUNGLE_ROAD_POINTS[i];
  const cx = Math.floor(p.x / J_GRID_CELL);
  const cz = Math.floor(p.z / J_GRID_CELL);
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const k = `${cx + ox},${cz + oz}`;
      let list = J_ROAD_HASH.get(k);
      if (!list) { list = []; J_ROAD_HASH.set(k, list); }
      list.push(p);
    }
  }
}

export function queryJungleRoadAt(x, z) {
  const cx = Math.floor(x / J_GRID_CELL);
  const cz = Math.floor(z / J_GRID_CELL);
  const list = J_ROAD_HASH.get(`${cx},${cz}`);
  let best = JUNGLE_ROAD_POINTS[0];
  let bestSq = Infinity;
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const dx = p.x - x;
      const dz = p.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) { bestSq = dSq; best = p; }
    }
  } else {
    for (let i = 0; i < JUNGLE_ROAD_POINTS.length; i += 4) {
      const p = JUNGLE_ROAD_POINTS[i];
      const dSq = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (dSq < bestSq) { bestSq = dSq; best = p; }
    }
  }
  return { point: best, dist: Math.sqrt(bestSq) };
}

export function getJungleRoadPointAtKm(km) {
  const targetM = Math.max(0, Math.min(JUNGLE_ROAD_LENGTH, km * 1000));
  const idx = Math.min(JUNGLE_SAMPLE_COUNT, Math.round((targetM / JUNGLE_ROAD_LENGTH) * JUNGLE_SAMPLE_COUNT));
  return JUNGLE_ROAD_POINTS[idx];
}

function jn(idx) {
  return JUNGLE_CONTROL_NODES[idx];
}

const startYaw = Math.atan2(jn(1).x - jn(0).x, jn(1).z - jn(0).z);
const startDirX = Math.sin(startYaw);
const startDirZ = Math.cos(startYaw);

export const JUNGLE_START_SPAWN = {
  x: jn(0).x + startDirX * 14,
  z: jn(0).z + startDirZ * 14,
  yaw: startYaw,
};

export const JUNGLE_GARAGE_POS = {
  x: jn(0).x + startDirX * 11,
  z: jn(0).z + startDirZ * 11,
  yaw: startYaw,
};

// Broken Wooden Bridge spans North-South between nodes 11 & 12 at flat y = 34.0
const bridgeMidX = Math.round((jn(11).x + jn(12).x) * 0.5);
const bridgeMidZ = Math.round((jn(11).z + jn(12).z) * 0.5);
export const BROKEN_BRIDGE = {
  x: bridgeMidX,
  z: bridgeMidZ,
  length: 108,
  width: 8.6,
  deckY: 34.0,
  riverFloorY: 14.0,
  waterY: 16.5,
  rampLen: 26,
};

// Giant Waterfall plunges on the south edge of node 15 basin
export const JUNGLE_WATERFALL = {
  x: jn(15).x + 6,
  z: jn(15).z + 52,
  waterY: 19.2,
  topY: 64.0,
  width: 42,
};

// Flowing shallow River Crossing across nodes 19 -> 21
export const RIVER_CROSSING = {
  x: jn(20).x,
  z: jn(20).z,
  waterY: 24.72,
  width: 220,
  currentX: 0.45,
  currentZ: 3.6, // Lateral river current pushing south!
};

function jKm(x, z) {
  return Number((queryJungleRoadAt(x, z).point.distM / 1000).toFixed(2));
}

export const JUNGLE_KEY_NODES = {
  garage: { x: JUNGLE_START_SPAWN.x, z: JUNGLE_START_SPAWN.z, y: jn(0).y },
  denseForest: { x: jn(1).x, z: jn(1).z, y: jn(1).y },
  forestGate: { x: jn(3).x, z: jn(3).z, y: jn(3).y },
  mudRoad: { x: jn(5).x, z: jn(5).z, y: jn(5).y },
  restArea: { x: jn(8).x, z: jn(8).z, y: jn(8).y },
  bridgeExit: { x: bridgeMidX, z: bridgeMidZ + 66, y: 34.0 },
  waterfallEntry: { x: jn(14).x, z: jn(14).z, y: jn(14).y },
  waterfallView: { x: jn(15).x, z: jn(15).z, y: jn(15).y },
  waterfallCamp: { x: jn(17).x, z: jn(17).z, y: jn(17).y },
  riverEntry: { x: jn(19).x, z: jn(19).z, y: jn(19).y },
  riverMid: { x: jn(20).x, z: jn(20).z, y: jn(20).y },
  riverExit: { x: jn(21).x, z: jn(21).z, y: jn(21).y },
  mountainTrails: { x: jn(23).x, z: jn(23).z, y: jn(23).y },
  jungleVillage: { x: jn(25).x, z: jn(25).z, y: jn(25).y },
  researchCamp: { x: jn(26).x, z: jn(26).z, y: jn(26).y },
  rescueGate: { x: jn(27).x, z: jn(27).z, y: jn(27).y },
  rescueBase: { x: jn(28).x, z: jn(28).z, y: jn(28).y },
};

/**
 * All 12 named locations connecting Jungle Garage -> Rescue Base.
 */
export const JUNGLE_LOCATIONS = [
  { id: 1, key: 'jungle_garage', name: 'Jungle Garage', short: 'Garage', x: JUNGLE_KEY_NODES.garage.x, z: JUNGLE_KEY_NODES.garage.z, km: 0.0 },
  { id: 2, key: 'dense_forest', name: 'Dense Forest', short: 'Forest', x: JUNGLE_KEY_NODES.denseForest.x, z: JUNGLE_KEY_NODES.denseForest.z, km: jKm(JUNGLE_KEY_NODES.denseForest.x, JUNGLE_KEY_NODES.denseForest.z) },
  { id: 3, key: 'muddy_forest_road', name: 'Muddy Forest Road', short: 'Mud Road', x: JUNGLE_KEY_NODES.mudRoad.x, z: JUNGLE_KEY_NODES.mudRoad.z, km: jKm(JUNGLE_KEY_NODES.mudRoad.x, JUNGLE_KEY_NODES.mudRoad.z) },
  { id: 4, key: 'forest_rest_area', name: 'Forest Rest Area', short: 'Rest Area', x: JUNGLE_KEY_NODES.restArea.x, z: JUNGLE_KEY_NODES.restArea.z, km: jKm(JUNGLE_KEY_NODES.restArea.x, JUNGLE_KEY_NODES.restArea.z) },
  { id: 5, key: 'broken_wooden_bridge', name: 'Broken Wooden Bridge', short: 'Bridge', x: bridgeMidX, z: bridgeMidZ, km: jKm(bridgeMidX, bridgeMidZ) },
  { id: 6, key: 'waterfall_valley', name: 'Waterfall Valley', short: 'Waterfall', x: JUNGLE_KEY_NODES.waterfallView.x, z: JUNGLE_KEY_NODES.waterfallView.z, km: jKm(JUNGLE_KEY_NODES.waterfallView.x, JUNGLE_KEY_NODES.waterfallView.z) },
  { id: 7, key: 'waterfall_camp', name: 'Waterfall Camp', short: 'WF Camp', x: JUNGLE_KEY_NODES.waterfallCamp.x, z: JUNGLE_KEY_NODES.waterfallCamp.z, km: jKm(JUNGLE_KEY_NODES.waterfallCamp.x, JUNGLE_KEY_NODES.waterfallCamp.z) },
  { id: 8, key: 'flowing_river_crossing', name: 'Flowing River Crossing', short: 'River Ford', x: JUNGLE_KEY_NODES.riverMid.x, z: JUNGLE_KEY_NODES.riverMid.z, km: jKm(JUNGLE_KEY_NODES.riverMid.x, JUNGLE_KEY_NODES.riverMid.z) },
  { id: 9, key: 'mountain_trails', name: 'Mountain Trails', short: 'Trails', x: JUNGLE_KEY_NODES.mountainTrails.x, z: JUNGLE_KEY_NODES.mountainTrails.z, km: jKm(JUNGLE_KEY_NODES.mountainTrails.x, JUNGLE_KEY_NODES.mountainTrails.z) },
  { id: 10, key: 'small_jungle_villages', name: 'Small Jungle Villages', short: 'Village', x: JUNGLE_KEY_NODES.jungleVillage.x, z: JUNGLE_KEY_NODES.jungleVillage.z, km: jKm(JUNGLE_KEY_NODES.jungleVillage.x, JUNGLE_KEY_NODES.jungleVillage.z) },
  { id: 11, key: 'research_camp', name: 'Research Camp', short: 'Research', x: JUNGLE_KEY_NODES.researchCamp.x, z: JUNGLE_KEY_NODES.researchCamp.z, km: jKm(JUNGLE_KEY_NODES.researchCamp.x, JUNGLE_KEY_NODES.researchCamp.z) },
  { id: 12, key: 'rescue_base', name: 'Rescue Base', short: 'Rescue Base', x: JUNGLE_KEY_NODES.rescueBase.x, z: JUNGLE_KEY_NODES.rescueBase.z, km: jKm(JUNGLE_KEY_NODES.rescueBase.x, JUNGLE_KEY_NODES.rescueBase.z) },
];

export const JUNGLE_NPC_SPOTS = {
  rangerNpc: { x: JUNGLE_START_SPAWN.x + startDirX * 20 - startDirZ * 5.2, z: JUNGLE_START_SPAWN.z + startDirZ * 20 + startDirX * 5.2, yaw: startYaw + Math.PI },
  cargoZone: { x: JUNGLE_START_SPAWN.x + startDirX * 22, z: JUNGLE_START_SPAWN.z + startDirZ * 22, radius: 10.5 },
  scientistNpc: { x: jn(28).x - 8, z: jn(28).z - 8.5, yaw: 0.45 },
  parkingZone: { x: jn(28).x, z: jn(28).z, width: 8.0, length: 11.2, yaw: Math.PI / 2, radius: 9.0 },
};

export const JUNGLE_FUEL_STATIONS = [
  { label: 'Jungle Garage Pump', x: JUNGLE_START_SPAWN.x - startDirZ * 9, z: JUNGLE_START_SPAWN.z + startDirX * 9, radius: 10 },
  { label: 'Forest Rest Area Fuel', x: JUNGLE_KEY_NODES.restArea.x + 8, z: JUNGLE_KEY_NODES.restArea.z - 8, radius: 12 },
  { label: 'Waterfall Camp Supply', x: JUNGLE_KEY_NODES.waterfallCamp.x + 8, z: JUNGLE_KEY_NODES.waterfallCamp.z + 8, radius: 12 },
  { label: 'Rescue Base Fuel', x: JUNGLE_KEY_NODES.rescueGate.x + 12, z: JUNGLE_KEY_NODES.rescueGate.z + 10, radius: 12 },
];

export function getBridgeRiverChasmFactor(x, z) {
  const dx = Math.abs(x - BROKEN_BRIDGE.x);
  const dz = Math.abs(z - BROKEN_BRIDGE.z);
  if (dz > 58 || dx > 165) return 0;
  const along = dz < 28 ? 1.0 : 1.0 - (dz - 28) / 30;
  const across = dx < 120 ? 1.0 : 1.0 - (dx - 120) / 45;
  return Math.max(0, Math.min(1, along * across));
}

export function getJungleMudFactor(x, z) {
  const rq = queryJungleRoadAt(x, z);
  if (rq.dist > 18) return 0;
  if (rq.point.zone === 'MUDDY_FOREST') {
    const wave = 0.65 + 0.35 * Math.sin(x * 0.045) * Math.cos(z * 0.045);
    return Math.min(1, Math.max(0.35, wave));
  }
  if (rq.point.zone === 'WATERFALL_VALLEY') {
    return 0.35;
  }
  return 0;
}

export function getJungleWaterFactor(x, z) {
  // Shallow Flowing River Crossing (Stage 5)
  const q = queryJungleRoadAt(x, z);
  if (q.point.zone === 'RIVER_CROSSING' && q.dist < 140) {
    const along = Math.abs(q.point.x - RIVER_CROSSING.x);
    if (along < 260) {
      return Math.max(0, Math.min(1, 1 - Math.abs(q.point.z - RIVER_CROSSING.z) / 140));
    }
  }
  // Under Broken Bridge gorge river
  const chasm = getBridgeRiverChasmFactor(x, z);
  if (chasm > 0.45) return chasm;
  // Waterfall plunge pool
  const dWf = Math.hypot(x - JUNGLE_WATERFALL.x, z - (JUNGLE_WATERFALL.z - 28));
  if (dWf < 44) return Math.max(0, 1 - dWf / 44);
  return 0;
}

const CHUNK_SIZE = 160;
const CHUNK_SEGS = 24;
const PROP_CELL_SIZE = 200;
const COLLIDER_CELL_SIZE = 32;
const COLLIDER_ACTIVE_RADIUS = 64;

function createJungleSignTexture(title, sub = '', bg = '#134e4a', border = '#5eead4') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 176;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 176);
  ctx.strokeStyle = border; ctx.lineWidth = 10; ctx.strokeRect(10, 10, 492, 156);
  ctx.fillStyle = '#f0fdfa'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText(title, 256, sub ? 66 : 88);
  if (sub) {
    ctx.fillStyle = '#99f6e4';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(sub, 256, 122);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(root) {
  root.traverse((obj) => {
    obj.geometry?.dispose?.();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) m.dispose?.();
    }
  });
}

/**
 * Memory-safe streaming 13.0 km Tropical Jungle terrain with deep mud ruts,
 * protruding root ridges, carved Broken Bridge river chasm, Waterfall basin,
 * Flowing River Crossing ford with real lateral current, and crevice AO PBR maps.
 */
export class JungleTerrain {
  constructor(scene, physicsWorld) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.level = 3;
    this.worldSize = JUNGLE_WORLD_SIZE;
    this.streamingRadius = 2;

    this.group = new THREE.Group();
    this.group.name = 'Level3JungleTerrain';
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

    this.mudPbr = createMudPbrSet(2, 16);
    if (this.mudPbr.aoMap) this.mudPbr.aoMap.channel = 0;

    this.ramps = [];
    this.waterLevel = RIVER_CROSSING.waterY;
    this.upperWaterLevel = JUNGLE_WATERFALL.waterY;

    this.terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.terrainPbr.map,
      bumpMap: this.terrainPbr.bumpMap,
      bumpScale: 0.45,
      roughnessMap: this.terrainPbr.roughnessMap,
      aoMap: this.terrainPbr.aoMap || null,
      aoMapIntensity: 0.62,
      roughness: 0.9,
      metalness: 0.05,
    });

    this.chunks = new Map();
    this._lastChunkX = null;
    this._lastChunkZ = null;

    this._buildJungleRoadRibbon();
    this._buildDistantPeaks();
    this.streamAround(JUNGLE_START_SPAWN.x, JUNGLE_START_SPAWN.z);
  }

  getMinimapData() {
    return {
      theme: 'jungle',
      roadPoints: JUNGLE_ROAD_POINTS,
      bridge: BROKEN_BRIDGE,
      fuelStations: JUNGLE_FUEL_STATIONS,
      locations: JUNGLE_LOCATIONS,
      patches: [],
      getWaterFactor: getJungleWaterFactor,
    };
  }

  getSoundLandmarks() {
    return [
      { x: BROKEN_BRIDGE.x, z: BROKEN_BRIDGE.z, weight: 1.0 },
      { x: JUNGLE_WATERFALL.x, z: JUNGLE_WATERFALL.z - 22, weight: 0.6 },
      { x: RIVER_CROSSING.x, z: RIVER_CROSSING.z, weight: 0.9 },
    ];
  }

  getMudFactor(x, z) {
    return getJungleMudFactor(x, z);
  }

  getIceFactor() {
    return 0;
  }

  getSandFactor() {
    return 0;
  }

  getWaterDepth(x, z) {
    const wf = getJungleWaterFactor(x, z);
    if (wf <= 0.1) return 0;
    const h = this.getHeightAt(x, z);
    if (getBridgeRiverChasmFactor(x, z) > 0.45) {
      return Math.max(0, BROKEN_BRIDGE.waterY - h);
    }
    const dWf = Math.hypot(x - JUNGLE_WATERFALL.x, z - (JUNGLE_WATERFALL.z - 28));
    if (dWf < 44) return Math.max(0, JUNGLE_WATERFALL.waterY - h);
    return Math.max(0, Math.min(1.15, (RIVER_CROSSING.waterY - h) * 0.95));
  }

  /**
   * Returns lateral river current push vector inside the Flowing River Crossing (Stage 5).
   */
  getWaterCurrentAt(x, z) {
    const q = queryJungleRoadAt(x, z);
    if (q.point.zone === 'RIVER_CROSSING' && q.dist < 65) {
      return { x: RIVER_CROSSING.currentX, z: RIVER_CROSSING.currentZ };
    }
    return null;
  }

  getZoneAt(x, z) {
    return queryJungleRoadAt(x, z).point.zone;
  }

  getHeightAt(x, z) {
    const rq = queryJungleRoadAt(x, z);
    const p = rq.point;
    const d = rq.dist;

    // Gentle lush jungle undulations outside the road
    const hill =
      Math.sin(x * 0.009) * Math.cos(z * 0.008) * 14.0 +
      Math.sin((x + z) * 0.022) * 3.8 +
      Math.cos(x * 0.055 - z * 0.045) * 1.1;

    let h;
    if (d <= p.halfW + 1.8) {
      h = p.y;
    } else {
      const blend = Math.min(1, (d - (p.halfW + 1.8)) / 36);
      const sm = blend * blend * (3 - 2 * blend);
      const bankOffset = p.zone === 'MOUNTAIN_TRAILS' ? 9.5 : 4.2;
      h = THREE.MathUtils.lerp(p.y, p.y + bankOffset + hill, sm);
    }

    // Muddy Forest Road protruding root ridges & soft ruts (Stage 2)
    if (p.zone === 'MUDDY_FOREST' && d < p.halfW + 2.5) {
      const rut = Math.sin(x * 0.34 + z * 0.21) * 0.22 + Math.cos(z * 0.55 - x * 0.4) * 0.16;
      h += rut;
    }

    // Flowing River Crossing shallow submerged dip + rocky bumps (Stage 5)
    if (p.zone === 'RIVER_CROSSING' && d < p.halfW + 24) {
      const wFactor = Math.max(0, 1 - Math.abs(p.x - RIVER_CROSSING.x) / 390);
      const dip = 0.68 * wFactor;
      const submergedBump = (Math.sin(x * 0.38) * Math.cos(z * 0.32) + 0.15) * 0.24 * wFactor;
      h -= dip - submergedBump;
    }

    // Carve Broken Wooden Bridge river gorge cleanly below deckY = 34.0
    const chasm = getBridgeRiverChasmFactor(x, z);
    if (chasm > 0) {
      h = THREE.MathUtils.lerp(h, BROKEN_BRIDGE.riverFloorY, chasm * chasm);
    }

    return h;
  }

  _colorVertex(outCol, x, y, z) {
    const rq = queryJungleRoadAt(x, z);
    const p = rq.point;
    const d = rq.dist;
    const onRoad = d < p.halfW + 1.2;

    if (getBridgeRiverChasmFactor(x, z) > 0.45 && y < BROKEN_BRIDGE.waterY + 1.4) {
      outCol.setRGB(0.24, 0.29, 0.26); // Wet mossy river bed
      return;
    }
    if (p.zone === 'MUDDY_FOREST' && onRoad) {
      outCol.setRGB(0.28, 0.2, 0.13); // Deep rich brown jungle mud
    } else if (p.zone === 'RIVER_CROSSING' && onRoad) {
      outCol.setRGB(0.32, 0.33, 0.29); // Wet cobble river ford
    } else if (onRoad) {
      outCol.setRGB(0.38, 0.31, 0.21); // Packed damp forest trail
    } else if (y > 42) {
      outCol.setRGB(0.22, 0.32, 0.19); // Misty mossy ridge
    } else if (p.zone === 'WATERFALL_VALLEY') {
      outCol.setRGB(0.14, 0.34, 0.16); // Lush wet fern green
    } else {
      outCol.setRGB(0.18, 0.35, 0.16); // Deep tropical jungle foliage floor
    }
  }

  setStreamingDistance(visualRadius = 2) {
    this.streamingRadius = Math.max(1, Math.min(3, Math.round(visualRadius)));
    this._lastChunkX = null;
    this._lastChunkZ = null;
  }

  streamAround(vx, vz) {
    const ccx = Math.floor(vx / CHUNK_SIZE);
    const ccz = Math.floor(vz / CHUNK_SIZE);
    if (ccx === this._lastChunkX && ccz === this._lastChunkZ) return;
    this._lastChunkX = ccx;
    this._lastChunkZ = ccz;

    const visR = this.streamingRadius;
    const physR = 1;
    const wanted = new Set();

    for (let ox = -visR; ox <= visR; ox++) {
      for (let oz = -visR; oz <= visR; oz++) {
        const cx = ccx + ox;
        const cz = ccz + oz;
        const k = `${cx},${cz}`;
        wanted.add(k);
        const needPhys = Math.abs(ox) <= physR && Math.abs(oz) <= physR;
        const existing = this.chunks.get(k);
        if (!existing) {
          this.chunks.set(k, this._createChunk(cx, cz, needPhys));
        } else if (needPhys && !existing.body) {
          existing.body = this._createChunkPhysics(cx, cz, existing.heights);
        } else if (!needPhys && existing.body) {
          this.physicsWorld.removeBody(existing.body);
          existing.body = null;
        }
      }
    }

    for (const [k, entry] of this.chunks.entries()) {
      if (!wanted.has(k)) {
        this.group.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        if (entry.body) this.physicsWorld.removeBody(entry.body);
        this.chunks.delete(k);
      }
    }
  }

  _createChunk(cx, cz, withPhysics) {
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;
    const n = CHUNK_SEGS;
    const step = CHUNK_SIZE / n;

    const heights = [];
    const positions = new Float32Array((n + 1) * (n + 1) * 3);
    const uvs = new Float32Array((n + 1) * (n + 1) * 2);
    const colors = new Float32Array((n + 1) * (n + 1) * 3);
    const tmpCol = new THREE.Color();

    let ptr = 0, uvPtr = 0;
    for (let ix = 0; ix <= n; ix++) {
      const colH = [];
      heights.push(colH);
      for (let iz = 0; iz <= n; iz++) {
        const wx = originX + ix * step;
        const wz = originZ + iz * step;
        const wy = this.getHeightAt(wx, wz);
        colH.push(wy);
        positions[ptr] = wx;
        positions[ptr + 1] = wy;
        positions[ptr + 2] = wz;
        uvs[uvPtr] = ix / n;
        uvs[uvPtr + 1] = iz / n;
        this._colorVertex(tmpCol, wx, wy, wz);
        colors[ptr] = tmpCol.r;
        colors[ptr + 1] = tmpCol.g;
        colors[ptr + 2] = tmpCol.b;
        ptr += 3; uvPtr += 2;
      }
    }

    const indices = [];
    for (let ix = 0; ix < n; ix++) {
      for (let iz = 0; iz < n; iz++) {
        const a = ix * (n + 1) + iz;
        const b = a + 1;
        const c = (ix + 1) * (n + 1) + iz;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, this.terrainMat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    this.group.add(mesh);

    const body = withPhysics ? this._createChunkPhysics(cx, cz, heights) : null;
    return { mesh, body, heights };
  }

  _createChunkPhysics(cx, cz, heights) {
    const n = CHUNK_SEGS;
    const step = CHUNK_SIZE / n;
    // Cannon-es Heightfield matrix maps col ix -> local X, row iz -> local Y rotated -PI/2 around X => world -Z
    // Invert Z order cleanly so physics matches Three.js mesh vertices identically!
    const matrix = [];
    for (let ix = 0; ix <= n; ix++) {
      const row = [];
      for (let iz = 0; iz <= n; iz++) {
        row.push(heights[ix][n - iz]);
      }
      matrix.push(row);
    }
    const shape = new CANNON.Heightfield(matrix, { elementSize: step });
    const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ground });
    body.addShape(shape);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.position.set(cx * CHUNK_SIZE, 0, (cz + 1) * CHUNK_SIZE);
    this.physicsWorld.addBody(body);
    return body;
  }

  _buildJungleRoadRibbon() {
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];
    const cTmp = new THREE.Color();

    for (let i = 0; i < JUNGLE_ROAD_POINTS.length; i++) {
      const p = JUNGLE_ROAD_POINTS[i];
      if (getBridgeRiverChasmFactor(p.x, p.z) > 0.72) continue;
      const hw = p.halfW;
      const yBase = this.getHeightAt(p.x, p.z) + 0.08;
      positions.push(p.x - p.nx * hw, yBase, p.z - p.nz * hw);
      positions.push(p.x + p.nx * hw, yBase, p.z + p.nz * hw);
      uvs.push(0, p.distM / 18, 1, p.distM / 18);
      if (p.zone === 'MUDDY_FOREST') cTmp.set('#4c3420');
      else if (p.zone === 'RIVER_CROSSING') cTmp.set('#4a5550');
      else if (p.zone === 'JUNGLE_VILLAGE' || p.zone === 'RESCUE_BASE') cTmp.set('#63543e');
      else cTmp.set('#5a4630');
      colors.push(cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b);
      if (i > 0 && positions.length >= 12) {
        const prev = JUNGLE_ROAD_POINTS[i - 1];
        if (Math.hypot(p.x - prev.x, p.z - prev.z) < 25 && getBridgeRiverChasmFactor(prev.x, prev.z) <= 0.72) {
          const base = positions.length / 3 - 4;
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    this.roadRibbonMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map: this.mudPbr.map,
      bumpMap: this.mudPbr.bumpMap,
      bumpScale: 0.25,
      roughnessMap: this.mudPbr.roughnessMap,
      aoMap: this.mudPbr.aoMap || null,
      aoMapIntensity: 0.55,
      roughness: 0.78,
      clearcoat: 0.2,
      clearcoatRoughness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ribbon = new THREE.Mesh(geo, this.roadRibbonMat);
    ribbon.receiveShadow = true;
    ribbon.frustumCulled = false;
    ribbon.name = 'Jungle13KmRoadRibbon';
    this.group.add(ribbon);
  }

  _buildDistantPeaks() {
    const mat = new THREE.MeshStandardMaterial({ color: '#274434', roughness: 0.96, flatShading: true });
    this.distantPeaks = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 500 + (i % 3) * 65;
      const r = 68 + (i % 4) * 24;
      const h = 110 + (i % 4) * 40;
      const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mat);
      m.position.set(Math.cos(ang) * dist, h * 0.34, Math.sin(ang) * dist);
      m.rotation.y = i * 0.9;
      m.frustumCulled = true;
      this.distantPeaks.add(m);
    }
    this.group.add(this.distantPeaks);
  }

  setWetness(rainIntensity = 0) {
    if (this.roadRibbonMat) {
      this.roadRibbonMat.clearcoat = THREE.MathUtils.clamp(0.18 + rainIntensity * 0.78, 0.18, 0.96);
      this.roadRibbonMat.roughness = THREE.MathUtils.clamp(0.78 - rainIntensity * 0.42, 0.32, 0.85);
    }
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    for (const tex of [this.terrainPbr.map, this.mudPbr.map, this.mudPbr.bumpMap]) {
      if (tex && tex.anisotropy !== a) { tex.anisotropy = a; tex.needsUpdate = true; }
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
    for (const pbr of [this.terrainPbr, this.mudPbr]) {
      pbr?.map?.dispose?.();
      pbr?.bumpMap?.dispose?.();
      pbr?.normalMap?.dispose?.();
      pbr?.roughnessMap?.dispose?.();
      pbr?.aoMap?.dispose?.();
    }
  }
}

/**
 * Memory-safe streaming Tropical Jungle Environment Manager:
 *  - High-poly procedural landmarks: Jungle Garage, Forest Gate, Forest Rest Area,
 *    Broken Wooden Bridge (solid plank & railing colliders!), Giant Waterfall + Pool,
 *    Waterfall Camp, Small Jungle Villages (stilt huts/thatch roofs), Research Camp & Rescue Base!
 *  - Animated GLSL WaterShader + real-time Reflector Planar Reflections (HIGH/ULTRA/ULTRA-HIGH)
 *  - GPU-Instanced tall jungle trees, bushes/ferns, grass tufts, surface tree roots,
 *    wet mossy boulders, falling leaves, lanterns & both-side road boundaries
 *  - Rolling O(1) spatial Cannon-es collider grid & full dispose()!
 */
export class JungleEnvironmentManager {
  constructor(scene, physicsWorld, terrain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.group.name = 'Level3JungleEnv';
    this.scene.add(this.group);

    this.bridges = [BROKEN_BRIDGE];
    this.permanentBodies = [];
    this.windowMats = [];
    this.lampMats = [];
    this.beaconMats = [];
    this.mistParticles = [];
    this.practicalLightSources = [];
    this.riverReflector = null;
    this.riverWaterMat = null;
    this.fordWaterMat = null;

    this.streamRadiusCells = 1;
    this.lodDetail = 'mid';
    this._activePreset = 'medium';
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
    this.barkPbr = createBarkPbrSet();
    this.wetRockPbr = createWetRockPbrSet(2, 2);
    if (this.wetRockPbr.aoMap) this.wetRockPbr.aoMap.channel = 0;
    this.foliageBump = createFoliageBumpMap();
    this.softSprite = createSoftParticleTexture();
    this.waterfallTex = this._createWaterfallSheetTexture();

    this._initSharedAssets();
    this._buildWaterAndWaterfall();
    this._buildFallingLeaves();
    this._buildMajorLandmarks();
    this._registerPracticalLights();
    this._planStreamedJungleProps();
    this.streamAround(JUNGLE_START_SPAWN.x, JUNGLE_START_SPAWN.z);
  }

  _createWaterfallSheetTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#c8f5ff'); g.addColorStop(0.5, '#68c8de'); g.addColorStop(1, '#eafcff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(180,235,248,0.28)';
      ctx.fillRect((i * 19) % 124, (i * 41) % 230, 3 + (i % 5), 26 + (i % 45));
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _initSharedAssets() {
    this.trunkMat = new THREE.MeshStandardMaterial({ map: this.barkPbr.map, bumpMap: this.barkPbr.bumpMap, bumpScale: 0.25, roughness: 0.94 });
    this.canopyMat = new THREE.MeshStandardMaterial({ color: '#1b5e2e', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.86 });
    this.fernMat = new THREE.MeshStandardMaterial({ color: '#2e7d32', bumpMap: this.foliageBump, bumpScale: 0.14, roughness: 0.85 });
    this.grassMat = new THREE.MeshStandardMaterial({ color: '#3b8c37', roughness: 0.9 });
    this.rockMat = new THREE.MeshStandardMaterial({
      map: this.wetRockPbr.map,
      bumpMap: this.wetRockPbr.bumpMap,
      bumpScale: 0.34,
      roughnessMap: this.wetRockPbr.roughnessMap,
      aoMap: this.wetRockPbr.aoMap,
      aoMapIntensity: 0.72,
      roughness: 0.65,
    });
    this.woodMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, bumpMap: this.woodPbr.bumpMap, bumpScale: 0.22, roughness: 0.88 });
    this.thatchMat = new THREE.MeshStandardMaterial({ color: '#8f6d3f', roughness: 0.95 });
    this.railMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.62, roughness: 0.44 });
    this.postMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.45, roughness: 0.65 });
    this.curbMat = new THREE.MeshStandardMaterial({ map: this.wetRockPbr.map, color: '#6b756c', roughness: 0.88 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.76, roughness: 0.38 });
    this.winMat = new THREE.MeshPhysicalMaterial({ color: '#fff3cc', emissive: '#ffaa38', emissiveIntensity: 0.3, roughness: 0.1, clearcoat: 1.0 });
    this.windowMats.push(this.winMat);
    this.lampBulbMat = new THREE.MeshStandardMaterial({ color: '#fffbe6', emissive: '#ffbe58', emissiveIntensity: 0.45 });
    this.lampMats.push(this.lampBulbMat);

    this.trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 8.8, 7);
    this.canopyGeo1 = new THREE.DodecahedronGeometry(3.8, 1);
    this.canopyGeo2 = new THREE.ConeGeometry(2.9, 4.4, 7);
    this.bushGeo = new THREE.DodecahedronGeometry(1.1, 0);
    this.grassGeo = new THREE.ConeGeometry(0.24, 0.85, 4);
    this.rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
    this.rootGeo = new THREE.CylinderGeometry(0.18, 0.28, 4.8, 6);
    this.railBeamGeo = new THREE.BoxGeometry(0.2, 0.3, 1.0);
    this.railPostGeo = new THREE.BoxGeometry(0.18, 1.15, 0.18);
    this.fenceRailGeo = new THREE.BoxGeometry(0.15, 0.15, 1.0);
    this.curbGeo = new THREE.BoxGeometry(0.45, 0.42, 1.0);
    this.lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.8, 7);
    this.lampBulbGeo = new THREE.BoxGeometry(0.32, 0.14, 0.52);
    this.crateGeo = new THREE.BoxGeometry(1.05, 0.9, 1.05);
  }

  _buildWaterAndWaterfall() {
    this.riverWaterMat = createWaterShaderMaterial({
      shallowColor: '#259eb0',
      deepColor: '#0b3848',
      foamColor: '#e8f9fc',
      flowSpeed: 0.36,
      waveHeight: 0.12,
      baseOpacity: 0.82,
    });
    this.fordWaterMat = createWaterShaderMaterial({
      shallowColor: '#2cb0bd',
      deepColor: '#125364',
      foamColor: '#edfafe',
      flowSpeed: 0.44,
      waveHeight: 0.08,
      baseOpacity: 0.72,
    });

    // Real-time planar Reflector under Broken Bridge river gorge (HIGH/ULTRA/ULTRA-HIGH)
    try {
      const reflGeo = new THREE.PlaneGeometry(240, 120);
      this.riverReflector = new Reflector(reflGeo, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x6eaeb8,
      });
      this.riverReflector.rotation.x = -Math.PI / 2;
      this.riverReflector.position.set(BROKEN_BRIDGE.x, BROKEN_BRIDGE.waterY - 0.06, BROKEN_BRIDGE.z);
      this.riverReflector.visible = false;
      this.group.add(this.riverReflector);
    } catch {
      this.riverReflector = null;
    }

    // Broken Bridge Gorge River plane
    const gorgeRiver = new THREE.Mesh(new THREE.PlaneGeometry(260, 124), this.riverWaterMat);
    gorgeRiver.rotation.x = -Math.PI / 2;
    gorgeRiver.position.set(BROKEN_BRIDGE.x, BROKEN_BRIDGE.waterY, BROKEN_BRIDGE.z);
    this.group.add(gorgeRiver);

    // Flowing Shallow River Crossing plane (Stage 5 — full 700 m span) + planar Reflector
    const fordCenterX = Math.round((JUNGLE_KEY_NODES.riverEntry.x + JUNGLE_KEY_NODES.riverExit.x) * 0.5);
    const fordCenterZ = Math.round((JUNGLE_KEY_NODES.riverEntry.z + JUNGLE_KEY_NODES.riverExit.z) * 0.5);
    const fordAngle = Math.atan2(
      JUNGLE_KEY_NODES.riverExit.z - JUNGLE_KEY_NODES.riverEntry.z,
      JUNGLE_KEY_NODES.riverExit.x - JUNGLE_KEY_NODES.riverEntry.x
    );
    try {
      this.fordReflector = new Reflector(new THREE.PlaneGeometry(760, 200), {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x6fb2bf,
      });
      this.fordReflector.rotation.x = -Math.PI / 2;
      this.fordReflector.rotation.z = -fordAngle;
      this.fordReflector.position.set(fordCenterX, RIVER_CROSSING.waterY - 0.06, fordCenterZ);
      this.fordReflector.visible = false;
      this.group.add(this.fordReflector);
    } catch {
      this.fordReflector = null;
    }
    const fordRiver = new THREE.Mesh(new THREE.PlaneGeometry(780, 210), this.fordWaterMat);
    fordRiver.rotation.x = -Math.PI / 2;
    fordRiver.rotation.z = -fordAngle;
    fordRiver.position.set(fordCenterX, RIVER_CROSSING.waterY, fordCenterZ);
    this.group.add(fordRiver);

    // Giant Waterfall Cliff + Plunging Animated Sheet + Mist Pool (Stage 4)
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(82, 54, 24), this.rockMat);
    cliff.position.set(JUNGLE_WATERFALL.x, JUNGLE_WATERFALL.waterY + 22, JUNGLE_WATERFALL.z + 12);
    this.group.add(cliff);

    const pool = new THREE.Mesh(new THREE.CircleGeometry(42, 24), this.riverWaterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(JUNGLE_WATERFALL.x, JUNGLE_WATERFALL.waterY, JUNGLE_WATERFALL.z - 22);
    this.group.add(pool);

    const wfMat = new THREE.MeshBasicMaterial({ map: this.waterfallTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const wfSheet = new THREE.Mesh(new THREE.PlaneGeometry(JUNGLE_WATERFALL.width, JUNGLE_WATERFALL.topY - JUNGLE_WATERFALL.waterY), wfMat);
    wfSheet.position.set(JUNGLE_WATERFALL.x, (JUNGLE_WATERFALL.topY + JUNGLE_WATERFALL.waterY) * 0.5, JUNGLE_WATERFALL.z - 1);
    wfSheet.rotation.x = -0.08;
    this.group.add(wfSheet);

    const mistMat = new THREE.SpriteMaterial({ map: this.softSprite, color: '#e6f7fc', transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const sp = new THREE.Sprite(mistMat);
      const bx = JUNGLE_WATERFALL.x + (i - 3.5) * 6;
      const bz = JUNGLE_WATERFALL.z - 8 + (i % 2) * 5;
      sp.position.set(bx, JUNGLE_WATERFALL.waterY + 2, bz);
      sp.scale.setScalar(16);
      this.group.add(sp);
      this.mistParticles.push({ mesh: sp, baseX: bx, baseY: JUNGLE_WATERFALL.waterY + 2, baseZ: bz, phase: i * 0.75, speed: 0.65 });
    }
  }

  _buildFallingLeaves() {
    this.leafCount = 120;
    const leafGeo = new THREE.PlaneGeometry(0.45, 0.25);
    const leafMat = new THREE.MeshBasicMaterial({ color: '#65a30d', side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    this.leavesMesh = new THREE.InstancedMesh(leafGeo, leafMat, this.leafCount);
    this.leavesMesh.frustumCulled = false;
    this.leafData = [];
    const rng = createRng(771122);
    for (let i = 0; i < this.leafCount; i++) {
      this.leafData.push({
        ox: (rng() - 0.5) * 70,
        oy: 3 + rng() * 18,
        oz: (rng() - 0.5) * 70,
        spd: 1.2 + rng() * 1.4,
        phase: rng() * Math.PI * 2,
      });
    }
    this.group.add(this.leavesMesh);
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

  _registerCollider(spec) {
    spec.id = this._nextColliderId++;
    const cx = Math.floor(spec.x / COLLIDER_CELL_SIZE);
    const cz = Math.floor(spec.z / COLLIDER_CELL_SIZE);
    const k = `${cx},${cz}`;
    let list = this._colliderGrid.get(k);
    if (!list) { list = []; this._colliderGrid.set(k, list); }
    list.push(spec);
    this.colliderCount++;
  }

  _addToCell(x, z, type, data) {
    const cx = Math.floor(x / PROP_CELL_SIZE);
    const cz = Math.floor(z / PROP_CELL_SIZE);
    const k = `${cx},${cz}`;
    let cell = this._cells.get(k);
    if (!cell) {
      cell = { trees: [], bushes: [], grasses: [], rocks: [], roots: [], huts: [], props: [], lanterns: [], boundaries: [], signs: [] };
      this._cells.set(k, cell);
    }
    cell[type].push(data);
  }

  _buildMajorLandmarks() {
    // 1. Jungle Garage
    const gg = new THREE.Group();
    const gy = this.terrain.getHeightAt(JUNGLE_GARAGE_POS.x, JUNGLE_GARAGE_POS.z);
    gg.position.set(JUNGLE_GARAGE_POS.x, gy, JUNGLE_GARAGE_POS.z);
    gg.rotation.y = JUNGLE_GARAGE_POS.yaw;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14, 0.7, 13), new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.7 }));
    roof.position.y = 6.2;
    gg.add(roof);
    for (const sx of [-6.4, 6.4]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.0, 12.2), this.woodMat);
      wall.position.set(sx, 3.0, 0);
      gg.add(wall);
    }
    const signTex = createJungleSignTexture('JUNGLE GARAGE', '13.0 KM TO RESCUE BASE');
    const sign = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.2, 0.25), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.5 }));
    sign.position.set(0, 7.6, 6.4);
    gg.add(sign);
    this.group.add(gg);
    const gq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, JUNGLE_GARAGE_POS.yaw, 0));
    for (const sx of [-6.6, 6.6]) {
      const wx = JUNGLE_GARAGE_POS.x + Math.cos(JUNGLE_GARAGE_POS.yaw) * sx;
      const wz = JUNGLE_GARAGE_POS.z - Math.sin(JUNGLE_GARAGE_POS.yaw) * sx;
      this._addPermanentBox(wx, gy + 3, wz, 0.4, 3, 6.2, gq);
    }

    // 2. Forest Gate Arch
    this._buildGateArch(JUNGLE_KEY_NODES.forestGate, 'FOREST GATE', 'MUDDY ROAD AHEAD');

    // 3. Broken Wooden Bridge (detailed planks + tilted broken slats + solid plank & railing colliders!)
    const b = BROKEN_BRIDGE;
    const bg = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.65, b.length), this.woodMat);
    deck.position.set(b.x, b.deckY - 0.32, b.z);
    deck.receiveShadow = true;
    bg.add(deck);
    // Solid road-deck physics slab
    this._addPermanentBox(b.x, b.deckY - 0.38, b.z, b.width * 0.5, 0.38, b.length * 0.5, null, this.physicsWorld.materials.ground);

    // Individual high-detail planks (including weathered/tilted broken edge planks for realism!)
    for (let pz = -b.length * 0.48; pz <= b.length * 0.48; pz += 2.8) {
      const tilted = Math.abs(pz + 12) < 10 || Math.abs(pz - 18) < 8;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.4, 0.16, 1.9), this.woodMat);
      plank.position.set(b.x + (tilted ? (pz > 0 ? 0.4 : -0.35) : 0), b.deckY + 0.03, b.z + pz);
      if (tilted) plank.rotation.set(0.02, 0.06, pz > 0 ? -0.05 : 0.05);
      bg.add(plank);
    }
    // Bridge support piers going into river floor
    for (const pz of [-32, 0, 32]) {
      for (const px of [-b.width * 0.42, b.width * 0.42]) {
        const h = b.deckY - b.riverFloorY;
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.82, h, 8), this.rockMat);
        pier.position.set(b.x + px, b.riverFloorY + h * 0.5, b.z + pz);
        bg.add(pier);
      }
    }
    // Solid left & right bridge railings + lantern posts
    for (const side of [-1, 1]) {
      const rx = b.x + side * (b.width * 0.5 - 0.18);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.1, b.length), this.woodMat);
      rail.position.set(rx, b.deckY + 0.72, b.z);
      bg.add(rail);
      this._addPermanentBox(rx, b.deckY + 0.85, b.z, 0.35, 1.0, b.length * 0.5);
      for (const lz of [-44, 0, 44]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.8, 6), this.ironMat);
        post.position.set(rx, b.deckY + 1.4, b.z + lz);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), this.lampBulbMat);
        bulb.position.set(rx, b.deckY + 2.85, b.z + lz);
        bg.add(post, bulb);
      }
    }
    // Solid North & South approach ramps matching deckY smoothly
    for (const dir of [-1, 1]) {
      const rLen = b.rampLen;
      const rZ = b.z + dir * (b.length * 0.5 + rLen * 0.5);
      const endY = this.terrain.getHeightAt(b.x, b.z + dir * (b.length * 0.5 + rLen));
      const slopeAng = Math.atan2(b.deckY - endY, rLen);
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.6, rLen + 2), this.woodMat);
      ramp.position.set(b.x, (b.deckY + endY) * 0.5 - 0.28, rZ);
      ramp.rotation.x = dir * slopeAng;
      bg.add(ramp);
      const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * slopeAng, 0, 0));
      this._addPermanentBox(b.x, (b.deckY + endY) * 0.5 - 0.28, rZ, b.width * 0.5, 0.34, rLen * 0.52, rq, this.physicsWorld.materials.ground);
    }
    this.group.add(bg);

    // 4. Forest Rest Area & Waterfall Camp shelters
    this._buildCampShelter(JUNGLE_KEY_NODES.restArea, 'FOREST REST AREA', '#7c2d12');
    this._buildCampShelter(JUNGLE_KEY_NODES.waterfallCamp, 'WATERFALL CAMP', '#0e7490');

    // 5. Research Camp Labs & Rescue Base (tents, solar panels, water tanks, comms tower & helipad!)
    this._buildResearchAndRescueBase();
  }

  _buildGateArch(pt, title, sub) {
    const rq = queryJungleRoadAt(pt.x, pt.z).point;
    const yaw = Math.atan2(rq.tx, rq.tz);
    const y = this.terrain.getHeightAt(pt.x, pt.z);
    const g = new THREE.Group();
    g.position.set(pt.x, y, pt.z); g.rotation.y = yaw;
    for (const sx of [-9.0, 9.0]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.5, 8.6, 1.5), this.woodMat);
      col.position.set(sx, 4.3, 0);
      g.add(col);
      this._addPermanentBox(pt.x + rq.nx * sx, y + 4.3, pt.z + rq.nz * sx, 0.85, 4.3, 0.85);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(20, 1.8, 1.4), this.woodMat);
    beam.position.y = 8.4; g.add(beam);
    const tex = createJungleSignTexture(title, sub);
    const board = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 0.25), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
    board.position.set(0, 8.5, 0.82); g.add(board);
    this.group.add(g);
  }

  _buildCampShelter(pt, label, roofColor) {
    const y = this.terrain.getHeightAt(pt.x + 12, pt.z - 12);
    const g = new THREE.Group();
    g.position.set(pt.x + 12, y, pt.z - 12);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.5, 8), new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78 }));
    roof.position.y = 4.5; g.add(roof);
    for (const [px, pz] of [[-5, -3.5], [5, -3.5], [-5, 3.5], [5, 3.5]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 4.5, 6), this.woodMat);
      post.position.set(px, 2.25, pz); g.add(post);
    }
    const tent = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.2, 4.8), new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.9 }));
    tent.position.set(-1.5, 1.6, 0); g.add(tent);
    const tex = createJungleSignTexture(label, 'REFUEL & 50% REPAIR');
    const sign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.6, 0.2), new THREE.MeshStandardMaterial({ map: tex }));
    sign.position.set(0, 5.5, 4.0); g.add(sign);
    this.group.add(g);
    this._addPermanentBox(pt.x + 10.5, y + 1.6, pt.z - 12, 2.8, 1.6, 2.5);
  }

  _buildResearchAndRescueBase() {
    this._buildGateArch(JUNGLE_KEY_NODES.rescueGate, 'RESCUE BASE', 'DELIVER EQUIPMENT HERE');

    // Research Camp lab cabins & solar arrays
    const rc = JUNGLE_KEY_NODES.researchCamp;
    const rcY = this.terrain.getHeightAt(rc.x, rc.z + 18);
    const lab = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 8.5), new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.65 }));
    lab.position.set(rc.x, rcY + 2.6, rc.z + 18);
    const labWin = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.4, 0.2), this.winMat);
    labWin.position.set(rc.x, rcY + 3.0, rc.z + 13.7);
    this.group.add(lab, labWin);
    this._addPermanentBox(rc.x, rcY + 2.6, rc.z + 18, 6.2, 2.6, 4.4);

    // Rescue Base Medical Tent, Water Tanks, Solar Panels, 32 m Comms Tower & Helipad
    const rb = JUNGLE_KEY_NODES.rescueBase;
    const baseY = this.terrain.getHeightAt(rb.x, rb.z);
    const medTent = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4.0, 7.2), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }));
    medTent.position.set(rb.x - 16, baseY + 2.0, rb.z - 16);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.2), new THREE.MeshBasicMaterial({ color: '#dc2626' }));
    crossH.position.set(rb.x - 16, baseY + 2.4, rb.z - 12.3);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.6, 0.2), new THREE.MeshBasicMaterial({ color: '#dc2626' }));
    crossV.position.set(rb.x - 16, baseY + 2.4, rb.z - 12.3);
    this.group.add(medTent, crossH, crossV);
    this._addPermanentBox(rb.x - 16, baseY + 2.0, rb.z - 16, 4.8, 2.0, 3.7);

    // Water Tanks
    const tankMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.65, roughness: 0.35 });
    for (const dx of [14, 21]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5.2, 12), tankMat);
      tank.position.set(rb.x + dx, baseY + 2.6, rb.z - 15);
      this.group.add(tank);
      this._addPermanentBox(rb.x + dx, baseY + 2.6, rb.z - 15, 2.4, 2.6, 2.4);
    }

    // Solar Panel Array
    const solarMat = new THREE.MeshPhysicalMaterial({ color: '#0f2942', metalness: 0.75, roughness: 0.14, clearcoat: 1.0 });
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 2.8), solarMat);
      sp.position.set(rb.x - 14 + i * 5.2, baseY + 1.8, rb.z + 18);
      sp.rotation.x = -0.35;
      this.group.add(sp);
    }

    // 32 m Communications Tower with blinking red beacon
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.35, 32, 8), this.ironMat);
    tower.position.set(rb.x + 18, baseY + 16, rb.z + 16);
    const beaconMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ff2222', emissiveIntensity: 3.0 });
    this.beaconMats.push(beaconMat);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), beaconMat);
    beacon.position.set(rb.x + 18, baseY + 32.5, rb.z + 16);
    this.group.add(tower, beacon);
    this._addPermanentBox(rb.x + 18, baseY + 16, rb.z + 16, 1.4, 16, 1.4);

    // Helipad marking beside parking area
    const heli = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.8, 24), new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide }));
    heli.rotation.x = -Math.PI / 2;
    heli.position.set(rb.x + 2, baseY + 0.14, rb.z + 14);
    this.group.add(heli);
  }

  _registerPracticalLights() {
    const push = (pt, dy, color, intensity, distance, blink = false) => {
      if (!pt) return;
      const y = (this.terrain?.getHeightAt?.(pt.x, pt.z) ?? 0) + dy;
      this.practicalLightSources.push({ x: pt.x, y, z: pt.z, color, intensity, distance, blink });
    };
    push(JUNGLE_GARAGE_POS, 5.4, '#ffbe6b', 24, 34);
    push(JUNGLE_KEY_NODES.forestGate, 6.8, '#fbbf24', 20, 32);
    push(JUNGLE_KEY_NODES.restArea, 5.0, '#ffaa4a', 24, 34);
    push({ x: BROKEN_BRIDGE.x, z: BROKEN_BRIDGE.z - 42 }, 4.2, '#ffb658', 22, 32);
    push({ x: BROKEN_BRIDGE.x, z: BROKEN_BRIDGE.z + 42 }, 4.2, '#ffb658', 22, 32);
    push(JUNGLE_KEY_NODES.waterfallCamp, 5.0, '#38bdf8', 24, 34);
    push(JUNGLE_KEY_NODES.jungleVillage, 5.6, '#ffa940', 24, 34);
    push(JUNGLE_KEY_NODES.researchCamp, 5.8, '#7dd3fc', 24, 36);
    push(JUNGLE_KEY_NODES.rescueGate, 7.0, '#34d399', 26, 38);
    push({ x: JUNGLE_KEY_NODES.rescueBase.x + 18, z: JUNGLE_KEY_NODES.rescueBase.z + 16 }, 32.5, '#ef4444', 30, 44, true);
  }

  _planStreamedJungleProps() {
    const rng = createRng(331199);
    const keepClearOfLandmarks = (x, z) => {
      if (Math.hypot(x - JUNGLE_GARAGE_POS.x, z - JUNGLE_GARAGE_POS.z) < 28) return false;
      if (Math.hypot(x - JUNGLE_KEY_NODES.restArea.x, z - JUNGLE_KEY_NODES.restArea.z) < 26) return false;
      if (Math.hypot(x - JUNGLE_KEY_NODES.waterfallCamp.x, z - JUNGLE_KEY_NODES.waterfallCamp.z) < 26) return false;
      if (Math.hypot(x - JUNGLE_KEY_NODES.rescueBase.x, z - JUNGLE_KEY_NODES.rescueBase.z) < 38) return false;
      if (getBridgeRiverChasmFactor(x, z) > 0.25) return false;
      return true;
    };

    // Continuous both-side road boundaries & solid colliders
    for (let i = 0; i < JUNGLE_ROAD_POINTS.length - 1; i += 2) {
      const a = JUNGLE_ROAD_POINTS[i];
      const b = JUNGLE_ROAD_POINTS[Math.min(i + 2, JUNGLE_ROAD_POINTS.length - 1)];
      if (getBridgeRiverChasmFactor(a.x, a.z) > 0.35 || getBridgeRiverChasmFactor(b.x, b.z) > 0.35) continue;
      if (a.zone === 'RIVER_CROSSING') continue; // Open flowing ford banks!

      const ha = getJungleBoundaryHalfWidth(a);
      const hb = getJungleBoundaryHalfWidth(b);
      for (const side of [-1, 1]) {
        const ax = a.x + a.nx * side * ha, az = a.z + a.nz * side * ha, ay = this.terrain.getHeightAt(ax, az);
        const bx = b.x + b.nx * side * hb, bz = b.z + b.nz * side * hb, by = this.terrain.getHeightAt(bx, bz);
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 1 || len > 32) continue;
        const kind = a.zone === 'MOUNTAIN_TRAILS' || a.zone === 'BROKEN_BRIDGE' ? 'rail' : a.zone === 'JUNGLE_VILLAGE' || a.zone === 'RESCUE_BASE' ? 'curb' : 'fence';
        this._addToCell((ax + bx) * 0.5, (az + bz) * 0.5, 'boundaries', { ax, ay, az, bx, by, bz, len, kind });
        const yaw = Math.atan2(bx - ax, bz - az);
        this._registerCollider({
          type: 'box',
          x: (ax + bx) * 0.5, y: (ay + by) * 0.5 + 0.85, z: (az + bz) * 0.5,
          hw: 0.32, hh: 1.0, hd: len * 0.52,
          yaw,
        });
      }
    }

    // Tall jungle trees, bushes, grass, roots, rocks, huts & lanterns
    for (let i = 0; i < JUNGLE_ROAD_POINTS.length; i += 2) {
      const p = JUNGLE_ROAD_POINTS[i];
      const bw = getJungleBoundaryHalfWidth(p);

      // KM Marker Signs every 1 km
      const kmInt = Math.round(p.distM / 1000);
      if (kmInt >= 1 && kmInt <= 12 && Math.abs(p.distM - kmInt * 1000) < 12) {
        const sx = p.x + p.nx * (bw + 2.2), sz = p.z + p.nz * (bw + 2.2);
        this._addToCell(sx, sz, 'signs', { x: sx, z: sz, yaw: Math.atan2(-p.tx, -p.tz), title: `${kmInt} KM`, sub: `${Math.max(0, 13 - kmInt)} KM TO BASE` });
      }

      // Tall Jungle Trees (solid trunks!)
      if (i % 2 === 0 && p.zone !== 'RESCUE_BASE' && p.zone !== 'RIVER_CROSSING') {
        const side = rng() > 0.5 ? 1 : -1;
        const tx = p.x + p.nx * side * (bw + 5.5 + rng() * 34);
        const tz = p.z + p.nz * side * (bw + 5.5 + rng() * 34);
        if (keepClearOfLandmarks(tx, tz) && queryJungleRoadAt(tx, tz).dist > bw + 3.8) {
          const sc = 0.85 + rng() * 0.9;
          this._addToCell(tx, tz, 'trees', { x: tx, y: this.terrain.getHeightAt(tx, tz), z: tz, scale: sc, rot: rng() * Math.PI * 2 });
          this._registerCollider({ type: 'sphere', x: tx, y: this.terrain.getHeightAt(tx, tz) + 1.8, z: tz, r: 0.72 * sc });
        }
      }

      // Bushes & Grass tufts
      const bx = p.x + p.nx * (rng() > 0.5 ? 1 : -1) * (bw + 2.8 + rng() * 14);
      const bz = p.z + p.nz * (rng() > 0.5 ? 1 : -1) * (bw + 2.8 + rng() * 14);
      if (keepClearOfLandmarks(bx, bz) && queryJungleRoadAt(bx, bz).dist > bw + 1.5) {
        this._addToCell(bx, bz, 'bushes', { x: bx, y: this.terrain.getHeightAt(bx, bz), z: bz, scale: 0.8 + rng() * 0.9, rot: rng() * Math.PI });
        this._addToCell(bx + 1.6, bz - 1.2, 'grasses', { x: bx + 1.6, y: this.terrain.getHeightAt(bx + 1.6, bz - 1.2), z: bz - 1.2, scale: 0.9 + rng() * 0.9 });
      }

      // Protruding Tree Roots on Muddy Forest Road borders
      if (p.zone === 'MUDDY_FOREST' && i % 6 === 0) {
        const side = rng() > 0.5 ? 1 : -1;
        const rx = p.x + p.nx * side * (bw + 2.4);
        const rz = p.z + p.nz * side * (bw + 2.4);
        this._addToCell(rx, rz, 'roots', { x: rx, y: this.terrain.getHeightAt(rx, rz), z: rz, yaw: Math.atan2(p.nx, p.nz) });
      }

      // Wet Mossy Rocks & Boulders (solid!)
      if (i % 6 === 0 && p.zone !== 'RESCUE_BASE') {
        const side = rng() > 0.5 ? 1 : -1;
        const rx = p.x + p.nx * side * (bw + 4.4 + rng() * 20);
        const rz = p.z + p.nz * side * (bw + 4.4 + rng() * 20);
        if (keepClearOfLandmarks(rx, rz) && queryJungleRoadAt(rx, rz).dist > bw + 2.8) {
          const sc = (p.zone === 'MOUNTAIN_TRAILS' ? 1.6 : 1.0) + rng() * 1.6;
          const ry = this.terrain.getHeightAt(rx, rz);
          this._addToCell(rx, rz, 'rocks', { x: rx, y: ry, z: rz, scale: sc, rot: rng() * Math.PI });
          this._registerCollider({ type: 'sphere', x: rx, y: ry + sc * 0.4, z: rz, r: sc * 0.85 });
        }
      }

      // Submerged rocks flanking the Flowing River Crossing lane (solid!)
      if (p.zone === 'RIVER_CROSSING' && i % 10 === 0) {
        const side = i % 20 === 0 ? 1 : -1;
        const sx = p.x + p.nx * side * (p.halfW * 0.72 + rng() * 3.8);
        const sz = p.z + p.nz * side * (p.halfW * 0.72 + rng() * 3.8);
        const sy = this.terrain.getHeightAt(sx, sz);
        const sc = 1.05 + rng() * 0.85;
        this._addToCell(sx, sz, 'rocks', { x: sx, y: sy, z: sz, scale: sc, rot: rng() * Math.PI });
        this._registerCollider({ type: 'sphere', x: sx, y: sy + sc * 0.35, z: sz, r: sc * 0.78 });
      }

      // Small Jungle Village stilt huts, instanced crate props & warm lanterns
      if (p.zone === 'JUNGLE_VILLAGE' && i % 10 === 0) {
        for (const side of [-1, 1]) {
          const hx = p.x + p.nx * side * (bw + 11.5);
          const hz = p.z + p.nz * side * (bw + 11.5);
          if (keepClearOfLandmarks(hx, hz) && queryJungleRoadAt(hx, hz).dist > bw + 8.5) {
            const hy = this.terrain.getHeightAt(hx, hz);
            this._addToCell(hx, hz, 'huts', { x: hx, y: hy, z: hz, yaw: Math.atan2(-p.nx * side, -p.nz * side) });
            this._registerCollider({ type: 'box', x: hx, y: hy + 2.5, z: hz, hw: 3.1, hh: 2.5, hd: 2.7, yaw: 0 });
            const cx = p.x + p.nx * side * (bw + 4.4);
            const cz = p.z + p.nz * side * (bw + 4.4);
            this._addToCell(cx, cz, 'props', { x: cx, y: this.terrain.getHeightAt(cx, cz), z: cz, rot: rng() * Math.PI });
            this._addToCell(p.x + p.nx * side * (bw + 2.0), p.z + p.nz * side * (bw + 2.0), 'lanterns', {
              x: p.x + p.nx * side * (bw + 2.0),
              y: this.terrain.getHeightAt(p.x + p.nx * side * (bw + 2.0), p.z + p.nz * side * (bw + 2.0)),
              z: p.z + p.nz * side * (bw + 2.0),
            });
          }
        }
      }
    }
  }

  _syncNearColliders(vx, vz) {
    const ccx = Math.floor(vx / COLLIDER_CELL_SIZE);
    const ccz = Math.floor(vz / COLLIDER_CELL_SIZE);
    if (ccx === this._lastColSyncX && ccz === this._lastColSyncZ) return;
    this._lastColSyncX = ccx;
    this._lastColSyncZ = ccz;
    const rad = Math.ceil(COLLIDER_ACTIVE_RADIUS / COLLIDER_CELL_SIZE);
    const keep = new Set();
    for (let ox = -rad; ox <= rad; ox++) {
      for (let oz = -rad; oz <= rad; oz++) {
        const list = this._colliderGrid.get(`${ccx + ox},${ccz + oz}`);
        if (!list) continue;
        for (const spec of list) {
          keep.add(spec.id);
          if (!this._activeColliders.has(spec.id)) {
            const b = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
            if (spec.type === 'sphere') b.addShape(new CANNON.Sphere(spec.r));
            else {
              b.addShape(new CANNON.Box(new CANNON.Vec3(spec.hw, spec.hh, spec.hd)));
              if (spec.yaw) b.quaternion.setFromEuler(0, spec.yaw, 0);
            }
            b.position.set(spec.x, spec.y, spec.z);
            this.physicsWorld.addBody(b);
            this._activeColliders.set(spec.id, b);
          }
        }
      }
    }
    for (const [id, b] of this._activeColliders.entries()) {
      if (!keep.has(id)) {
        this.physicsWorld.removeBody(b);
        this._activeColliders.delete(id);
      }
    }
  }

  streamAround(vx, vz) {
    const ccx = Math.floor(vx / PROP_CELL_SIZE);
    const ccz = Math.floor(vz / PROP_CELL_SIZE);
    if (ccx === this._lastCellX && ccz === this._lastCellZ) return;
    this._lastCellX = ccx;
    this._lastCellZ = ccz;

    const r = this.streamRadiusCells;
    const wanted = new Set();
    for (let ox = -r; ox <= r; ox++) {
      for (let oz = -r; oz <= r; oz++) {
        const k = `${ccx + ox},${ccz + oz}`;
        wanted.add(k);
        if (!this._loadedCells.has(k) && this._cells.has(k)) {
          this._loadedCells.set(k, this._mountCell(this._cells.get(k)));
        }
      }
    }
    for (const [k, mounted] of this._loadedCells.entries()) {
      if (!wanted.has(k)) {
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

    if (data.trees.length > 0) {
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, data.trees.length);
      const c1 = new THREE.InstancedMesh(this.canopyGeo1, this.canopyMat, data.trees.length);
      const c2 = this.lodDetail !== 'low' ? new THREE.InstancedMesh(this.canopyGeo2, this.fernMat, data.trees.length) : null;
      data.trees.forEach((t, i) => {
        dummy.position.set(t.x, t.y + 4.4 * t.scale, t.z); dummy.rotation.set(0, t.rot, 0); dummy.scale.setScalar(t.scale); dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        dummy.position.set(t.x, t.y + 9.2 * t.scale, t.z); dummy.updateMatrix(); c1.setMatrixAt(i, dummy.matrix);
        if (c2) { dummy.position.set(t.x, t.y + 12.2 * t.scale, t.z); dummy.updateMatrix(); c2.setMatrixAt(i, dummy.matrix); }
      });
      trunks.instanceMatrix.needsUpdate = true; trunks.computeBoundingSphere(); trunks.frustumCulled = true;
      c1.instanceMatrix.needsUpdate = true; c1.computeBoundingSphere(); c1.frustumCulled = true;
      g.add(trunks, c1);
      if (c2) { c2.instanceMatrix.needsUpdate = true; c2.computeBoundingSphere(); c2.frustumCulled = true; g.add(c2); }
    }

    if (data.bushes.length > 0) {
      const bm = new THREE.InstancedMesh(this.bushGeo, this.fernMat, data.bushes.length);
      data.bushes.forEach((b, i) => {
        dummy.position.set(b.x, b.y + 0.55 * b.scale, b.z); dummy.rotation.set(0, b.rot, 0); dummy.scale.set(b.scale * 1.2, b.scale * 0.72, b.scale * 1.2); dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
      });
      bm.instanceMatrix.needsUpdate = true; bm.computeBoundingSphere(); bm.frustumCulled = true; g.add(bm);
    }

    if (data.grasses.length > 0 && this.lodDetail !== 'low') {
      const gm = new THREE.InstancedMesh(this.grassGeo, this.grassMat, data.grasses.length);
      data.grasses.forEach((gr, i) => {
        dummy.position.set(gr.x, gr.y + 0.4 * gr.scale, gr.z); dummy.rotation.set(0, i * 0.7, 0); dummy.scale.setScalar(gr.scale); dummy.updateMatrix();
        gm.setMatrixAt(i, dummy.matrix);
      });
      gm.instanceMatrix.needsUpdate = true; gm.computeBoundingSphere(); gm.frustumCulled = true; g.add(gm);
    }

    if (data.rocks.length > 0) {
      const rm = new THREE.InstancedMesh(this.rockGeo, this.rockMat, data.rocks.length);
      data.rocks.forEach((r, i) => {
        dummy.position.set(r.x, r.y + r.scale * 0.35, r.z); dummy.rotation.set(r.rot, r.rot * 0.5, 0); dummy.scale.set(r.scale, r.scale * 0.72, r.scale); dummy.updateMatrix();
        rm.setMatrixAt(i, dummy.matrix);
      });
      rm.instanceMatrix.needsUpdate = true; rm.computeBoundingSphere(); rm.frustumCulled = true; g.add(rm);
    }

    if (data.roots.length > 0) {
      const rtm = new THREE.InstancedMesh(this.rootGeo, this.trunkMat, data.roots.length);
      data.roots.forEach((r, i) => {
        dummy.position.set(r.x, r.y + 0.28, r.z); dummy.rotation.set(Math.PI / 2, r.yaw, 0.14); dummy.scale.setScalar(1); dummy.updateMatrix();
        rtm.setMatrixAt(i, dummy.matrix);
      });
      rtm.instanceMatrix.needsUpdate = true; rtm.computeBoundingSphere(); rtm.frustumCulled = true; g.add(rtm);
    }

    if (data.boundaries.length > 0) {
      const bm = new THREE.InstancedMesh(this.railBeamGeo, this.woodMat, data.boundaries.length);
      const pm = new THREE.InstancedMesh(this.railPostGeo, this.postMat, data.boundaries.length);
      data.boundaries.forEach((s, i) => {
        const mx = (s.ax + s.bx) * 0.5, my = (s.ay + s.by) * 0.5, mz = (s.az + s.bz) * 0.5;
        dummy.position.set(mx, my + 0.72, mz); dummy.rotation.set(0, Math.atan2(s.bx - s.ax, s.bz - s.az), 0); dummy.scale.set(1, 1, s.len); dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
        dummy.position.set(s.ax, s.ay + 0.58, s.az); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        pm.setMatrixAt(i, dummy.matrix);
      });
      bm.instanceMatrix.needsUpdate = true; pm.instanceMatrix.needsUpdate = true;
      bm.computeBoundingSphere(); pm.computeBoundingSphere();
      g.add(bm, pm);
    }

    for (const h of data.huts) {
      const hg = new THREE.Group();
      hg.position.set(h.x, h.y, h.z); hg.rotation.y = h.yaw;
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.6, 5.0), this.woodMat); body.position.y = 2.6;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.9, 2.8, 4), this.thatchMat); roof.position.y = 5.6; roof.rotation.y = Math.PI / 4;
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.2), this.winMat); win.position.set(0, 2.8, 2.55);
      for (const [sx, sz] of [[-2.4, -2], [2.4, -2], [-2.4, 2], [2.4, 2]]) {
        const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.2, 6), this.trunkMat);
        stilt.position.set(sx, 0.6, sz); hg.add(stilt);
      }
      hg.add(body, roof, win); g.add(hg);
    }

    if (data.props && data.props.length > 0) {
      const pm = new THREE.InstancedMesh(this.crateGeo, this.woodMat, data.props.length);
      data.props.forEach((pr, i) => {
        dummy.position.set(pr.x, pr.y + 0.45, pr.z);
        dummy.rotation.set(0, pr.rot, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        pm.setMatrixAt(i, dummy.matrix);
      });
      pm.instanceMatrix.needsUpdate = true;
      pm.computeBoundingSphere();
      pm.frustumCulled = true;
      g.add(pm);
    }

    if (data.lanterns.length > 0) {
      const poles = new THREE.InstancedMesh(this.lampPoleGeo, this.ironMat, data.lanterns.length);
      const bulbs = new THREE.InstancedMesh(this.lampBulbGeo, this.lampBulbMat, data.lanterns.length);
      data.lanterns.forEach((l, i) => {
        dummy.position.set(l.x, l.y + 2.9, l.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        dummy.position.set(l.x, l.y + 5.8, l.z); dummy.updateMatrix(); bulbs.setMatrixAt(i, dummy.matrix);
      });
      poles.instanceMatrix.needsUpdate = true; bulbs.instanceMatrix.needsUpdate = true;
      g.add(poles, bulbs);
    }

    for (const s of data.signs) {
      const sg = new THREE.Group();
      sg.position.set(s.x, this.terrain.getHeightAt(s.x, s.z), s.z); sg.rotation.y = s.yaw;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6), this.postMat); post.position.y = 1.3;
      const tex = createJungleSignTexture(s.title, s.sub);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
      tempTextures.push(tex); tempMaterials.push(mat);
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 0.14), mat); board.position.y = 2.5;
      sg.add(post, board); g.add(sg);
    }

    this.group.add(g);
    return { group: g, tempTextures, tempMaterials };
  }

  setGraphicsPreset(preset, isMobile = false) {
    this._activePreset = preset;
    this.streamRadiusCells = isMobile
      ? preset === 'ultra_high' ? 2 : 1
      : preset === 'ultra' || preset === 'ultra_high' ? 2 : 1;
    this.lodDetail = preset === 'low' ? 'low' : preset === 'medium' ? 'mid' : 'high';
    this.terrain?.setStreamingDistance(isMobile ? (preset === 'ultra_high' ? 2 : 1) : preset === 'low' ? 1 : preset === 'ultra_high' ? 3 : 2);
    if (this.terrain?.distantPeaks) this.terrain.distantPeaks.visible = preset !== 'low';
    const enableReflections = isMobile ? preset === 'ultra_high' : preset === 'high' || preset === 'ultra' || preset === 'ultra_high';
    if (this.riverReflector) this.riverReflector.visible = enableReflections;
    if (this.fordReflector) this.fordReflector.visible = enableReflections;
    if (this.riverWaterMat?.uniforms?.uReflective) this.riverWaterMat.uniforms.uReflective.value = enableReflections ? 1.0 : 0.0;
    if (this.fordWaterMat?.uniforms?.uReflective) this.fordWaterMat.uniforms.uReflective.value = enableReflections ? 1.0 : 0.0;
    if (this.leavesMesh) this.leavesMesh.visible = preset !== 'low';
    this._lastCellX = null; this._lastCellZ = null;
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    for (const t of [this.wetRockPbr.map, this.barkPbr.map, this.woodPbr.map]) {
      if (t && t.anisotropy !== a) { t.anisotropy = a; t.needsUpdate = true; }
    }
  }

  update(dt, elapsed, isDark = false, rainIntensity = 0, vehiclePos = null, envLighting = null) {
    if (vehiclePos) {
      this._syncNearColliders(vehiclePos.x, vehiclePos.z);
      this.streamAround(vehiclePos.x, vehiclePos.z);
      this.terrain?.streamAround(vehiclePos.x, vehiclePos.z);
    }
    this.waterfallTex.offset.y += dt * 1.15;

    for (const wm of [this.riverWaterMat, this.fordWaterMat]) {
      if (wm?.uniforms) {
        wm.uniforms.uTime.value = elapsed;
        wm.uniforms.uNightAmt.value = isDark ? 1.0 : 0.0;
        if (envLighting?.sunDir) wm.uniforms.uSunDir.value.copy(envLighting.sunDir);
        if (envLighting?.sunColor) wm.uniforms.uSunColor.value.copy(envLighting.sunColor);
        if (envLighting?.fogColor) wm.uniforms.uFogColor.value.copy(envLighting.fogColor);
        if (typeof envLighting?.fogDensity === 'number') wm.uniforms.uFogDensity.value = envLighting.fogDensity;
      }
    }

    for (const m of this.mistParticles) {
      const t = (elapsed * m.speed + m.phase) % 2.6;
      m.mesh.position.y = m.baseY + t * 5.8;
      m.mesh.position.z = m.baseZ - t * 2.8;
      m.mesh.scale.setScalar(13 + (t / 2.6) * 16);
    }

    // Falling tropical jungle leaves drifting smoothly around player
    if (this.leavesMesh?.visible && vehiclePos) {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < this.leafCount; i++) {
        const l = this.leafData[i];
        const y = ((l.oy - elapsed * l.spd) % 18 + 18) % 18 + 1.5;
        dummy.position.set(
          vehiclePos.x + l.ox + Math.sin(elapsed * 1.2 + l.phase) * 2.4,
          vehiclePos.y + y - 2,
          vehiclePos.z + l.oz + Math.cos(elapsed * 0.9 + l.phase) * 2.2
        );
        dummy.rotation.set(elapsed * 1.5 + l.phase, elapsed * 1.1, Math.sin(elapsed + l.phase));
        dummy.updateMatrix();
        this.leavesMesh.setMatrixAt(i, dummy.matrix);
      }
      this.leavesMesh.instanceMatrix.needsUpdate = true;
    }

    const winGlow = isDark ? 2.9 + rainIntensity * 0.4 : 0.25;
    for (const wm of this.windowMats) wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, winGlow, Math.min(1, dt * 3));
    const lampGlow = isDark ? 3.7 + rainIntensity * 0.4 : 0.4;
    for (const lm of this.lampMats) lm.emissiveIntensity = THREE.MathUtils.lerp(lm.emissiveIntensity, lampGlow, Math.min(1, dt * 3));
    const blink = 1.6 + Math.abs(Math.sin(elapsed * 3.8)) * 2.6;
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
    if (this.riverReflector) {
      this.riverReflector.getRenderTarget?.()?.dispose?.();
      this.riverReflector.dispose?.();
    }
    if (this.fordReflector) {
      this.fordReflector.getRenderTarget?.()?.dispose?.();
      this.fordReflector.dispose?.();
    }
    disposeObjectTree(this.group);
    this.scene.remove(this.group);
    for (const pbr of [this.woodPbr, this.barkPbr, this.wetRockPbr]) {
      pbr?.map?.dispose?.();
      pbr?.bumpMap?.dispose?.();
      pbr?.normalMap?.dispose?.();
      pbr?.roughnessMap?.dispose?.();
      pbr?.aoMap?.dispose?.();
    }
    this.foliageBump?.dispose?.();
    this.softSprite?.dispose?.();
    this.waterfallTex?.dispose?.();
  }
}

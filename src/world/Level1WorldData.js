import * as THREE from 'three';

/**
 * Water elevations for the two river systems in the 10.0 km Level 1 mountain world:
 *  - Lower Valley Flowing River (wide N–S river crossed by the 104 m Wooden Bridge)
 *  - Upper Mountain Shallow River Crossing (rocky stone ford, depth 0.65 m)
 */
export const WATER_LEVEL = 2.6;
export const WORLD_SIZE = 3200; // Fits full 10.00 km route inside [-1600, +1600] for crisp float32 precision
export const WORLD_HALF = WORLD_SIZE / 2;

const XZ_SCALE = 0.5105; // Yields exact ~10,000 m (10.00 km) Catmull-Rom road length!
const Y_SCALE = 0.62;

function node(bx, by, bz, keepExactY = false) {
  const y = keepExactY ? by : 2.0 + (by - 2.0) * Y_SCALE;
  return new THREE.Vector3(
    Math.round(bx * XZ_SCALE),
    Number(y.toFixed(2)),
    Math.round(bz * XZ_SCALE)
  );
}

/**
 * Continuous 10.00 km Catmull-Rom mountain route across all 6 stages:
 *  - Stage 1 & 2 (Village Departure & Village Road): ~1.35 km
 *  - Stage 3     (Wooden Bridge & River Valley):     ~1.00 km
 *  - Stage 4     (Deep Green Forest & Muddy Road):   ~2.35 km
 *  - Stage 5     (Hairpin Climb, Viewpoint, Ford & Rocky Road): ~4.40 km
 *  - Stage 6     (Ridge Drive, Mountain Resort & Parking):      ~0.90 km
 */
const CONTROL_NODES = [
  // STAGE 1 & 2: Village Departure & Village Road (~1.35 km)
  node(-2100, 2.0, -1800, true), // 0: Garage back / spawn
  node(-1950, 2.0, -1760, true), // 1: Village Gate
  node(-1680, 2.2, -1620, true), // 2: Village Market Plaza
  node(-1360, 2.8, -1480, true), // 3: North Farm Bend
  node(-1040, 3.2, -1640, true), // 4: Village Houses West
  node(-720,  2.8, -1440, true), // 5: Village Crossroad / Pedestrian Crossing 1
  node(-420,  3.5, -1240, true), // 6: Village Houses East & Fields
  node(-80,   4.0, -1400, true), // 7: East Village Lane / Pedestrian Crossing 2
  node(260,   4.2, -1380, true), // 8: Village Exit

  // STAGE 3: Wooden Bridge & River Valley (~1.00 km)
  node(600,   4.4, -1360, true), // 9: West Bridge Approach
  node(820,   4.5, -1360, true), // 10: Wooden Bridge West Bank
  node(1020,  4.5, -1360, true), // 11: Wooden Bridge East Bank
  node(1360,  5.0, -1300),       // 12: Flowing River & Waterfall Overlook
  node(1720,  6.2, -1100),       // 13: Riverside Winding Trail
  node(2080,  7.5, -900),        // 14: Valley Exit / Forest Entry

  // STAGE 4: Deep Green Forest & Muddy Road (~2.35 km)
  node(2280,  9.0, -540),        // 15: Dense Pine Entry
  node(2000,  10.5, -220),       // 16: Forest S-Bend 1
  node(1660,  11.0, -20),        // 17: Deep Canopy Straight
  node(1300,  10.0, 140),        // 18: Forest Loop West
  node(960,   9.5, -160),        // 19: Muddy Road Pit 1 Entry
  node(720,   8.8, 120),         // 20: Deep Mud Bog 2
  node(1060,  9.2, 430),         // 21: Deep Mud Bog 3
  node(1500,  10.0, 320),        // 22: Deep Mud Bog 4
  node(1900,  12.0, 260),        // 23: Mud Exit Curve
  node(2240,  14.5, 480),        // 24: Climb Toward Rest Area
  node(2360,  18.0, 880),        // 25: Forest Rest Area Clearing

  // STAGE 5: Multi-Switchback Mountain Climb, Viewpoint, Ford & Rocky Road (~4.40 km)
  node(2120,  26.0, 1260),       // 26: Hairpin 1 Approach
  node(1640,  40.0, 1420),       // 27: Hairpin 1 Westbound
  node(1100,  54.0, 1140),       // 28: Switchback 2 Sweep
  node(640,   68.0, 1420),       // 29: Hairpin 3 Climb
  node(200,   82.0, 1800),       // 30: Switchback 4 Ridge
  node(740,   98.0, 2080),       // 31: Hairpin 5 High Shelf
  node(240,   118.0, 2260),      // 32: Hairpin 6 High Wall
  node(-340,  136.0, 2120),      // 33: High Cliff Traverse
  node(-880,  154.0, 2040),      // 34: Viewpoint Approach
  node(-1240, 165.0, 1840),      // 35: Mountain Viewpoint Overlook
  node(-1520, 146.0, 1540),      // 36: Descent Bend 1
  node(-1740, 126.0, 1240),      // 37: Descent Bend 2
  node(-1520, 114.0, 920),       // 38: Upper Valley Approach
  node(-1260, 111.35, 680),      // 39: Shallow Rocky River Crossing
  node(-1520, 116.0, 420),       // 40: Rocky Trail Start
  node(-1920, 126.0, 260),       // 41: Bumpy Boulder Climb 1
  node(-2180, 136.0, -80),       // 42: Bumpy Boulder Climb 2
  node(-1940, 144.0, -400),      // 43: Rocky Road Exit

  // STAGE 6: Scenic Ridge Drive, Mountain Resort & Final Parking (~0.90 km)
  node(-1640, 148.0, -680),      // 44: Ridge Overlook Drive
  node(-1280, 150.0, -860),      // 45: Scenic Ridge Curve
  node(-920,  152.0, -760),      // 46: Resort Valley Bend
  node(-720,  152.0, -440),      // 47: Mountain Resort Gate (Ananya NPC!)
  node(-520,  152.0, -320),      // 48: Final Parking Area Courtyard
];

export const UPPER_WATER_LEVEL = Number((CONTROL_NODES[39].y + 0.65).toFixed(2));

export const ROAD_CURVE = new THREE.CatmullRomCurve3(CONTROL_NODES, false, 'catmullrom', 0.35);
export const ROAD_LENGTH = ROAD_CURVE.getLength();
export const ROAD_SAMPLE_COUNT = 1000; // ~10 m precision across full 10.00 km road
export const ROAD_POINTS = [];

// Precompute cumulative arc distances, normals, drivable widths & zone tags
for (let i = 0; i <= ROAD_SAMPLE_COUNT; i++) {
  const t = i / ROAD_SAMPLE_COUNT;
  const distM = t * ROAD_LENGTH;
  const pt = ROAD_CURVE.getPointAt(t);
  const tan = ROAD_CURVE.getTangentAt(t);
  const tLen = Math.hypot(tan.x, tan.z) || 1;
  const ux = tan.x / tLen;
  const uz = tan.z / tLen;

  let zone = 'FOREST';
  let halfW = 6.6;
  if (t < 0.14) {
    zone = 'VILLAGE';
    halfW = 7.2;
  } else if (t < 0.24) {
    zone = 'RIVER';
    halfW = 6.8;
  } else if (t < 0.352) {
    zone = 'FOREST';
    halfW = 6.6;
  } else if (t < 0.45) {
    zone = 'MUD';
    halfW = 7.5;
  } else if (t < 0.48) {
    zone = 'FOREST';
    halfW = 8.4; // Rest Area wide clearing
  } else if (t < 0.72) {
    zone = 'MOUNTAIN';
    halfW = 6.8;
  } else if (t < 0.758) {
    zone = 'VIEWPOINT';
    halfW = 8.8;
  } else if (t < 0.83) {
    zone = 'CROSSING';
    halfW = 7.8;
  } else if (t < 0.908) {
    zone = 'ROCKY';
    halfW = 7.0;
  } else {
    zone = 'RESORT';
    halfW = 8.6;
  }

  ROAD_POINTS.push({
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

// Shared boundary lateral offset so visual fences/guardrails/curbs, Cannon-es walls & Out-of-Road fail agree 100%!
export function getBoundaryHalfWidth(p) {
  if (!p) return 8.0;
  if (p.distM < 34) return p.halfW + 3.2; // Wide Village Garage doorway & cargo apron
  if (p.distM > ROAD_LENGTH - 55) return p.halfW + 3.4; // Wide Final Parking courtyard
  if (p.zone === 'VIEWPOINT') return p.halfW + 1.8;
  return p.halfW + 0.9;
}

// Fast O(1) spatial hash grid for queryRoadAt() across 1,001 samples
const GRID_CELL = 90;
const ROAD_HASH = new Map();
for (let i = 0; i < ROAD_POINTS.length; i++) {
  const p = ROAD_POINTS[i];
  const cx = Math.floor(p.x / GRID_CELL);
  const cz = Math.floor(p.z / GRID_CELL);
  for (let ox = -1; ox <= 1; ox++) {
    for (let oz = -1; oz <= 1; oz++) {
      const k = `${cx + ox},${cz + oz}`;
      let list = ROAD_HASH.get(k);
      if (!list) {
        list = [];
        ROAD_HASH.set(k, list);
      }
      list.push(i);
    }
  }
}

/**
 * Exact O(1) spatial lookup returning nearest road sample point along the 10.00 km spline.
 */
export function queryRoadAt(x, z) {
  const cx = Math.floor(x / GRID_CELL);
  const cz = Math.floor(z / GRID_CELL);
  const bucket = ROAD_HASH.get(`${cx},${cz}`);
  if (bucket && bucket.length > 0) {
    let bestDistSq = Infinity;
    let best = ROAD_POINTS[bucket[0]];
    for (let k = 0; k < bucket.length; k++) {
      const p = ROAD_POINTS[bucket[k]];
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
  let best = ROAD_POINTS[0];
  for (let i = 0; i < ROAD_POINTS.length; i += 10) {
    const p = ROAD_POINTS[i];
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

export function getRoadPointAtKm(km) {
  const idx = Math.max(0, Math.min(ROAD_SAMPLE_COUNT, Math.round(((km * 1000) / ROAD_LENGTH) * ROAD_SAMPLE_COUNT)));
  return ROAD_POINTS[idx];
}

// Single-source-of-truth landmark coordinates derived straight from CONTROL_NODES!
const n0 = CONTROL_NODES[0];
const n1 = CONTROL_NODES[1];
const n2 = CONTROL_NODES[2];
const n4 = CONTROL_NODES[4];
const n5 = CONTROL_NODES[5];
const n6 = CONTROL_NODES[6];
const n7 = CONTROL_NODES[7];
const n8 = CONTROL_NODES[8];
const n10 = CONTROL_NODES[10];
const n11 = CONTROL_NODES[11];
const n12 = CONTROL_NODES[12];
const n14 = CONTROL_NODES[14];
const n17 = CONTROL_NODES[17];
const n21 = CONTROL_NODES[21];
const n25 = CONTROL_NODES[25];
const n29 = CONTROL_NODES[29];
const n35 = CONTROL_NODES[35];
const n39 = CONTROL_NODES[39];
const n41 = CONTROL_NODES[41];
const n43 = CONTROL_NODES[43];
const n47 = CONTROL_NODES[47];
const n48 = CONTROL_NODES[48];

const startYaw = Math.atan2(n1.x - n0.x, n1.z - n0.z);
const startDirX = Math.sin(startYaw);
const startDirZ = Math.cos(startYaw);

export const START_SPAWN = {
  x: n0.x + startDirX * 14,
  z: n0.z + startDirZ * 14,
  yaw: startYaw,
};

export const BRIDGE_CENTER_X = Math.round((n10.x + n11.x) * 0.5);
export const BRIDGE_CENTER_Z = n10.z;

/**
 * Solid Wooden Bridge spanning the Flowing River (104 m deck + smooth 30 m ramps!).
 */
export const WOODEN_BRIDGE = {
  x: BRIDGE_CENTER_X,
  z: BRIDGE_CENTER_Z,
  yaw: Math.PI / 2,
  length: 104,
  width: 9.2,
  deckY: WATER_LEVEL + 6.2, // y = 8.8 m above river water (2.6 m)
  rampLen: 30,
  entryX: BRIDGE_CENTER_X - 82,
  exitX: BRIDGE_CENTER_X + 82,
};

export const WATERFALL_POS = {
  x: BRIDGE_CENTER_X + 28,
  z: BRIDGE_CENTER_Z - 190,
};

export const UPPER_FORD = {
  x: n39.x,
  z: n39.z,
  waterLevel: UPPER_WATER_LEVEL,
  depth: 0.65,
};

export const VILLAGE_GARAGE_POS = {
  x: n0.x + startDirX * 12,
  z: n0.z + startDirZ * 12,
  yaw: startYaw,
};

export const REST_AREA_POS = { x: n25.x, z: n25.z, y: n25.y };
export const VIEWPOINT_POS = { x: n35.x, z: n35.z, y: n35.y };
export const RESORT_POS = { x: n47.x, z: n47.z, y: n47.y };
export const PARKING_POS = { x: n48.x, z: n48.z, y: n48.y };

/**
 * Wide lower N–S Flowing River under the 104 m Wooden Bridge.
 */
export function getLowerRiverCenterX(z) {
  return BRIDGE_CENTER_X + Math.sin((z - BRIDGE_CENTER_Z) * 0.014) * 28;
}

export function getLowerRiverFactor(x, z) {
  const zMin = BRIDGE_CENTER_Z - 480;
  const zMax = BRIDGE_CENTER_Z + 480;
  if (z < zMin || z > zMax) return 0;
  const rx = getLowerRiverCenterX(z);
  let halfW = 36 + Math.sin(z * 0.025) * 8;
  const poolDist = Math.hypot(x - WATERFALL_POS.x, z - (WATERFALL_POS.z + 45));
  if (poolDist < 72) halfW = Math.max(halfW, 64);
  const d = Math.abs(x - rx);
  let f = d < halfW + 18 ? 1 - THREE.MathUtils.smoothstep(d, halfW * 0.62, halfW + 16) : 0;
  f *= THREE.MathUtils.smoothstep(z, zMin, zMin + 100);
  f *= 1 - THREE.MathUtils.smoothstep(z, zMax - 90, zMax);
  return f;
}

/**
 * Upper Shallow Rocky River Crossing ford (depth 0.65 m).
 */
export function getUpperStreamFactor(x, z) {
  const dx = x - UPPER_FORD.x;
  const dz = z - UPPER_FORD.z;
  const along = dx * 0.707 + dz * -0.707;
  const across = dx * 0.707 + dz * 0.707;
  if (Math.abs(along) > 135) return 0;
  const curved = across - Math.sin(along * 0.04) * 10;
  const halfW = 20;
  let f = Math.abs(curved) < halfW + 12
    ? 1 - THREE.MathUtils.smoothstep(Math.abs(curved), halfW * 0.65, halfW + 11)
    : 0;
  f *= 1 - THREE.MathUtils.smoothstep(Math.abs(along), 95, 135);
  return f;
}

/**
 * Mud pits distributed across Stage 4 Muddy Road (~3.5 -> 4.5 km).
 */
export const MUD_PATCHES = [];
let mudMinX = Infinity, mudMaxX = -Infinity, mudMinZ = Infinity, mudMaxZ = -Infinity;
for (let i = 0; i < ROAD_POINTS.length; i += 8) {
  const p = ROAD_POINTS[i];
  if (p.zone === 'MUD') {
    const mx = p.x + Math.sin(i * 1.7) * 1.6;
    const mz = p.z + Math.cos(i * 1.3) * 1.6;
    const rx = 10 + (i % 3) * 2.5;
    const rz = 8 + ((i + 1) % 3) * 2.2;
    MUD_PATCHES.push({
      x: mx,
      z: mz,
      rx,
      rz,
      rotation: Math.atan2(p.tx, p.tz),
      depth: 0.8 + (i % 3) * 0.07,
    });
    mudMinX = Math.min(mudMinX, mx - rx - 4);
    mudMaxX = Math.max(mudMaxX, mx + rx + 4);
    mudMinZ = Math.min(mudMinZ, mz - rz - 4);
    mudMaxZ = Math.max(mudMaxZ, mz + rz + 4);
  }
}
export const MUD_BOUNDS = { minX: mudMinX, maxX: mudMaxX, minZ: mudMinZ, maxZ: mudMaxZ };

/**
 * All 15 named locations mapped strictly along the 10.00 km spline.
 */
function locKm(x, z) {
  return Number((queryRoadAt(x, z).point.distM / 1000).toFixed(2));
}

export const LEVEL1_LOCATIONS = [
  { id: 1, key: 'village_garage', name: 'Village Garage', short: 'Garage', x: START_SPAWN.x, z: START_SPAWN.z, y: n0.y, width: 10.0, zone: 'VILLAGE', km: 0.0 },
  { id: 2, key: 'village_market', name: 'Village Market', short: 'Market', x: n2.x, z: n2.z, y: n2.y, width: 9.0, zone: 'VILLAGE', km: locKm(n2.x, n2.z) },
  { id: 3, key: 'village_houses', name: 'Village Houses', short: 'Houses', x: n4.x, z: n4.z, y: n4.y, width: 8.5, zone: 'VILLAGE', km: locKm(n4.x, n4.z) },
  { id: 4, key: 'village_roads', name: 'Village Roads', short: 'Village Rd', x: n6.x, z: n6.z, y: n6.y, width: 8.5, zone: 'VILLAGE', km: locKm(n6.x, n6.z) },
  { id: 5, key: 'wooden_bridge', name: 'Wooden Bridge', short: 'Bridge', x: BRIDGE_CENTER_X, z: BRIDGE_CENTER_Z, y: 4.5, width: 9.2, zone: 'RIVER', km: locKm(BRIDGE_CENTER_X, BRIDGE_CENTER_Z) },
  { id: 6, key: 'flowing_river', name: 'Flowing River & Waterfall', short: 'River', x: n12.x, z: n12.z, y: n12.y, width: 8.4, zone: 'RIVER', km: locKm(n12.x, n12.z) },
  { id: 7, key: 'green_forest', name: 'Green Forest', short: 'Forest', x: n17.x, z: n17.z, y: n17.y, width: 8.4, zone: 'FOREST', km: locKm(n17.x, n17.z) },
  { id: 8, key: 'muddy_road', name: 'Muddy Road', short: 'Mud Road', x: n21.x, z: n21.z, y: n21.y, width: 9.4, zone: 'MUD', km: locKm(n21.x, n21.z) },
  { id: 9, key: 'rest_area', name: 'Rest Area', short: 'Rest Area', x: n25.x, z: n25.z, y: n25.y, width: 11.0, zone: 'FOREST', km: locKm(n25.x, n25.z) },
  { id: 10, key: 'winding_mountain', name: 'Winding Mountain Road', short: 'Mtn Road', x: n29.x, z: n29.z, y: n29.y, width: 8.4, zone: 'MOUNTAIN', km: locKm(n29.x, n29.z) },
  { id: 11, key: 'mountain_viewpoint', name: 'Mountain Viewpoint', short: 'Viewpoint', x: n35.x, z: n35.z, y: n35.y, width: 12.0, zone: 'VIEWPOINT', km: locKm(n35.x, n35.z) },
  { id: 12, key: 'shallow_crossing', name: 'Shallow River Crossing', short: 'Crossing', x: n39.x, z: n39.z, y: n39.y, width: 10.0, zone: 'CROSSING', km: locKm(n39.x, n39.z) },
  { id: 13, key: 'rocky_road', name: 'Rocky Road', short: 'Rocky Rd', x: n41.x, z: n41.z, y: n41.y, width: 8.6, zone: 'ROCKY', km: locKm(n41.x, n41.z) },
  { id: 14, key: 'mountain_resort', name: 'Mountain Resort', short: 'Resort', x: n47.x, z: n47.z, y: n47.y, width: 12.0, zone: 'RESORT', km: locKm(n47.x, n47.z) },
  { id: 15, key: 'final_parking', name: 'Final Parking Area', short: 'Parking', x: n48.x, z: n48.z, y: n48.y, width: 12.0, zone: 'RESORT', km: locKm(n48.x, n48.z) },
];

export const KEY_NODES = {
  villageGate: { x: n1.x, z: n1.z, y: n1.y },
  villageHouses: { x: n4.x, z: n4.z, y: n4.y },
  villageExit: { x: n8.x, z: n8.z, y: n8.y },
  bridgeExit: { x: n11.x + 28, z: n11.z, y: n11.y },
  valleyExit: { x: n14.x, z: n14.z, y: n14.y },
  mudTrack: { x: n21.x, z: n21.z, y: n21.y },
  restArea: { x: n25.x, z: n25.z, y: n25.y },
  viewpoint: { x: n35.x, z: n35.z, y: n35.y },
  shallowFord: { x: n39.x, z: n39.z, y: n39.y },
  rockyExit: { x: n43.x, z: n43.z, y: n43.y },
  resortGate: { x: n47.x, z: n47.z, y: n47.y },
  parking: { x: n48.x, z: n48.z, y: n48.y },
};

/**
 * Free Fuel Refill Outposts positioned cleanly off-lane along the 10.0 km route.
 */
export const FUEL_STATIONS = [
  { x: START_SPAWN.x, z: START_SPAWN.z, label: 'Village Garage Depot', radius: 14 },
  { x: n11.x + 56, z: n11.z + 8, label: 'River Bridge Fuel Stop', radius: 14 },
  { x: n25.x, z: n25.z, label: 'Forest Rest Area Station', radius: 16 },
  { x: n35.x, z: n35.z, label: 'Viewpoint Service Bay', radius: 15 },
];

export const PEDESTRIAN_CROSSINGS = [
  { x: n5.x, z: n5.z, yaw: Math.atan2(n6.x - n5.x, n6.z - n5.z) },
  { x: n7.x, z: n7.z, yaw: Math.atan2(n8.x - n7.x, n8.z - n7.z) },
];

export const NPC_SPOTS = {
  villager: { x: START_SPAWN.x + 6, z: START_SPAWN.z + 6, yaw: -2.4, name: 'Rohan (Villager)' },
  cargoZone: { x: START_SPAWN.x + startDirX * 10, z: START_SPAWN.z + startDirZ * 10, radius: 9.0 },
  resortHost: { x: n47.x + 6, z: n47.z + 5, yaw: -1.1, name: 'Ananya (Resort Manager)' },
  parkingZone: {
    x: n48.x,
    z: n48.z,
    yaw: Math.atan2(n48.x - n47.x, n48.z - n47.z),
    width: 6.8,
    length: 10.2,
    radius: 6.5,
  },
};

export const FLAT_TERRACES = [
  { x: START_SPAWN.x, z: START_SPAWN.z, rx: 32, rz: 28, y: n0.y, blend: 20 },
  { x: n2.x, z: n2.z, rx: 30, rz: 26, y: n2.y, blend: 18 },
  { x: n25.x, z: n25.z, rx: 32, rz: 28, y: n25.y, blend: 22 },
  { x: n35.x, z: n35.z, rx: 34, rz: 30, y: n35.y, blend: 24 },
  { x: n47.x, z: n47.z, rx: 36, rz: 32, y: n47.y, blend: 24 },
  { x: n48.x, z: n48.z, rx: 32, rz: 28, y: n48.y, blend: 22 },
];

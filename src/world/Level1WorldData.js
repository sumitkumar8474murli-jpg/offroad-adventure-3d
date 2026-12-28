import * as THREE from 'three';

/**
 * Water elevations for the two wide river systems in the ~19.5 km Level 1 mountain world:
 *  - Lower Valley Flowing River (wide N–S valley around x = 920, crossed by the 180 m Wooden Bridge)
 *  - Upper Mountain Shallow River Crossing (rocky stone ford at ~15.9 km, depth ~0.65 m)
 */
export const WATER_LEVEL = 2.6;
export const UPPER_WATER_LEVEL = 112.0;

export const WORLD_SIZE = 5400; // Fits full ~19.5 km winding route inside [-2700, +2700] for crisp float32 precision
export const WORLD_HALF = WORLD_SIZE / 2;

/**
 * Sweeping ~19.5 km continuous Catmull-Rom mountain route across all 6 stages:
 *  - Stage 1 & 2 (Village Departure & Village Road): ~2.9 km
 *  - Stage 3     (Wooden Bridge & River Valley):     ~2.0 km
 *  - Stage 4     (Deep Green Forest & Muddy Road):   ~5.0 km
 *  - Stage 5     (Hairpin Climb, Viewpoint, Ford & Rocky Road): ~7.6 km
 *  - Stage 6     (Ridge Drive, Mountain Resort & Parking):      ~2.0 km
 */
const CONTROL_NODES = [
  // STAGE 1 & 2: Village Departure & Village Road (~2.9 km)
  new THREE.Vector3(-2100, 2.0, -1800),  // 0: Garage back / spawn (-2084, -1795)
  new THREE.Vector3(-1950, 2.0, -1760),  // 1: Village Gate
  new THREE.Vector3(-1680, 2.2, -1620),  // 2: Village Market Plaza
  new THREE.Vector3(-1360, 2.8, -1480),  // 3: North Farm Bend
  new THREE.Vector3(-1040, 3.2, -1640),  // 4: Village Houses West
  new THREE.Vector3(-720,  2.8, -1440),  // 5: Village Crossroad / Pedestrian Crossing 1
  new THREE.Vector3(-420,  3.5, -1240),  // 6: Village Houses East & Fields
  new THREE.Vector3(-80,   4.0, -1400),  // 7: East Village Lane / Pedestrian Crossing 2
  new THREE.Vector3(260,   4.2, -1380),  // 8: Village Exit (~2.64 km)

  // STAGE 3: Wooden Bridge & River Valley (~2.0 km)
  new THREE.Vector3(600,   4.4, -1360),  // 9: West Bridge Approach
  new THREE.Vector3(820,   4.5, -1360),  // 10: Wooden Bridge West Bank
  new THREE.Vector3(1020,  4.5, -1360),  // 11: Wooden Bridge East Bank (river center x=920!)
  new THREE.Vector3(1360,  5.0, -1300),  // 12: Flowing River & Waterfall Overlook
  new THREE.Vector3(1720,  6.2, -1100),  // 13: Riverside Winding Trail
  new THREE.Vector3(2080,  7.5, -900),   // 14: Valley Exit / Forest Entry (~4.56 km)

  // STAGE 4: Deep Green Forest & Muddy Road (~4.5–5.0 km)
  new THREE.Vector3(2280,  9.0, -540),   // 15: Dense Pine Entry
  new THREE.Vector3(2000,  10.5, -220),  // 16: Forest S-Bend 1
  new THREE.Vector3(1660,  11.0, -20),   // 17: Deep Canopy Straight
  new THREE.Vector3(1300,  10.0, 140),   // 18: Forest Loop West
  new THREE.Vector3(960,   9.5, -160),   // 19: Muddy Road Pit 1 Entry
  new THREE.Vector3(720,   8.8, 120),    // 20: Deep Mud Bog 2
  new THREE.Vector3(1060,  9.2, 430),    // 21: Deep Mud Bog 3
  new THREE.Vector3(1500,  10.0, 320),   // 22: Deep Mud Bog 4
  new THREE.Vector3(1900,  12.0, 260),   // 23: Mud Exit Curve
  new THREE.Vector3(2240,  14.5, 480),   // 24: Climb Toward Rest Area
  new THREE.Vector3(2360,  18.0, 880),   // 25: Forest Rest Area Clearing (~9.2 km)

  // STAGE 5: Multi-Switchback Mountain Climb, Viewpoint, Ford & Rocky Road (~8.0 km)
  new THREE.Vector3(2120,  26.0, 1260),  // 26: Hairpin 1 Approach
  new THREE.Vector3(1640,  40.0, 1420),  // 27: Hairpin 1 Westbound
  new THREE.Vector3(1100,  54.0, 1140),  // 28: Switchback 2 Sweep
  new THREE.Vector3(640,   68.0, 1420),  // 29: Hairpin 3 Climb
  new THREE.Vector3(200,   82.0, 1800),  // 30: Switchback 4 Ridge
  new THREE.Vector3(740,   98.0, 2080),  // 31: Hairpin 5 High Shelf
  new THREE.Vector3(240,   118.0, 2260), // 32: Hairpin 6 High Wall
  new THREE.Vector3(-340,  136.0, 2120), // 33: High Cliff Traverse
  new THREE.Vector3(-880,  154.0, 2040), // 34: Viewpoint Approach
  new THREE.Vector3(-1240, 165.0, 1840), // 35: Mountain Viewpoint Overlook (~14.4 km)
  new THREE.Vector3(-1520, 146.0, 1540), // 36: Descent Bend 1
  new THREE.Vector3(-1740, 126.0, 1240), // 37: Descent Bend 2
  new THREE.Vector3(-1520, 114.0, 920),  // 38: Upper Valley Approach
  new THREE.Vector3(-1260, 111.35, 680), // 39: Shallow Rocky River Crossing (~16.0 km)
  new THREE.Vector3(-1520, 116.0, 420),  // 40: Rocky Trail Start
  new THREE.Vector3(-1920, 126.0, 260),  // 41: Bumpy Boulder Climb 1
  new THREE.Vector3(-2180, 136.0, -80),  // 42: Bumpy Boulder Climb 2
  new THREE.Vector3(-1940, 144.0, -400), // 43: Rocky Road Exit (~17.6 km)

  // STAGE 6: Scenic Ridge Drive, Mountain Resort & Final Parking (~1.9–2.0 km)
  new THREE.Vector3(-1640, 148.0, -680), // 44: Ridge Overlook Drive
  new THREE.Vector3(-1280, 150.0, -860), // 45: Scenic Ridge Curve
  new THREE.Vector3(-920,  152.0, -760), // 46: Resort Valley Bend
  new THREE.Vector3(-720,  152.0, -440), // 47: Mountain Resort Gate (Ananya NPC!)
  new THREE.Vector3(-520,  152.0, -320), // 48: Final Parking Area Courtyard (~19.4 km)
];

export const ROAD_CURVE = new THREE.CatmullRomCurve3(CONTROL_NODES, false, 'catmullrom', 0.35);
export const ROAD_LENGTH = ROAD_CURVE.getLength();
export const ROAD_SAMPLE_COUNT = 1950; // ~10m precision across full ~19.5 km road
export const ROAD_POINTS = [];

// Precompute cumulative arc distances & zone tags along spline
for (let i = 0; i <= ROAD_SAMPLE_COUNT; i++) {
  const t = i / ROAD_SAMPLE_COUNT;
  const distM = t * ROAD_LENGTH;
  const pt = ROAD_CURVE.getPointAt(t);
  const tan = ROAD_CURVE.getTangentAt(t);
  const tLen = Math.hypot(tan.x, tan.z) || 1;
  const ux = tan.x / tLen;
  const uz = tan.z / tLen;

  let zone = 'FOREST';
  let halfW = 6.2; // Generous drivable width for 4x4 trucks, SUVs & H2R on mountain curves
  if (distM < 2750) {
    zone = 'VILLAGE';
    halfW = 7.0;
  } else if (distM < 4700) {
    zone = 'RIVER';
    halfW = 6.4;
  } else if (distM < 6900) {
    zone = 'FOREST';
    halfW = 6.2;
  } else if (distM < 8800) {
    zone = 'MUD';
    halfW = 7.2;
  } else if (distM < 9400) {
    zone = 'FOREST';
    halfW = 8.4; // Rest Area wide clearing
  } else if (distM < 14100) {
    zone = 'MOUNTAIN';
    halfW = 6.4;
  } else if (distM < 14800) {
    zone = 'VIEWPOINT';
    halfW = 8.8;
  } else if (distM < 16250) {
    zone = 'CROSSING';
    halfW = 7.6;
  } else if (distM < 17700) {
    zone = 'ROCKY';
    halfW = 6.6;
  } else {
    zone = 'RESORT';
    halfW = 8.2;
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

// Fast O(1) spatial hash grid for queryRoadAt() across 1,950 samples (critical for 60 FPS chunk streaming!)
const GRID_CELL = 120;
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
 * Exact O(1) spatial lookup returning nearest road sample point along the ~19.5 km spline.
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

  // Far off-road fallback: coarse scan every 20th sample (still super fast)
  let bestDistSq = Infinity;
  let best = ROAD_POINTS[0];
  for (let i = 0; i < ROAD_POINTS.length; i += 20) {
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

/**
 * Helper to fetch exact point metadata at any kilometer distance along the route.
 */
export function getRoadPointAtKm(km) {
  const idx = Math.max(0, Math.min(ROAD_SAMPLE_COUNT, Math.round((km * 1000 / ROAD_LENGTH) * ROAD_SAMPLE_COUNT)));
  return ROAD_POINTS[idx];
}

/**
 * All 15 named locations mapped cleanly along the ~19.5 km route!
 */
export const LEVEL1_LOCATIONS = [
  { id: 1, key: 'village_garage', name: 'Village Garage', short: 'Garage', x: -2084, z: -1795, y: 2.0, width: 10.0, zone: 'VILLAGE', km: 0.0 },
  { id: 2, key: 'village_market', name: 'Village Market', short: 'Market', x: -1680, z: -1620, y: 2.2, width: 9.0, zone: 'VILLAGE', km: 0.48 },
  { id: 3, key: 'village_houses', name: 'Village Houses', short: 'Houses', x: -1040, z: -1640, y: 3.2, width: 8.5, zone: 'VILLAGE', km: 1.25 },
  { id: 4, key: 'village_roads', name: 'Village Roads', short: 'Village Rd', x: -420, z: -1240, y: 3.5, width: 8.5, zone: 'VILLAGE', km: 2.05 },
  { id: 5, key: 'wooden_bridge', name: 'Wooden Bridge', short: 'Bridge', x: 920, z: -1360, y: 4.5, width: 9.2, zone: 'RIVER', km: 3.29 },
  { id: 6, key: 'flowing_river', name: 'Flowing River & Waterfall', short: 'River', x: 1360, z: -1300, y: 5.0, width: 8.4, zone: 'RIVER', km: 3.74 },
  { id: 7, key: 'green_forest', name: 'Green Forest', short: 'Forest', x: 1660, z: -20, y: 11.0, width: 8.4, zone: 'FOREST', km: 6.1 },
  { id: 8, key: 'muddy_road', name: 'Muddy Road', short: 'Mud Road', x: 1060, z: 430, y: 9.2, width: 9.4, zone: 'MUD', km: 7.7 },
  { id: 9, key: 'rest_area', name: 'Rest Area', short: 'Rest Area', x: 2360, z: 880, y: 18.0, width: 11.0, zone: 'FOREST', km: 9.1 },
  { id: 10, key: 'winding_mountain', name: 'Winding Mountain Road', short: 'Mtn Road', x: 640, z: 1420, y: 68.0, width: 8.4, zone: 'MOUNTAIN', km: 11.4 },
  { id: 11, key: 'mountain_viewpoint', name: 'Mountain Viewpoint', short: 'Viewpoint', x: -1240, z: 1840, y: 165.0, width: 12.0, zone: 'VIEWPOINT', km: 14.4 },
  { id: 12, key: 'shallow_crossing', name: 'Shallow River Crossing', short: 'Crossing', x: -1260, z: 680, y: 111.35, width: 10.0, zone: 'CROSSING', km: 16.0 },
  { id: 13, key: 'rocky_road', name: 'Rocky Road', short: 'Rocky Rd', x: -1920, z: 260, y: 126.0, width: 8.6, zone: 'ROCKY', km: 16.8 },
  { id: 14, key: 'mountain_resort', name: 'Mountain Resort', short: 'Resort', x: -720, z: -440, y: 152.0, width: 12.0, zone: 'RESORT', km: 19.1 },
  { id: 15, key: 'final_parking', name: 'Final Parking Area', short: 'Parking', x: -520, z: -320, y: 152.0, width: 12.0, zone: 'RESORT', km: 19.4 },
];

/**
 * Wide lower N–S Flowing River under the 180 m Wooden Bridge (x ≈ 920, z = -1360).
 */
export function getLowerRiverCenterX(z) {
  return 920 + Math.sin((z + 1360) * 0.008) * 55;
}

export function getLowerRiverFactor(x, z) {
  if (z < -2300 || z > -380) return 0;
  const rx = getLowerRiverCenterX(z);
  let halfW = 68 + Math.sin(z * 0.015) * 14;
  // Widen around dramatic waterfall plunge pool south of the bridge (visible from bridge deck!)
  const poolDist = Math.hypot(x - 965, z + 1620);
  if (poolDist < 120) halfW = Math.max(halfW, 110);
  const d = Math.abs(x - rx);
  let f = d < halfW + 32 ? 1 - THREE.MathUtils.smoothstep(d, halfW * 0.65, halfW + 30) : 0;
  f *= THREE.MathUtils.smoothstep(z, -2300, -2100);
  f *= 1 - THREE.MathUtils.smoothstep(z, -520, -380);
  return f;
}

/**
 * Upper Shallow Rocky River Crossing at (-1260, 680) (~16.0 km marker).
 */
export function getUpperStreamFactor(x, z) {
  const dx = x - (-1260);
  const dz = z - 680;
  const along = dx * 0.707 + dz * -0.707;
  const across = dx * 0.707 + dz * 0.707;
  if (Math.abs(along) > 220) return 0;
  const curved = across - Math.sin(along * 0.025) * 16;
  const halfW = 28;
  let f = Math.abs(curved) < halfW + 16
    ? 1 - THREE.MathUtils.smoothstep(Math.abs(curved), halfW * 0.65, halfW + 15)
    : 0;
  f *= 1 - THREE.MathUtils.smoothstep(Math.abs(along), 165, 220);
  return f;
}

/**
 * Long sturdy Wooden Bridge spanning the wide Flowing River (180 m deck + smooth 30 m ramps!).
 */
export const WOODEN_BRIDGE = {
  x: 920,
  z: -1360,
  yaw: Math.PI / 2, // runs along +X from x = 830 to x = 1010
  length: 180,
  width: 9.2,
  deckY: WATER_LEVEL + 6.2, // y = 8.8 m above river water (2.6 m)
  rampLen: 46,
  entryX: 784,
  exitX: 1056,
};

/**
 * Deep mud pits distributed across Stage 4 Muddy Road (~6.9 -> 8.8 km) requiring 4x4 throttle control!
 */
export const MUD_PATCHES = [];
for (let i = 0; i < ROAD_POINTS.length; i += 14) {
  const p = ROAD_POINTS[i];
  if (p.zone === 'MUD') {
    MUD_PATCHES.push({
      x: p.x + Math.sin(i * 1.7) * 1.8,
      z: p.z + Math.cos(i * 1.3) * 1.8,
      rx: 13 + (i % 3) * 4,
      rz: 10 + ((i + 1) % 3) * 3,
      rotation: Math.atan2(p.tx, p.tz),
      depth: 0.85 + (i % 3) * 0.07,
    });
  }
}

/**
 * Free Fuel Refill Outposts positioned strategically along the ~19.5 km journey.
 */
export const FUEL_STATIONS = [
  { x: -2084, z: -1795, label: 'Village Garage Depot', radius: 14 },
  { x: 1120, z: -1345, label: 'River Bridge Fuel Stop', radius: 14 },
  { x: 2360, z: 880, label: 'Forest Rest Area Station', radius: 16 },
  { x: -1240, z: 1840, label: 'Viewpoint Service Bay', radius: 15 },
];

/**
 * Safe village pedestrian crosswalk coordinates inside Stage 2.
 */
export const PEDESTRIAN_CROSSINGS = [
  { x: -720, z: -1440, yaw: Math.atan2(300, 200) },
  { x: -80, z: -1400, yaw: Math.atan2(340, 20) },
];

/**
 * Interactive NPC & Mission Landmark coordinates aligned to the ~19.5 km world.
 */
export const NPC_SPOTS = {
  villager: { x: -2076, z: -1786, yaw: -2.4, name: 'Rohan (Villager)' },
  cargoZone: { x: -2074, z: -1792, radius: 9.0 },
  resortHost: { x: -712, z: -434, yaw: -1.1, name: 'Ananya (Resort Manager)' },
  parkingZone: { x: -520, z: -320, yaw: 1.02, width: 6.8, length: 10.2, radius: 6.5 },
};

/**
 * Flat terraces smoothing major plaza pads onto the terrain.
 */
export const FLAT_TERRACES = [
  { x: -2090, z: -1798, rx: 46, rz: 40, y: 2.0, blend: 28 },
  { x: -1680, z: -1620, rx: 52, rz: 42, y: 2.2, blend: 30 },
  { x: 2360, z: 880, rx: 48, rz: 42, y: 18.0, blend: 35 },
  { x: -1240, z: 1840, rx: 52, rz: 44, y: 165.0, blend: 40 },
  { x: -720, z: -440, rx: 58, rz: 48, y: 152.0, blend: 42 },
  { x: -520, z: -320, rx: 48, rz: 44, y: 152.0, blend: 38 },
];

export const START_SPAWN = {
  x: -2084,
  z: -1795,
  yaw: Math.atan2(150, 40),
};

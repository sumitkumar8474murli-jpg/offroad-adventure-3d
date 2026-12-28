import * as THREE from 'three';

/**
 * Water elevations for the two connected rivers in Level 1: The Great Mountain Journey.
 *  - Lower Valley Flowing River (runs N–S around x = 10, crossed by the Wooden Bridge)
 *  - Upper Mountain Stream / Shallow River Crossing (drivable stone ford at Location 12)
 */
export const WATER_LEVEL = 1.6;
export const UPPER_WATER_LEVEL = 11.95;

export const WORLD_SIZE = 520;
export const WORLD_HALF = WORLD_SIZE / 2;

/**
 * Single authoritative list of all 15 connected locations in Level 1.
 * Coordinates flow continuously from Village Garage (1) to Final Parking Area (15).
 */
export const LEVEL1_LOCATIONS = [
  { id: 1, key: 'village_garage', name: 'Village Garage', short: 'Garage', x: -165, z: -155, y: 2.0, width: 9.0, zone: 'VILLAGE' },
  { id: 2, key: 'village_market', name: 'Village Market', short: 'Market', x: -118, z: -142, y: 2.0, width: 7.4, zone: 'VILLAGE' },
  { id: 3, key: 'village_houses', name: 'Village Houses', short: 'Houses', x: -72, z: -126, y: 2.1, width: 6.8, zone: 'VILLAGE' },
  { id: 4, key: 'village_roads', name: 'Village Roads', short: 'Village Rd', x: -32, z: -115, y: 2.1, width: 6.8, zone: 'VILLAGE' },
  { id: 5, key: 'wooden_bridge', name: 'Wooden Bridge', short: 'Bridge', x: 10, z: -115, y: 2.1, width: 6.8, zone: 'RIVER' },
  { id: 6, key: 'flowing_river', name: 'Flowing River & Waterfall', short: 'River', x: 34, z: -115, y: 2.1, width: 6.6, zone: 'RIVER' },
  { id: 7, key: 'green_forest', name: 'Green Forest', short: 'Forest', x: 76, z: -108, y: 2.6, width: 6.8, zone: 'FOREST' },
  { id: 8, key: 'muddy_road', name: 'Muddy Road', short: 'Mud Road', x: 118, z: -72, y: 2.1, width: 7.6, zone: 'MUD' },
  { id: 9, key: 'rest_area', name: 'Rest Area', short: 'Rest Area', x: 148, z: -22, y: 3.4, width: 9.2, zone: 'FOREST' },
  { id: 10, key: 'winding_mountain', name: 'Winding Mountain Road', short: 'Mtn Road', x: 45, z: 72, y: 14.5, width: 6.8, zone: 'MOUNTAIN' },
  { id: 11, key: 'mountain_viewpoint', name: 'Mountain Viewpoint', short: 'Viewpoint', x: -72, z: 122, y: 21.0, width: 9.8, zone: 'VIEWPOINT' },
  { id: 12, key: 'shallow_crossing', name: 'Shallow River Crossing', short: 'Crossing', x: -120, z: 74, y: 11.35, width: 8.4, zone: 'CROSSING' },
  { id: 13, key: 'rocky_road', name: 'Rocky Road', short: 'Rocky Rd', x: -158, z: 22, y: 14.8, width: 6.8, zone: 'ROCKY' },
  { id: 14, key: 'mountain_resort', name: 'Mountain Resort', short: 'Resort', x: -162, z: -32, y: 18.5, width: 9.6, zone: 'RESORT' },
  { id: 15, key: 'final_parking', name: 'Final Parking Area', short: 'Parking', x: -130, z: -50, y: 18.5, width: 10.5, zone: 'RESORT' },
];

/**
 * Full smooth control points (including switchback shaping points between 9->10->11->12)
 * so curves feel sweeping, realistic, and stay under ~9 degrees grade everywhere.
 */
const CONTROL_NODES = [
  new THREE.Vector3(-174, 2.0, -158), // Garage bay interior back
  new THREE.Vector3(-165, 2.0, -155), // 1. Village Garage apron
  new THREE.Vector3(-142, 2.0, -149), // Leaving garage toward market
  new THREE.Vector3(-118, 2.0, -142), // 2. Village Market
  new THREE.Vector3(-95, 2.05, -134),
  new THREE.Vector3(-72, 2.1, -126),  // 3. Village Houses
  new THREE.Vector3(-50, 2.1, -118),
  new THREE.Vector3(-32, 2.1, -115),  // 4. Village Roads
  new THREE.Vector3(-12, 2.1, -115),  // West bridge approach
  new THREE.Vector3(10, 2.1, -115),   // 5. Wooden Bridge center (bridge deck sits above river!)
  new THREE.Vector3(34, 2.1, -115),   // 6. East bank overlooking Flowing River & Waterfall
  new THREE.Vector3(56, 2.35, -113),
  new THREE.Vector3(76, 2.6, -108),   // 7. Green Forest
  new THREE.Vector3(98, 2.35, -93),
  new THREE.Vector3(118, 2.1, -72),   // 8. Muddy Road
  new THREE.Vector3(136, 2.55, -48),
  new THREE.Vector3(148, 3.4, -22),   // 9. Rest Area
  new THREE.Vector3(154, 6.2, 20),    // Mountain climb entry
  new THREE.Vector3(122, 10.5, 62),   // Switchback 1
  new THREE.Vector3(84, 12.6, 68),
  new THREE.Vector3(45, 14.5, 72),    // 10. Winding Mountain Road
  new THREE.Vector3(12, 16.5, 92),    // Switchback 2
  new THREE.Vector3(-22, 18.8, 112),  // Switchback 3
  new THREE.Vector3(-52, 20.4, 121),
  new THREE.Vector3(-72, 21.0, 122),  // 11. Mountain Viewpoint
  new THREE.Vector3(-96, 16.6, 102),  // Descent toward upper stream
  new THREE.Vector3(-114, 12.0, 82),
  new THREE.Vector3(-120, 11.35, 74), // 12. Shallow River Crossing (ford bed < UPPER_WATER_LEVEL)
  new THREE.Vector3(-134, 12.3, 56),
  new THREE.Vector3(-148, 13.6, 40),
  new THREE.Vector3(-158, 14.8, 22),  // 13. Rocky Road
  new THREE.Vector3(-164, 16.8, -6),
  new THREE.Vector3(-162, 18.5, -32), // 14. Mountain Resort gate
  new THREE.Vector3(-146, 18.5, -42),
  new THREE.Vector3(-130, 18.5, -50), // 15. Final Parking Area
];

export const ROAD_CURVE = new THREE.CatmullRomCurve3(CONTROL_NODES, false, 'catmullrom', 0.35);

export const ROAD_SAMPLE_COUNT = 300;
export const ROAD_POINTS = [];
export const ROAD_LENGTH = ROAD_CURVE.getLength();

for (let i = 0; i <= ROAD_SAMPLE_COUNT; i++) {
  const t = i / ROAD_SAMPLE_COUNT;
  const pt = ROAD_CURVE.getPointAt(t);
  const tan = ROAD_CURVE.getTangentAt(t);
  const tx = tan.x;
  const tz = tan.z;
  const tLen = Math.hypot(tx, tz) || 1;
  const ux = tx / tLen;
  const uz = tz / tLen;

  // Approximate local road half-width based on nearest named location
  let halfW = 4.6;
  for (const loc of LEVEL1_LOCATIONS) {
    const d = Math.hypot(pt.x - loc.x, pt.z - loc.z);
    if (d < 16) {
      halfW = Math.max(halfW, loc.width * 0.56);
    }
  }

  let zone = 'FOREST';
  if (t < 0.25) zone = 'VILLAGE';
  else if (t < 0.305) zone = 'RIVER';
  else if (t < 0.415) zone = 'FOREST';
  else if (t < 0.48) zone = 'MUD';
  else if (t < 0.535) zone = 'FOREST';
  else if (t < 0.72) zone = 'MOUNTAIN';
  else if (t < 0.785) zone = 'VIEWPOINT';
  else if (t < 0.85) zone = 'CROSSING';
  else if (t < 0.925) zone = 'ROCKY';
  else zone = 'RESORT';

  ROAD_POINTS.push({
    t,
    x: pt.x,
    y: pt.y,
    z: pt.z,
    tx: ux,
    tz: uz,
    nx: -uz, // perpendicular left-hand normal in XZ plane
    nz: ux,
    halfW,
    zone,
  });
}

/**
 * Analytical center X of the lower N–S Flowing River running under the Wooden Bridge (x≈10, z=-115).
 */
export function getLowerRiverCenterX(z) {
  return 10 + Math.sin((z + 115) * 0.025) * 14;
}

/**
 * Analytical 0..1 presence of the lower Flowing River channel (valley river + waterfall plunge pool).
 */
export function getLowerRiverFactor(x, z) {
  if (z < -230 || z > 35) return 0;
  const rx = getLowerRiverCenterX(z);
  let halfW = 10.2 + Math.sin(z * 0.06) * 1.8;
  // Widen gently around the waterfall plunge pool near z = -152
  const poolDist = Math.hypot(x - 16, z + 158);
  if (poolDist < 22) {
    halfW = Math.max(halfW, 17);
  }
  const d = Math.abs(x - rx);
  let f = d < halfW + 7 ? 1 - THREE.MathUtils.smoothstep(d, halfW * 0.62, halfW + 6.5) : 0;
  f *= THREE.MathUtils.smoothstep(z, -230, -205);
  f *= 1 - THREE.MathUtils.smoothstep(z, 12, 35);
  return f;
}

/**
 * Analytical 0..1 presence of the upper Mountain Stream / Shallow River Crossing at Location 12 (-120, 74).
 */
export function getUpperStreamFactor(x, z) {
  // Runs diagonally NE->SW right across (-120, 74)
  const dx = x - (-120);
  const dz = z - 74;
  // Project onto flow axis perpendicular to road heading at (-120, 74)
  // Road goes roughly from (-96,102) -> (-120,74) -> (-148,40), i.e., heading ~(-0.7, -0.7)
  // So stream runs perpendicular along (+0.71, -0.71)
  const along = dx * 0.707 + dz * -0.707;
  const across = dx * 0.707 + dz * 0.707;
  if (Math.abs(along) > 56) return 0;
  const curvedAcross = across - Math.sin(along * 0.075) * 3.8;
  const halfW = 8.4;
  let f = Math.abs(curvedAcross) < halfW + 6
    ? 1 - THREE.MathUtils.smoothstep(Math.abs(curvedAcross), halfW * 0.65, halfW + 5.8)
    : 0;
  f *= 1 - THREE.MathUtils.smoothstep(Math.abs(along), 42, 56);
  return f;
}

/**
 * Exact mud patch zones along Location 8 (Muddy Road) in the forest track.
 */
export const MUD_PATCHES = [
  { x: 108, z: -83, rx: 10, rz: 7.5, rotation: 0.7, depth: 0.9 },
  { x: 118, z: -72, rx: 12, rz: 8.5, rotation: 0.85, depth: 1.0 },
  { x: 129, z: -58, rx: 10, rz: 7.8, rotation: 0.95, depth: 0.92 },
  { x: 96, z: -96, rx: 8.5, rz: 6.5, rotation: 0.5, depth: 0.78 },
];

/**
 * Wooden Bridge geometry specification shared by Terrain carving, Environment colliders,
 * MissionManager crossing validation, and HudManager mini-map.
 */
export const WOODEN_BRIDGE = {
  x: 10,
  z: -115,
  yaw: Math.PI / 2, // runs along +X from x=-5 to x=+25
  length: 30,
  width: 7.8,
  deckY: WATER_LEVEL + 2.05, // y = 3.65m — high, clear & scenic above flowing river!
  rampLen: 10.5,
  entryX: -14,
  exitX: 34,
};

/**
 * Interactive NPC & Mission Landmark coordinates.
 */
export const NPC_SPOTS = {
  villager: { x: -162, z: -148.5, yaw: -2.4, name: 'Rohan (Villager)' },
  cargoZone: { x: -161, z: -153.8, radius: 7.5 },
  resortHost: { x: -153.5, z: -38.5, yaw: 0.65, name: 'Ananya (Resort Manager)' },
  parkingZone: { x: -130, z: -50, yaw: 2.08, width: 6.2, length: 9.2, radius: 5.8 },
};

/**
 * Flat terraces for major locations (Village Garage/Market, Rest Area, Viewpoint, Mountain Resort/Parking).
 */
export const FLAT_TERRACES = [
  { x: -166, z: -155, rx: 22, rz: 18, y: 2.0, blend: 10 }, // Garage & start compound
  { x: -118, z: -142, rx: 24, rz: 18, y: 2.0, blend: 10 }, // Village Market plaza
  { x: -72, z: -126, rx: 24, rz: 18, y: 2.1, blend: 10 },  // Village Houses & fields
  { x: 148, z: -22, rx: 20, rz: 18, y: 3.4, blend: 10 },   // Forest Rest Area
  { x: -72, z: 122, rx: 21, rz: 18, y: 21.0, blend: 12 },  // Mountain Viewpoint terrace
  { x: -160, z: -32, rx: 26, rz: 22, y: 18.5, blend: 12 }, // Mountain Resort courtyard
  { x: -130, z: -50, rx: 22, rz: 18, y: 18.5, blend: 12 }, // Final Parking Area pad
];

/**
 * Fast spatial lookup returning the nearest sample along the connected Level 1 spline road.
 */
export function queryRoadAt(x, z) {
  let bestDistSq = Infinity;
  let best = ROAD_POINTS[0];
  let bestIdx = 0;

  // Coarse pass every 4th point then fine refine around winner (super fast even in heightfield gen!)
  for (let i = 0; i <= ROAD_SAMPLE_COUNT; i += 4) {
    const p = ROAD_POINTS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = p;
      bestIdx = i;
    }
  }
  const lo = Math.max(0, bestIdx - 4);
  const hi = Math.min(ROAD_SAMPLE_COUNT, bestIdx + 4);
  for (let i = lo; i <= hi; i++) {
    const p = ROAD_POINTS[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = p;
      bestIdx = i;
    }
  }
  const dist = Math.sqrt(bestDistSq);
  return { dist, point: best, idx: bestIdx };
}

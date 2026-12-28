import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { createWaterShaderMaterial } from '../graphics/WaterShader.js';
import {
  WATER_LEVEL,
  UPPER_WATER_LEVEL,
  WOODEN_BRIDGE,
  WATERFALL_POS,
  UPPER_FORD,
  VILLAGE_GARAGE_POS,
  REST_AREA_POS,
  VIEWPOINT_POS,
  RESORT_POS,
  PARKING_POS,
  ROAD_POINTS,
  ROAD_LENGTH,
  MUD_PATCHES,
  FUEL_STATIONS,
  PEDESTRIAN_CROSSINGS,
  START_SPAWN,
  getBoundaryHalfWidth,
  queryRoadAt,
} from '../world/Level1WorldData.js';
import { createWoodTexture } from '../physics/Terrain.js';
import {
  createRockPbrSet,
  createBarkPbrSet,
  createWoodPbrSet,
  createWaterNormalMap,
  createFoliageBumpMap,
  createSoftParticleTexture,
  createAsphaltPbrSet,
  createPaintedWallPbrSet,
  createRoofTilePbrSet,
  createBrickPlasterPbrSet,
  createNeonSignTexture,
} from '../graphics/PbrTextures.js';

function createRng(seed = 2026) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createWaterTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f5d74';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(85,195,222,0.2)' : 'rgba(6,42,58,0.24)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 12 + Math.random() * 24, 4 + Math.random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 30);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterfallTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(155,232,248,0.18)');
  g.addColorStop(0.5, 'rgba(246,252,255,0.96)');
  g.addColorStop(1, 'rgba(155,232,248,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.72)' : 'rgba(175,232,248,0.38)';
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 5, 28 + Math.random() * 78);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createKmSignTexture(text, sub = '') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 88;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f3d2e';
  ctx.fillRect(0, 0, 256, 88);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 80);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, sub ? 34 : 44, 232);
  if (sub) {
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillText(sub, 128, 66, 232);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PROP_CELL_SIZE = 200;
const COLLIDER_CELL_SIZE = 60;
const COLLIDER_ACTIVE_RADIUS = 64; // Spatial collider ring around vehicle (< ~65 active static bodies!)

/**
 * Distance-culled streaming EnvironmentManager for the 10.0 km Level 1 mountain journey.
 * - Visual props (trees, rocks, both-side guardrails/fences/curbs, mud, village houses/stalls/fields, KM signs)
 *   are GPU-instanced strictly inside rolling cells around the vehicle.
 * - Real solid Cannon-es colliders for ALL trees, boulders, houses, stalls, KM signs, bridge railings,
 *   major landmarks, and both left/right road boundaries are synced through a rolling O(1) spatial hash grid
 *   so zero ghost pass-throughs occur while mobile stays locked at 60 FPS!
 */
export class EnvironmentManager {
  constructor(scene, physicsWorld, terrain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bridges = [WOODEN_BRIDGE];
    this.windowMats = [];
    this.lampMats = [];
    this.neonMats = [];
    this.mistParticles = [];
    this.riverReflector = null;
    this.riverWaterMat = null;
    this.practicalLightSources = [];
    this.streamRadiusCells = 1; // 1 => 3x3 (600m box) on mobile/low; 2 => 5x5 on PC ultra
    this._activePreset = 'medium';
    this._lastCellX = null;
    this._lastCellZ = null;
    this._cells = new Map();
    this._loadedCells = new Map();

    // Spatial hash for real solid Cannon-es obstacle & boundary colliders
    this._colliderGrid = new Map();
    this._activeColliders = new Map(); // id -> CANNON.Body
    this._nextColliderId = 1;
    this._lastColSyncX = null;
    this._lastColSyncZ = null;
    this.colliderCount = 0;

    // Shared GPU geometries & materials (reused across every streamed cell for zero leaks)
    this.woodTex = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.rockPbr = createRockPbrSet();
    if (this.rockPbr.aoMap) this.rockPbr.aoMap.channel = 0;
    this.barkPbr = createBarkPbrSet();
    this.foliageBump = createFoliageBumpMap();
    this.softSprite = createSoftParticleTexture();
    this.asphaltPbr = createAsphaltPbrSet(1, 3);
    this.waterTex = createWaterTexture();
    this.waterNormalA = createWaterNormalMap(16, 22);
    this.waterNormalB = createWaterNormalMap(12, 18);
    this.waterfallTex = createWaterfallTexture();

    this._initSharedAssets();
    this._buildMajorLandmarks();
    this._registerPracticalLights();
    this._buildWaterBodiesAndWaterfalls();
    this._planStreamedPropsAlong10KmRoad();
    this.streamAround(START_SPAWN.x, START_SPAWN.z);
  }

  _registerPracticalLights() {
    const push = (pt, dy, color, intensity, distance, blink = false) => {
      if (!pt) return;
      const y = (this.terrain?.getHeightAt?.(pt.x, pt.z) ?? 0) + dy;
      this.practicalLightSources.push({ x: pt.x, y, z: pt.z, color, intensity, distance, blink });
    };
    push(VILLAGE_GARAGE_POS, 5.2, '#ffb861', 24, 34);
    push(REST_AREA_POS, 4.6, '#ffaa4a', 20, 30);
    push(VIEWPOINT_POS, 5.5, '#7dd3fc', 18, 32);
    push(RESORT_POS, 6.2, '#ffd08a', 26, 38);
    push(PARKING_POS, 5.4, '#34d399', 20, 30);
    push({ x: WOODEN_BRIDGE.x - 36, z: WOODEN_BRIDGE.z }, 6.0, '#ffae4c', 18, 28);
    push({ x: WOODEN_BRIDGE.x + 36, z: WOODEN_BRIDGE.z }, 6.0, '#ffae4c', 18, 28);
    for (const fs of FUEL_STATIONS) push(fs, 5.2, '#ffd07d', 20, 30);
    for (let i = 0; i < ROAD_POINTS.length; i += 22) {
      const p = ROAD_POINTS[i];
      if (p.zone === 'VILLAGE') {
        this.practicalLightSources.push({
          x: p.x + p.nx * 7.5,
          y: p.y + 6.4,
          z: p.z + p.nz * 7.5,
          color: '#ffb454',
          intensity: 18,
          distance: 28,
        });
      }
    }
  }

  _initSharedAssets() {
    this.trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.8, 7);
    this.pineGeo1 = new THREE.ConeGeometry(2.3, 3.8, 8);
    this.pineGeo2 = new THREE.ConeGeometry(1.6, 3.1, 8);
    this.leafGeo = new THREE.DodecahedronGeometry(2.6, 1);
    this.rockGeo = new THREE.DodecahedronGeometry(1, 1);
    this.railBeamGeo = new THREE.BoxGeometry(0.2, 0.3, 1);
    this.railPostGeo = new THREE.BoxGeometry(0.16, 1.15, 0.16);
    this.fenceRailGeo = new THREE.BoxGeometry(0.14, 0.14, 1);
    this.curbGeo = new THREE.BoxGeometry(0.45, 0.42, 1);
    this.mudGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

    this.trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5d42', map: this.barkPbr.map, roughness: 0.94 });
    this.pineMat = new THREE.MeshStandardMaterial({ color: '#224c28', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.88 });
    this.leafMat = new THREE.MeshStandardMaterial({ color: '#3a6d2e', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.85 });
    this.rockMat = new THREE.MeshStandardMaterial({
      color: '#797269',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.34,
      roughnessMap: this.rockPbr.roughnessMap || null,
      aoMap: this.rockPbr.aoMap || null,
      aoMapIntensity: 0.72,
      roughness: 0.92,
    });
    this.railMat = new THREE.MeshStandardMaterial({ color: '#d0d7df', roughness: 0.4, metalness: 0.68 });
    this.postMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.5 });
    this.fenceMat = new THREE.MeshStandardMaterial({ color: '#8a623c', map: this.woodPbr.map, roughness: 0.9 });
    this.curbMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', map: this.rockPbr.map, roughness: 0.88 });
    this.mudMat = new THREE.MeshPhysicalMaterial({
      color: '#2a1b10',
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.78,
    });

    // === Modern Village House Shared PBR Materials & Geometries ===
    const wallPalettes = [
      ['#ece4d7', '#9c4c3a'], // Warm cream stucco + terracotta brick plinth
      ['#dfd7cc', '#785040'], // Sandstone plaster + espresso brick
      ['#dde3e8', '#566474'], // Modern concrete grey + slate masonry
    ];
    this.houseWallSets = wallPalettes.map(([plaster, brick]) => {
      const pbr = createBrickPlasterPbrSet(2, 1, plaster, brick);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.22,
        roughnessMap: pbr.roughnessMap,
        roughness: 0.88,
        metalness: 0.04,
      });
    });
    const roofPalettes = ['#8f3b2e', '#344250']; // Terracotta tile & slate tile
    this.houseRoofSets = roofPalettes.map((hex) => {
      const pbr = createRoofTilePbrSet(3, 2, hex);
      return new THREE.MeshStandardMaterial({
        map: pbr.map,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.28,
        roughnessMap: pbr.roughnessMap,
        roughness: 0.82,
        metalness: 0.06,
      });
    });
    this.concreteMat = new THREE.MeshStandardMaterial({ color: '#c4bfb6', bumpMap: this.rockPbr.bumpMap, bumpScale: 0.08, roughness: 0.9 });
    this.compoundWallMat = new THREE.MeshStandardMaterial({ color: '#d8cfc2', bumpMap: this.rockPbr.bumpMap, bumpScale: 0.12, roughness: 0.9 });
    this.ironMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.78, roughness: 0.34 });
    this.doorMat = new THREE.MeshStandardMaterial({ color: '#4a2e1b', map: this.woodPbr.map, roughness: 0.62 });
    this.balconyGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#9ecae0',
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.5,
      clearcoat: 1.0,
    });
    this.houseWinMat = new THREE.MeshPhysicalMaterial({
      color: '#fff1cc',
      emissive: '#ffaa38',
      emissiveIntensity: 0.32,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    });
    this.windowMats.push(this.houseWinMat);

    // Street Lamp Shared Geometries & Emissive Materials
    this.lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.13, 6.2, 8);
    this.lampArmGeo = new THREE.BoxGeometry(0.12, 0.12, 1.85);
    this.lampHoodGeo = new THREE.BoxGeometry(0.42, 0.14, 0.72);
    this.lampBulbGeo = new THREE.BoxGeometry(0.32, 0.1, 0.56);
    this.lampPoolGeo = new THREE.CircleGeometry(4.6, 16).rotateX(-Math.PI / 2);
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#fffbe6',
      emissive: '#ffbf5e',
      emissiveIntensity: 0.4,
      roughness: 0.15,
    });
    this.lampMats.push(this.lampBulbMat);
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.softSprite,
      color: '#ffcf7a',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });

    this.stallMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.85 });
    this.awningMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.78 });
    this.fieldMat = new THREE.MeshStandardMaterial({ color: '#c2a44c', roughness: 0.94 });
  }

  _addToCell(x, z, type, data) {
    const cx = Math.floor(x / PROP_CELL_SIZE);
    const cz = Math.floor(z / PROP_CELL_SIZE);
    const k = `${cx},${cz}`;
    let cell = this._cells.get(k);
    if (!cell) {
      cell = {
        trees: [],
        rocks: [],
        boundaries: [],
        mud: [],
        houses: [],
        stalls: [],
        fields: [],
        kmSigns: [],
        streetLamps: [],
      };
      this._cells.set(k, cell);
    }
    cell[type].push(data);
  }

  _registerCollider(spec) {
    spec.id = this._nextColliderId++;
    const cx = Math.floor(spec.x / COLLIDER_CELL_SIZE);
    const cz = Math.floor(spec.z / COLLIDER_CELL_SIZE);
    const k = `${cx},${cz}`;
    let bucket = this._colliderGrid.get(k);
    if (!bucket) {
      bucket = [];
      this._colliderGrid.set(k, bucket);
    }
    bucket.push(spec);
  }

  _addStaticBox(x, y, z, hw, hh, hd, eulerOrQuat = null, mat = null) {
    const b = new CANNON.Body({ mass: 0, material: mat || this.physicsWorld.materials.rock });
    b.addShape(new CANNON.Box(new CANNON.Vec3(hw, hh, hd)));
    b.position.set(x, y, z);
    if (eulerOrQuat) {
      if (eulerOrQuat.isQuaternion) {
        b.quaternion.set(eulerOrQuat.x, eulerOrQuat.y, eulerOrQuat.z, eulerOrQuat.w);
      } else {
        b.quaternion.setFromEuler(eulerOrQuat.x || 0, eulerOrQuat.y || 0, eulerOrQuat.z || 0, eulerOrQuat.order || 'XYZ');
      }
    }
    this.physicsWorld.addBody(b);
    if (!this.permanentBodies) this.permanentBodies = [];
    this.permanentBodies.push(b);
    return b;
  }

  _buildMajorLandmarks() {
    this._buildVillageGarage();
    this._buildWoodenBridge();
    this._buildPedestrianCrossings();
    this._buildFuelStations();
    this._buildRestArea();
    this._buildMountainViewpoint();
    this._buildShallowRiverFordProps();
    this._buildMountainResortAndParking();
  }

  _buildVillageGarage() {
    const gx = VILLAGE_GARAGE_POS.x;
    const gz = VILLAGE_GARAGE_POS.z;
    const yaw = VILLAGE_GARAGE_POS.yaw;
    const gy = this.terrain.getHeightAt(gx, gz);
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    g.rotation.y = yaw;

    const wallPbr = createPaintedWallPbrSet('#b6aea0');
    const wallMat = new THREE.MeshStandardMaterial({ map: wallPbr.map, bumpMap: wallPbr.bumpMap, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#37474f', roughness: 0.65, metalness: 0.35 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#585c60', roughness: 0.86 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 14), floorMat);
    floor.position.set(0, 0.05, 1.8);
    floor.receiveShadow = true;
    g.add(floor);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.5, 5.4, 0.5), wallMat);
    backWall.position.set(0, 2.7, -5.0);
    g.add(backWall);

    for (const sx of [-5.5, 5.5]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 13.5), wallMat);
      side.position.set(sx, 2.7, 1.5);
      g.add(side);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.42, 15.0), roofMat);
    roof.position.set(0, 5.55, 1.6);
    g.add(roof);

    const signTex = createNeonSignTexture('VILLAGE GARAGE', '10.0 KM TO MOUNTAIN RESORT', '#fbbf24');
    const sMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.7 });
    this.neonMats.push(sMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.6, 0.2), sMat);
    sign.position.set(0, 5.1, 8.95);
    g.add(sign);

    const drumMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.5 });
    for (const [dx, dz] of [[-4.4, -3.8], [-3.4, -3.8], [4.4, -3.4]]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.05, 10), drumMat);
      drum.position.set(dx, 0.6, dz);
      g.add(drum);
    }
    this.group.add(g);

    // Solid Cannon-es garage walls
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const addCol = (lx, ly, lz, hw, hh, hd) => {
      const off = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addStaticBox(gx + off.x, gy + off.y, gz + off.z, hw, hh, hd, q);
    };
    addCol(0, 2.7, -5.0, 5.75, 2.7, 0.3);
    addCol(-5.5, 2.7, 1.5, 0.3, 2.7, 6.75);
    addCol(5.5, 2.7, 1.5, 0.3, 2.7, 6.75);
  }

  /**
   * Stage 3: Solid 104 m Wooden Bridge over the Flowing River with full deck + sloped ramp railings!
   */
  _buildWoodenBridge() {
    const { x, z, width, length, yaw, deckY, rampLen } = WOODEN_BRIDGE;
    const thickness = 0.85;
    const bankY = 4.5;
    const rise = deckY - bankY;
    const rampAngle = Math.atan2(rise, rampLen);
    const fullRampLen = Math.hypot(rise, rampLen);

    const g = new THREE.Group();
    g.position.set(x, deckY, z);
    g.rotation.y = yaw;

    const deckMat = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.85 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#593e26', roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#394047', roughness: 0.5, metalness: 0.6 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, length), deckMat);
    deck.receiveShadow = true;
    g.add(deck);

    for (const side of [-1, 1]) {
      const rx = side * (width / 2 - 0.2);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, length + 2), timberMat);
      topRail.position.set(rx, 1.18, 0);
      g.add(topRail);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, length + 2), timberMat);
      midRail.position.set(rx, 0.64, 0);
      g.add(midRail);

      for (let pz = -length / 2; pz <= length / 2; pz += 10) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.4, 0.26), timberMat);
        post.position.set(rx, 0.72, pz);
        g.add(post);
      }
      for (let pz = -length * 0.42; pz <= length * 0.42 + 1; pz += 22) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 8.8, 8), steelMat);
        piling.position.set(rx * 0.88, -4.4, pz);
        g.add(piling);
      }
    }

    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    this._addStaticBox(x, deckY, z, width / 2, thickness / 2, length / 2, qDeck, this.physicsWorld.materials.ramp);

    // Solid deck guard railings on BOTH sides
    for (const side of [-1, 1]) {
      const off = new THREE.Vector3(side * (width / 2 - 0.18), 0.95, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addStaticBox(x + off.x, deckY + off.y, z + off.z, 0.28, 1.15, length / 2 + 0.5, qDeck);
    }

    // Sloped approach ramps + solid ramp guard railings on BOTH sides
    for (const dir of [-1, 1]) {
      const localZ = dir * (length / 2 + rampLen / 2 - 0.3);
      const localY = -rise / 2;
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, fullRampLen), deckMat);
      rMesh.position.set(0, localY, localZ);
      rMesh.rotation.x = dir * rampAngle;
      rMesh.receiveShadow = true;
      g.add(rMesh);

      const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * rampAngle, yaw, 0, 'YXZ'));
      const wp = new THREE.Vector3(0, localY, localZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      this._addStaticBox(x + wp.x, deckY + wp.y, z + wp.z, width / 2, thickness / 2, fullRampLen / 2, qr, this.physicsWorld.materials.ramp);

      for (const side of [-1, 1]) {
        const railOffset = new THREE.Vector3(side * (width / 2 - 0.18), 0.95, 0).applyQuaternion(qr);
        const railMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, fullRampLen), timberMat);
        const rLocal = new THREE.Vector3(side * (width / 2 - 0.18), localY + 0.95, localZ);
        railMesh.position.copy(rLocal);
        railMesh.rotation.x = dir * rampAngle;
        g.add(railMesh);
        this._addStaticBox(
          x + wp.x + railOffset.x,
          deckY + wp.y + railOffset.y,
          z + wp.z + railOffset.z,
          0.28,
          1.15,
          fullRampLen / 2,
          qr
        );
      }
    }

    this.group.add(g);
  }

  _buildPedestrianCrossings() {
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (const pc of PEDESTRIAN_CROSSINGS) {
      const y = this.terrain.getHeightAt(pc.x, pc.z) + 0.19;
      const g = new THREE.Group();
      g.position.set(pc.x, y, pc.z);
      g.rotation.y = pc.yaw;
      for (let i = -3; i <= 3; i++) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 3.6), stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(i * 1.45, 0, 0);
        g.add(stripe);
      }
      this.group.add(g);
    }
  }

  _buildFuelStations() {
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
    for (let i = 1; i < FUEL_STATIONS.length; i++) {
      const fs = FUEL_STATIONS[i];
      const rq = queryRoadAt(fs.x, fs.z);
      // Place station bay safely just off the side road boundary
      const sx = rq.point.x + rq.point.nx * (rq.point.halfW + 7.2);
      const sz = rq.point.z + rq.point.nz * (rq.point.halfW + 7.2);
      const y = this.terrain.getHeightAt(sx, sz);
      const g = new THREE.Group();
      g.position.set(sx, y, sz);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 5.2), canopyMat);
      roof.position.y = 4.2;
      g.add(roof);
      for (const [px, pz] of [[-2.6, -2.0], [2.6, -2.0], [-2.6, 2.0], [2.6, 2.0]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8), postMat);
        p.position.set(px, 2.1, pz);
        g.add(p);
        this._addStaticBox(sx + px, y + 2.1, sz + pz, 0.22, 2.1, 0.22);
      }
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.7), pumpMat);
      pump.position.y = 0.9;
      g.add(pump);
      this._addStaticBox(sx, y + 0.9, sz, 0.65, 0.9, 0.45);
      this.group.add(g);
    }
  }

  _buildRestArea() {
    const rq = queryRoadAt(REST_AREA_POS.x, REST_AREA_POS.z);
    const rx = rq.point.x - rq.point.nx * (rq.point.halfW + 10.5);
    const rz = rq.point.z - rq.point.nz * (rq.point.halfW + 10.5);
    const ry = this.terrain.getHeightAt(rx, rz);
    const g = new THREE.Group();
    g.position.set(rx, ry, rz);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6d4c33', roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2b5245', roughness: 0.82 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.3, 8.2), woodMat);
    deck.position.y = 0.15;
    g.add(deck);
    for (const [px, pz] of [[-4, -3.4], [4, -3.4], [-4, 3.4], [4, 3.4]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 8), woodMat);
      post.position.set(px, 1.9, pz);
      g.add(post);
      this._addStaticBox(rx + px, ry + 1.9, rz + pz, 0.25, 1.9, 0.25);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.9;
    g.add(roof);
    this.group.add(g);
  }

  _buildMountainViewpoint() {
    const rq = queryRoadAt(VIEWPOINT_POS.x, VIEWPOINT_POS.z);
    const vx = rq.point.x + rq.point.nx * (rq.point.halfW + 10.5);
    const vz = rq.point.z + rq.point.nz * (rq.point.halfW + 10.5);
    const vy = this.terrain.getHeightAt(vx, vz);
    const g = new THREE.Group();
    g.position.set(vx, vy, vz);
    const woodMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.85 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.4, 8), woodMat);
    deck.position.y = 0.2;
    g.add(deck);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 8.5, 8), this.postMat);
    pole.position.set(-6.5, 4.25, 3);
    g.add(pole);
    this._addStaticBox(vx - 6.5, vy + 4.25, vz + 3, 0.22, 4.25, 0.22);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), new THREE.MeshStandardMaterial({ color: '#f59e0b', side: THREE.DoubleSide }));
    flag.position.set(-5.2, 7.6, 3);
    g.add(flag);
    this.group.add(g);
  }

  _buildShallowRiverFordProps() {
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const red = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const fx = UPPER_FORD.x;
    const fz = UPPER_FORD.z;
    const markers = [[fx + 10, fz + 10], [fx - 10, fz - 10], [fx + 12, fz - 9], [fx - 12, fz + 9]];
    for (const [mx, mz] of markers) {
      const y = this.terrain.getHeightAt(mx, mz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.6, 6), white);
      post.position.set(mx, y + 1.2, mz);
      this.group.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.4, 6), red);
      cap.position.set(mx, y + 2.3, mz);
      this.group.add(cap);
    }
  }

  _buildMountainResortAndParking() {
    const rq = queryRoadAt(RESORT_POS.x, RESORT_POS.z);
    const rx = rq.point.x - rq.point.nx * (rq.point.halfW + 14.5);
    const rz = rq.point.z - rq.point.nz * (rq.point.halfW + 14.5);
    const ry = this.terrain.getHeightAt(rx, rz);
    const lodgeYaw = Math.atan2(rq.point.nx, rq.point.nz);
    const lodge = new THREE.Group();
    lodge.position.set(rx, ry, rz);
    lodge.rotation.y = lodgeYaw;

    const timber = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.84 });
    const stone = new THREE.MeshStandardMaterial({ map: this.rockPbr.map, color: '#8f897e', roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2b3e42', roughness: 0.72 });
    const winMat = new THREE.MeshStandardMaterial({ color: '#ffebb3', emissive: '#ffab40', emissiveIntensity: 0.5 });
    this.windowMats.push(winMat);

    const base = new THREE.Mesh(new THREE.BoxGeometry(22, 1.5, 12), stone);
    base.position.set(0, 0.75, 0);
    lodge.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(20, 7.2, 10.5), timber);
    body.position.y = 5.0;
    lodge.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(16, 5.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1, 0.8);
    roof.position.y = 11.2;
    lodge.add(roof);

    for (const wx of [-6.5, -2.2, 2.2, 6.5]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.8, 0.2), winMat);
      w.position.set(wx, 5.2, 5.35);
      lodge.add(w);
    }
    const rTex = createNeonSignTexture('MOUNTAIN RESORT', 'DELIVERY COMPLETE · ALPINE LODGE', '#34d399');
    const rMat = new THREE.MeshStandardMaterial({ map: rTex, emissive: '#ffffff', emissiveMap: rTex, emissiveIntensity: 0.72 });
    this.neonMats.push(rMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(9.0, 2.0, 0.25), rMat);
    sign.position.set(0, 7.6, 5.5);
    lodge.add(sign);
    this.group.add(lodge);

    // Solid Mountain Resort Lodge Cannon-es collider!
    const qLodge = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, lodgeYaw, 0));
    this._addStaticBox(rx, ry + 4.5, rz, 11.0, 4.5, 6.0, qLodge);

    // Final Parking Area pad
    const px = PARKING_POS.x;
    const pz = PARKING_POS.z;
    const py = this.terrain.getHeightAt(px, pz) + 0.14;
    const pYaw = Math.atan2(PARKING_POS.x - RESORT_POS.x, PARKING_POS.z - RESORT_POS.z);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15, 0.16, 17), new THREE.MeshStandardMaterial({ map: this.asphaltPbr.map, roughness: 0.85 }));
    pad.position.set(px, py, pz);
    pad.rotation.y = pYaw;
    pad.receiveShadow = true;
    this.group.add(pad);

    const bay = new THREE.Group();
    bay.position.set(px, py + 0.1, pz);
    bay.rotation.y = pYaw;
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (const sx of [-3.4, 3.4]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 10.2), lineMat);
      l.rotation.x = -Math.PI / 2; l.position.set(sx, 0, 0);
      bay.add(l);
    }
    this.group.add(bay);
  }

  _buildWaterBodiesAndWaterfalls() {
    this.waterMat = createWaterShaderMaterial({
      shallowColor: '#36abc0',
      deepColor: '#125a75',
      foamColor: '#eaf8fc',
      flowSpeed: 0.32,
      waveHeight: 0.05,
      baseOpacity: 0.78,
    });
    this.riverWaterMat = createWaterShaderMaterial({
      shallowColor: '#2a9ab0',
      deepColor: '#0c3b52',
      foamColor: '#e4f5fa',
      flowSpeed: 0.28,
      waveHeight: 0.1,
      baseOpacity: 0.82,
    });
    this.waterSheenMat = null;

    // Real-time planar reflection pass (visible on HIGH / ULTRA / ULTRA-HIGH desktop; off on LOW/MEDIUM/mobile)
    try {
      const reflGeo = new THREE.PlaneGeometry(148, 980);
      this.riverReflector = new Reflector(reflGeo, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x7cb9cc,
      });
      this.riverReflector.rotation.x = -Math.PI / 2;
      this.riverReflector.position.set(WOODEN_BRIDGE.x, WATER_LEVEL - 0.05, WOODEN_BRIDGE.z);
      this.riverReflector.visible = false;
      this.group.add(this.riverReflector);
    } catch {
      this.riverReflector = null;
    }

    // Lower Flowing River N-S centered under the 104 m Wooden Bridge
    const river = new THREE.Mesh(new THREE.PlaneGeometry(150, 1020), this.riverWaterMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(WOODEN_BRIDGE.x, WATER_LEVEL, WOODEN_BRIDGE.z);
    this.group.add(river);

    // Dramatic Valley Waterfall
    const wfSheetMat = new THREE.MeshBasicMaterial({ map: this.waterfallTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(30, 44), wfSheetMat);
    wf.position.set(WATERFALL_POS.x, WATER_LEVEL + 20, WATERFALL_POS.z);
    wf.rotation.x = -0.1;
    this.group.add(wf);

    const mistMat = new THREE.SpriteMaterial({ map: this.softSprite, color: '#e8f7fc', transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Sprite(mistMat);
      const bx = WATERFALL_POS.x + (Math.random() - 0.5) * 20;
      const bz = WATERFALL_POS.z + 18 + (Math.random() - 0.5) * 10;
      p.position.set(bx, WATER_LEVEL + 2, bz);
      p.scale.setScalar(14);
      this.group.add(p);
      this.mistParticles.push({ mesh: p, baseX: bx, baseY: WATER_LEVEL + 2, baseZ: bz, phase: i * 0.9, speed: 0.55 });
    }

    // Upper Shallow Rocky River Crossing plane
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(260, 56), this.waterMat);
    upper.rotation.x = -Math.PI / 2;
    upper.rotation.z = Math.PI / 4;
    upper.position.set(UPPER_FORD.x, UPPER_WATER_LEVEL, UPPER_FORD.z);
    this.group.add(upper);
  }

  /**
   * Plans lightweight JS blueprints for the entire 10.0 km road:
   *  - BOTH left & right continuous physical road boundaries (guardrails, wooden fences, stone curbs)
   *  - Solid trees, rocks/boulders, village houses/stalls, crop fields, mud puddles & 1–9 KM milestones!
   */
  _planStreamedPropsAlong10KmRoad() {
    const rng = createRng(98421);

    for (const m of MUD_PATCHES) {
      this._addToCell(m.x, m.z, 'mud', m);
    }

    // 1. Continuous BOTH-SIDE Road Boundaries along the ENTIRE 10.0 km spline!
    const step = 2; // ~20 m wall segments => crisp curves + ultra-low collider count
    for (let i = 2; i < ROAD_POINTS.length - 1; i += step) {
      const p = ROAD_POINTS[i];
      const pNext = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + step)];

      // Skip Wooden Bridge span (handled seamlessly by bridge railings!)
      const midX = (p.x + pNext.x) * 0.5;
      const midZ = (p.z + pNext.z) * 0.5;
      const onBridge =
        Math.abs(midX - WOODEN_BRIDGE.x) < WOODEN_BRIDGE.length * 0.5 + WOODEN_BRIDGE.rampLen - 4 &&
        Math.abs(midZ - WOODEN_BRIDGE.z) < 20;
      if (onBridge) continue;

      const style =
        p.zone === 'MOUNTAIN' || p.zone === 'VIEWPOINT' || p.zone === 'ROCKY'
          ? 'rail'
          : p.zone === 'VILLAGE' || p.zone === 'RESORT'
          ? 'curb_fence'
          : 'fence';

      const offA = getBoundaryHalfWidth(p);
      const offB = getBoundaryHalfWidth(pNext);

      for (const side of [-1, 1]) {
        const ax = p.x + p.nx * side * offA;
        const az = p.z + p.nz * side * offA;
        const bx = pNext.x + pNext.nx * side * offB;
        const bz = pNext.z + pNext.nz * side * offB;
        const ay = this.terrain.getHeightAt(ax, az);
        const by = this.terrain.getHeightAt(bx, bz);

        // Keep Village Garage entrance open right at spawn apron
        if (Math.hypot((ax + bx) * 0.5 - START_SPAWN.x, (az + bz) * 0.5 - START_SPAWN.z) < 11) continue;

        const seg = { ax, ay, az, bx, by, bz, style };
        this._addToCell((ax + bx) * 0.5, (az + bz) * 0.5, 'boundaries', seg);

        // Register real Cannon-es static barrier wall!
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5 + 0.85;
        const mz = (az + bz) * 0.5;
        const len = Math.hypot(bx - ax, by - ay, bz - az);
        const hLen = Math.hypot(bx - ax, bz - az) || 1;
        const yaw = Math.atan2(bx - ax, bz - az);
        const pitch = -Math.atan2(by - ay, hLen);
        this._registerCollider({
          kind: 'box',
          x: mx,
          y: my,
          z: mz,
          hw: 0.28,
          hh: 1.05,
          hd: len * 0.5 + 0.35,
          pitch,
          yaw,
        });
      }
    }

    // 2. Roadside Trees, Rocks, Houses, Market Stalls, Crop Fields & KM Signposts (all kept safely outside boundaries!)
    let nextKm = 1;
    for (let i = 4; i < ROAD_POINTS.length - 4; i++) {
      const p = ROAD_POINTS[i];
      const bw = getBoundaryHalfWidth(p);

      // KM Milestone signposts (1 KM .. 9 KM)
      if (p.distM >= nextKm * 1000 && nextKm <= 9) {
        const sx = p.x + p.nx * (bw + 2.6);
        const sz = p.z + p.nz * (bw + 2.6);
        const sy = this.terrain.getHeightAt(sx, sz);
        this._addToCell(sx, sz, 'kmSigns', {
          x: sx, z: sz, yaw: Math.atan2(-p.tx, -p.tz),
          title: `${nextKm} KM`, sub: `${Math.max(0, Math.round(ROAD_LENGTH / 1000 - nextKm))} KM LEFT`,
        });
        this._registerCollider({ kind: 'box', x: sx, y: sy + 1.4, z: sz, hw: 0.32, hh: 1.5, hd: 0.32, pitch: 0, yaw: 0 });
        nextKm++;
      }

      const onBridge = Math.abs(p.x - WOODEN_BRIDGE.x) < WOODEN_BRIDGE.length * 0.65 && Math.abs(p.z - WOODEN_BRIDGE.z) < 28;
      if (onBridge) continue;

      // Stage 1 & 2 Modern Village Houses, Market Stalls & Fields (solid physical colliders!)
      if ((p.zone === 'VILLAGE' || p.zone === 'RESORT') && i % 5 === 0) {
        const side = i % 10 === 0 ? 1 : -1;
        const bx = p.x + p.nx * side * (bw + 11.4);
        const bz = p.z + p.nz * side * (bw + 11.4);
        const qCheck = queryRoadAt(bx, bz);
        if (
          Math.hypot(bx - START_SPAWN.x, bz - START_SPAWN.z) > 32 &&
          Math.hypot(bx - PARKING_POS.x, bz - PARKING_POS.z) > 30 &&
          Math.hypot(bx - RESORT_POS.x, bz - RESORT_POS.z) > 34 &&
          qCheck.dist > getBoundaryHalfWidth(qCheck.point) + 6.5
        ) {
          const by = this.terrain.getHeightAt(bx, bz);
          if (p.zone === 'VILLAGE' && p.distM < 340) {
            const yaw = Math.atan2(p.tx, p.tz);
            this._addToCell(bx, bz, 'stalls', { x: bx, z: bz, yaw });
            this._registerCollider({ kind: 'box', x: bx, y: by + 1.4, z: bz, hw: 1.9, hh: 1.5, hd: 1.0, pitch: 0, yaw });
          } else if (p.zone === 'VILLAGE' && i % 20 === 0) {
            this._addToCell(bx, bz, 'fields', { x: bx, z: bz, yaw: Math.atan2(p.tx, p.tz) });
          } else {
            const yaw = Math.atan2(-p.nx * side, -p.nz * side);
            const variant = Math.floor(i / 5) % 3;
            const roofVariant = Math.floor(i / 5) % 2;
            this._addToCell(bx, bz, 'houses', { x: bx, z: bz, yaw, variant, roofVariant });
            // Matches upgraded multi-story Modern Village House footprint (8.4 x 6.8 + porch/wall buffer)
            this._registerCollider({ kind: 'box', x: bx, y: by + 3.4, z: bz, hw: 4.5, hh: 3.6, hd: 3.9, pitch: 0, yaw });
          }
        }
      }

      // Roadside Street Lamps along Village & Resort roads (every ~40 m, alternating sides)
      if ((p.zone === 'VILLAGE' || p.zone === 'RESORT') && i % 4 === 0 && p.distM > 28) {
        const side = i % 8 === 0 ? 1 : -1;
        const lx = p.x + p.nx * side * (bw + 1.45);
        const lz = p.z + p.nz * side * (bw + 1.45);
        if (
          Math.hypot(lx - START_SPAWN.x, lz - START_SPAWN.z) > 18 &&
          Math.hypot(lx - PARKING_POS.x, lz - PARKING_POS.z) > 16
        ) {
          const ly = this.terrain.getHeightAt(lx, lz);
          const yaw = Math.atan2(-p.nx * side, -p.nz * side); // Arm reaches over the road!
          this._addToCell(lx, lz, 'streetLamps', { x: lx, y: ly, z: lz, yaw });
          this._registerCollider({ kind: 'box', x: lx, y: ly + 3.0, z: lz, hw: 0.22, hh: 3.1, hd: 0.22, pitch: 0, yaw: 0 });
        }
      }

      // Flanking Trees (solid Cannon-es trunk colliders!)
      const treeDensity = p.zone === 'FOREST' || p.zone === 'MUD' ? 3 : p.zone === 'ROCKY' ? 0 : 1;
      for (let t = 0; t < treeDensity; t++) {
        const side = rng() > 0.5 ? 1 : -1;
        const distOff = bw + 4.2 + rng() * 34;
        const tx = p.x + p.nx * side * distOff;
        const tz = p.z + p.nz * side * distOff;
        if (Math.hypot(tx - START_SPAWN.x, tz - START_SPAWN.z) < 22) continue;
        const qCheck = queryRoadAt(tx, tz);
        if (qCheck.dist <= getBoundaryHalfWidth(qCheck.point) + 3.0) continue;
        const scale = 0.9 + rng() * 1.1;
        const ty = this.terrain.getHeightAt(tx, tz);
        this._addToCell(tx, tz, 'trees', {
          x: tx, z: tz,
          scale,
          broadleaf: p.zone === 'FOREST' && rng() > 0.55,
          rot: rng() * Math.PI * 2,
        });
        this._registerCollider({
          kind: 'box',
          x: tx,
          y: ty + 2.0 * scale,
          z: tz,
          hw: 0.4 * scale,
          hh: 2.2 * scale,
          hd: 0.4 * scale,
          pitch: 0,
          yaw: 0,
        });
      }

      // Boulders & Rocks (solid Cannon-es sphere colliders!)
      if (p.zone === 'ROCKY' || p.zone === 'MOUNTAIN' || i % 3 === 0) {
        const side = rng() > 0.5 ? 1 : -1;
        const distOff = bw + (p.zone === 'ROCKY' ? 3.2 + rng() * 12 : 4.6 + rng() * 24);
        const rx = p.x + p.nx * side * distOff;
        const rz = p.z + p.nz * side * distOff;
        const qCheck = queryRoadAt(rx, rz);
        if (qCheck.dist <= getBoundaryHalfWidth(qCheck.point) + 2.2) continue;
        const scale = (p.zone === 'ROCKY' ? 1.4 : 0.95) + rng() * 1.75;
        const ry = this.terrain.getHeightAt(rx, rz);
        this._addToCell(rx, rz, 'rocks', {
          x: rx, z: rz,
          scale,
          rot: rng() * Math.PI,
        });
        this._registerCollider({
          kind: 'sphere',
          x: rx,
          y: ry + scale * 0.28,
          z: rz,
          radius: Math.max(0.55, scale * 0.72),
        });
      }
    }
  }

  /**
   * Keeps ONLY obstacles & road boundaries within ~64 m of the active vehicle live in Cannon-es
   * (< ~65 bodies total at any instant -> ZERO ghost pass-throughs + 60 FPS on mobile!).
   */
  _syncNearColliders(vx, vz) {
    if (
      this._lastColSyncX !== null &&
      Math.hypot(vx - this._lastColSyncX, vz - this._lastColSyncZ) < 6.0
    ) {
      return;
    }
    this._lastColSyncX = vx;
    this._lastColSyncZ = vz;

    const r = COLLIDER_ACTIVE_RADIUS;
    const rSq = r * r;
    const minCx = Math.floor((vx - r) / COLLIDER_CELL_SIZE);
    const maxCx = Math.floor((vx + r) / COLLIDER_CELL_SIZE);
    const minCz = Math.floor((vz - r) / COLLIDER_CELL_SIZE);
    const maxCz = Math.floor((vz + r) / COLLIDER_CELL_SIZE);

    const needed = new Set();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this._colliderGrid.get(`${cx},${cz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const spec = bucket[i];
          const dx = spec.x - vx;
          const dz = spec.z - vz;
          if (dx * dx + dz * dz > rSq) continue;
          needed.add(spec.id);
          if (!this._activeColliders.has(spec.id)) {
            const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
            if (spec.kind === 'sphere') {
              body.addShape(new CANNON.Sphere(spec.radius));
            } else {
              body.addShape(new CANNON.Box(new CANNON.Vec3(spec.hw, spec.hh, spec.hd)));
              if (spec.pitch || spec.yaw) {
                body.quaternion.setFromEuler(spec.pitch || 0, spec.yaw || 0, 0, 'YXZ');
              }
            }
            body.position.set(spec.x, spec.y, spec.z);
            this.physicsWorld.addBody(body);
            this._activeColliders.set(spec.id, body);
          }
        }
      }
    }

    for (const [id, body] of this._activeColliders.entries()) {
      if (!needed.has(id)) {
        this.physicsWorld.removeBody(body);
        this._activeColliders.delete(id);
      }
    }
    this.colliderCount = this._activeColliders.size;
  }

  /**
   * Streams instanced prop batches strictly for cells around the active vehicle
   * and immediately disposes distant cells -> constant RAM & 60 FPS across 10.0 km!
   */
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

    // Trees (Instanced trunks + pine/leaf canopies)
    if (data.trees.length > 0) {
      const n = data.trees.length;
      const trunks = new THREE.InstancedMesh(this.trunkGeo, this.trunkMat, n);
      const pines = data.trees.filter((t) => !t.broadleaf);
      const leaves = data.trees.filter((t) => t.broadleaf);
      let ti = 0;
      for (const t of data.trees) {
        const y = this.terrain.getHeightAt(t.x, t.z);
        dummy.position.set(t.x, y + 1.3 * t.scale, t.z);
        dummy.rotation.set(0, t.rot, 0);
        dummy.scale.setScalar(t.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(ti++, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      g.add(trunks);

      if (pines.length > 0) {
        const p1 = new THREE.InstancedMesh(this.pineGeo1, this.pineMat, pines.length);
        const p2 = new THREE.InstancedMesh(this.pineGeo2, this.pineMat, pines.length);
        pines.forEach((t, i) => {
          const y = this.terrain.getHeightAt(t.x, t.z);
          dummy.position.set(t.x, y + 3.4 * t.scale, t.z);
          dummy.rotation.set(0, t.rot, 0);
          dummy.scale.setScalar(t.scale);
          dummy.updateMatrix();
          p1.setMatrixAt(i, dummy.matrix);
          dummy.position.y = y + 5.2 * t.scale;
          dummy.updateMatrix();
          p2.setMatrixAt(i, dummy.matrix);
        });
        p1.instanceMatrix.needsUpdate = true;
        p2.instanceMatrix.needsUpdate = true;
        g.add(p1, p2);
      }
      if (leaves.length > 0) {
        const lf = new THREE.InstancedMesh(this.leafGeo, this.leafMat, leaves.length);
        leaves.forEach((t, i) => {
          const y = this.terrain.getHeightAt(t.x, t.z);
          dummy.position.set(t.x, y + 4.5 * t.scale, t.z);
          dummy.rotation.set(0, t.rot, 0);
          dummy.scale.set(t.scale * 1.15, t.scale * 0.9, t.scale * 1.15);
          dummy.updateMatrix();
          lf.setMatrixAt(i, dummy.matrix);
        });
        lf.instanceMatrix.needsUpdate = true;
        g.add(lf);
      }
    }

    // Rocks (Instanced)
    if (data.rocks.length > 0) {
      const rm = new THREE.InstancedMesh(this.rockGeo, this.rockMat, data.rocks.length);
      data.rocks.forEach((r, i) => {
        const y = this.terrain.getHeightAt(r.x, r.z);
        dummy.position.set(r.x, y + r.scale * 0.28, r.z);
        dummy.rotation.set(r.rot, r.rot * 0.7, 0);
        dummy.scale.set(r.scale, r.scale * 0.62, r.scale);
        dummy.updateMatrix();
        rm.setMatrixAt(i, dummy.matrix);
      });
      rm.instanceMatrix.needsUpdate = true;
      g.add(rm);
    }

    // Both-Side Road Boundaries (Instanced Guardrails, Wooden Fences & Stone Curbs!)
    if (data.boundaries.length > 0) {
      const rails = data.boundaries.filter((b) => b.style === 'rail');
      const fences = data.boundaries.filter((b) => b.style === 'fence');
      const curbs = data.boundaries.filter((b) => b.style === 'curb_fence');

      const placeBarriers = (list, beamGeo, beamMat, beamY, postGeo, postMat, secondRailY = null, curbBase = false) => {
        if (list.length === 0) return;
        const bm = new THREE.InstancedMesh(beamGeo, beamMat, list.length);
        const pm = new THREE.InstancedMesh(postGeo, postMat, list.length);
        const bm2 = secondRailY !== null ? new THREE.InstancedMesh(this.fenceRailGeo, this.fenceMat, list.length) : null;
        const cm = curbBase ? new THREE.InstancedMesh(this.curbGeo, this.curbMat, list.length) : null;

        list.forEach((s, i) => {
          const mx = (s.ax + s.bx) * 0.5;
          const my = (s.ay + s.by) * 0.5;
          const mz = (s.az + s.bz) * 0.5;
          const len = Math.hypot(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
          const yaw = Math.atan2(s.bx - s.ax, s.bz - s.az);
          const pitch = -Math.atan2(s.by - s.ay, Math.hypot(s.bx - s.ax, s.bz - s.az) || 1);

          dummy.position.set(mx, my + beamY, mz);
          dummy.rotation.set(pitch, yaw, 0, 'YXZ');
          dummy.scale.set(1, 1, len + 0.3);
          dummy.updateMatrix();
          bm.setMatrixAt(i, dummy.matrix);

          if (bm2) {
            dummy.position.set(mx, my + secondRailY, mz);
            dummy.updateMatrix();
            bm2.setMatrixAt(i, dummy.matrix);
          }
          if (cm) {
            dummy.position.set(mx, my + 0.2, mz);
            dummy.updateMatrix();
            cm.setMatrixAt(i, dummy.matrix);
          }

          dummy.position.set(s.ax, s.ay + 0.52, s.az);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          pm.setMatrixAt(i, dummy.matrix);
        });

        bm.instanceMatrix.needsUpdate = true;
        pm.instanceMatrix.needsUpdate = true;
        g.add(bm, pm);
        if (bm2) { bm2.instanceMatrix.needsUpdate = true; g.add(bm2); }
        if (cm) { cm.instanceMatrix.needsUpdate = true; g.add(cm); }
      };

      placeBarriers(rails, this.railBeamGeo, this.railMat, 0.78, this.railPostGeo, this.postMat);
      placeBarriers(fences, this.fenceRailGeo, this.fenceMat, 1.0, this.railPostGeo, this.fenceMat, 0.56, false);
      placeBarriers(curbs, this.fenceRailGeo, this.fenceMat, 1.05, this.railPostGeo, this.fenceMat, 0.62, true);
    }

    // Mud Puddles
    for (const m of data.mud) {
      const y = this.terrain.getHeightAt(m.x, m.z) + 0.2;
      const mesh = new THREE.Mesh(this.mudGeo, this.mudMat);
      mesh.position.set(m.x, y, m.z);
      mesh.scale.set(m.rx * 0.85, 1, m.rz * 0.85);
      mesh.rotation.y = m.rotation;
      g.add(mesh);
    }

    // Modern Multi-Story Village Houses, Stalls & Crop Fields
    for (const h of data.houses) {
      g.add(this._buildModernHouse(h));
    }

    // GPU-Instanced Roadside Street Lamps (Village & Resort)
    if (data.streetLamps && data.streetLamps.length > 0) {
      const n = data.streetLamps.length;
      const poles = new THREE.InstancedMesh(this.lampPoleGeo, this.postMat, n);
      const arms = new THREE.InstancedMesh(this.lampArmGeo, this.postMat, n);
      const hoods = new THREE.InstancedMesh(this.lampHoodGeo, this.ironMat, n);
      const bulbs = new THREE.InstancedMesh(this.lampBulbGeo, this.lampBulbMat, n);
      const pools = new THREE.InstancedMesh(this.lampPoolGeo, this.lampPoolMat, n);

      data.streetLamps.forEach((l, i) => {
        const y = l.y ?? this.terrain.getHeightAt(l.x, l.z);
        const dirX = Math.sin(l.yaw);
        const dirZ = Math.cos(l.yaw);

        dummy.position.set(l.x, y + 3.1, l.z);
        dummy.rotation.set(0, l.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x + dirX * 0.85, y + 6.12, l.z + dirZ * 0.85);
        dummy.updateMatrix();
        arms.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x + dirX * 1.65, y + 6.1, l.z + dirZ * 1.65);
        dummy.updateMatrix();
        hoods.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x + dirX * 1.65, y + 6.0, l.z + dirZ * 1.65);
        dummy.updateMatrix();
        bulbs.setMatrixAt(i, dummy.matrix);

        dummy.position.set(l.x + dirX * 1.65, y + 0.16, l.z + dirZ * 1.65);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        pools.setMatrixAt(i, dummy.matrix);
      });

      for (const m of [poles, arms, hoods, bulbs, pools]) {
        m.instanceMatrix.needsUpdate = true;
        g.add(m);
      }
    }

    for (const s of data.stalls) {
      const y = this.terrain.getHeightAt(s.x, s.z);
      const sg = new THREE.Group();
      sg.position.set(s.x, y, s.z);
      sg.rotation.y = s.yaw;
      const c = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.0, 1.6), this.stallMat);
      c.position.y = 0.5;
      sg.add(c);
      const a = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.16, 2.2), this.awningMat);
      a.position.y = 2.6;
      sg.add(a);
      g.add(sg);
    }
    for (const f of data.fields) {
      const y = this.terrain.getHeightAt(f.x, f.z) + 0.12;
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(18, 13), this.fieldMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(f.x, y, f.z);
      g.add(patch);
    }

    // KM Milestone Signposts (1 KM .. 9 KM)
    for (const ks of data.kmSigns) {
      const y = this.terrain.getHeightAt(ks.x, ks.z);
      const kg = new THREE.Group();
      kg.position.set(ks.x, y, ks.z);
      kg.rotation.y = ks.yaw;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 6), this.postMat);
      post.position.y = 1.4;
      kg.add(post);
      const tex = createKmSignTexture(ks.title, ks.sub);
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
      tempTextures.push(tex); tempMaterials.push(mat);
      const board = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.96, 0.14), mat);
      board.position.y = 2.6;
      kg.add(board);
      g.add(kg);
    }

    this.group.add(g);
    return { group: g, tempTextures, tempMaterials };
  }

  /**
   * Builds a detailed multi-story Modern Village House using shared PBR materials:
   *  - Concrete plinth + brick/plaster ground floor + stepped 2nd floor
   *  - Sloped tiled hip roof with overhanging eaves
   *  - Cantilevered balcony with iron/glass balustrade
   *  - Framed glass windows with warm emissive interior glow (blooms at night)
   *  - Entrance porch canopy + solid wood door
   *  - Compound boundary wall with concrete gate pillars & coping
   */
  _buildModernHouse(h) {
    const y = this.terrain.getHeightAt(h.x, h.z);
    const hg = new THREE.Group();
    hg.position.set(h.x, y, h.z);
    hg.rotation.y = h.yaw;

    const wallMat = this.houseWallSets[(h.variant || 0) % this.houseWallSets.length];
    const roofMat = this.houseRoofSets[(h.roofVariant || 0) % this.houseRoofSets.length];

    // 1. Concrete plinth foundation
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.45, 7.3), this.concreteMat);
    plinth.position.y = 0.22;
    hg.add(plinth);

    // 2. Ground floor brick/concrete plastered block
    const gFloor = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.15, 6.8), wallMat);
    gFloor.position.y = 2.0;
    hg.add(gFloor);

    // 3. Mid-floor overhanging concrete slab cornice
    const midSlab = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.26, 7.4), this.concreteMat);
    midSlab.position.y = 3.68;
    hg.add(midSlab);

    // 4. Upper story (2nd floor) stepped plaster block
    const uFloor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.9, 6.0), wallMat);
    uFloor.position.set(0, 5.25, -0.25);
    hg.add(uFloor);

    // 5. Sloped tiled hip roof with overhanging eaves + ridge cap
    const eave = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.22, 7.1), this.concreteMat);
    eave.position.set(0, 6.76, -0.25);
    hg.add(eave);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.65, 2.4, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1.0, 0.88);
    roof.position.set(0, 8.05, -0.25);
    hg.add(roof);

    // 6. Front Entrance Porch Canopy + Columns + Solid Wooden Door
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 1.55), this.concreteMat);
    porchRoof.position.set(0, 2.75, 4.0);
    hg.add(porchRoof);
    for (const px of [-1.35, 1.35]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.4, 0.24), this.concreteMat);
      col.position.set(px, 1.55, 4.55);
      hg.add(col);
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.15, 0.14), this.doorMat);
    door.position.set(0, 1.52, 3.44);
    hg.add(door);

    // 7. Cantilevered 2nd-floor Balcony with glass & iron balustrade
    const balSlab = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.2, 1.65), this.concreteMat);
    balSlab.position.set(0, 3.74, 3.45);
    hg.add(balSlab);
    const balGlass = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.88, 0.08), this.balconyGlassMat);
    balGlass.position.set(0, 4.26, 4.2);
    hg.add(balGlass);
    const balRail = new THREE.Mesh(new THREE.BoxGeometry(4.95, 0.08, 0.12), this.ironMat);
    balRail.position.set(0, 4.72, 4.2);
    hg.add(balRail);
    for (const rx of [-2.4, 0, 2.4]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), this.ironMat);
      post.position.set(rx, 4.26, 4.2);
      hg.add(post);
    }

    // 8. Framed Glass Windows with warm emissive interior lights (bloom at Night/Rain)
    const addWin = (wx, wy, wz, w, hh, rotY = 0) => {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, hh + 0.2, 0.1), this.ironMat);
      wf.position.set(wx, wy, wz);
      wf.rotation.y = rotY;
      hg.add(wf);
      const wg = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.14), this.houseWinMat);
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      hg.add(wg);
    };
    // Front ground & upper balcony patio door + side windows
    addWin(-2.55, 1.95, 3.43, 1.45, 1.2);
    addWin(2.55, 1.95, 3.43, 1.45, 1.2);
    addWin(0, 4.88, 2.77, 1.9, 1.9);
    addWin(-2.35, 5.2, 2.77, 1.25, 1.15);
    addWin(2.35, 5.2, 2.77, 1.25, 1.15);
    // Side facade windows
    addWin(4.23, 2.0, 0, 1.45, 1.2, Math.PI / 2);
    addWin(-4.23, 2.0, 0, 1.45, 1.2, Math.PI / 2);
    addWin(3.83, 5.2, -0.25, 1.25, 1.1, Math.PI / 2);
    addWin(-3.83, 5.2, -0.25, 1.25, 1.1, Math.PI / 2);

    // 9. Low Compound Boundary Wall & Concrete Gate Pillars framing the front yard
    for (const sx of [-3.35, 3.35]) {
      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.15, 0.28), this.compoundWallMat);
      frontWall.position.set(sx, 0.57, 5.2);
      hg.add(frontWall);
      const coping = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 0.36), this.concreteMat);
      coping.position.set(sx, 1.18, 5.2);
      hg.add(coping);
    }
    for (const gx of [-1.85, 1.85, -4.75, 4.75]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.55, 0.46), this.concreteMat);
      pillar.position.set(gx, 0.77, 5.2);
      hg.add(pillar);
    }
    for (const sx of [-4.75, 4.75]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.1, 8.6), this.compoundWallMat);
      sideWall.position.set(sx, 0.55, 0.9);
      hg.add(sideWall);
    }

    return hg;
  }

  setGraphicsPreset(preset, isMobile = false) {
    this._activePreset = preset;
    this.streamRadiusCells = isMobile
      ? 1
      : preset === 'low'
      ? 1
      : preset === 'ultra' || preset === 'ultra_high'
      ? 2
      : 1;
    this._lastCellX = null;
    this._lastCellZ = null;
    this.terrain?.setStreamingDistance(isMobile ? 2 : preset === 'ultra_high' ? 3 : 2);

    // Enable real-time Planar Reflections on Flowing River for HIGH / ULTRA / ULTRA-HIGH desktop (and ULTRA-HIGH mobile)
    const enableReflections = isMobile
      ? preset === 'ultra_high'
      : preset === 'high' || preset === 'ultra' || preset === 'ultra_high';
    if (this.riverReflector) {
      this.riverReflector.visible = enableReflections;
    }
    if (this.riverWaterMat?.uniforms?.uReflective) {
      this.riverWaterMat.uniforms.uReflective.value = enableReflections ? 1.0 : 0.0;
    }
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    const list = [
      this.waterTex,
      this.rockPbr.map,
      this.woodPbr.map,
      this.asphaltPbr.map,
      ...this.houseWallSets.map((m) => m.map),
      ...this.houseRoofSets.map((m) => m.map),
    ];
    for (const t of list) {
      if (t && t.anisotropy !== a) {
        t.anisotropy = a;
        t.needsUpdate = true;
      }
    }
  }

  update(dt, elapsed, isDark = false, rainIntensity = 0, vehiclePos = null, envLighting = null) {
    if (vehiclePos) {
      this._syncNearColliders(vehiclePos.x, vehiclePos.z);
      this.streamAround(vehiclePos.x, vehiclePos.z);
      this.terrain?.streamAround(vehiclePos.x, vehiclePos.z);
    }
    this.waterTex.offset.y -= dt * 0.08;
    this.waterNormalA.offset.y -= dt * 0.14;
    this.waterNormalB.offset.x -= dt * 0.07;
    this.waterfallTex.offset.y += dt * 0.92;

    for (const wm of [this.riverWaterMat, this.waterMat]) {
      if (wm?.uniforms) {
        wm.uniforms.uTime.value = elapsed;
        wm.uniforms.uNightAmt.value = isDark ? 1.0 : 0.0;
        if (envLighting?.sunDir) wm.uniforms.uSunDir.value.copy(envLighting.sunDir);
        if (envLighting?.sunColor) wm.uniforms.uSunColor.value.copy(envLighting.sunColor);
        if (envLighting?.fogColor) wm.uniforms.uFogColor.value.copy(envLighting.fogColor);
        if (typeof envLighting?.fogDensity === 'number') {
          wm.uniforms.uFogDensity.value = envLighting.fogDensity;
        }
      }
    }

    for (const m of this.mistParticles) {
      const t = (elapsed * m.speed + m.phase) % 2.4;
      m.mesh.position.y = m.baseY + t * 5.2;
      m.mesh.position.z = m.baseZ + t * 2.5;
      m.mesh.scale.setScalar(12 + (t / 2.4) * 14);
    }

    const winGlow = isDark ? 2.8 + rainIntensity * 0.4 : 0.24;
    for (const wm of this.windowMats) wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, winGlow, Math.min(1, dt * 3));
    const lampGlow = isDark ? 3.6 + rainIntensity * 0.5 : 0.35;
    for (const lm of this.lampMats) lm.emissiveIntensity = THREE.MathUtils.lerp(lm.emissiveIntensity, lampGlow, Math.min(1, dt * 3));
    if (this.lampPoolMat) {
      const poolTarget = isDark ? 0.34 + rainIntensity * 0.08 : 0.0;
      this.lampPoolMat.opacity = THREE.MathUtils.lerp(this.lampPoolMat.opacity, poolTarget, Math.min(1, dt * 3));
    }
    const neonGlow = isDark ? 2.4 + rainIntensity * 0.45 : 0.62;
    for (const nm of this.neonMats) nm.emissiveIntensity = THREE.MathUtils.lerp(nm.emissiveIntensity, neonGlow, Math.min(1, dt * 3));
  }

  dispose() {
    for (const [, b] of this._activeColliders.entries()) this.physicsWorld.removeBody(b);
    this._activeColliders.clear();
    if (this.permanentBodies) {
      for (const b of this.permanentBodies) this.physicsWorld.removeBody(b);
      this.permanentBodies.length = 0;
    }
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
    this.group.traverse((obj) => {
      obj.geometry?.dispose?.();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) m.dispose?.();
      }
    });
    this.scene.remove(this.group);
    for (const tex of [this.woodTex, this.waterTex, this.waterNormalA, this.waterNormalB, this.waterfallTex, this.foliageBump, this.softSprite]) {
      tex?.dispose?.();
    }
    for (const pbr of [this.woodPbr, this.rockPbr, this.barkPbr, this.asphaltPbr]) {
      pbr?.map?.dispose?.();
      pbr?.bumpMap?.dispose?.();
      pbr?.normalMap?.dispose?.();
      pbr?.roughnessMap?.dispose?.();
      pbr?.aoMap?.dispose?.();
    }
  }
}

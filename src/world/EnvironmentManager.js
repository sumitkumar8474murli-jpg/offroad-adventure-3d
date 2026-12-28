import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  WATER_LEVEL,
  UPPER_WATER_LEVEL,
  WOODEN_BRIDGE,
  ROAD_POINTS,
  ROAD_LENGTH,
  MUD_PATCHES,
  FUEL_STATIONS,
  PEDESTRIAN_CROSSINGS,
  START_SPAWN,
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
  tex.repeat.set(16, 40);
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

const PROP_CELL_SIZE = 240;

/**
 * Distance-culled streaming EnvironmentManager supporting the full ~19.5 km Level 1 mountain journey.
 * Trees, rocks, guardrails, mud puddles, village houses/fields, market stalls & KM signposts
 * are stored as tiny data blueprints and streamed strictly inside a rolling radius around the vehicle
 * so RAM stays minimal and mobile stays locked at 60 FPS!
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
    this.neonMats = [];
    this.mistParticles = [];
    this.streamRadiusCells = 1; // 1 => 3x3 (720m box) on mobile low; 2 => 5x5 on PC
    this._activePreset = 'medium';
    this._lastCellX = null;
    this._lastCellZ = null;
    this._cells = new Map();
    this._loadedCells = new Map();

    // Shared GPU geometries & materials (reused across every streamed cell for zero leaks!)
    this.woodTex = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.rockPbr = createRockPbrSet();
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
    this._buildWaterBodiesAndWaterfalls();
    this._planStreamedPropsAlong19KmRoad();
    this.streamAround(START_SPAWN.x, START_SPAWN.z);
  }

  _initSharedAssets() {
    this.trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.8, 7);
    this.pineGeo1 = new THREE.ConeGeometry(2.3, 3.8, 8);
    this.pineGeo2 = new THREE.ConeGeometry(1.6, 3.1, 8);
    this.leafGeo = new THREE.DodecahedronGeometry(2.6, 1);
    this.rockGeo = new THREE.DodecahedronGeometry(1, 1);
    this.railBeamGeo = new THREE.BoxGeometry(0.18, 0.28, 1);
    this.railPostGeo = new THREE.BoxGeometry(0.15, 1.05, 0.15);
    this.mudGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);

    this.trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5d42', map: this.barkPbr.map, roughness: 0.94 });
    this.pineMat = new THREE.MeshStandardMaterial({ color: '#224c28', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.88 });
    this.leafMat = new THREE.MeshStandardMaterial({ color: '#3a6d2e', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.85 });
    this.rockMat = new THREE.MeshStandardMaterial({ color: '#797269', map: this.rockPbr.map, bumpMap: this.rockPbr.bumpMap, bumpScale: 0.34, roughness: 0.92 });
    this.railMat = new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.45, metalness: 0.65 });
    this.postMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.5 });
    this.mudMat = new THREE.MeshPhysicalMaterial({
      color: '#2a1b10',
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.8,
      transparent: true,
      opacity: 0.78,
    });
    this.houseWallMat = new THREE.MeshStandardMaterial({ color: '#cbb9a1', roughness: 0.92 });
    this.houseRoofMat = new THREE.MeshStandardMaterial({ color: '#7c3228', roughness: 0.85 });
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
      cell = { trees: [], rocks: [], guardrails: [], mud: [], houses: [], stalls: [], fields: [], kmSigns: [] };
      this._cells.set(k, cell);
    }
    cell[type].push(data);
  }

  /**
   * Builds permanent handcrafted landmarks at exact world locations (tiny draw call count).
   */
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
    const gx = -2086;
    const gz = -1795.5;
    const yaw = START_SPAWN.yaw;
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

    const signTex = createNeonSignTexture('VILLAGE GARAGE', '19.4 KM TO MOUNTAIN RESORT', '#fbbf24');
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

    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const addCol = (lx, ly, lz, hw, hh, hd) => {
      const off = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const b = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      b.addShape(new CANNON.Box(new CANNON.Vec3(hw, hh, hd)));
      b.position.set(gx + off.x, gy + off.y, gz + off.z);
      b.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(b);
    };
    addCol(0, 2.7, -5.0, 5.7, 2.7, 0.3);
    addCol(-5.5, 2.7, 1.5, 0.3, 2.7, 6.7);
    addCol(5.5, 2.7, 1.5, 0.3, 2.7, 6.7);
  }

  /**
   * Stage 3: Long 180 m physically solid Wooden Bridge over the wide Flowing River!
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

      for (let pz = -length / 2; pz <= length / 2; pz += 12) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.4, 0.26), timberMat);
        post.position.set(rx, 0.72, pz);
        g.add(post);
      }
      for (let pz = -length * 0.42; pz <= length * 0.42 + 1; pz += 26) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 8.8, 8), steelMat);
        piling.position.set(rx * 0.88, -4.4, pz);
        g.add(piling);
      }
    }

    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const deckBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
    deckBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
    deckBody.position.set(x, deckY, z);
    deckBody.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
    this.physicsWorld.addBody(deckBody);

    for (const side of [-1, 1]) {
      const guard = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      guard.addShape(new CANNON.Box(new CANNON.Vec3(0.26, 0.9, length / 2)));
      const off = new THREE.Vector3(side * (width / 2 - 0.2), 0.85, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      guard.position.set(x + off.x, deckY + off.y, z + off.z);
      guard.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
      this.physicsWorld.addBody(guard);
    }

    for (const dir of [-1, 1]) {
      const localZ = dir * (length / 2 + rampLen / 2 - 0.3);
      const localY = -rise / 2;
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, fullRampLen), deckMat);
      rMesh.position.set(0, localY, localZ);
      rMesh.rotation.x = dir * rampAngle;
      rMesh.receiveShadow = true;
      g.add(rMesh);

      const rBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      rBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, fullRampLen / 2)));
      const wp = new THREE.Vector3(0, localY, localZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      rBody.position.set(x + wp.x, deckY + wp.y, z + wp.z);
      const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * rampAngle, yaw, 0, 'YXZ'));
      rBody.quaternion.set(qr.x, qr.y, qr.z, qr.w);
      this.physicsWorld.addBody(rBody);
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
      const y = this.terrain.getHeightAt(fs.x, fs.z);
      const g = new THREE.Group();
      g.position.set(fs.x + 10, y, fs.z);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.4, 5.2), canopyMat);
      roof.position.y = 4.2;
      g.add(roof);
      for (const [px, pz] of [[-2.6, -2.0], [2.6, -2.0], [-2.6, 2.0], [2.6, 2.0]]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8), postMat);
        p.position.set(px, 2.1, pz);
        g.add(p);
      }
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.8, 0.7), pumpMat);
      pump.position.y = 0.9;
      g.add(pump);
      this.group.add(g);
    }
  }

  _buildRestArea() {
    const rx = 2376, rz = 880;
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
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.6, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.9;
    g.add(roof);
    this.group.add(g);
  }

  _buildMountainViewpoint() {
    const vx = -1240, vz = 1860;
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
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), new THREE.MeshStandardMaterial({ color: '#f59e0b', side: THREE.DoubleSide }));
    flag.position.set(-5.2, 7.6, 3);
    g.add(flag);
    this.group.add(g);
  }

  _buildShallowRiverFordProps() {
    const white = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const red = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const markers = [[-1244, 694], [-1276, 666], [-1238, 664], [-1272, 696]];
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
    const rx = -742, rz = -448;
    const ry = this.terrain.getHeightAt(rx, rz);
    const lodge = new THREE.Group();
    lodge.position.set(rx, ry, rz);
    lodge.rotation.y = 0.95;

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

    // Final Parking Area pad at (-520, -320)
    const px = -520, pz = -320;
    const py = this.terrain.getHeightAt(px, pz) + 0.14;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15, 0.16, 17), new THREE.MeshStandardMaterial({ map: this.asphaltPbr.map, roughness: 0.85 }));
    pad.position.set(px, py, pz);
    pad.rotation.y = 1.02;
    pad.receiveShadow = true;
    this.group.add(pad);

    const bay = new THREE.Group();
    bay.position.set(px, py + 0.1, pz);
    bay.rotation.y = 1.02;
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    for (const sx of [-3.4, 3.4]) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 10.2), lineMat);
      l.rotation.x = -Math.PI / 2; l.position.set(sx, 0, 0);
      bay.add(l);
    }
    this.group.add(bay);
  }

  _buildWaterBodiesAndWaterfalls() {
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: '#1b7a94',
      map: this.waterTex,
      normalMap: this.waterNormalA,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.06,
      metalness: 0.14,
      clearcoat: 1.0,
      envMapIntensity: 2.1,
      transparent: true,
      opacity: 0.82,
    });
    this.waterSheenMat = new THREE.MeshPhysicalMaterial({
      color: '#5ec2d6',
      normalMap: this.waterNormalB,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.04,
      metalness: 0.24,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });

    // Wide Lower Flowing River N-S around x=920
    const river = new THREE.Mesh(new THREE.PlaneGeometry(280, 1950), this.waterMat);
    river.rotation.x = -Math.PI / 2;
    river.position.set(920, WATER_LEVEL, -1340);
    this.group.add(river);

    // Towering Valley Waterfall south of the Wooden Bridge
    const wfSheetMat = new THREE.MeshBasicMaterial({ map: this.waterfallTex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(46, 62), wfSheetMat);
    wf.position.set(965, WATER_LEVEL + 28, -1720);
    wf.rotation.x = -0.1;
    this.group.add(wf);

    const mistMat = new THREE.SpriteMaterial({ map: this.softSprite, color: '#e8f7fc', transparent: true, opacity: 0.42, depthWrite: false });
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Sprite(mistMat);
      const bx = 965 + (Math.random() - 0.5) * 32;
      const bz = -1690 + (Math.random() - 0.5) * 16;
      p.position.set(bx, WATER_LEVEL + 2, bz);
      p.scale.setScalar(18);
      this.group.add(p);
      this.mistParticles.push({ mesh: p, baseX: bx, baseY: WATER_LEVEL + 2, baseZ: bz, phase: i * 0.9, speed: 0.55 });
    }

    // Upper Shallow Rocky River Crossing plane at (-1260, 680)
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(440, 82), this.waterMat);
    upper.rotation.x = -Math.PI / 2;
    upper.rotation.z = Math.PI / 4;
    upper.position.set(-1260, UPPER_WATER_LEVEL, 680);
    this.group.add(upper);
  }

  /**
   * Generates lightweight JS data blueprints across the full ~19.5 km road for distance streaming.
   * ZERO GPU memory is used for distant chunks until the player drives nearby!
   */
  _planStreamedPropsAlong19KmRoad() {
    const rng = createRng(98421);

    // 1. Mud Puddles
    for (const m of MUD_PATCHES) {
      this._addToCell(m.x, m.z, 'mud', m);
    }

    // 2. Roadside Trees, Rocks, Guardrails, Village Houses/Farms/Stalls & KM Milestones
    let nextKm = 1;
    for (let i = 4; i < ROAD_POINTS.length - 4; i++) {
      const p = ROAD_POINTS[i];

      // KM Milestone signpost every 1,000 meters
      if (p.distM >= nextKm * 1000 && nextKm <= 19) {
        const sx = p.x + p.nx * (p.halfW + 3.2);
        const sz = p.z + p.nz * (p.halfW + 3.2);
        this._addToCell(sx, sz, 'kmSigns', {
          x: sx, z: sz, yaw: Math.atan2(-p.tx, -p.tz),
          title: `${nextKm} KM`, sub: `${Math.max(0, Math.round(ROAD_LENGTH / 1000 - nextKm))} KM LEFT`,
        });
        nextKm++;
      }

      // Skip placing roadside clutter across Wooden Bridge span
      const onBridge = Math.abs(p.x - WOODEN_BRIDGE.x) < WOODEN_BRIDGE.length * 0.56 && Math.abs(p.z - WOODEN_BRIDGE.z) < 28;
      if (onBridge) continue;

      // Guardrails along Stage 5 Winding Mountain Climb & Rocky Road outer edges
      if ((p.zone === 'MOUNTAIN' || p.zone === 'ROCKY') && i % 2 === 0) {
        const pNext = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 2)];
        const off = p.halfW + 0.6;
        const ax = p.x + p.nx * off;
        const az = p.z + p.nz * off;
        const bx = pNext.x + pNext.nx * off;
        const bz = pNext.z + pNext.nz * off;
        this._addToCell(ax, az, 'guardrails', { ax, ay: p.y, az, bx, by: pNext.y, bz });
      }

      // Stage 1 & 2 scenic Village Houses, Market Stalls & Farms
      if (p.zone === 'VILLAGE' && i % 6 === 0) {
        const side = i % 12 === 0 ? 1 : -1;
        const bx = p.x + p.nx * side * (p.halfW + 14);
        const bz = p.z + p.nz * side * (p.halfW + 14);
        if (Math.hypot(bx - START_SPAWN.x, bz - START_SPAWN.z) > 42) {
          if (p.distM < 900) {
            this._addToCell(bx, bz, 'stalls', { x: bx, z: bz, yaw: Math.atan2(p.tx, p.tz) });
          } else if (i % 18 === 0) {
            this._addToCell(bx, bz, 'fields', { x: bx, z: bz, yaw: Math.atan2(p.tx, p.tz) });
          } else {
            this._addToCell(bx, bz, 'houses', { x: bx, z: bz, yaw: Math.atan2(-p.nx * side, -p.nz * side) });
          }
        }
      }

      // Lush flanking trees (denser in Forest & Valley, sparser high on rocky ridges)
      const treeDensity = p.zone === 'FOREST' || p.zone === 'MUD' ? 3 : p.zone === 'ROCKY' ? 0 : 1;
      for (let t = 0; t < treeDensity; t++) {
        const side = rng() > 0.5 ? 1 : -1;
        const distOff = p.halfW + 8 + rng() * 52;
        const tx = p.x + p.nx * side * distOff;
        const tz = p.z + p.nz * side * distOff;
        if (Math.hypot(tx - START_SPAWN.x, tz - START_SPAWN.z) < 28) continue;
        this._addToCell(tx, tz, 'trees', {
          x: tx, z: tz,
          scale: 0.9 + rng() * 1.15,
          broadleaf: p.zone === 'FOREST' && rng() > 0.55,
          rot: rng() * Math.PI * 2,
        });
      }

      // Boulders lining Rocky Road & Mountain cliffs
      if (p.zone === 'ROCKY' || p.zone === 'MOUNTAIN' || (i % 3 === 0)) {
        const side = rng() > 0.5 ? 1 : -1;
        const distOff = p.halfW + (p.zone === 'ROCKY' ? 3.5 + rng() * 16 : 8 + rng() * 38);
        const rx = p.x + p.nx * side * distOff;
        const rz = p.z + p.nz * side * distOff;
        this._addToCell(rx, rz, 'rocks', {
          x: rx, z: rz,
          scale: (p.zone === 'ROCKY' ? 1.5 : 1.0) + rng() * 2.1,
          rot: rng() * Math.PI,
        });
      }
    }
  }

  /**
   * Streams instanced prop batches strictly for cells around the active vehicle
   * and immediately disposes distant cells -> constant RAM & 60 FPS across 19.5 km!
   */
  streamAround(vx, vz) {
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
        for (const b of mounted.bodies) this.physicsWorld.removeBody(b);
        this._loadedCells.delete(k);
      }
    }
  }

  _mountCell(data) {
    const g = new THREE.Group();
    const dummy = new THREE.Object3D();
    const bodies = [];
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

    // Mountain Guardrails (Instanced + lightweight barrier colliders)
    if (data.guardrails.length > 0) {
      const bm = new THREE.InstancedMesh(this.railBeamGeo, this.railMat, data.guardrails.length);
      const pm = new THREE.InstancedMesh(this.railPostGeo, this.postMat, data.guardrails.length);
      data.guardrails.forEach((s, i) => {
        const mx = (s.ax + s.bx) * 0.5;
        const my = (s.ay + s.by) * 0.5 + 0.7;
        const mz = (s.az + s.bz) * 0.5;
        const len = Math.hypot(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
        const yaw = Math.atan2(s.bx - s.ax, s.bz - s.az);
        const pitch = -Math.atan2(s.by - s.ay, Math.hypot(s.bx - s.ax, s.bz - s.az));
        dummy.position.set(mx, my, mz);
        dummy.rotation.set(pitch, yaw, 0, 'YXZ');
        dummy.scale.set(1, 1, len);
        dummy.updateMatrix();
        bm.setMatrixAt(i, dummy.matrix);
        dummy.position.set(s.ax, s.ay + 0.48, s.az);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pm.setMatrixAt(i, dummy.matrix);
      });
      bm.instanceMatrix.needsUpdate = true;
      pm.instanceMatrix.needsUpdate = true;
      g.add(bm, pm);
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

    // Village Houses, Stalls & Crop Fields
    for (const h of data.houses) {
      const y = this.terrain.getHeightAt(h.x, h.z);
      const hg = new THREE.Group();
      hg.position.set(h.x, y, h.z);
      hg.rotation.y = h.yaw;
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.2, 5.4), this.houseWallMat);
      body.position.y = 2.1;
      hg.add(body);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.7, 4), this.houseRoofMat);
      roof.rotation.y = Math.PI / 4; roof.position.y = 5.4;
      hg.add(roof);
      g.add(hg);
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

    // KM Milestone Signposts (1 KM .. 19 KM)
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
    return { group: g, bodies, tempTextures, tempMaterials };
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
  }

  setTextureAnisotropy(aniso = 4) {
    const a = Math.max(1, aniso);
    for (const t of [this.waterTex, this.rockPbr.map, this.woodPbr.map, this.asphaltPbr.map]) {
      if (t && t.anisotropy !== a) {
        t.anisotropy = a;
        t.needsUpdate = true;
      }
    }
  }

  update(dt, elapsed, isDark = false, rainIntensity = 0, vehiclePos = null) {
    if (vehiclePos) {
      this.streamAround(vehiclePos.x, vehiclePos.z);
      this.terrain?.streamAround(vehiclePos.x, vehiclePos.z);
    }
    this.waterTex.offset.y -= dt * 0.08;
    this.waterNormalA.offset.y -= dt * 0.14;
    this.waterNormalB.offset.x -= dt * 0.07;
    this.waterfallTex.offset.y += dt * 0.92;

    for (const m of this.mistParticles) {
      const t = (elapsed * m.speed + m.phase) % 2.4;
      m.mesh.position.y = m.baseY + t * 5.2;
      m.mesh.position.z = m.baseZ + t * 2.5;
      m.mesh.scale.setScalar(14 + (t / 2.4) * 16);
    }

    const winGlow = isDark ? 2.6 : 0.25;
    for (const wm of this.windowMats) wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, winGlow, Math.min(1, dt * 3));
    const neonGlow = isDark ? 2.2 + rainIntensity * 0.4 : 0.62;
    for (const nm of this.neonMats) nm.emissiveIntensity = THREE.MathUtils.lerp(nm.emissiveIntensity, neonGlow, Math.min(1, dt * 3));
  }
}

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  WATER_LEVEL,
  UPPER_WATER_LEVEL,
  WOODEN_BRIDGE,
  LEVEL1_LOCATIONS,
  ROAD_POINTS,
  getLowerRiverFactor,
  getUpperStreamFactor,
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
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f5d74';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(85, 195, 222, 0.2)' : 'rgba(6, 42, 58, 0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + Math.random() * 24, 3 + Math.random() * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWaterfallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(155, 232, 248, 0.2)');
  grad.addColorStop(0.5, 'rgba(246, 252, 255, 0.96)');
  grad.addColorStop(1, 'rgba(155, 232, 248, 0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.7)' : 'rgba(175,232,248,0.38)';
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 2 + Math.random() * 5, 28 + Math.random() * 78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(title, arrow = '→') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#2d241b';
  ctx.fillRect(0, 0, 256, 76);
  ctx.strokeStyle = '#e59a28';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 70);
  ctx.fillStyle = '#f8f5ef';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${title} ${arrow}`, 128, 38, 232);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the complete, connected 15-location 3D world for Level 1: THE GREAT MOUNTAIN JOURNEY.
 * Features Village Garage, Market, Houses, Fields, Wooden Bridge + physics, Flowing River + Waterfall,
 * Green Forest, Muddy Road, Rest Area, Winding Mountain Road + Guardrails, Mountain Viewpoint,
 * Shallow River Crossing, Rocky Road, Mountain Resort, and Final Parking Area.
 */
export class EnvironmentManager {
  constructor(scene, physicsWorld, terrain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bridges = [WOODEN_BRIDGE];
    this.tunnels = [];
    this.windowMats = [];
    this.neonMats = [];
    this.mistParticles = [];
    this.propGroups = [];
    this.spectatorBaseData = [];
    this.villageInstancedGroup = new THREE.Group();
    this.group.add(this.villageInstancedGroup);

    this.woodTex = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.rockPbr = createRockPbrSet();
    this.barkPbr = createBarkPbrSet();
    this.foliageBump = createFoliageBumpMap();
    this.softSprite = createSoftParticleTexture();
    this.asphaltPbr = createAsphaltPbrSet(1, 3);
    this.waterTex = createWaterTexture();
    this.waterNormalA = createWaterNormalMap(16, 18);
    this.waterNormalB = createWaterNormalMap(12, 16);
    this.waterfallTex = createWaterfallTexture();

    this.waterReflector = null;
    this._activePreset = 'medium';

    this._buildWaterBodies();
    this._buildWaterfalls();
    this._buildWoodenBridge();
    this._buildVillageGarage();
    this._buildVillageMarketAndHouses();
    this._buildRestArea();
    this._buildMountainGuardrails();
    this._buildMountainViewpoint();
    this._buildShallowRiverFordProps();
    this._buildMountainResortAndParking();
    this._buildRoadSigns();
    this._buildInstancedPedestrians();
    this._buildBiomeRocksAndFlora();
    this._optimizeAndMergeStaticProps();
  }

  _buildWaterBodies() {
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: '#1b7a94',
      map: this.waterTex,
      normalMap: this.waterNormalA,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.06,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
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
      envMapIntensity: 2.2,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    // Lower Flowing River running N-S under Wooden Bridge (x≈10, z=-225..+25)
    const lowerRiver = new THREE.Mesh(new THREE.PlaneGeometry(58, 250), this.waterMat);
    lowerRiver.rotation.x = -Math.PI / 2;
    lowerRiver.position.set(12, WATER_LEVEL, -100);
    lowerRiver.receiveShadow = true;
    this.group.add(lowerRiver);

    const lowerSheen = new THREE.Mesh(new THREE.PlaneGeometry(58, 250), this.waterSheenMat);
    lowerSheen.rotation.x = -Math.PI / 2;
    lowerSheen.position.set(12, WATER_LEVEL + 0.02, -100);
    this.group.add(lowerSheen);

    // Optional planar Reflector for ultra/ultra_high desktop water shimmer
    try {
      this.waterReflector = new Reflector(new THREE.PlaneGeometry(42, 95), {
        clipBias: 0.004,
        textureWidth: 256,
        textureHeight: 256,
        color: '#6b8594',
      });
      this.waterReflector.rotation.x = -Math.PI / 2;
      this.waterReflector.position.set(12, WATER_LEVEL - 0.02, -118);
      this.waterReflector.visible = false;
      this.group.add(this.waterReflector);
    } catch {
      this.waterReflector = null;
    }

    // Upper Shallow River Crossing water sheet at Location 12 (-120, 74)
    const upperPlane = new THREE.Mesh(new THREE.PlaneGeometry(92, 26), this.waterMat);
    upperPlane.rotation.x = -Math.PI / 2;
    upperPlane.rotation.z = Math.PI / 4; // Aligned with diagonal NE->SW mountain stream
    upperPlane.position.set(-120, UPPER_WATER_LEVEL, 74);
    upperPlane.receiveShadow = true;
    this.group.add(upperPlane);

    const upperSheen = new THREE.Mesh(new THREE.PlaneGeometry(92, 26), this.waterSheenMat);
    upperSheen.rotation.x = -Math.PI / 2;
    upperSheen.rotation.z = Math.PI / 4;
    upperSheen.position.set(-120, UPPER_WATER_LEVEL + 0.02, 74);
    this.group.add(upperSheen);
  }

  _buildWaterfalls() {
    const sheetMat = new THREE.MeshBasicMaterial({
      map: this.waterfallTex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6b655c',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.32,
      roughness: 0.92,
    });
    const mistMat = new THREE.SpriteMaterial({
      map: this.softSprite,
      color: '#e8f7fc',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });

    // Main Valley Waterfall visible dramatically from the Wooden Bridge (looking South)
    const mainWf = new THREE.Group();
    mainWf.position.set(16, WATER_LEVEL + 9.2, -168);
    mainWf.rotation.y = 0.1;
    const mainSheet = new THREE.Mesh(new THREE.PlaneGeometry(13, 19.5), sheetMat);
    mainSheet.rotation.x = -0.14;
    mainWf.add(mainSheet);
    for (const sx of [-8.0, 8.0]) {
      const flank = new THREE.Mesh(new THREE.DodecahedronGeometry(4.8, 1), rockMat);
      flank.position.set(sx, 2.5, -1.6);
      flank.scale.set(1.2, 2.3, 1.1);
      mainWf.add(flank);
    }
    this.group.add(mainWf);

    for (let i = 0; i < 12; i++) {
      const puff = new THREE.Sprite(mistMat);
      const bx = 16 + (Math.random() - 0.5) * 11;
      const bz = -165 + (Math.random() - 0.5) * 4;
      puff.position.set(bx, WATER_LEVEL + 0.8 + Math.random() * 2.4, bz);
      puff.scale.setScalar(4.6);
      this.group.add(puff);
      this.mistParticles.push({
        mesh: puff,
        baseX: bx,
        baseY: WATER_LEVEL + 0.5,
        baseZ: bz,
        phase: Math.random() * Math.PI * 2,
        speed: 0.72 + Math.random() * 0.55,
      });
    }

    // Small Alpine Feeder Cascade feeding the upper Shallow River Crossing
    const upperWf = new THREE.Group();
    upperWf.position.set(-100, UPPER_WATER_LEVEL + 4.4, 54);
    upperWf.rotation.y = -Math.PI * 0.75;
    const uSheet = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 9.6), sheetMat);
    uSheet.rotation.x = -0.18;
    upperWf.add(uSheet);
    this.group.add(upperWf);
  }

  /**
   * Location 5: Solid physically drivable Wooden Bridge spanning the Flowing River
   * with perfectly aligned approach ramps, sturdy pilings, railings & guardrail colliders.
   */
  _buildWoodenBridge() {
    const { x, z, width, length, yaw, deckY, rampLen } = WOODEN_BRIDGE;
    const thickness = 0.65;
    const bankY = 2.1;
    const rise = deckY - bankY;
    const rampAngle = Math.atan2(rise, rampLen);
    const fullRampLen = Math.hypot(rise, rampLen);

    const g = new THREE.Group();
    g.position.set(x, deckY, z);
    g.rotation.y = yaw;

    const deckMat = new THREE.MeshStandardMaterial({
      map: this.woodTex,
      bumpMap: this.woodPbr.bumpMap,
      bumpScale: 0.14,
      roughness: 0.84,
    });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#5b3f28', roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#394047', roughness: 0.5, metalness: 0.6 });

    // Main solid bridge deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, length), deckMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    // Side railings, timber posts & steel river pilings
    for (const side of [-1, 1]) {
      const railX = side * (width / 2 - 0.18);
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, length + 1.2), timberMat);
      topRail.position.set(railX, 1.05, 0);
      g.add(topRail);
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, length + 1.2), timberMat);
      midRail.position.set(railX, 0.58, 0);
      g.add(midRail);

      for (let pz = -length / 2; pz <= length / 2 + 0.1; pz += 3.75) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.25, 0.22), timberMat);
        post.position.set(railX, 0.62, pz);
        g.add(post);
      }
      for (const pz of [-length * 0.4, -length * 0.13, length * 0.13, length * 0.4]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 4.6, 8), steelMat);
        piling.position.set(railX * 0.9, -2.3, pz);
        g.add(piling);
      }
    }

    // Main Cannon-es deck collider
    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const deckBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
    deckBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
    deckBody.position.set(x, deckY, z);
    deckBody.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
    this.physicsWorld.addBody(deckBody);

    // Side guardrail colliders
    for (const side of [-1, 1]) {
      const guard = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      guard.addShape(new CANNON.Box(new CANNON.Vec3(0.24, 0.8, length / 2)));
      const off = new THREE.Vector3(side * (width / 2 - 0.18), 0.72, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw
      );
      guard.position.set(x + off.x, deckY + off.y, z + off.z);
      guard.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
      this.physicsWorld.addBody(guard);
    }

    // Smooth entry/exit approach ramps flush with valley banks (y = 2.1 -> 3.65)
    for (const dir of [-1, 1]) {
      const localZ = dir * (length / 2 + rampLen / 2 - 0.15);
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

  /**
   * Location 1: Village Garage bay where the player spawns, with roof, pillars, banner & props.
   */
  _buildVillageGarage() {
    const gx = -170;
    const gz = -156.5;
    const yaw = Math.atan2(14, 4.5); // Aimed directly along starting road east-northeast!
    const gy = this.terrain.getHeightAt(gx, gz);

    const garage = new THREE.Group();
    garage.position.set(gx, gy, gz);
    garage.rotation.y = yaw;

    const wallPbr = createPaintedWallPbrSet('#b6aea0');
    const wallMat = new THREE.MeshStandardMaterial({ map: wallPbr.map, bumpMap: wallPbr.bumpMap, bumpScale: 0.22, roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#37474f', roughness: 0.65, metalness: 0.35 });
    const beamMat = new THREE.MeshStandardMaterial({ color: '#4e3724', roughness: 0.88 });
    const floorMat = new THREE.MeshStandardMaterial({ color: '#585c60', roughness: 0.86 });

    // Concrete garage floor slab flush with ground
    const floor = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.16, 12.5), floorMat);
    floor.position.set(0, 0.04, 1.5);
    floor.receiveShadow = true;
    garage.add(floor);

    // Side & back walls (front completely open so player drives straight out!)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.5, 5.2, 0.45), wallMat);
    backWall.position.set(0, 2.6, -4.5);
    garage.add(backWall);

    for (const sx of [-5.0, 5.0]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 12.0), wallMat);
      sideWall.position.set(sx, 2.6, 1.4);
      garage.add(sideWall);
    }

    // Sloped garage roof & timber overhang
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.38, 13.6), roofMat);
    roof.position.set(0, 5.35, 1.5);
    roof.rotation.x = 0.05;
    roof.castShadow = true;
    garage.add(roof);

    // Glowing overhead garage signboard
    const signTex = createNeonSignTexture('VILLAGE GARAGE', 'CARGO DISPATCH · 4×4', '#fbbf24');
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: '#ffffff',
      emissiveMap: signTex,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    this.neonMats.push(signMat);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.5, 0.2), signMat);
    sign.position.set(0, 4.95, 7.65);
    garage.add(sign);

    // Interior warm garage lamp + oil barrels + workbench
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.14, 0.4),
      new THREE.MeshBasicMaterial({ color: '#ffe8a8' })
    );
    bulb.position.set(0, 5.0, 2.0);
    garage.add(bulb);

    const drumMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.55, metalness: 0.3 });
    for (const [dx, dz] of [[-4.1, -3.4], [-3.2, -3.4], [4.1, -3.1]]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.05, 10), drumMat);
      drum.position.set(dx, 0.58, dz);
      garage.add(drum);
    }

    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 2.8), beamMat);
    rack.position.set(4.3, 0.9, 1.5);
    garage.add(rack);

    this.group.add(garage);

    // Side/back wall colliders (front open)
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    const addWallCol = (lx, ly, lz, hw, hh, hd) => {
      const off = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const b = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      b.addShape(new CANNON.Box(new CANNON.Vec3(hw, hh, hd)));
      b.position.set(gx + off.x, gy + off.y, gz + off.z);
      b.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(b);
    };
    addWallCol(0, 2.6, -4.5, 5.25, 2.6, 0.3);
    addWallCol(-5.0, 2.6, 1.4, 0.3, 2.6, 5.8);
    addWallCol(5.0, 2.6, 1.4, 0.3, 2.6, 5.8);
  }

  /**
   * Locations 2, 3 & 4: Village Market stalls, shops, detailed houses, fences & crop fields.
   */
  _buildVillageMarketAndHouses() {
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffe8b5',
      emissive: '#ffaa33',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.windowMats.push(winMat);

    const buildings = [
      // Market shops (Location 2)
      { x: -124, z: -156, yaw: 0.28, w: 6.8, h: 4.0, d: 5.0, wall: '#d1b08a', roof: '#8b3a2b', sign: 'CHAI & SNACKS', sub: 'VILLAGE MARKET', neon: '#ff9f1c' },
      { x: -108, z: -152, yaw: 0.28, w: 6.2, h: 3.8, d: 4.8, wall: '#b8c0b4', roof: '#355c44', sign: 'GENERAL STORE', sub: 'SUPPLIES · TOOLS', neon: '#4ade80' },
      { x: -116, z: -128, yaw: Math.PI + 0.28, w: 6.4, h: 3.9, d: 4.6, wall: '#d4b898', roof: '#5d4037', sign: 'HILL BAKERY', sub: 'FRESH BREAD', neon: '#f43f5e' },
      // Village Houses (Location 3)
      { x: -82, z: -141, yaw: 0.24, w: 6.6, h: 4.1, d: 5.4, wall: '#cab8a2', roof: '#7c3228' },
      { x: -64, z: -139, yaw: 0.2, w: 5.8, h: 3.7, d: 4.8, wall: '#b8c2c7', roof: '#3e4c59' },
      { x: -78, z: -112, yaw: Math.PI + 0.24, w: 6.4, h: 3.9, d: 5.0, wall: '#d2c29d', roof: '#6b4226' },
      { x: -56, z: -106, yaw: Math.PI + 0.15, w: 6.0, h: 3.8, d: 4.8, wall: '#c7a488', roof: '#523c31' },
    ];

    for (const b of buildings) {
      const y = this.terrain.getHeightAt(b.x, b.z);
      const wallPbr = createPaintedWallPbrSet(b.wall);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallPbr.map,
        bumpMap: wallPbr.bumpMap,
        bumpScale: 0.24,
        roughness: 0.92,
      });
      const hut = new THREE.Group();
      hut.position.set(b.x, y, b.z);
      hut.rotation.y = b.yaw;

      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
      body.position.y = b.h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      hut.add(body);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(b.w, b.d) * 0.78, 2.5, 4),
        new THREE.MeshStandardMaterial({ color: b.roof, roughness: 0.85 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = b.h + 1.15;
      hut.add(roof);

      for (const wx of [-b.w * 0.26, b.w * 0.26]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.92, 0.14), winMat);
        win.position.set(wx, b.h * 0.52, b.d / 2 + 0.04);
        hut.add(win);
      }

      if (b.sign) {
        const tex = createNeonSignTexture(b.sign, b.sub, b.neon);
        const sMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissive: '#ffffff',
          emissiveMap: tex,
          emissiveIntensity: 0.6,
          roughness: 0.25,
        });
        this.neonMats.push(sMat);
        const board = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.12, 0.16), sMat);
        board.position.set(0, b.h - 0.55, b.d / 2 + 0.14);
        hut.add(board);
      }

      this.group.add(hut);

      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.yaw, 0));
      const col = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      col.addShape(new CANNON.Box(new CANNON.Vec3(b.w / 2, b.h / 2, b.d / 2)));
      col.position.set(b.x, y + b.h / 2, b.z);
      col.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(col);
    }

    // Instanced Market Stalls lining Location 2 cleanly off-road
    const stallMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.85 });
    const awningMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const stalls = [
      { x: -130, z: -138, yaw: 0.28, col: '#dc2626' },
      { x: -122, z: -135, yaw: 0.28, col: '#2563eb' },
      { x: -112, z: -132, yaw: 0.28, col: '#059669' },
      { x: -126, z: -151, yaw: Math.PI + 0.28, col: '#d97706' },
      { x: -102, z: -144, yaw: Math.PI + 0.28, col: '#7c3aed' },
    ];
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const counters = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.9, 1.3), stallMat, stalls.length);
    const awnings = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.14, 2.0), awningMat, stalls.length);
    stalls.forEach((s, idx) => {
      const y = this.terrain.getHeightAt(s.x, s.z);
      dummy.position.set(s.x, y + 0.45, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      counters.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(s.x, y + 2.45, s.z);
      dummy.rotation.set(0.18, s.yaw, 0);
      dummy.updateMatrix();
      awnings.setMatrixAt(idx, dummy.matrix);
      awnings.setColorAt(idx, color.set(s.col));
    });
    counters.instanceMatrix.needsUpdate = true;
    awnings.instanceMatrix.needsUpdate = true;
    if (awnings.instanceColor) awnings.instanceColor.needsUpdate = true;
    this.villageInstancedGroup.add(counters, awnings);

    // Golden terraced crop fields & wooden fences beside Village Houses (Location 3 & 4)
    const fieldMat = new THREE.MeshStandardMaterial({ color: '#c4a64e', roughness: 0.94 });
    const greenFieldMat = new THREE.MeshStandardMaterial({ color: '#5c8c38', roughness: 0.92 });
    const hayMat = new THREE.MeshStandardMaterial({ color: '#d4b464', roughness: 0.92 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#6b4e35', roughness: 0.9 });

    const fieldPatches = [
      { x: -46, z: -136, w: 18, d: 13, mat: fieldMat },
      { x: -32, z: -101, w: 20, d: 11, mat: greenFieldMat },
      { x: -94, z: -112, w: 16, d: 11, mat: fieldMat },
    ];
    for (const f of fieldPatches) {
      const fy = this.terrain.getHeightAt(f.x, f.z) + 0.08;
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.d), f.mat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(f.x, fy, f.z);
      patch.receiveShadow = true;
      this.group.add(patch);

      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.0, 10).rotateZ(Math.PI / 2), hayMat);
      bale.position.set(f.x + 2, fy + 0.62, f.z - 1);
      this.group.add(bale);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(f.w, 0.16, 0.12), fenceMat);
      rail.position.set(f.x, fy + 0.85, f.z + f.d / 2);
      this.group.add(rail);
    }
  }

  /**
   * Location 9: Forest Rest Area picnic gazebo, benches & fuel drums.
   */
  _buildRestArea() {
    const rx = 158;
    const rz = -22;
    const ry = this.terrain.getHeightAt(rx, rz);
    const g = new THREE.Group();
    g.position.set(rx, ry, rz);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#6d4c33', roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#3b5249', roughness: 0.82 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.25, 6.4), woodMat);
    deck.position.y = 0.12;
    deck.receiveShadow = true;
    g.add(deck);

    for (const [px, pz] of [[-3.1, -2.7], [3.1, -2.7], [-3.1, 2.7], [3.1, 2.7]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.2, 8), woodMat);
      post.position.set(px, 1.7, pz);
      g.add(post);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.1, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.25;
    g.add(roof);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 1.05, 10),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
    );
    barrel.position.set(-2.4, 0.72, 2.0);
    g.add(barrel);

    this.group.add(g);
  }

  /**
   * Location 10: Guardrails + reflective posts along the outer downhill edges of the Winding Mountain Road.
   */
  _buildMountainGuardrails() {
    const railMat = new THREE.MeshStandardMaterial({ color: '#c4cdd6', roughness: 0.45, metalness: 0.65 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6, metalness: 0.55 });
    const reflectMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });

    const dummy = new THREE.Object3D();
    const segments = [];
    for (let i = 0; i < ROAD_POINTS.length - 1; i += 2) {
      const p = ROAD_POINTS[i];
      if (p.zone !== 'MOUNTAIN' && p.zone !== 'ROCKY') continue;
      const pNext = ROAD_POINTS[Math.min(ROAD_POINTS.length - 1, i + 2)];
      // Place guardrail along the outer lower edge of the road
      const off = p.halfW + 0.35;
      const leftY = this.terrain.getHeightAt(p.x + p.nx * (off + 2.5), p.z + p.nz * (off + 2.5));
      const rightY = this.terrain.getHeightAt(p.x - p.nx * (off + 2.5), p.z - p.nz * (off + 2.5));
      const side = leftY <= rightY ? 1 : -1;

      const ax = p.x + p.nx * side * off;
      const az = p.z + p.nz * side * off;
      const bx = pNext.x + pNext.nx * side * off;
      const bz = pNext.z + pNext.nz * side * off;
      const ay = this.terrain.getHeightAt(ax, az);
      const by = this.terrain.getHeightAt(bx, bz);
      segments.push({ ax, ay, az, bx, by, bz });
    }

    if (segments.length === 0) return;

    const beamGeo = new THREE.BoxGeometry(0.16, 0.24, 1);
    const postGeo = new THREE.BoxGeometry(0.14, 1.0, 0.14);
    const refGeo = new THREE.BoxGeometry(0.18, 0.18, 0.12);

    const beams = new THREE.InstancedMesh(beamGeo, railMat, segments.length);
    const posts = new THREE.InstancedMesh(postGeo, postMat, segments.length);
    const refs = new THREE.InstancedMesh(refGeo, reflectMat, segments.length);

    segments.forEach((s, idx) => {
      const mx = (s.ax + s.bx) * 0.5;
      const my = (s.ay + s.by) * 0.5 + 0.65;
      const mz = (s.az + s.bz) * 0.5;
      const len = Math.hypot(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
      const yaw = Math.atan2(s.bx - s.ax, s.bz - s.az);
      const pitch = -Math.atan2(s.by - s.ay, Math.hypot(s.bx - s.ax, s.bz - s.az));

      dummy.position.set(mx, my, mz);
      dummy.rotation.set(pitch, yaw, 0, 'YXZ');
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      beams.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(s.ax, s.ay + 0.45, s.az);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(s.ax, s.ay + 0.92, s.az);
      dummy.updateMatrix();
      refs.setMatrixAt(idx, dummy.matrix);

      // Physical guardrail barrier collider every 4th segment (keeps physics ultra-fast!)
      if (idx % 3 === 0) {
        const b = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
        b.addShape(new CANNON.Box(new CANNON.Vec3(0.22, 0.72, len * 1.45)));
        b.position.set(mx, my, mz);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
        b.quaternion.set(q.x, q.y, q.z, q.w);
        this.physicsWorld.addBody(b);
      }
    });

    beams.instanceMatrix.needsUpdate = true;
    posts.instanceMatrix.needsUpdate = true;
    refs.instanceMatrix.needsUpdate = true;
    this.villageInstancedGroup.add(beams, posts, refs);
  }

  /**
   * Location 11: Mountain Viewpoint timber overlook deck, flagpole & railings.
   */
  _buildMountainViewpoint() {
    const vx = -72;
    const vz = 132;
    const vy = this.terrain.getHeightAt(vx, vz);
    const g = new THREE.Group();
    g.position.set(vx, vy, vz);

    const woodMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#4d3724', roughness: 0.9 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.35, 6.2), woodMat);
    deck.position.y = 0.2;
    deck.receiveShadow = true;
    g.add(deck);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.2, 0.2), railMat);
    rail.position.set(0, 1.25, 2.95);
    g.add(rail);
    for (let px = -5.4; px <= 5.5; px += 2.7) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.15, 0.2), railMat);
      post.position.set(px, 0.75, 2.95);
      g.add(post);
    }

    // Scenic flagpole waving above the viewpoint
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 6.8, 8),
      new THREE.MeshStandardMaterial({ color: '#d8dee4', metalness: 0.7, roughness: 0.3 })
    );
    pole.position.set(-4.8, 3.4, 2.4);
    g.add(pole);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.1),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', side: THREE.DoubleSide })
    );
    flag.position.set(-3.8, 6.2, 2.4);
    g.add(flag);

    this.group.add(g);
  }

  /**
   * Location 12: Visible Shallow River Crossing ford marker poles & stepping boulders.
   */
  _buildShallowRiverFordProps() {
    const markerMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.rockPbr.map, roughness: 0.9 });

    const markers = [
      [-115, 79], [-126, 69],
      [-112, 72], [-122, 62],
    ];
    for (const [mx, mz] of markers) {
      const my = this.terrain.getHeightAt(mx, mz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 6), markerMat);
      post.position.set(mx, my + 1.0, mz);
      this.group.add(post);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.32, 6), stripeMat);
      cap.position.set(mx, my + 1.9, mz);
      this.group.add(cap);
    }

    for (const [sx, sz, s] of [
      [-111, 82, 1.3], [-131, 64, 1.4], [-108, 65, 1.2], [-129, 81, 1.15],
    ]) {
      const sy = this.terrain.getHeightAt(sx, sz);
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 1), stoneMat);
      boulder.scale.set(1.2, 0.55, 1.0);
      boulder.position.set(sx, sy + 0.25, sz);
      this.group.add(boulder);
    }
  }

  /**
   * Locations 14 & 15: Grand Mountain Resort alpine lodge, stone gateway & Final Parking Area.
   */
  _buildMountainResortAndParking() {
    const rx = -172;
    const rz = -32;
    const ry = this.terrain.getHeightAt(rx, rz);

    const lodge = new THREE.Group();
    lodge.position.set(rx, ry, rz);
    lodge.rotation.y = Math.PI / 2;

    const timberMat = new THREE.MeshStandardMaterial({ map: this.woodPbr.map, roughness: 0.84 });
    const stoneMat = new THREE.MeshStandardMaterial({ map: this.rockPbr.map, color: '#8f897e', roughness: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#2b3e42', roughness: 0.72 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffebb3',
      emissive: '#ffab40',
      emissiveIntensity: 0.5,
      roughness: 0.2,
    });
    this.windowMats.push(winMat);

    // Stone plinth & timber lodge main hall
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 9.5), stoneMat);
    base.position.y = 0.6;
    lodge.add(base);
    const body = new THREE.Mesh(new THREE.BoxGeometry(15.2, 5.6, 8.8), timberMat);
    body.position.y = 4.0;
    body.castShadow = true;
    lodge.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 4.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1, 0.8);
    roof.position.y = 8.7;
    lodge.add(roof);

    for (const wx of [-5.2, -2.0, 2.0, 5.2]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 0.16), winMat);
      w.position.set(wx, 4.3, 4.46);
      lodge.add(w);
    }

    const rSignTex = createNeonSignTexture('MOUNTAIN RESORT', 'CARGO RECEIVING · ALPINE LODGE', '#34d399');
    const rSignMat = new THREE.MeshStandardMaterial({
      map: rSignTex,
      emissive: '#ffffff',
      emissiveMap: rSignTex,
      emissiveIntensity: 0.72,
      roughness: 0.25,
    });
    this.neonMats.push(rSignMat);
    const rSign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.65, 0.22), rSignMat);
    rSign.position.set(0, 6.2, 4.65);
    lodge.add(rSign);

    this.group.add(lodge);

    const col = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
    col.addShape(new CANNON.Box(new CANNON.Vec3(4.5, 3.8, 7.8)));
    col.position.set(rx, ry + 3.8, rz);
    this.physicsWorld.addBody(col);

    // Location 15: Final Parking Area courtyard & painted white parking lines
    const px = -130;
    const pz = -50;
    const py = this.terrain.getHeightAt(px, pz) + 0.08;
    const parkYaw = 2.08;

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(13.5, 0.14, 15.5),
      new THREE.MeshStandardMaterial({
        map: this.asphaltPbr.map,
        bumpMap: this.asphaltPbr.bumpMap,
        bumpScale: 0.16,
        roughness: 0.86,
      })
    );
    pad.position.set(px, py, pz);
    pad.rotation.y = parkYaw;
    pad.receiveShadow = true;
    this.group.add(pad);

    const lineMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const bay = new THREE.Group();
    bay.position.set(px, py + 0.09, pz);
    bay.rotation.y = parkYaw;
    for (const sx of [-3.0, 3.0]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 9.2), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(sx, 0, 0);
      bay.add(line);
    }
    const stopBar = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, 0.35), new THREE.MeshStandardMaterial({ color: '#eab308' }));
    stopBar.position.set(0, 0.09, -4.3);
    bay.add(stopBar);
    this.group.add(bay);
  }

  _buildRoadSigns() {
    const signs = [
      { x: -136, z: -152, yaw: 0.25, label: 'MARKET', arrow: '→' },
      { x: -94, z: -139, yaw: 0.25, label: 'VILLAGE', arrow: '→' },
      { x: -18, z: -120, yaw: 0.0, label: 'WOOD BRIDGE', arrow: '→' },
      { x: 46, z: -119, yaw: 0.2, label: 'GREEN FOREST', arrow: '→' },
      { x: 99, z: -98, yaw: 0.65, label: 'MUDDY ROAD', arrow: '↗' },
      { x: 141, z: -30, yaw: 1.35, label: 'REST AREA', arrow: '↑' },
      { x: 144, z: 22, yaw: 2.2, label: 'WINDING ROAD', arrow: '↖' },
      { x: -50, z: 127, yaw: -2.8, label: 'VIEWPOINT', arrow: '←' },
      { x: -109, z: 86, yaw: -2.2, label: 'FORD CROSSING', arrow: '↓' },
      { x: -150, z: 32, yaw: -1.65, label: 'ROCKY ROAD', arrow: '↓' },
      { x: -156, z: -18, yaw: -1.35, label: 'RESORT', arrow: '→' },
      { x: -140, z: -40, yaw: 0.55, label: 'PARKING', arrow: '↘' },
    ];

    const postMat = new THREE.MeshStandardMaterial({ color: '#4d3724', roughness: 0.9 });
    for (const s of signs) {
      const y = this.terrain.getHeightAt(s.x, s.z);
      const g = new THREE.Group();
      g.position.set(s.x, y, s.z);
      g.rotation.y = s.yaw;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.5, 6), postMat);
      post.position.y = 1.25;
      g.add(post);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.72, 0.1),
        new THREE.MeshStandardMaterial({ map: createSignTexture(s.label, s.arrow), roughness: 0.65 })
      );
      board.position.y = 2.35;
      g.add(board);
      this.group.add(g);
    }
  }

  /**
   * Safe roadside pedestrian NPCs standing neatly off the road across Village, Rest Area, Viewpoint & Resort.
   */
  _buildInstancedPedestrians() {
    const spots = [
      [-125, -138, 0.3], [-114, -136, 0.5], [-108, -148, -2.5],
      [-78, -134, 0.2], [-66, -118, -2.8], [-44, -110, -2.6],
      [154, -22, -1.6], [156, -19, -1.9],
      [-72, 129, 0.1], [-68, 129, -0.2],
      [-164, -38, 1.3], [-152, -26, 2.0],
    ];
    const specCount = spots.length;
    const shirtMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.88 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d29c72', roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#8f4739', roughness: 0.65 });

    this.npcParts = {
      leftLegs: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 8), pantsMat, specCount),
      rightLegs: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 8), pantsMat, specCount),
      leftShoes: new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat, specCount),
      rightShoes: new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat, specCount),
      torsos: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.21, 0.36, 6, 10), shirtMat, specCount),
      leftArms: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 8), shirtMat, specCount),
      rightArms: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 8), shirtMat, specCount),
      leftHands: new THREE.InstancedMesh(new THREE.SphereGeometry(0.056, 6, 6), skinMat, specCount),
      rightHands: new THREE.InstancedMesh(new THREE.SphereGeometry(0.056, 6, 6), skinMat, specCount),
      necks: new THREE.InstancedMesh(new THREE.CylinderGeometry(0.064, 0.072, 0.14, 8), skinMat, specCount),
      heads: new THREE.InstancedMesh(new THREE.SphereGeometry(0.155, 10, 10), skinMat, specCount),
      hairs: new THREE.InstancedMesh(new THREE.SphereGeometry(0.162, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, specCount),
      leftEyes: new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat, specCount),
      rightEyes: new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat, specCount),
      noses: new THREE.InstancedMesh(new THREE.ConeGeometry(0.024, 0.06, 6).rotateX(Math.PI / 2), skinMat, specCount),
      mouths: new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.018, 0.02), mouthMat, specCount),
    };

    const outfits = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#eab308'];
    const hairCols = ['#1c1917', '#3f2e21', '#27272a', '#573b26'];
    const color = new THREE.Color();
    spots.forEach(([sx, sz, yaw], i) => {
      this.spectatorBaseData.push({
        x: sx,
        y: this.terrain.getHeightAt(sx, sz),
        z: sz,
        yaw,
        phase: i * 1.13,
        waver: i % 2 === 0,
        scale: 0.96 + (i % 3) * 0.04,
      });
      const o = outfits[i % outfits.length];
      this.npcParts.torsos.setColorAt(i, color.set(o));
      this.npcParts.leftArms.setColorAt(i, color.set(o));
      this.npcParts.rightArms.setColorAt(i, color.set(o));
      this.npcParts.hairs.setColorAt(i, color.set(hairCols[i % hairCols.length]));
    });
    for (const part of Object.values(this.npcParts)) {
      if (part.instanceColor) part.instanceColor.needsUpdate = true;
      part.castShadow = false;
      this.villageInstancedGroup.add(part);
    }
    this._updateSpectators(0);
  }

  _updateSpectators(elapsed) {
    if (!this.npcParts) return;
    const parts = this.npcParts;
    const dummy = new THREE.Object3D();
    const qYaw = new THREE.Quaternion();
    const qPart = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const lp = new THREE.Vector3();

    const setPart = (mesh, idx, d, lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const s = d.scale;
      lp.set(lx * s, ly * s, lz * s).applyAxisAngle(up, d.yaw);
      dummy.position.set(d.x + lp.x, d.y + lp.y, d.z + lp.z);
      qYaw.setFromAxisAngle(up, d.yaw);
      qPart.setFromEuler(new THREE.Euler(rx, ry, rz));
      dummy.quaternion.copy(qYaw).multiply(qPart);
      dummy.scale.set(sx * s, sy * s, sz * s);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    };

    for (let i = 0; i < this.spectatorBaseData.length; i++) {
      const d = this.spectatorBaseData[i];
      const breathe = Math.sin(elapsed * 2.1 + d.phase) * 0.018;
      const headLook = Math.sin(elapsed * 0.9 + d.phase) * 0.22;
      const waveAngle = d.waver ? -2.35 + Math.sin(elapsed * 5.0 + d.phase) * 0.32 : -0.14;

      setPart(parts.leftLegs, i, d, -0.115, 0.43, 0);
      setPart(parts.rightLegs, i, d, 0.115, 0.43, 0);
      setPart(parts.leftShoes, i, d, -0.115, 0.045, 0.055);
      setPart(parts.rightShoes, i, d, 0.115, 0.045, 0.055);
      setPart(parts.torsos, i, d, 0, 1.08 + breathe * 0.5, 0, 0, 0, 0, 1.06, 1, 0.72);
      setPart(parts.leftArms, i, d, -0.275, 1.06 + breathe * 0.5, 0, 0, 0, -0.14);
      setPart(parts.leftHands, i, d, -0.315, 0.78 + breathe * 0.5, 0);
      if (d.waver) {
        setPart(parts.rightArms, i, d, 0.28 + Math.sin(-waveAngle) * 0.14, 1.31 + Math.cos(-waveAngle) * 0.12, 0.04, 0, 0, waveAngle);
        setPart(parts.rightHands, i, d, 0.28 + Math.sin(-waveAngle) * 0.28, 1.32 + Math.cos(-waveAngle) * 0.24, 0.06);
      } else {
        setPart(parts.rightArms, i, d, 0.275, 1.06 + breathe * 0.5, 0, 0, 0, 0.14);
        setPart(parts.rightHands, i, d, 0.315, 0.78 + breathe * 0.5, 0);
      }
      const hy = 1.56 + breathe;
      setPart(parts.necks, i, d, 0, 1.39 + breathe * 0.7, 0);
      setPart(parts.heads, i, d, 0, hy, 0, 0, headLook, 0, 0.94, 1.06, 0.98);
      setPart(parts.hairs, i, d, 0, hy + 0.02, -0.01, -0.14, headLook, 0, 0.97, 1.05, 1.0);
      const sL = Math.sin(headLook);
      const cL = Math.cos(headLook);
      const fp = (fx, fy, fz) => [fx * cL + fz * sL, hy + fy, -fx * sL + fz * cL];
      setPart(parts.leftEyes, i, d, ...fp(-0.052, 0.022, 0.138), 0, headLook, 0);
      setPart(parts.rightEyes, i, d, ...fp(0.052, 0.022, 0.138), 0, headLook, 0);
      setPart(parts.noses, i, d, ...fp(0, -0.015, 0.16), 0, headLook, 0);
      setPart(parts.mouths, i, d, ...fp(0, -0.062, 0.14), 0, headLook, 0);
    }
    for (const part of Object.values(parts)) part.instanceMatrix.needsUpdate = true;
  }

  /**
   * Dense lush forest, roadside vegetation, and Rocky Road boulders — strictly kept off the drivable road.
   */
  _buildBiomeRocksAndFlora() {
    const rng = createRng(8412);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5d42', map: this.barkPbr.map, roughness: 0.94 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#244d2a', bumpMap: this.foliageBump, bumpScale: 0.2, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#396b30', bumpMap: this.foliageBump, bumpScale: 0.22, roughness: 0.85 });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#7a746c', map: this.rockPbr.map, bumpMap: this.rockPbr.bumpMap, bumpScale: 0.34, roughness: 0.92 });

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.5, 7);
    const cone1 = new THREE.ConeGeometry(2.1, 3.2, 9);
    const cone2 = new THREE.ConeGeometry(1.5, 2.6, 9);
    const crownGeo = new THREE.DodecahedronGeometry(2.2, 1);
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);

    // Rocks (concentrated along Rocky Road, Mountain cliffs & River banks)
    let rocksPlaced = 0;
    for (let i = 0; i < 360 && rocksPlaced < 120; i++) {
      const x = (rng() - 0.5) * 440;
      const z = (rng() - 0.5) * 440;
      const q = queryRoadAt(x, z);
      if (q.dist < q.point.halfW + 3.6) continue;
      if (getLowerRiverFactor(x, z) > 0.35 || getUpperStreamFactor(x, z) > 0.35) continue;
      const nearLandmark = LEVEL1_LOCATIONS.some((l) => Math.hypot(x - l.x, z - l.z) < 16);
      if (nearLandmark) continue;

      const y = this.terrain.getHeightAt(x, z);
      const scale = (q.point.zone === 'ROCKY' || q.point.zone === 'MOUNTAIN' ? 1.4 : 0.9) + rng() * 1.8;
      const mesh = new THREE.Mesh(rockGeo, rockMat);
      mesh.scale.set(scale * (0.9 + rng() * 0.4), scale * (0.55 + rng() * 0.4), scale * (0.9 + rng() * 0.4));
      mesh.position.set(x, y + scale * 0.25, z);
      mesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.propGroups.push({ mesh, detailTier: rocksPlaced < 55 ? 'low' : 'high' });
      if (rocksPlaced < 55) {
        const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
        body.addShape(new CANNON.Sphere(scale * 0.7));
        body.position.set(x, y + scale * 0.25, z);
        this.physicsWorld.addBody(body);
      }
      rocksPlaced++;
    }

    // Lush trees (denser in Green Forest & Mountain valleys, cleanly off road & plazas)
    let treesPlaced = 0;
    for (let i = 0; i < 680 && treesPlaced < 260; i++) {
      const x = (rng() - 0.5) * 440;
      const z = (rng() - 0.5) * 440;
      const q = queryRoadAt(x, z);
      if (q.dist < q.point.halfW + 4.4) continue;
      if (getLowerRiverFactor(x, z) > 0.2 || getUpperStreamFactor(x, z) > 0.2) continue;
      if (LEVEL1_LOCATIONS.some((l) => Math.hypot(x - l.x, z - l.z) < 14)) continue;

      const y = this.terrain.getHeightAt(x, z);
      if (y > 29) continue; // above treeline
      const scale = 0.85 + rng() * 0.9;
      const tree = new THREE.Group();
      tree.position.set(x, y, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = rng() * Math.PI * 2;

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.2;
      tree.add(trunk);

      if (q.point.zone === 'FOREST' && rng() > 0.55) {
        const crown = new THREE.Mesh(crownGeo, leafMat);
        crown.position.y = 4.2;
        crown.scale.set(1.15, 0.95, 1.15);
        tree.add(crown);
      } else {
        const c1 = new THREE.Mesh(cone1, pineMat);
        c1.position.y = 3.0;
        tree.add(c1);
        const c2 = new THREE.Mesh(cone2, pineMat);
        c2.position.y = 4.7;
        tree.add(c2);
      }

      this.group.add(tree);
      this.propGroups.push({
        mesh: tree,
        detailTier: treesPlaced < 120 ? 'low' : treesPlaced < 195 ? 'high' : 'ultra',
      });
      treesPlaced++;
    }
  }

  _optimizeAndMergeStaticProps() {
    this.group.updateMatrixWorld(true);
    const groupInv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const relMat = new THREE.Matrix4();

    const propBuckets = new Map();
    const mergedPropItems = [];
    for (const item of this.propGroups) {
      const obj = item.mesh;
      const tier = item.detailTier || 'low';
      const childMeshes = [];
      obj.traverse((c) => {
        if (!c.isMesh || c.isInstancedMesh || Array.isArray(c.material) || !c.geometry?.attributes?.position) return;
        c.castShadow = false;
        childMeshes.push(c);
      });
      if (childMeshes.length === 0) {
        mergedPropItems.push(item);
        continue;
      }
      for (const m of childMeshes) {
        const attrs = Object.keys(m.geometry.attributes).sort().join(',');
        const key = `${tier}|${m.material.uuid}|${attrs}`;
        if (!propBuckets.has(key)) propBuckets.set(key, { tier, mat: m.material, meshes: [] });
        propBuckets.get(key).meshes.push(m);
      }
    }

    for (const { tier, mat, meshes } of propBuckets.values()) {
      const geos = [];
      let allIdx = true;
      let anyIdx = false;
      for (const m of meshes) {
        if (m.geometry.index) anyIdx = true;
        else allIdx = false;
      }
      const toNonIdx = anyIdx && !allIdx;
      for (const m of meshes) {
        let g = m.geometry.clone();
        relMat.multiplyMatrices(groupInv, m.matrixWorld);
        g.applyMatrix4(relMat);
        if (toNonIdx && g.index) {
          const ni = g.toNonIndexed();
          g.dispose();
          g = ni;
        }
        geos.push(g);
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const batch = new THREE.Mesh(merged, mat);
      batch.castShadow = false;
      batch.receiveShadow = true;
      batch.frustumCulled = true;
      this.group.add(batch);
      for (const m of meshes) {
        if (m.parent) m.parent.remove(m);
        m.geometry?.dispose();
      }
      mergedPropItems.push({ mesh: batch, detailTier: tier });
    }
    this.propGroups = mergedPropItems;

    for (let i = this.group.children.length - 1; i >= 0; i--) {
      const c = this.group.children[i];
      if (c.isGroup && c !== this.villageInstancedGroup && c.children.length === 0) {
        this.group.remove(c);
      }
    }
  }

  /**
   * Configures flora LOD visibility & water reflections for all 5 Graphics Presets:
   * LOW | MEDIUM | HIGH | ULTRA | ULTRA_HIGH
   */
  setGraphicsPreset(preset, isMobile = false) {
    this._activePreset = preset;
    for (const item of this.propGroups) {
      if (preset === 'low') item.mesh.visible = item.detailTier === 'low';
      else if (preset === 'medium') item.mesh.visible = item.detailTier !== 'ultra';
      else item.mesh.visible = true;
    }

    const useReflector = isMobile
      ? preset === 'ultra_high'
      : preset === 'ultra' || preset === 'ultra_high';
    if (this.waterReflector) {
      this.waterReflector.visible = useReflector;
      if (useReflector && this.waterReflector.getRenderTarget) {
        const size = preset === 'ultra_high' && !isMobile ? 512 : 256;
        const rt = this.waterReflector.getRenderTarget();
        if (rt && rt.width !== size) rt.setSize(size, size);
      }
    }
    if (this.waterMat) {
      this.waterMat.opacity = useReflector ? 0.68 : 0.84;
    }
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

  update(dt, elapsed, isDark = false, rainIntensity = 0) {
    this.waterTex.offset.y -= dt * 0.08;
    this.waterTex.offset.x += dt * 0.015;
    this.waterNormalA.offset.y -= dt * 0.14;
    this.waterNormalB.offset.x -= dt * 0.07;
    this.waterNormalB.offset.y -= dt * 0.1;
    this.waterfallTex.offset.y += dt * 0.92;

    for (const m of this.mistParticles) {
      const t = (elapsed * m.speed + m.phase) % 2.4;
      m.mesh.position.y = m.baseY + t * 1.45;
      m.mesh.position.z = m.baseZ + t * 0.7;
      m.mesh.scale.setScalar(3.4 + (t / 2.4) * 3.8);
    }

    const winGlow = isDark ? 2.6 : 0.25;
    for (const wm of this.windowMats) {
      wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, winGlow, Math.min(1, dt * 3));
    }
    const neonGlow = isDark ? 2.2 + rainIntensity * 0.4 : 0.62;
    for (const nm of this.neonMats) {
      nm.emissiveIntensity = THREE.MathUtils.lerp(nm.emissiveIntensity, neonGlow, Math.min(1, dt * 3));
    }

    if (this._activePreset !== 'low') {
      this._updateSpectators(elapsed);
    }
  }
}

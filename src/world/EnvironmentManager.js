import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_LEVEL, LAKE_CENTER, getRiverCenterZ, createWoodTexture } from '../physics/Terrain.js';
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

/**
 * Generates a tileable water color variation texture blended with dual-scrolling normal ripples.
 */
function createWaterTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0f5668';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 80; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 16 + Math.random() * 44;
    const h = 4 + Math.random() * 9;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(65, 168, 188, 0.16)' : 'rgba(6, 38, 52, 0.24)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a vertical foaming waterfall ribbon texture.
 */
function createWaterfallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(145, 225, 245, 0.25)');
  grad.addColorStop(0.5, 'rgba(240, 251, 255, 0.94)');
  grad.addColorStop(1, 'rgba(145, 225, 245, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 256;
    const len = 28 + Math.random() * 78;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.65)' : 'rgba(175, 232, 248, 0.35)';
    ctx.fillRect(x, y, 2 + Math.random() * 5, len);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a directional wooden trail signpost texture.
 */
function createSignTexture(title, arrow = '→') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3b2b1d';
  ctx.fillRect(0, 0, 256, 72);
  ctx.strokeStyle = '#e59a28';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 66);

  ctx.fillStyle = '#f7f4ee';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${title} ${arrow}`, 128, 36, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Manages open-world architectural landmarks and realistic PBR biome props:
 * normal-mapped reflective water, cliffside waterfall with soft mist sprites,
 * weathered wooden bridges, rocky mountain tunnel, village cabins, signposts,
 * and textured organic flora/rocks.
 */
export class EnvironmentManager {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../physics/PhysicsWorld.js').PhysicsWorld} physicsWorld
   * @param {import('../physics/Terrain.js').Terrain} terrain
   */
  constructor(scene, physicsWorld, terrain) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bridges = [];
    this.tunnels = [];
    this.windowMats = [];
    this.tunnelLampLights = [];
    this.mistParticles = [];
    this.propGroups = [];

    this.woodTex = createWoodTexture();
    this.woodPbr = createWoodPbrSet();
    this.rockPbr = createRockPbrSet();
    this.barkPbr = createBarkPbrSet();
    this.foliageBump = createFoliageBumpMap();
    this.softSprite = createSoftParticleTexture();
    this.asphaltPbr = createAsphaltPbrSet(1, 7);
    this.waterTex = createWaterTexture();
    this.waterNormalA = createWaterNormalMap(18, 12);
    this.waterNormalB = createWaterNormalMap(12, 18);
    this.waterfallTex = createWaterfallTexture();

    this.neonMats = [];
    this.stringBulbMat = null;
    this.roadReflector = null;
    this.asphaltOverlayMat = null;
    this.spectatorTorsos = null;
    this.spectatorHeads = null;
    this.spectatorBaseData = [];
    this.villageInstancedGroup = new THREE.Group();
    this.group.add(this.villageInstancedGroup);

    this._buildWaterBodies();
    this._buildWaterfall();
    this._buildBridges();
    this._buildMountainTunnel();
    this._buildWetAsphaltAndReflections();
    this._buildVillageHub();
    this._buildInstancedVillageProps();
    this._buildZoneSignposts();
    this._buildBiomeRocksAndFlora();
    this._optimizeAndMergeStaticProps();
  }

  _buildWaterBodies() {
    this.waterMat = new THREE.MeshPhysicalMaterial({
      color: '#196e82',
      map: this.waterTex,
      normalMap: this.waterNormalA,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.06,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.15,
      transparent: true,
      opacity: 0.82,
    });

    // Secondary counter-scrolling shimmer layer for realistic intersecting water ripples
    this.waterSheenMat = new THREE.MeshPhysicalMaterial({
      color: '#4ea9be',
      normalMap: this.waterNormalB,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.04,
      metalness: 0.25,
      envMapIntensity: 2.4,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });

    const riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(235, 110), this.waterMat);
    riverPlane.rotation.x = -Math.PI / 2;
    riverPlane.position.set(78, WATER_LEVEL, -62);
    riverPlane.receiveShadow = true;
    this.group.add(riverPlane);

    const riverSheen = new THREE.Mesh(new THREE.PlaneGeometry(235, 110), this.waterSheenMat);
    riverSheen.rotation.x = -Math.PI / 2;
    riverSheen.position.set(78, WATER_LEVEL + 0.015, -62);
    this.group.add(riverSheen);

    // Scenic SE lake disc with high-gloss Fresnel sky reflection
    const lakeDisc = new THREE.Mesh(new THREE.CircleGeometry(LAKE_CENTER.rx * 1.12, 48), this.waterMat);
    lakeDisc.rotation.x = -Math.PI / 2;
    lakeDisc.scale.set(1, LAKE_CENTER.rz / LAKE_CENTER.rx, 1);
    lakeDisc.position.set(LAKE_CENTER.x, WATER_LEVEL + 0.02, LAKE_CENTER.z);
    this.group.add(lakeDisc);
  }

  _buildWaterfall() {
    const wfGroup = new THREE.Group();
    // Plunges down the dramatic cliffside at the east edge of the SE Lake
    wfGroup.position.set(114, WATER_LEVEL + 7.6, -66);
    wfGroup.rotation.y = -Math.PI / 2 - 0.08;

    const sheetGeo = new THREE.PlaneGeometry(11.5, 16.5);
    const sheetMat = new THREE.MeshBasicMaterial({
      map: this.waterfallTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const sheet = new THREE.Mesh(sheetGeo, sheetMat);
    sheet.rotation.x = -0.14;
    wfGroup.add(sheet);

    // Side rock framing ledges around waterfall crest
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#6b655c',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.35,
      roughness: 0.92,
      metalness: 0.04,
    });
    for (const sx of [-7.0, 7.0]) {
      const flank = new THREE.Mesh(new THREE.DodecahedronGeometry(4.5, 1), rockMat);
      flank.position.set(sx, 2.2, -1.8);
      flank.scale.set(1.1, 2.2, 1.0);
      flank.castShadow = true;
      flank.receiveShadow = true;
      wfGroup.add(flank);
    }

    this.group.add(wfGroup);

    // Soft rising spray mist sprites at the base of the waterfall (no blocky cubes!)
    const mistMat = new THREE.SpriteMaterial({
      map: this.softSprite,
      color: '#e8f7fc',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (let i = 0; i < 16; i++) {
      const puff = new THREE.Sprite(mistMat);
      const basePos = new THREE.Vector3(
        112.5 + (Math.random() - 0.5) * 3.8,
        WATER_LEVEL + 0.6 + Math.random() * 2.8,
        -66 + (Math.random() - 0.5) * 11
      );
      puff.position.copy(basePos);
      puff.scale.setScalar(4.2);
      this.group.add(puff);
      this.mistParticles.push({
        mesh: puff,
        baseX: basePos.x,
        baseZ: basePos.z,
        phase: Math.random() * Math.PI * 2,
        speed: 0.75 + Math.random() * 0.65,
      });
    }
  }

  _addBridge({ x, z, width = 7.4, length = 26, yaw = 0 }) {
    this.bridges.push({ x, z, width, length, yaw });
    const deckY = WATER_LEVEL + 1.35;
    const thickness = 0.65;

    const group = new THREE.Group();
    group.position.set(x, deckY, z);
    group.rotation.y = yaw;

    const deckMat = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#3b3f44', roughness: 0.5, metalness: 0.55 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.9 });

    // Main horizontal deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, length), deckMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Side guardrails & posts
    for (const side of [-1, 1]) {
      const railX = side * (width / 2 - 0.16);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.92, length), postMat);
      rail.position.set(railX, 0.68, 0);
      rail.castShadow = true;
      group.add(rail);

      for (const pz of [-length * 0.42, 0, length * 0.42]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 3.2, 8), steelMat);
        piling.position.set(railX, -1.6, pz);
        group.add(piling);
      }
    }

    // Approach ramps on both ends so tires glide smoothly onto the bridge deck
    const rampLen = 9.0;
    const rampAngle = 0.17;
    const rampGeo = new THREE.BoxGeometry(width, thickness, rampLen);
    for (const dir of [-1, 1]) {
      const rMesh = new THREE.Mesh(rampGeo, deckMat);
      const offsetZ = dir * (length / 2 + Math.cos(rampAngle) * (rampLen / 2) - 0.15);
      const offsetY = -Math.sin(rampAngle) * (rampLen / 2) + 0.02;
      rMesh.position.set(0, offsetY, offsetZ);
      rMesh.rotation.x = dir * rampAngle;
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      group.add(rMesh);

      const rBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      rBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, rampLen / 2)));
      const localPos = new THREE.Vector3(0, offsetY, offsetZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      rBody.position.set(x + localPos.x, deckY + localPos.y, z + localPos.z);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * rampAngle, yaw, 0, 'YXZ'));
      rBody.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(rBody);
    }

    this.group.add(group);

    // Main bridge deck collider + forgiving guardrail colliders
    const deckBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
    deckBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
    deckBody.position.set(x, deckY, z);
    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    deckBody.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
    this.physicsWorld.addBody(deckBody);

    for (const side of [-1, 1]) {
      const guard = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      guard.addShape(new CANNON.Box(new CANNON.Vec3(0.22, 0.7, length / 2)));
      const offset = new THREE.Vector3(side * (width / 2 - 0.16), 0.75, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw
      );
      guard.position.set(x + offset.x, deckY + offset.y, z + offset.z);
      guard.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
      this.physicsWorld.addBody(guard);
    }
  }

  _addSnowBridge({ x, z, width = 7.4, length = 19, yaw = 0 }) {
    this.bridges.push({ x, z, width, length, yaw, snowy: true });
    const baseY = this.terrain.getHeightAt(x, z);
    const deckY = baseY + 1.15;
    const thickness = 0.6;

    const group = new THREE.Group();
    group.position.set(x, deckY, z);
    group.rotation.y = yaw;

    const deckMat = new THREE.MeshStandardMaterial({ color: '#d7e5ee', roughness: 0.45, metalness: 0.08 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5c4b3c', roughness: 0.85 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, length), deckMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, length), woodMat);
      rail.position.set(side * (width / 2 - 0.16), 0.62, 0);
      rail.castShadow = true;
      group.add(rail);
    }

    const rampLen = 6.5;
    const rampAngle = 0.19;
    const qDeck = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    for (const dir of [-1, 1]) {
      const offsetZ = dir * (length / 2 + Math.cos(rampAngle) * (rampLen / 2) - 0.12);
      const offsetY = -Math.sin(rampAngle) * (rampLen / 2) + 0.02;
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, rampLen), deckMat);
      rMesh.position.set(0, offsetY, offsetZ);
      rMesh.rotation.x = dir * rampAngle;
      rMesh.castShadow = true;
      rMesh.receiveShadow = true;
      group.add(rMesh);

      const rBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      rBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, rampLen / 2)));
      const lp = new THREE.Vector3(0, offsetY, offsetZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      rBody.position.set(x + lp.x, deckY + lp.y, z + lp.z);
      const qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * rampAngle, yaw, 0, 'YXZ'));
      rBody.quaternion.set(qr.x, qr.y, qr.z, qr.w);
      this.physicsWorld.addBody(rBody);
    }

    this.group.add(group);

    const deckBody = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
    deckBody.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, length / 2)));
    deckBody.position.set(x, deckY, z);
    deckBody.quaternion.set(qDeck.x, qDeck.y, qDeck.z, qDeck.w);
    this.physicsWorld.addBody(deckBody);
  }

  _addBrokenBridge({ x, z, width = 7.2, yaw = 0.72 }) {
    this.bridges.push({ x, z, width, length: 24, yaw, broken: true });
    const baseY = this.terrain.getHeightAt(x, z);
    const deckMat = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.88 });
    const warnMat = new THREE.MeshStandardMaterial({ color: '#e59a28', roughness: 0.5 });

    const group = new THREE.Group();
    group.position.set(x, baseY, z);
    group.rotation.y = yaw;

    // Two split angled halves creating an exciting jumpable gap over muddy jungle earth
    const halfLen = 9.2;
    const tilt = 0.16;
    const thickness = 0.65;
    for (const dir of [-1, 1]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, halfLen), deckMat);
      const offZ = dir * 7.2;
      const offY = 0.62;
      mesh.position.set(0, offY, offZ);
      mesh.rotation.x = dir * tilt;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(width, 0.2, 0.35), warnMat);
      stripe.position.set(0, 0.42, -dir * (halfLen / 2 - 0.25));
      mesh.add(stripe);

      const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.ramp });
      body.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, thickness / 2, halfLen / 2)));
      const lp = new THREE.Vector3(0, offY, offZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      body.position.set(x + lp.x, baseY + lp.y, z + lp.z);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(dir * tilt, yaw, 0, 'YXZ'));
      body.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(body);
    }

    // Scattered broken timber planks in the collapsed center gap
    for (let i = 0; i < 4; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.18, 0.85), deckMat);
      plank.position.set((i - 1.5) * 0.45, 0.1, (i - 1.5) * 1.1);
      plank.rotation.y = (i - 1.5) * 0.45;
      group.add(plank);
    }

    this.group.add(group);
  }

  _buildBridges() {
    // Bridge 1: Main North-South Village Spine Road over the river
    this._addBridge({ x: 0, z: getRiverCenterZ(0), width: 7.8, length: 28, yaw: 0 });
    // Bridge 2: East River Crossing heading toward the scenic Lake & Waterfall
    this._addBridge({ x: 42, z: getRiverCenterZ(42), width: 7.2, length: 26, yaw: 0.18 });
    // Level 2: Two frost-dusted Snow Bridges across the Snow Peak zone
    this._addSnowBridge({ x: 58, z: 104, width: 7.4, length: 18, yaw: 0.65 });
    this._addSnowBridge({ x: 98, z: 112, width: 7.4, length: 20, yaw: 0.95 });
    // Level 3: Broken Jungle Bridge (jumpable split ramp gap!)
    this._addBrokenBridge({ x: -58, z: -82, width: 7.2, yaw: 0.72 });
  }

  _buildMountainTunnel() {
    const tx = -80;
    const tz = 62;
    const yaw = 0.68; // Aligned along the NW mountain ring road
    const baseY = this.terrain.getHeightAt(tx, tz) - 0.4;
    const length = 26;
    const radius = 5.4;

    this.tunnels.push({ x: tx, z: tz, length, width: radius * 2, yaw });

    const tunnel = new THREE.Group();
    tunnel.position.set(tx, baseY, tz);
    tunnel.rotation.y = yaw;

    // Arched concrete tunnel shell
    const shellGeo = new THREE.CylinderGeometry(radius, radius, length, 20, 1, true, 0, Math.PI);
    shellGeo.rotateZ(Math.PI / 2);
    shellGeo.rotateY(Math.PI / 2);
    const shellMat = new THREE.MeshStandardMaterial({
      color: '#4e5052',
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.position.y = 1.6;
    shell.castShadow = true;
    shell.receiveShadow = true;
    tunnel.add(shell);

    // Rocky ridge mound covering the top of the tunnel so it blends into the mountains
    const moundMat = new THREE.MeshStandardMaterial({ color: '#6b655c', roughness: 0.95, flatShading: true });
    for (const [mx, my, mz, sx, sy, sz] of [
      [0, 6.2, 0, 14, 4.2, 16],
      [-7.4, 3.0, -4, 5.5, 5.8, 12],
      [7.4, 3.0, 4, 5.5, 5.8, 12],
    ]) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), moundMat);
      m.position.set(mx, my, mz);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      tunnel.add(m);
    }

    // Glowing amber interior ceiling strip lights (illuminate dramatically at night!)
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffcf6b' });
    for (const lz of [-8, 0, 8]) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.16, 0.45), bulbMat);
      fixture.position.set(0, 6.45, lz);
      tunnel.add(fixture);
    }
    const tunnelLight = new THREE.PointLight('#ffbb55', 22, 28, 1.3);
    tunnelLight.position.set(0, 5.6, 0);
    tunnel.add(tunnelLight);
    this.tunnelLampLights.push(tunnelLight);

    // Portal safety stripe headers
    const portalMat = new THREE.MeshStandardMaterial({ color: '#e59a28', roughness: 0.5 });
    for (const pz of [-length / 2, length / 2]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.36, 0.36), portalMat);
      bar.position.set(0, 5.3, pz);
      tunnel.add(bar);
    }

    this.group.add(tunnel);

    // Side wall colliders so the Jeep rides cleanly through the tunnel interior
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    for (const side of [-1, 1]) {
      const wall = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      wall.addShape(new CANNON.Box(new CANNON.Vec3(0.6, 3.2, length / 2)));
      const offset = new THREE.Vector3(side * (radius - 0.35), 2.5, 0).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw
      );
      wall.position.set(tx + offset.x, baseY + offset.y, tz + offset.z);
      wall.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(wall);
    }
  }

  _buildWetAsphaltAndReflections() {
    const roadW = 10.6;
    const roadL = 74;
    const roadZ = 2; // spans z = -35 .. +39 right through Village Hub & start gate!
    const roadY = this.terrain.getHeightAt(0, roadZ) + 0.055;

    // 1. Planar Reflector (toggled on High/Ultra presets for crisp wet road neon & headlight reflections)
    try {
      const refGeo = new THREE.PlaneGeometry(roadW, roadL);
      this.roadReflector = new Reflector(refGeo, {
        clipBias: 0.004,
        textureWidth: 256,
        textureHeight: 256,
        color: '#6b7784',
      });
      this.roadReflector.rotation.x = -Math.PI / 2;
      this.roadReflector.position.set(0, roadY - 0.008, roadZ);
      this.roadReflector.visible = true;
      this.group.add(this.roadReflector);
    } catch {
      this.roadReflector = null;
    }

    // 2. Cracked Wet Asphalt overlay (micro-bumped, varied wet roughness, semi-transparent so planar reflections gleam!)
    const roadGeo = new THREE.PlaneGeometry(roadW, roadL, 8, 28);
    roadGeo.rotateX(-Math.PI / 2);
    this.asphaltOverlayMat = new THREE.MeshPhysicalMaterial({
      color: '#cfd6dc',
      map: this.asphaltPbr.map,
      bumpMap: this.asphaltPbr.bumpMap,
      bumpScale: 0.24,
      normalMap: this.asphaltPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: this.asphaltPbr.roughnessMap,
      roughness: 0.84,
      metalness: 0.1,
      clearcoat: 0.35,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.72,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const roadMesh = new THREE.Mesh(roadGeo, this.asphaltOverlayMat);
    roadMesh.position.set(0, roadY + 0.005, roadZ);
    roadMesh.receiveShadow = true;
    roadMesh.name = 'WetVillageAsphaltRoad';
    this.group.add(roadMesh);
  }

  _buildVillageHub() {
    const cabinSpecs = [
      { x: -16.5, z: -10, yaw: 1.38, roof: '#7c3426', wall: '#c7a278', sign: 'CHAI & SNACKS', sub: 'OPEN 24 HRS', neon: '#ff9f1c' },
      { x: 16.8, z: -12, yaw: -1.42, roof: '#344c3c', wall: '#9eaab0', sign: '4×4 GARAGE', sub: 'TIRES · LIFT · WELD', neon: '#22d3ee' },
      { x: -17.2, z: 6, yaw: 1.48, roof: '#5e4330', wall: '#c2937b', sign: 'HILL MOTEL', sub: 'ROOMS & PARKING', neon: '#f43f5e' },
      { x: 16.5, z: 8, yaw: -1.48, roof: '#3d4856', wall: '#b8b29d', sign: 'MOUNTAIN FUEL', sub: 'DIESEL · PETROL', neon: '#4ade80' },
    ];

    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffe5a8',
      emissive: '#ffaa33',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    this.windowMats.push(winMat);

    for (const c of cabinSpecs) {
      const y = this.terrain.getHeightAt(c.x, c.z);
      const wallPbr = createPaintedWallPbrSet(c.wall);
      const wallMat = new THREE.MeshStandardMaterial({
        map: wallPbr.map,
        bumpMap: wallPbr.bumpMap,
        bumpScale: 0.28,
        roughnessMap: wallPbr.roughnessMap,
        roughness: 0.92,
        metalness: 0.03,
      });

      const hut = new THREE.Group();
      hut.position.set(c.x, y, c.z);
      hut.rotation.y = c.yaw;

      const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.8, 4.8), wallMat);
      body.position.y = 1.9;
      body.castShadow = true;
      body.receiveShadow = true;
      hut.add(body);

      // Overhanging weathered timber eaves & pitched roof
      const roofMat = new THREE.MeshStandardMaterial({
        color: c.roof,
        bumpMap: this.woodPbr.bumpMap,
        bumpScale: 0.16,
        roughness: 0.82,
      });
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.1, 2.5, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.95;
      roof.castShadow = true;
      hut.add(roof);

      // Warm lit windows on road-facing wall
      for (const wx of [-1.6, 1.6]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.14), winMat);
        win.position.set(wx, 1.95, 2.42);
        hut.add(win);
      }

      // Glowing emissive NEON signboard (blooms dramatically at night & reflects in wet asphalt!)
      const signTex = createNeonSignTexture(c.sign, c.sub, c.neon);
      const neonMat = new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      this.neonMats.push(neonMat);
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.18, 0.16), neonMat);
      signBoard.position.set(0, 3.45, 2.56);
      hut.add(signBoard);

      this.group.add(hut);

      const col = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      col.addShape(new CANNON.Box(new CANNON.Vec3(3.1, 2.2, 2.4)));
      col.position.set(c.x, y + 2.0, c.z);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.yaw, 0));
      col.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(col);
    }
  }

  /**
   * High-FPS GPU Instancing (THREE.InstancedMesh) for festive street string lights,
   * roadside market stalls, and 3D spectators along the Village/City road.
   */
  _buildInstancedVillageProps() {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    // 1. Poles + Overhead Festive String Lights (emissive glowing bulbs reflecting on wet asphalt!)
    const poleZs = [-28, -14, 0, 14, 28];
    const poleCount = poleZs.length * 2;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.55, metalness: 0.72 });
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 6.2, 8), poleMat, poleCount);
    poles.castShadow = true;
    let pIdx = 0;
    for (const z of poleZs) {
      for (const sx of [-7.4, 7.4]) {
        const y = this.terrain.getHeightAt(sx, z);
        dummy.position.set(sx, y + 3.0, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poles.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    poles.instanceMatrix.needsUpdate = true;
    this.villageInstancedGroup.add(poles);

    // 70 Instanced glowing festive bulbs draped overhead across 5 catenary spans
    const bulbsPerSpan = 14;
    const totalBulbs = poleZs.length * bulbsPerSpan;
    this.stringBulbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 8), this.stringBulbMat, totalBulbs);
    const bulbPalette = ['#ffd166', '#ff8c66', '#7ce8ff', '#fff0b8', '#ff7fb0'];
    let bIdx = 0;
    for (let s = 0; s < poleZs.length; s++) {
      const z = poleZs[s];
      const baseH = Math.max(this.terrain.getHeightAt(-7.4, z), this.terrain.getHeightAt(7.4, z)) + 5.7;
      for (let i = 0; i < bulbsPerSpan; i++) {
        const t = i / (bulbsPerSpan - 1);
        const x = THREE.MathUtils.lerp(-7.2, 7.2, t);
        const sag = Math.sin(t * Math.PI) * 1.15;
        dummy.position.set(x, baseH - sag, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bulbs.setMatrixAt(bIdx, dummy.matrix);
        color.set(bulbPalette[(s + i) % bulbPalette.length]);
        color.multiplyScalar(1.22);
        bulbs.setColorAt(bIdx, color);
        bIdx++;
      }
    }
    bulbs.instanceMatrix.needsUpdate = true;
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    this.villageInstancedGroup.add(bulbs);

    // 2. Instanced Roadside Market Stalls (outside the drivable 10.6m asphalt road)
    const stallSpecs = [
      { x: -10.2, z: -20, yaw: Math.PI / 2, awning: '#b91c1c' },
      { x: -10.2, z: -4, yaw: Math.PI / 2, awning: '#1d4ed8' },
      { x: -10.2, z: 14, yaw: Math.PI / 2, awning: '#047857' },
      { x: -10.2, z: 24, yaw: Math.PI / 2, awning: '#b45309' },
      { x: 10.2, z: -22, yaw: -Math.PI / 2, awning: '#9333ea' },
      { x: 10.2, z: -4, yaw: -Math.PI / 2, awning: '#b91c1c' },
      { x: 10.2, z: 16, yaw: -Math.PI / 2, awning: '#0f766e' },
      { x: 10.2, z: 25, yaw: -Math.PI / 2, awning: '#c2410c' },
    ];
    const counterMat = new THREE.MeshStandardMaterial({
      map: this.woodPbr.map,
      bumpMap: this.woodPbr.bumpMap,
      bumpScale: 0.14,
      roughness: 0.86,
    });
    const awningMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.05 });

    const counters = new THREE.InstancedMesh(new THREE.BoxGeometry(2.8, 0.92, 1.35), counterMat, stallSpecs.length);
    const awnings = new THREE.InstancedMesh(new THREE.BoxGeometry(3.2, 0.12, 2.0), awningMat, stallSpecs.length);
    counters.castShadow = counters.receiveShadow = true;
    awnings.castShadow = true;

    stallSpecs.forEach((st, idx) => {
      const y = this.terrain.getHeightAt(st.x, st.z);
      dummy.position.set(st.x, y + 0.46, st.z);
      dummy.rotation.set(0, st.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      counters.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(st.x, y + 2.55, st.z);
      dummy.rotation.set(0.18, st.yaw, 0);
      dummy.updateMatrix();
      awnings.setMatrixAt(idx, dummy.matrix);
      awnings.setColorAt(idx, color.set(st.awning));
    });
    counters.instanceMatrix.needsUpdate = true;
    awnings.instanceMatrix.needsUpdate = true;
    if (awnings.instanceColor) awnings.instanceColor.needsUpdate = true;
    this.villageInstancedGroup.add(counters, awnings);

    // 3. Complete Proportioned GPU-Instanced 3D Roadside Humans (head, eyes, nose, mouth, hair/cap, neck, torso, arms, hands, legs, shoes)
    const specCount = 16;
    const shirtMat = new THREE.MeshStandardMaterial({ roughness: 0.78 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.88 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d29c72', roughness: 0.65 });
    const hairMat = new THREE.MeshStandardMaterial({ roughness: 0.82 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#8f4739', roughness: 0.65 });

    this.npcParts = {
      leftLegs: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 10), pantsMat, specCount),
      rightLegs: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 10), pantsMat, specCount),
      leftShoes: new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat, specCount),
      rightShoes: new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.09, 0.24), shoeMat, specCount),
      torsos: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.21, 0.36, 8, 12), shirtMat, specCount),
      leftArms: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 10), shirtMat, specCount),
      rightArms: new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 10), shirtMat, specCount),
      leftHands: new THREE.InstancedMesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat, specCount),
      rightHands: new THREE.InstancedMesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat, specCount),
      necks: new THREE.InstancedMesh(new THREE.CylinderGeometry(0.064, 0.072, 0.14, 10), skinMat, specCount),
      heads: new THREE.InstancedMesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat, specCount),
      hairs: new THREE.InstancedMesh(new THREE.SphereGeometry(0.162, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, specCount),
      leftEyes: new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 8, 6), eyeMat, specCount),
      rightEyes: new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 8, 6), eyeMat, specCount),
      noses: new THREE.InstancedMesh(new THREE.ConeGeometry(0.024, 0.06, 6).rotateX(Math.PI / 2), skinMat, specCount),
      mouths: new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.018, 0.02), mouthMat, specCount),
    };
    this.npcParts.torsos.castShadow = true;
    this.npcParts.heads.castShadow = true;
    this.npcParts.leftLegs.castShadow = true;
    this.npcParts.rightLegs.castShadow = true;

    const outfits = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#eab308', '#475569'];
    const hairColors = ['#1c1917', '#3f2e21', '#27272a', '#d96c1f', '#1d4ed8', '#573b26'];
    const skinTones = ['#d8a682', '#c68d65', '#e4ba98', '#a6724c'];
    const rng = createRng(9091);
    for (let i = 0; i < specCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const sx = side * (6.8 + rng() * 1.9);
      const sz = -26 + (i / specCount) * 52 + (rng() - 0.5) * 2.5;
      const sy = this.terrain.getHeightAt(sx, sz);
      this.spectatorBaseData.push({
        x: sx,
        y: sy,
        z: sz,
        yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2,
        phase: rng() * Math.PI * 2,
        waver: i % 3 === 0,
        scale: 0.94 + rng() * 0.14,
      });
      this.npcParts.torsos.setColorAt(i, color.set(outfits[i % outfits.length]));
      this.npcParts.leftArms.setColorAt(i, color.set(outfits[i % outfits.length]));
      this.npcParts.rightArms.setColorAt(i, color.set(outfits[i % outfits.length]));
      this.npcParts.hairs.setColorAt(i, color.set(hairColors[i % hairColors.length]));
      this.npcParts.heads.setColorAt(i, color.set(skinTones[i % skinTones.length]));
      this.npcParts.necks.setColorAt(i, color.set(skinTones[i % skinTones.length]));
      this.npcParts.leftHands.setColorAt(i, color.set(skinTones[i % skinTones.length]));
      this.npcParts.rightHands.setColorAt(i, color.set(skinTones[i % skinTones.length]));
      this.npcParts.noses.setColorAt(i, color.set(skinTones[i % skinTones.length]));
    }
    for (const part of Object.values(this.npcParts)) {
      if (part.instanceColor) part.instanceColor.needsUpdate = true;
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
    const localPos = new THREE.Vector3();

    const setPart = (mesh, idx, d, lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
      const s = d.scale;
      localPos.set(lx * s, ly * s, lz * s).applyAxisAngle(up, d.yaw);
      dummy.position.set(d.x + localPos.x, d.y + localPos.y, d.z + localPos.z);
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
      const headLook = Math.sin(elapsed * 0.9 + d.phase) * 0.24;
      const waveAngle = d.waver ? -2.35 + Math.sin(elapsed * 5.2 + d.phase) * 0.34 : -0.14;
      const leftArmSwing = Math.sin(elapsed * 1.6 + d.phase) * 0.08;

      // Grounded legs + shoes
      setPart(parts.leftLegs, i, d, -0.115, 0.43, 0);
      setPart(parts.rightLegs, i, d, 0.115, 0.43, 0);
      setPart(parts.leftShoes, i, d, -0.115, 0.045, 0.055);
      setPart(parts.rightShoes, i, d, 0.115, 0.045, 0.055);

      // Torso (subtle breathing scale/lift)
      setPart(parts.torsos, i, d, 0, 1.08 + breathe * 0.5, 0, 0, 0, 0, 1.06, 1.0 + breathe * 0.4, 0.72);

      // Left arm (relaxed) & Right arm (waves gently on every 3rd villager)
      setPart(parts.leftArms, i, d, -0.275, 1.06 + breathe * 0.5, leftArmSwing * 0.05, leftArmSwing, 0, -0.14);
      setPart(parts.leftHands, i, d, -0.315, 0.78 + breathe * 0.5, leftArmSwing * 0.12);

      if (d.waver) {
        const handX = 0.28 + Math.sin(-waveAngle) * 0.28;
        const handY = 1.32 + Math.cos(-waveAngle) * 0.24;
        setPart(parts.rightArms, i, d, 0.28 + Math.sin(-waveAngle) * 0.14, 1.31 + Math.cos(-waveAngle) * 0.12, 0.04, 0, 0, waveAngle);
        setPart(parts.rightHands, i, d, handX, handY, 0.06);
      } else {
        setPart(parts.rightArms, i, d, 0.275, 1.06 + breathe * 0.5, -leftArmSwing * 0.05, -leftArmSwing, 0, 0.14);
        setPart(parts.rightHands, i, d, 0.315, 0.78 + breathe * 0.5, -leftArmSwing * 0.12);
      }

      // Neck & sculpted Head with looking animation
      const hy = 1.56 + breathe;
      setPart(parts.necks, i, d, 0, 1.39 + breathe * 0.7, 0);
      setPart(parts.heads, i, d, 0, hy, 0, 0, headLook, 0, 0.94, 1.06, 0.98);
      setPart(parts.hairs, i, d, 0, hy + 0.02, -0.01, -0.14, headLook, 0, 0.97, 1.05, 1.0);

      // Facial features rotated cleanly with headLook
      const sinL = Math.sin(headLook);
      const cosL = Math.cos(headLook);
      const facePt = (fx, fy, fz) => [fx * cosL + fz * sinL, hy + fy, -fx * sinL + fz * cosL];

      const [lex, ley, lez] = facePt(-0.052, 0.022, 0.138);
      const [rex, rey, rez] = facePt(0.052, 0.022, 0.138);
      const [nx, ny, nz] = facePt(0, -0.015, 0.16);
      const [mx, my, mz] = facePt(0, -0.062, 0.14);

      setPart(parts.leftEyes, i, d, lex, ley, lez, 0, headLook, 0);
      setPart(parts.rightEyes, i, d, rex, rey, rez, 0, headLook, 0);
      setPart(parts.noses, i, d, nx, ny, nz, 0, headLook, 0);
      setPart(parts.mouths, i, d, mx, my, mz, 0, headLook, 0);
    }

    for (const part of Object.values(parts)) {
      part.instanceMatrix.needsUpdate = true;
    }
  }

  _buildZoneSignposts() {
    const signs = [
      { x: 10, z: 18, yaw: -0.5, label: 'SNOW PEAK', arrow: '↗' },
      { x: -12, z: 18, yaw: 0.5, label: 'MOUNTAINS', arrow: '↖' },
      { x: -12, z: -18, yaw: Math.PI - 0.5, label: 'JUNGLE', arrow: '↙' },
      { x: 12, z: -22, yaw: Math.PI + 0.45, label: 'RIVER & LAKE', arrow: '↘' },
      { x: 24, z: 1, yaw: Math.PI / 2, label: 'DESERT DUNES', arrow: '→' },
    ];
    const postMat = new THREE.MeshStandardMaterial({ color: '#4d3724', roughness: 0.9 });
    for (const s of signs) {
      const y = this.terrain.getHeightAt(s.x, s.z);
      const g = new THREE.Group();
      g.position.set(s.x, y, s.z);
      g.rotation.y = s.yaw;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 6), postMat);
      post.position.y = 1.3;
      post.castShadow = true;
      g.add(post);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.72, 0.1),
        new THREE.MeshStandardMaterial({ map: createSignTexture(s.label, s.arrow), roughness: 0.65 })
      );
      board.position.y = 2.4;
      board.castShadow = true;
      g.add(board);
      this.group.add(g);
    }
  }

  _buildBiomeRocksAndFlora() {
    const rng = createRng(7331);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#7a5d42',
      map: this.barkPbr.map,
      bumpMap: this.barkPbr.bumpMap,
      bumpScale: 0.22,
      roughness: 0.94,
    });
    const pineMat = new THREE.MeshStandardMaterial({
      color: '#254a2d',
      bumpMap: this.foliageBump,
      bumpScale: 0.25,
      roughness: 0.88,
    });
    const snowPineMat = new THREE.MeshStandardMaterial({
      color: '#2f4d41',
      bumpMap: this.foliageBump,
      bumpScale: 0.22,
      roughness: 0.86,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: '#e5eef4',
      bumpMap: this.foliageBump,
      bumpScale: 0.14,
      roughness: 0.68,
      envMapIntensity: 0.95,
    });
    const jungleMat = new THREE.MeshStandardMaterial({
      color: '#1b5a29',
      bumpMap: this.foliageBump,
      bumpScale: 0.28,
      roughness: 0.84,
    });
    const palmMat = new THREE.MeshStandardMaterial({
      color: '#347337',
      bumpMap: this.foliageBump,
      bumpScale: 0.18,
      roughness: 0.8,
    });
    const cactusMat = new THREE.MeshStandardMaterial({
      color: '#3f6e3c',
      bumpMap: this.barkPbr.bumpMap,
      bumpScale: 0.16,
      roughness: 0.84,
    });
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#7a746c',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.35,
      roughness: 0.92,
      metalness: 0.04,
    });
    const mossyRockMat = new THREE.MeshStandardMaterial({
      color: '#56644c',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.35,
      roughness: 0.9,
      metalness: 0.03,
    });
    const desertRockMat = new THREE.MeshStandardMaterial({
      color: '#b46f48',
      map: this.rockPbr.map,
      bumpMap: this.rockPbr.bumpMap,
      bumpScale: 0.38,
      roughness: 0.9,
      metalness: 0.04,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 2.4, 8);
    const cactusStemGeo = new THREE.CylinderGeometry(0.28, 0.32, 3.8, 10);
    const cactusArmGeo = new THREE.CylinderGeometry(0.2, 0.22, 1.5, 8);
    const cone1 = new THREE.ConeGeometry(2.0, 3.0, 12);
    const cone2 = new THREE.ConeGeometry(1.5, 2.6, 12);
    const cone3 = new THREE.ConeGeometry(1.0, 2.0, 10);
    const jungleCrown = new THREE.DodecahedronGeometry(2.3, 1);
    const rockGeo = new THREE.DodecahedronGeometry(1, 1);

    // Rocks (with selective physical colliders so the map feels rugged but fair)
    let rocksPlaced = 0;
    for (let i = 0; i < 180 && rocksPlaced < 105; i++) {
      const x = (rng() - 0.5) * 340;
      const z = (rng() - 0.5) * 340;
      if (Math.hypot(x, z) < 28) continue;
      if (this.terrain.getTrailFactor(x, z) > 0.35) continue;
      if (this.terrain.getWaterDepth(x, z) > 0.15) continue;
      if (Math.hypot(x - (-80), z - 62) < 20) continue;

      const y = this.terrain.getHeightAt(x, z);
      const zone = this.terrain.getZoneAt(x, z);
      const scale = (zone === 'MOUNTAINS' || zone === 'DESERT' ? 1.25 : 0.8) + rng() * 1.65;
      const mat = zone === 'JUNGLE' ? mossyRockMat : zone === 'DESERT' ? desertRockMat : rockMat;
      const mesh = new THREE.Mesh(rockGeo, mat);
      mesh.scale.set(scale * (0.9 + rng() * 0.4), scale * (0.55 + rng() * 0.4), scale * (0.9 + rng() * 0.4));
      mesh.position.set(x, y + scale * 0.28, z);
      mesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      this.group.add(mesh);
      this.propGroups.push({ mesh, detailTier: rocksPlaced > 60 ? 'high' : 'low' });

      if (rocksPlaced < 60) {
        const body = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
        body.addShape(new CANNON.Sphere(scale * 0.72));
        body.position.set(x, y + scale * 0.28, z);
        this.physicsWorld.addBody(body);
      }
      rocksPlaced++;
    }

    // Biome-specific flora (Desert cacti, Snow pines, Jungle palms/canopy, Alpine conifers)
    let treesPlaced = 0;
    for (let i = 0; i < 460 && treesPlaced < 245; i++) {
      const x = (rng() - 0.5) * 340;
      const z = (rng() - 0.5) * 340;
      if (Math.hypot(x, z) < 28) continue;
      if (Math.abs(x + 2) < 12 && z > 8 && z < 78) continue;
      if (this.terrain.getTrailFactor(x, z) > 0.32) continue;
      if (this.terrain.getWaterDepth(x, z) > 0.08) continue;
      if (this.terrain.getMudFactor(x, z) > 0.15) continue;
      if (this.terrain.getIceFactor(x, z) > 0.2) continue;
      if (Math.hypot(x - (-80), z - 62) < 22) continue;

      const y = this.terrain.getHeightAt(x, z);
      const zone = this.terrain.getZoneAt(x, z);
      const scale = 0.85 + rng() * 0.85;
      const tree = new THREE.Group();
      tree.position.set(x, y, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = rng() * Math.PI * 2;

      if (zone === 'DESERT') {
        // Iconic multi-arm Saguaro cactus
        const stem = new THREE.Mesh(cactusStemGeo, cactusMat);
        stem.position.y = 1.85;
        stem.castShadow = true;
        tree.add(stem);

        const arm1 = new THREE.Mesh(cactusArmGeo, cactusMat);
        arm1.position.set(0.65, 2.35, 0);
        arm1.rotation.z = -0.3;
        arm1.castShadow = true;
        tree.add(arm1);
        const bridge1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.36, 0.36), cactusMat);
        bridge1.position.set(0.32, 1.8, 0);
        tree.add(bridge1);

        if (rng() > 0.3) {
          const arm2 = new THREE.Mesh(cactusArmGeo, cactusMat);
          arm2.position.set(-0.62, 1.95, 0);
          arm2.rotation.z = 0.3;
          arm2.scale.y = 0.85;
          arm2.castShadow = true;
          tree.add(arm2);
          const bridge2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.34, 0.34), cactusMat);
          bridge2.position.set(-0.3, 1.48, 0);
          tree.add(bridge2);
        }
      } else if (zone === 'JUNGLE') {
        const isPalm = rng() > 0.45;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.scale.set(0.85, isPalm ? 2.2 : 1.7, 0.85);
        trunk.position.y = isPalm ? 2.4 : 1.8;
        trunk.castShadow = true;
        tree.add(trunk);

        if (isPalm) {
          for (let f = 0; f < 5; f++) {
            const frond = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 3.2), palmMat);
            const ang = (f / 5) * Math.PI * 2;
            frond.position.set(Math.sin(ang) * 1.1, 4.9, Math.cos(ang) * 1.1);
            frond.rotation.y = ang;
            frond.rotation.x = 0.35;
            frond.castShadow = true;
            tree.add(frond);
          }
        } else {
          const crown = new THREE.Mesh(jungleCrown, jungleMat);
          crown.position.y = 4.6;
          crown.scale.set(1.2, 0.85, 1.2);
          crown.castShadow = true;
          tree.add(crown);
        }
      } else {
        const isSnow = zone === 'SNOW PEAK';
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        tree.add(trunk);

        const mat = isSnow ? snowPineMat : pineMat;
        const t1 = new THREE.Mesh(cone1, mat);
        t1.position.y = 2.9;
        t1.castShadow = true;
        tree.add(t1);
        const t2 = new THREE.Mesh(cone2, mat);
        t2.position.y = 4.5;
        t2.castShadow = true;
        tree.add(t2);
        const t3 = new THREE.Mesh(cone3, isSnow ? snowCapMat : mat);
        t3.position.y = 5.8;
        t3.castShadow = true;
        tree.add(t3);
      }

      this.group.add(tree);
      this.propGroups.push({
        mesh: tree,
        detailTier: treesPlaced < 120 ? 'low' : treesPlaced < 185 ? 'high' : 'ultra',
      });
      treesPlaced++;
    }
  }

  /**
   * Disables expensive shadow casting on small roadside props, trees, and NPCs,
   * and merges static geometries sharing the same material via BufferGeometryUtils.mergeGeometries
   * to slash GPU draw calls by ~80% for smooth 60 FPS mobile performance.
   */
  _optimizeAndMergeStaticProps() {
    this.group.updateMatrixWorld(true);
    const groupInv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const relMat = new THREE.Matrix4();

    // 1. Disable shadow casting on all instanced NPC parts (keeps shadow pass lean)
    if (this.npcParts) {
      for (const part of Object.values(this.npcParts)) {
        part.castShadow = false;
      }
    }
    if (this.villageInstancedGroup) {
      this.villageInstancedGroup.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) o.castShadow = false;
      });
    }

    // 2. Disable shadow casting on all trees, cacti, palms & small rocks, then merge by (detailTier, material)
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
        if (!propBuckets.has(key)) {
          propBuckets.set(key, { tier, mat: m.material, meshes: [] });
        }
        propBuckets.get(key).meshes.push(m);
      }
    }

    const mergeBucket = (mat, meshes, parent, receiveShadow = true) => {
      if (meshes.length === 0) return null;
      const geos = [];
      let allIndexed = true;
      let anyIndexed = false;
      for (const m of meshes) {
        if (m.geometry.index) anyIndexed = true;
        else allIndexed = false;
      }
      const toNonIdx = anyIndexed && !allIndexed;

      for (const m of meshes) {
        let g = m.geometry.clone();
        relMat.multiplyMatrices(groupInv, m.matrixWorld);
        g.applyMatrix4(relMat);
        if (toNonIdx && g.index) {
          const non = g.toNonIndexed();
          g.dispose();
          g = non;
        }
        geos.push(g);
      }
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) return null;

      const batch = new THREE.Mesh(merged, mat);
      batch.castShadow = false;
      batch.receiveShadow = receiveShadow;
      batch.frustumCulled = true;
      parent.add(batch);

      for (const m of meshes) {
        if (m.parent) m.parent.remove(m);
        m.geometry?.dispose();
      }
      return batch;
    };

    for (const { tier, mat, meshes } of propBuckets.values()) {
      const batch = mergeBucket(mat, meshes, this.group, true);
      if (batch) {
        mergedPropItems.push({ mesh: batch, detailTier: tier });
      }
    }
    this.propGroups = mergedPropItems;

    // 3. Remove empty tree/flora placeholder groups left after merging
    for (let i = this.group.children.length - 1; i >= 0; i--) {
      const c = this.group.children[i];
      if (c.isGroup && c !== this.villageInstancedGroup && c.children.length === 0) {
        this.group.remove(c);
      }
    }

    // 4. Disable shadow casting on remaining small static roadside meshes and merge same-material static meshes
    const protectedSet = new Set([this.roadReflector, this.villageInstancedGroup]);
    const staticBuckets = new Map();
    const tmpSize = new THREE.Vector3();
    const tmpBox = new THREE.Box3();

    this.group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSprite) return;
      if (protectedSet.has(o) || this.propGroups.some((p) => p.mesh === o)) return;
      let ancestor = o.parent;
      let isProtected = false;
      while (ancestor && ancestor !== this.group) {
        if (protectedSet.has(ancestor)) {
          isProtected = true;
          break;
        }
        ancestor = ancestor.parent;
      }
      if (isProtected || o === this.waterfallMesh || o.material === this.waterMat || o.material === this.waterSheenMat || o.material === this.asphaltOverlayMat) return;

      tmpBox.setFromObject(o);
      tmpBox.getSize(tmpSize);
      const maxDim = Math.max(tmpSize.x, tmpSize.y, tmpSize.z);
      if (maxDim < 5.5) o.castShadow = false;

      if (Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
      const attrs = Object.keys(o.geometry.attributes).sort().join(',');
      const key = `${o.material.uuid}|${attrs}`;
      if (!staticBuckets.has(key)) staticBuckets.set(key, { mat: o.material, meshes: [] });
      staticBuckets.get(key).meshes.push(o);
    });

    for (const { mat, meshes } of staticBuckets.values()) {
      if (meshes.length < 2) continue;
      mergeBucket(mat, meshes, this.group, true);
    }
  }

  /**
   * Scales visible distant/dense flora density based on Graphics Quality preset.
   */
  setGraphicsPreset(preset, isMobile = false) {
    for (const item of this.propGroups) {
      if (preset === 'low') {
        item.mesh.visible = item.detailTier === 'low';
      } else if (preset === 'medium') {
        item.mesh.visible = item.detailTier !== 'ultra';
      } else {
        item.mesh.visible = true;
      }
    }
    this._activePreset = preset;

    // On mobile, disable real-time planar Reflector completely unless user explicitly enables Ultra
    const usePlanar = isMobile ? preset === 'ultra' : preset === 'high' || preset === 'ultra';
    if (this.roadReflector) {
      this.roadReflector.visible = usePlanar;
      if (usePlanar && this.roadReflector.getRenderTarget) {
        const targetSize = isMobile ? 256 : preset === 'ultra' ? 512 : 256;
        const rt = this.roadReflector.getRenderTarget();
        if (rt && rt.width !== targetSize) {
          rt.setSize(targetSize, targetSize);
        }
      }
    }
    if (this.asphaltOverlayMat) {
      this.asphaltOverlayMat.opacity = usePlanar ? 0.72 : 0.96;
    }
  }

  /**
   * Updates animated water flow, waterfall cascade, mist puffs, wet road sheen,
   * neon/window bloom intensities, and gently waving instanced spectators.
   */
  update(dt, elapsed, isDark = false, rainIntensity = 0) {
    this.waterTex.offset.x += dt * 0.05;
    this.waterTex.offset.y += dt * 0.02;
    this.waterNormalA.offset.x += dt * 0.09;
    this.waterNormalA.offset.y += dt * 0.04;
    this.waterNormalB.offset.x -= dt * 0.06;
    this.waterNormalB.offset.y += dt * 0.07;
    this.waterfallTex.offset.y += dt * 0.85;

    for (const m of this.mistParticles) {
      const t = (elapsed * m.speed + m.phase) % 2.4;
      m.mesh.position.y = WATER_LEVEL + 0.5 + t * 1.55;
      m.mesh.position.x = m.baseX - t * 0.72;
      const scale = 3.2 + (t / 2.4) * 3.8;
      m.mesh.scale.setScalar(scale);
    }

    // Dynamic emissive neon signs & lit house windows (bloom dramatically at night & rain!)
    const targetWinGlow = isDark ? 2.8 : 0.14;
    for (const wm of this.windowMats) {
      wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, targetWinGlow, Math.min(1, dt * 3));
    }
    const targetNeon = isDark ? 2.35 + rainIntensity * 0.55 : 0.55 + rainIntensity * 0.35;
    for (const nm of this.neonMats) {
      nm.emissiveIntensity = THREE.MathUtils.lerp(nm.emissiveIntensity, targetNeon, Math.min(1, dt * 3));
    }

    // Wet road reflection boost during rain or night
    if (this.asphaltOverlayMat && this.roadReflector?.visible) {
      const targetOpacity = THREE.MathUtils.clamp(0.76 - rainIntensity * 0.24 - (isDark ? 0.1 : 0), 0.44, 0.82);
      this.asphaltOverlayMat.opacity = THREE.MathUtils.lerp(this.asphaltOverlayMat.opacity, targetOpacity, Math.min(1, dt * 2.5));
    }

    if (this._activePreset !== 'low') {
      this._updateSpectators(elapsed);
    }
  }
}

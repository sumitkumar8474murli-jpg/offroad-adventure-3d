import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { WATER_LEVEL, LAKE_CENTER, getRiverCenterZ, createWoodTexture } from '../physics/Terrain.js';
import {
  createRockPbrSet,
  createBarkPbrSet,
  createWoodPbrSet,
  createWaterNormalMap,
  createFoliageBumpMap,
  createSoftParticleTexture,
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
    this.waterTex = createWaterTexture();
    this.waterNormalA = createWaterNormalMap(18, 12);
    this.waterNormalB = createWaterNormalMap(12, 18);
    this.waterfallTex = createWaterfallTexture();

    this._buildWaterBodies();
    this._buildWaterfall();
    this._buildBridges();
    this._buildMountainTunnel();
    this._buildVillageHub();
    this._buildZoneSignposts();
    this._buildBiomeRocksAndFlora();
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

  _buildVillageHub() {
    const cabinSpecs = [
      { x: -16, z: -10, yaw: 0.4, roof: '#8c3b2b' },
      { x: 17, z: -12, yaw: -0.5, roof: '#3d5a45' },
      { x: -18, z: 4, yaw: 1.35, roof: '#6b4c35' },
      { x: 16, z: 6, yaw: -1.4, roof: '#4a5568' },
    ];

    const wallMat = new THREE.MeshStandardMaterial({ color: '#7c5d3e', roughness: 0.88 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#ffd98e',
      emissive: '#ffaa33',
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    this.windowMats.push(winMat);

    for (const c of cabinSpecs) {
      const y = this.terrain.getHeightAt(c.x, c.z);
      const hut = new THREE.Group();
      hut.position.set(c.x, y, c.z);
      hut.rotation.y = c.yaw;

      const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 4.4), wallMat);
      body.position.y = 1.6;
      body.castShadow = true;
      body.receiveShadow = true;
      hut.add(body);

      const roofMat = new THREE.MeshStandardMaterial({ color: c.roof, roughness: 0.8, flatShading: true });
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.3, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 4.25;
      roof.castShadow = true;
      hut.add(roof);

      // Glowing cottage windows
      for (const wx of [-1.4, 1.4]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.12), winMat);
        win.position.set(wx, 1.8, 2.22);
        hut.add(win);
      }

      this.group.add(hut);

      const col = new CANNON.Body({ mass: 0, material: this.physicsWorld.materials.rock });
      col.addShape(new CANNON.Box(new CANNON.Vec3(2.8, 2.0, 2.2)));
      col.position.set(c.x, y + 1.8, c.z);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, c.yaw, 0));
      col.quaternion.set(q.x, q.y, q.z, q.w);
      this.physicsWorld.addBody(col);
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
   * Scales visible distant/dense flora density based on Graphics Quality preset.
   */
  setGraphicsPreset(preset) {
    for (const item of this.propGroups) {
      if (preset === 'low') {
        item.mesh.visible = item.detailTier === 'low';
      } else if (preset === 'medium') {
        item.mesh.visible = item.detailTier !== 'ultra';
      } else {
        item.mesh.visible = true;
      }
    }
  }

  /**
   * Updates animated water flow, waterfall cascade, mist puffs, and night cabin windows.
   */
  update(dt, elapsed, isDark = false) {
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

    const targetWinGlow = isDark ? 2.4 : 0.12;
    for (const wm of this.windowMats) {
      wm.emissiveIntensity = THREE.MathUtils.lerp(wm.emissiveIntensity, targetWinGlow, Math.min(1, dt * 3));
    }
  }
}

import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createTireTreadPbrSet,
  createSoftParticleTexture,
  createHeadlightBeamMaterial,
} from '../graphics/PbrTextures.js';

/**
 * Generates a chunky off-road mud-terrain tire tread CanvasTexture.
 */
function createTireTreadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1e1f21';
  ctx.fillRect(0, 0, 256, 512);

  // Staggered off-road tread lugs
  const rows = 16;
  const rowH = 512 / rows;
  ctx.fillStyle = '#333538';
  for (let i = 0; i < rows; i++) {
    const y = i * rowH;
    const offset = i % 2 === 0 ? 0 : rowH * 0.4;
    // Left shoulder lug
    ctx.fillRect(10, y + 4, 62, rowH * 0.56);
    // Center staggered lugs
    ctx.fillRect(82, (y + offset * 0.4) % 512, 40, rowH * 0.52);
    ctx.fillRect(134, (y + rowH * 0.35) % 512, 40, rowH * 0.52);
    // Right shoulder lug
    ctx.fillRect(184, y + 4, 62, rowH * 0.56);

    // Subtle groove highlight
    ctx.fillStyle = '#141517';
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = '#333538';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp dashboard instrument cluster texture for Cockpit View.
 */
function createDashboardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#181b1e';
  ctx.fillRect(0, 0, 512, 128);

  // Left Tachometer Dial
  const drawDial = (cx, cy, r, label, accent) => {
    ctx.strokeStyle = '#3c4248';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, Math.PI * 0.75, Math.PI * 1.85);
    ctx.stroke();

    // Tick marks
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      ctx.strokeStyle = i >= 7 ? '#e85d22' : '#d5d9dc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
      ctx.stroke();
    }

    ctx.fillStyle = '#9aa3ac';
    ctx.font = '700 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + 20);
  };

  drawDial(175, 68, 42, 'RPM', '#e59a28');
  drawDial(337, 68, 42, 'KM/H', '#4ecdc4');

  // Center 4x4 info screen
  ctx.fillStyle = '#0f1417';
  ctx.fillRect(228, 38, 56, 52);
  ctx.strokeStyle = '#3a464e';
  ctx.lineWidth = 2;
  ctx.strokeRect(228, 38, 56, 52);

  ctx.fillStyle = '#e59a28';
  ctx.font = '800 13px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('4×4 LOW', 256, 60);
  ctx.fillStyle = '#5eead4';
  ctx.font = '600 10px Inter, sans-serif';
  ctx.fillText('DIFF OK', 256, 77);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Modular 3D Off-Road Jeep built on Cannon-es RaycastVehicle with working
 * 4x4 drive, independent suspension struts, steering wheel, lighting, and dirt/mud particles.
 */
export class JeepVehicle {
  /**
   * @param {THREE.Scene} scene
   * @param {import('./PhysicsWorld.js').PhysicsWorld} physicsWorld
   * @param {import('./Terrain.js').Terrain} terrain
   */
  constructor(scene, physicsWorld, terrain, callbacks = {}) {
    this.scene = scene;
    this.physicsWorld = physicsWorld;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.wheelRadius = 0.54;
    this.wheelWidth = 0.42;
    this.suspensionRestLength = 0.48;
    this.maxSteerAngle = 0.48;
    this.baseMaxEngineForce = 7600; // Divided across 4 wheels for punchy AWD off-road torque

    // Live upgrade stats applied from GarageManager
    this.stats = {
      engineMultiplier: 1,
      topSpeedBonusMs: 0,
      tireGripBonus: 0,
      mudDragReduction: 0,
      suspensionStiffnessBonus: 0,
      dampingBonus: 0,
      rollReduction: 0,
      brakeMultiplier: 1,
      fuelCapacity: 100,
      fuelEfficiency: 1,
    };

    // State exposed to CameraManager, SoundManager & HudManager
    this.speedKmh = 0;
    this.forwardSpeed = 0; // signed m/s along Jeep's forward +Z axis
    this.steerAngle = 0;
    this.gear = 'N';
    this.rpm = 850;
    this.mudFactor = 0;
    this.iceFactor = 0;
    this.waterDepth = 0;
    this.zone = 'VILLAGE';
    this.vehicleModelId = 'trail';
    this.vehicleBasePhysics = {
      baseEngineForce: 7600,
      maxSpeedMs: 25.0,
      wheelRadius: 0.54,
      wheelWidth: 0.42,
      trackX: 1.02,
      frontZ: 1.46,
      rearZ: -1.44,
      suspensionRestLength: 0.48,
      baseGrip: 3.15,
      mudBonus: 1.0,
      iceBonus: 1.0,
      mass: 1350,
    };
    this.surface = 'TRAIL';
    this.isBraking = false;
    this.isReversing = false;
    this.isSkidding = false;
    this.handbrakeActive = false;
    this.headlightsOn = true;
    this.wheelsOnGround = 0;

    // Phase 2 & 3 telemetry
    this.fuel = this.stats.fuelCapacity;
    this.fuelPct = 100;
    this.outOfFuel = false;
    this.damage = 0; // 0..100
    this.distanceM = 0;
    this.airTime = 0;
    this._lastImpactMs = 0;
    this._lastSplashMs = 0;
    this._lastPosForDist = new THREE.Vector3(0, 0, 0);
    this._hasLastDistPos = false;
    this._mudCoinTimer = 0;
    this._isNightLighting = false;

    this._spawnPos = new THREE.Vector3(0, this.terrain.getHeightAt(0, 0) + 1.55, 0);
    this._tempVec = new THREE.Vector3();
    this._tempVec2 = new THREE.Vector3();
    this._tempForward = new CANNON.Vec3();
    this._tempQuat = new THREE.Quaternion();
    this._wheelSpinQuat = new THREE.Quaternion();
    this._wheelSteerQuat = new THREE.Quaternion();

    this._buildPhysics();
    this._buildVisualChassis();
    this._buildModelVariantAddons();
    this._buildVisualWheels();
    this._buildParticles();
  }

  _buildPhysics() {
    // Compound chassis body with slightly lowered center of mass for realistic stability
    this.chassisBody = new CANNON.Body({
      mass: 1350,
      material: this.physicsWorld.materials.chassis,
      linearDamping: 0.08,
      angularDamping: 0.28,
    });

    // Lower chassis tub (keeps CoM low & planted on off-road cambers)
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.95, 0.36, 2.08)),
      new CANNON.Vec3(0, 0.05, 0)
    );
    // Upper cab collider (prevents sinking upside down if flipped)
    this.chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(0.84, 0.38, 1.05)),
      new CANNON.Vec3(0, 0.86, -0.35)
    );

    this.chassisBody.position.set(this._spawnPos.x, this._spawnPos.y, this._spawnPos.z);

    // RaycastVehicle using verified Cannon-es axes: +X right(left), +Y up, +Z forward
    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const wheelOptions = {
      radius: this.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: 42,
      suspensionRestLength: this.suspensionRestLength,
      frictionSlip: 3.1,
      dampingRelaxation: 2.9,
      dampingCompression: 4.3,
      maxSuspensionForce: 120000,
      rollInfluence: 0.14,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      maxSuspensionTravel: 0.44,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    // Wheel indices: 0 = Front Left (+X, +Z), 1 = Front Right (-X, +Z), 2 = Rear Left, 3 = Rear Right
    const trackX = 1.02;
    const frontZ = 1.46;
    const rearZ = -1.44;
    const mountY = -0.14;

    const wheelPositions = [
      new CANNON.Vec3(trackX, mountY, frontZ),
      new CANNON.Vec3(-trackX, mountY, frontZ),
      new CANNON.Vec3(trackX, mountY, rearZ),
      new CANNON.Vec3(-trackX, mountY, rearZ),
    ];

    this.wheelMountLocal = wheelPositions.map((p) => new THREE.Vector3(p.x, p.y + 0.34, p.z));

    for (const pos of wheelPositions) {
      this.vehicle.addWheel({
        ...wheelOptions,
        chassisConnectionPointLocal: pos,
      });
    }

    this.vehicle.addToWorld(this.physicsWorld.world);

    // Track hard chassis collisions for damage bar & impact SFX
    this.chassisBody.addEventListener('collide', (e) => {
      const now = performance.now();
      if (now - this._lastImpactMs < 180) return;
      const impactVel = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (impactVel < 4.2) return;
      this._lastImpactMs = now;

      const intensity = THREE.MathUtils.clamp((impactVel - 4.2) / 14, 0.15, 1.0);
      const damageDelta = Math.max(1, (impactVel - 4.2) * 1.45);
      this.damage = Math.min(100, this.damage + damageDelta);

      if (this.callbacks.onCollision) {
        this.callbacks.onCollision(intensity, damageDelta, this.damage);
      }
    });
  }

  _buildVisualChassis() {
    this.chassisMesh = new THREE.Group();
    this.scene.add(this.chassisMesh);

    const bodyPaint = new THREE.MeshPhysicalMaterial({
      color: '#d96c1f', // High-gloss Metallic Rally Amber Clearcoat
      roughness: 0.18,
      metalness: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
      envMapIntensity: 1.95,
    });
    this.bodyPaintMat = bodyPaint;
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#1b1f23',
      roughness: 0.68,
      metalness: 0.28,
      envMapIntensity: 0.95,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#4c545c',
      roughness: 0.2,
      metalness: 0.92,
      envMapIntensity: 1.8,
    });
    const chromeMat = new THREE.MeshPhysicalMaterial({
      color: '#edf2f7',
      roughness: 0.05,
      metalness: 1.0,
      clearcoat: 0.8,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.35,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#9fc5dc',
      transparent: true,
      opacity: 0.36,
      roughness: 0.04,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      reflectivity: 1.0,
      envMapIntensity: 2.25,
      side: THREE.DoubleSide,
    });
    const interiorMat = new THREE.MeshStandardMaterial({ color: '#26292d', roughness: 0.85 });
    const seatMat = new THREE.MeshStandardMaterial({ color: '#33312e', roughness: 0.88 });

    const addBox = (w, h, d, x, y, z, mat, cast = true, parent = this.chassisMesh) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = cast;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // Helper for rounded-bevel ExtrudeGeometry slabs (eliminates boxy edges!)
    const makeRoundedSlab = (w, h, d, radius = 0.08, bevel = 0.045) => {
      const hw = w * 0.5 - bevel;
      const hd = d * 0.5 - bevel;
      const r = Math.min(radius, hw * 0.5, hd * 0.5);
      const s = new THREE.Shape();
      s.moveTo(-hw + r, -hd);
      s.lineTo(hw - r, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r);
      s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r);
      s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: Math.max(0.02, h - bevel * 2),
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 10,
      });
      geo.rotateX(-Math.PI / 2);
      geo.center();
      return geo;
    };

    // Underbody skid plate & rounded frame rails
    const skidMesh = new THREE.Mesh(makeRoundedSlab(1.56, 0.22, 3.94, 0.14, 0.04), trimMat);
    skidMesh.position.set(0, -0.14, 0);
    skidMesh.castShadow = true;
    skidMesh.receiveShadow = true;
    this.chassisMesh.add(skidMesh);

    // Sculpted beveled lower body tub (high-poly rounded edges catching clearcoat sky highlights!)
    const tubMesh = new THREE.Mesh(makeRoundedSlab(1.82, 0.56, 4.02, 0.16, 0.065), bodyPaint);
    tubMesh.position.set(0, 0.21, 0);
    tubMesh.castShadow = true;
    tubMesh.receiveShadow = true;
    this.chassisMesh.add(tubMesh);

    // Curved contoured hood with sculpted power bulge
    const hoodMesh = new THREE.Mesh(makeRoundedSlab(1.7, 0.26, 1.54, 0.18, 0.06), bodyPaint);
    hoodMesh.position.set(0, 0.52, 1.24);
    hoodMesh.rotation.x = 0.04;
    hoodMesh.castShadow = true;
    hoodMesh.receiveShadow = true;
    this.chassisMesh.add(hoodMesh);

    const bulgeMesh = new THREE.Mesh(makeRoundedSlab(0.96, 0.12, 1.18, 0.16, 0.045), bodyPaint);
    bulgeMesh.position.set(0, 0.65, 1.18);
    bulgeMesh.rotation.x = 0.03;
    bulgeMesh.castShadow = true;
    this.chassisMesh.add(bulgeMesh);

    // Side hood latches & chrome door handles
    for (const sx of [-0.78, 0.78]) {
      addBox(0.08, 0.1, 0.16, sx, 0.52, 1.72, chromeMat);
      const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.14, 4, 8), chromeMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(sx * 1.19, 0.36, -0.35);
      this.chassisMesh.add(handle);
    }

    // Rounded iconic 7-slot front grille shell
    const grilleMesh = new THREE.Mesh(makeRoundedSlab(1.58, 0.54, 0.14, 0.12, 0.03), bodyPaint);
    grilleMesh.position.set(0, 0.34, 1.98);
    grilleMesh.castShadow = true;
    this.chassisMesh.add(grilleMesh);
    for (let i = -3; i <= 3; i++) {
      const slot = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.24, 4, 8), trimMat);
      slot.position.set(i * 0.145, 0.33, 2.02);
      this.chassisMesh.add(slot);
    }

    // Mirror-chrome sculpted front bumper + winch + tubular chrome bull bar
    const fBumper = new THREE.Mesh(makeRoundedSlab(2.08, 0.26, 0.38, 0.12, 0.055), chromeMat);
    fBumper.position.set(0, -0.02, 2.18);
    fBumper.castShadow = true;
    this.chassisMesh.add(fBumper);
    addBox(1.14, 0.16, 0.22, 0, 0.16, 2.26, metalMat);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.046, 14, 32, Math.PI), chromeMat);
    hoop.position.set(0, 0.12, 2.31);
    hoop.scale.set(1.26, 0.86, 1);
    hoop.castShadow = true;
    this.chassisMesh.add(hoop);

    // Mirror-chrome rear bumper, tow hooks & twin curved chrome exhaust tips!
    const rBumper = new THREE.Mesh(makeRoundedSlab(2.08, 0.26, 0.32, 0.12, 0.05), chromeMat);
    rBumper.position.set(0, -0.02, -2.14);
    rBumper.castShadow = true;
    this.chassisMesh.add(rBumper);

    const hookMat = new THREE.MeshPhysicalMaterial({ color: '#e11d48', roughness: 0.28, metalness: 0.4, clearcoat: 0.9 });
    for (const sx of [-0.62, 0.62]) {
      const hookF = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16), hookMat);
      hookF.position.set(sx, -0.02, 2.39);
      this.chassisMesh.add(hookF);
      const hookR = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 8, 16), hookMat);
      hookR.position.set(sx, -0.02, -2.33);
      this.chassisMesh.add(hookR);

      // Twin mirror-chrome dual exhaust tailpipes
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.052, 0.42, 16), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx * 0.88, -0.14, -2.26);
      this.chassisMesh.add(pipe);
    }

    // Curved high-poly rounded fender arch flares over all 4 wheels
    const flarePositions = [
      [0.98, 0.04, 1.46],
      [-0.98, 0.04, 1.46],
      [0.98, 0.04, -1.44],
      [-0.98, 0.04, -1.44],
    ];
    const archGeo = new THREE.TorusGeometry(0.62, 0.125, 12, 24, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    for (const [fx, fy, fz] of flarePositions) {
      const arch = new THREE.Mesh(archGeo, trimMat);
      arch.position.set(fx, fy, fz);
      arch.scale.set(1.25, 0.88, 1.05);
      arch.castShadow = true;
      arch.receiveShadow = true;
      this.chassisMesh.add(arch);
    }

    // Tubular chrome side rock sliders / step bars
    for (const sx of [-1.03, 1.03]) {
      const step = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 1.56, 6, 12), chromeMat);
      step.rotation.x = Math.PI / 2;
      step.position.set(sx, -0.11, 0.02);
      step.castShadow = true;
      this.chassisMesh.add(step);
    }

    // Front & rear round emissive LED lights + brake / reverse lights (bloom-calibrated!)
    this.headlightMat = new THREE.MeshStandardMaterial({
      color: '#fffef0',
      emissive: '#ffe9a8',
      emissiveIntensity: 2.6,
      roughness: 0.1,
    });
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: '#991b1b',
      emissive: '#ff1f2d',
      emissiveIntensity: 1.15,
      roughness: 0.18,
    });
    this.reverseLightMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      emissive: '#f8fafc',
      emissiveIntensity: 0.0,
      roughness: 0.2,
    });

    const lampGeo = new THREE.CylinderGeometry(0.155, 0.155, 0.08, 24);
    lampGeo.rotateX(Math.PI / 2);
    for (const sx of [-0.58, 0.58]) {
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.165, 0.028, 10, 24),
        chromeMat
      );
      bezel.position.set(sx, 0.35, 2.04);
      this.chassisMesh.add(bezel);

      const lamp = new THREE.Mesh(lampGeo, this.headlightMat);
      lamp.position.set(sx, 0.35, 2.03);
      this.chassisMesh.add(lamp);

      // Rounded LED Taillight bezel + glowing lens
      const tailHousing = new THREE.Mesh(makeRoundedSlab(0.22, 0.32, 0.1, 0.05, 0.025), trimMat);
      tailHousing.position.set(sx * 1.32, 0.3, -2.01);
      this.chassisMesh.add(tailHousing);
      const tailLens = new THREE.Mesh(makeRoundedSlab(0.16, 0.24, 0.06, 0.04, 0.015), this.taillightMat);
      tailLens.position.set(sx * 1.32, 0.3, -2.055);
      this.chassisMesh.add(tailLens);
      // Reverse light strip below taillight
      addBox(0.16, 0.075, 0.06, sx * 1.32, 0.1, -2.04, this.reverseLightMat, false);
    }

    // Dual-layer volumetric headlight SpotLights + Inner Core & Outer Haze Cones
    this.headlights = [];
    this.headlightBeams = [];
    this.beamMat = createHeadlightBeamMaterial('#fff4d0', 0.22); // Outer atmospheric haze
    this.beamCoreMat = createHeadlightBeamMaterial('#fffbe8', 0.34); // Tight bright inner core

    const outerConeGeo = new THREE.ConeGeometry(2.35, 16.5, 24, 1, true);
    outerConeGeo.translate(0, -8.25, 0);
    outerConeGeo.rotateX(-Math.PI / 2);

    const innerConeGeo = new THREE.ConeGeometry(1.05, 13.0, 20, 1, true);
    innerConeGeo.translate(0, -6.5, 0);
    innerConeGeo.rotateX(-Math.PI / 2);

    for (const sx of [-0.58, 0.58]) {
      const spot = new THREE.SpotLight('#fff4d4', 16, 54, Math.PI / 5.2, 0.45, 1.2);
      spot.position.set(sx, 0.4, 2.15);
      const target = new THREE.Object3D();
      target.position.set(sx * 0.6, -0.35, 15);
      this.chassisMesh.add(target);
      spot.target = target;
      this.chassisMesh.add(spot);
      this.headlights.push(spot);

      const outerBeam = new THREE.Mesh(outerConeGeo, this.beamMat);
      outerBeam.position.set(sx, 0.36, 2.08);
      outerBeam.rotation.x = 0.08;
      this.chassisMesh.add(outerBeam);
      this.headlightBeams.push(outerBeam);

      const innerBeam = new THREE.Mesh(innerConeGeo, this.beamCoreMat);
      innerBeam.position.set(sx, 0.36, 2.08);
      innerBeam.rotation.x = 0.08;
      this.chassisMesh.add(innerBeam);
      this.headlightBeams.push(innerBeam);
    }

    // Windshield frame (raked back slightly for rugged style, slim A-pillars for clear Cockpit view)
    const wsGroup = new THREE.Group();
    wsGroup.position.set(0, 0.62, 0.56);
    wsGroup.rotation.x = -0.28;
    addBox(0.1, 0.86, 0.1, 0.81, 0.42, 0, bodyPaint, true, wsGroup); // Left A-pillar
    addBox(0.1, 0.86, 0.1, -0.81, 0.42, 0, bodyPaint, true, wsGroup); // Right A-pillar
    addBox(1.72, 0.1, 0.12, 0, 0.84, 0, bodyPaint, true, wsGroup); // Top header
    addBox(1.72, 0.08, 0.12, 0, 0.02, 0, bodyPaint, true, wsGroup); // Cowl base
    const windshieldGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 0.74), glassMat);
    windshieldGlass.position.set(0, 0.43, 0);
    wsGroup.add(windshieldGlass);
    this.chassisMesh.add(wsGroup);

    // Roof LED light bar mounted above windshield
    addBox(1.36, 0.1, 0.14, 0, 1.54, 0.34, trimMat);
    this.lightBarMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#fef08a',
      emissiveIntensity: 1.8,
    });
    addBox(1.24, 0.06, 0.04, 0, 1.54, 0.42, this.lightBarMat, false);

    // Tubular steel roll cage
    const tubeGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8);
    const addTube = (p1, p2) => {
      const a = new THREE.Vector3(...p1);
      const b = new THREE.Vector3(...p2);
      const len = a.distanceTo(b);
      const tube = new THREE.Mesh(tubeGeo, trimMat);
      tube.scale.set(1, len, 1);
      tube.position.copy(a).add(b).multiplyScalar(0.5);
      tube.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize()
      );
      tube.castShadow = true;
      this.chassisMesh.add(tube);
    };

    // Main B-pillar hoop & rear C-pillar bracing
    for (const sx of [-0.78, 0.78]) {
      addTube([sx, 1.44, 0.32], [sx, 1.44, -0.55]); // Front roof rail
      addTube([sx, 1.44, -0.55], [sx, 1.44, -1.78]); // Rear roof rail
      addTube([sx, 0.46, -0.55], [sx, 1.44, -0.55]); // B-pillar upright
      addTube([sx, 0.46, -1.78], [sx, 1.44, -1.78]); // C-pillar upright
      addTube([sx, 1.44, -0.55], [sx, 0.5, -1.75]); // Diagonal sport bar
    }
    addTube([-0.78, 1.44, -0.55], [0.78, 1.44, -0.55]); // Center crossbar
    addTube([-0.78, 1.44, -1.78], [0.78, 1.44, -1.78]); // Rear crossbar
    // Curved arched fabric/metal canopy over cabin (smooth extruded camber!)
    const canopyShape = new THREE.Shape();
    canopyShape.moveTo(-0.84, 0);
    canopyShape.quadraticCurveTo(0, 0.14, 0.84, 0);
    canopyShape.lineTo(0.84, 0.045);
    canopyShape.quadraticCurveTo(0, 0.185, -0.84, 0.045);
    canopyShape.closePath();
    const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
      depth: 2.02,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 16,
    });
    const canopyMesh = new THREE.Mesh(canopyGeo, trimMat);
    canopyMesh.position.set(0, 1.44, -1.76);
    canopyMesh.castShadow = true;
    canopyMesh.receiveShadow = true;
    this.chassisMesh.add(canopyMesh);

    // Rounded aerodynamic side mirrors on tubular chrome stalks
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.18, 4, 8), trimMat);
      stalk.rotation.z = Math.PI / 2;
      stalk.position.set(sx * 0.94, 0.74, 0.48);
      this.chassisMesh.add(stalk);
      const housing = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), trimMat);
      housing.scale.set(1.05, 0.75, 0.55);
      housing.position.set(sx * 1.07, 0.76, 0.48);
      housing.castShadow = true;
      this.chassisMesh.add(housing);
    }

    // Off-road snorkel intake on right A-pillar (-X side)
    addTube([-0.92, 0.46, 0.85], [-0.92, 1.38, 0.45]);
    const snorkelHead = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 10), trimMat);
    snorkelHead.rotation.x = Math.PI / 2;
    snorkelHead.position.set(-0.92, 1.44, 0.42);
    this.chassisMesh.add(snorkelHead);

    // Full-size curved spare tire on rear tailgate (LatheGeometry profile + deep tread)
    const spareGroup = new THREE.Group();
    spareGroup.position.set(0, 0.56, -2.18);
    spareGroup.rotation.x = Math.PI / 2;
    const spareProfile = [
      new THREE.Vector2(0.24, -0.15),
      new THREE.Vector2(0.42, -0.16),
      new THREE.Vector2(0.47, -0.11),
      new THREE.Vector2(0.47, 0.11),
      new THREE.Vector2(0.42, 0.16),
      new THREE.Vector2(0.24, 0.15),
    ];
    const spareTire = new THREE.Mesh(
      new THREE.LatheGeometry(spareProfile, 28),
      new THREE.MeshStandardMaterial({ color: '#1a1c1f', roughness: 0.9, metalness: 0.05 })
    );
    spareTire.castShadow = true;
    spareGroup.add(spareTire);
    const spareRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.28, 20),
      metalMat
    );
    spareGroup.add(spareRim);
    const spareCap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.31, 14), chromeMat);
    spareGroup.add(spareCap);
    this.chassisMesh.add(spareGroup);

    // === DETAILED COCKPIT INTERIOR ===
    // Dashboard body & gauge cluster
    addBox(1.56, 0.34, 0.44, 0, 0.56, 0.48, interiorMat, false);
    const dashboardTex = createDashboardTexture();
    const gaugeMat = new THREE.MeshStandardMaterial({
      map: dashboardTex,
      emissive: '#ffffff',
      emissiveMap: dashboardTex,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });
    const gaugePanel = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.2), gaugeMat);
    gaugePanel.position.set(0.38, 0.64, 0.255);
    gaugePanel.rotation.y = Math.PI;
    gaugePanel.rotation.x = 0.12;
    this.chassisMesh.add(gaugePanel);

    // Center console & gear lever
    addBox(0.28, 0.3, 1.15, 0, 0.24, -0.1, interiorMat, false);
    this.shifterMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 8), chromeMat);
    this.shifterMesh.position.set(0, 0.48, 0.12);
    this.chassisMesh.add(this.shifterMesh);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), trimMat);
    knob.position.set(0, 0.62, 0.12);
    this.chassisMesh.add(knob);

    // Animated steering wheel (on left seat +X side, facing driver at -Z!)
    this.steeringWheelPivot = new THREE.Group();
    this.steeringWheelPivot.position.set(0.39, 0.68, 0.14);
    this.steeringWheelPivot.rotation.x = 0.42;
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.024, 10, 24),
      new THREE.MeshStandardMaterial({ color: '#1a1c1e', roughness: 0.65 })
    );
    this.steeringWheelPivot.add(wheelRim);
    // Spokes + center hub
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.03), metalMat);
    this.steeringWheelPivot.add(spoke);
    const spokeVert = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.17, 0.03), metalMat);
    spokeVert.position.y = -0.08;
    this.steeringWheelPivot.add(spokeVert);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12).rotateX(Math.PI / 2), trimMat);
    this.steeringWheelPivot.add(hub);
    // Top amber center marker on steering wheel rim
    const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.055, 0.055), bodyPaint);
    topMark.position.set(0, 0.18, 0);
    this.steeringWheelPivot.add(topMark);
    this.chassisMesh.add(this.steeringWheelPivot);

    // Front bucket seats
    for (const sx of [0.42, -0.42]) {
      addBox(0.54, 0.16, 0.54, sx, 0.24, -0.34, seatMat, false);
      addBox(0.52, 0.62, 0.14, sx, 0.62, -0.56, seatMat, false);
      addBox(0.28, 0.18, 0.12, sx, 1.0, -0.58, trimMat, false);
    }
    // Rear bench seat
    addBox(1.42, 0.18, 0.48, 0, 0.26, -1.25, seatMat, false);
    addBox(1.42, 0.52, 0.14, 0, 0.58, -1.52, seatMat, false);
  }

  /**
   * Builds distinct 3D exterior body kits for the Heavy Rock Crawler and Snow Expedition Rig.
   */
  _buildModelVariantAddons() {
    const cageMat = new THREE.MeshStandardMaterial({ color: '#1b1f23', roughness: 0.55, metalness: 0.65 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: '#e85d22', roughness: 0.45 });
    const jerryMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.42 });
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#333b42', roughness: 0.65, metalness: 0.25 });
    const ledMat = new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fef08a', emissiveIntensity: 2.0 });

    const addBar = (parent, w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };

    // --- Kit A: Heavy 4x4 Rock Crawler ---
    this.crawlerGroup = new THREE.Group();
    this.crawlerGroup.visible = false;
    // External exo-cage rails hugging cab, windshield & roof (fully braced down to fenders)
    for (const sx of [-0.94, 0.94]) {
      addBar(this.crawlerGroup, 0.08, 0.08, 2.58, sx, 1.54, -0.58, cageMat); // Roof rail
      addBar(this.crawlerGroup, 0.08, 1.05, 0.08, sx, 0.98, 0.62, cageMat);  // Front A-pillar upright
      addBar(this.crawlerGroup, 0.08, 1.05, 0.08, sx, 0.98, -1.86, cageMat); // Rear upright
      addBar(this.crawlerGroup, 0.08, 0.98, 0.08, sx, 0.56, 1.66, cageMat).rotation.x = 0.25; // Fender brace
    }
    // Recovery traction boards mounted on roof sides
    for (const sx of [-0.52, 0.52]) {
      addBar(this.crawlerGroup, 0.34, 0.07, 1.15, sx, 1.56, -0.7, orangeMat);
    }
    // Heavy stinger bull-bar nose guard + bumper twin LED pods
    addBar(this.crawlerGroup, 1.35, 0.14, 0.45, 0, 0.22, 2.38, cageMat);
    for (const sx of [-0.36, 0.36]) {
      addBar(this.crawlerGroup, 0.18, 0.16, 0.12, sx, 0.32, 2.48, ledMat);
    }
    // Rear flatbed utility rack
    addBar(this.crawlerGroup, 1.52, 0.12, 0.9, 0, 0.56, -1.68, cageMat);
    this.chassisMesh.add(this.crawlerGroup);

    // --- Kit B: Snow / Expedition Rig ---
    this.expeditionGroup = new THREE.Group();
    this.expeditionGroup.visible = false;
    // Full-length overland steel roof rack basket
    addBar(this.expeditionGroup, 1.66, 0.06, 2.15, 0, 1.56, -0.72, cageMat);
    for (const sx of [-0.82, 0.82]) {
      addBar(this.expeditionGroup, 0.06, 0.18, 2.15, sx, 1.64, -0.72, cageMat);
    }
    for (const sz of [0.32, -1.76]) {
      addBar(this.expeditionGroup, 1.68, 0.18, 0.06, 0, 1.64, sz, cageMat);
    }
    // Hardshell expedition cargo box & side awning roll
    addBar(this.expeditionGroup, 0.78, 0.28, 1.58, 0.32, 1.72, -0.75, cargoMat);
    addBar(this.expeditionGroup, 0.16, 0.16, 1.95, -0.96, 1.56, -0.74, orangeMat);
    // Twin red fuel jerry cans strapped to rear rack
    for (const sx of [-0.52, 0.52]) {
      addBar(this.expeditionGroup, 0.26, 0.42, 0.16, sx, 0.72, -2.08, jerryMat);
    }
    // Extended overland rear quarter shell
    addBar(this.expeditionGroup, 1.64, 0.62, 0.38, 0, 1.04, -1.82, this.bodyPaintMat);
    // Amber snow-fog ditch lights on hood cowl
    for (const sx of [-0.72, 0.72]) {
      addBar(this.expeditionGroup, 0.16, 0.12, 0.12, sx, 0.74, 0.66, ledMat);
    }
    this.chassisMesh.add(this.expeditionGroup);
  }

  _buildVisualWheels() {
    const treadPbr = createTireTreadPbrSet();
    const tireMat = new THREE.MeshStandardMaterial({
      map: treadPbr.map,
      bumpMap: treadPbr.bumpMap,
      bumpScale: 0.22,
      roughnessMap: treadPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.06,
    });
    const sidewallMat = new THREE.MeshStandardMaterial({
      color: '#181a1d',
      roughness: 0.86,
      metalness: 0.08,
    });
    this.rimMat = new THREE.MeshStandardMaterial({
      color: '#464d56',
      roughness: 0.22,
      metalness: 0.9,
      envMapIntensity: 1.65,
    });
    this.beadlockMat = new THREE.MeshStandardMaterial({
      color: '#d96c1f',
      roughness: 0.3,
      metalness: 0.62,
      envMapIntensity: 1.35,
    });
    const rimMat = this.rimMat;
    const beadlockMat = this.beadlockMat;
    const boltMat = new THREE.MeshStandardMaterial({
      color: '#e2e7ed',
      roughness: 0.16,
      metalness: 0.95,
      envMapIntensity: 1.85,
    });
    const shockMat = new THREE.MeshStandardMaterial({
      color: '#e59a28',
      roughness: 0.26,
      metalness: 0.72,
      envMapIntensity: 1.4,
    });

    this.wheelMeshes = [];
    this.shockMeshes = [];
    this.wheelSpokeConfigs = [];

    const rotorMat = new THREE.MeshStandardMaterial({
      color: '#9ca3af',
      roughness: 0.32,
      metalness: 0.92,
      envMapIntensity: 1.5,
    });
    const caliperMat = new THREE.MeshPhysicalMaterial({
      color: '#dc2626',
      roughness: 0.25,
      metalness: 0.45,
      clearcoat: 0.9,
      envMapIntensity: 1.4,
    });

    // Curved sidewall profile rotated around wheel axle (+X) using LatheGeometry
    const rOuter = this.wheelRadius;
    const rRim = this.wheelRadius * 0.56;
    const hw = this.wheelWidth * 0.5;
    const tireProfile = [
      new THREE.Vector2(rRim - 0.01, -hw * 0.92),
      new THREE.Vector2(rRim + 0.08, -hw * 1.04),
      new THREE.Vector2(rOuter * 0.88, -hw * 1.05),
      new THREE.Vector2(rOuter - 0.02, -hw * 0.88),
      new THREE.Vector2(rOuter, -hw * 0.5),
      new THREE.Vector2(rOuter, hw * 0.5),
      new THREE.Vector2(rOuter - 0.02, hw * 0.88),
      new THREE.Vector2(rOuter * 0.88, hw * 1.05),
      new THREE.Vector2(rRim + 0.08, hw * 1.04),
      new THREE.Vector2(rRim - 0.01, hw * 0.92),
    ];
    const sidewallLatheGeo = new THREE.LatheGeometry(tireProfile, 32);
    sidewallLatheGeo.rotateZ(Math.PI / 2);

    // Knobby outer tread sleeve catching directional sunlight via PBR bump/roughness
    const treadRingGeo = new THREE.CylinderGeometry(rOuter + 0.006, rOuter + 0.006, this.wheelWidth * 0.82, 32, 1, true);
    treadRingGeo.rotateZ(Math.PI / 2);

    // Deep-dish curved alloy rim barrel lip
    const rimProfile = [
      new THREE.Vector2(rRim * 0.88, -hw * 0.88),
      new THREE.Vector2(rRim, -hw * 0.95),
      new THREE.Vector2(rRim, hw * 0.95),
      new THREE.Vector2(rRim * 0.88, hw * 0.95),
      new THREE.Vector2(rRim * 0.82, hw * 0.4),
      new THREE.Vector2(rRim * 0.82, -hw * 0.6),
    ];
    const rimBarrelGeo = new THREE.LatheGeometry(rimProfile, 24);
    rimBarrelGeo.rotateZ(Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const wheelGroup = new THREE.Group();

      const carcassMesh = new THREE.Mesh(sidewallLatheGeo, sidewallMat);
      carcassMesh.castShadow = true;
      carcassMesh.receiveShadow = true;
      wheelGroup.add(carcassMesh);

      const treadMesh = new THREE.Mesh(treadRingGeo, tireMat);
      treadMesh.receiveShadow = true;
      wheelGroup.add(treadMesh);

      const rimMesh = new THREE.Mesh(rimBarrelGeo, rimMat);
      wheelGroup.add(rimMesh);

      // Spoke design + beadlock ring + brake disc rotor + red painted caliper
      const isLeft = i % 2 === 0;
      const sideSign = isLeft ? 1 : -1;
      const outerX = sideSign * (this.wheelWidth * 0.5 - 0.01);

      const rotor = new THREE.Mesh(
        new THREE.CylinderGeometry(rRim * 0.72, rRim * 0.72, 0.03, 20).rotateZ(Math.PI / 2),
        rotorMat
      );
      rotor.position.x = outerX - sideSign * 0.1;
      wheelGroup.add(rotor);

      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, rRim * 0.48, 0.14), caliperMat);
      caliper.position.set(outerX - sideSign * 0.095, rRim * 0.34, 0.16);
      wheelGroup.add(caliper);

      const beadlock = new THREE.Mesh(
        new THREE.TorusGeometry(rRim * 0.99, 0.03, 10, 28),
        beadlockMat
      );
      beadlock.rotation.y = Math.PI / 2;
      beadlock.position.x = outerX;
      wheelGroup.add(beadlock);

      const spokeGroup = new THREE.Group();
      spokeGroup.position.x = outerX - sideSign * 0.02;
      wheelGroup.add(spokeGroup);
      this.wheelSpokeConfigs.push({ group: spokeGroup, count: 5 });
      this._populateSpokes(spokeGroup, 5);

      const centerCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.08, 16).rotateZ(Math.PI / 2),
        boltMat
      );
      centerCap.position.x = outerX;
      wheelGroup.add(centerCap);

      this.scene.add(wheelGroup);
      this.wheelMeshes.push(wheelGroup);

      // Visible coil-over suspension strut connecting wheel well mount to wheel hub
      const shockGeo = new THREE.CylinderGeometry(0.055, 0.055, 1, 10);
      const shock = new THREE.Mesh(shockGeo, shockMat);
      shock.castShadow = true;
      this.scene.add(shock);
      this.shockMeshes.push(shock);
    }
  }

  _populateSpokes(group, spokeCount) {
    while (group.children.length > 0) {
      const child = group.children[0];
      child.geometry.dispose();
      group.remove(child);
    }
    const geo = new THREE.BoxGeometry(0.05, spokeCount >= 7 ? 0.055 : 0.075, this.wheelRadius * 0.92);
    for (let s = 0; s < spokeCount; s++) {
      const spoke = new THREE.Mesh(geo, this.rimMat);
      spoke.rotation.x = (s / spokeCount) * Math.PI * 2;
      group.add(spoke);
    }
  }

  /**
   * Applies vehicle model kit, paint color, wheel style, and performance upgrade stats from GarageManager.
   */
  applyGarageConfig(config) {
    if (!config) return;

    // 1. Switch 3D Vehicle Model Kit (Classic Trail, Heavy Rock Crawler, Snow Expedition Rig)
    if (config.vehicle && config.vehicle.physics) {
      const v = config.vehicle;
      const phys = v.physics;
      this.vehicleModelId = v.id;
      this.vehicleBasePhysics = { ...phys };
      this.baseMaxEngineForce = phys.baseEngineForce;

      if (this.crawlerGroup) this.crawlerGroup.visible = v.id === 'crawler';
      if (this.expeditionGroup) this.expeditionGroup.visible = v.id === 'expedition';

      // Visually scale wheels to match model tires (e.g. giant 37" Rock Crawler tires!)
      const wheelScale = phys.wheelRadius / this.wheelRadius;
      const widthScale = phys.wheelWidth / this.wheelWidth;
      for (let i = 0; i < 4; i++) {
        this.wheelMeshes[i].scale.set(widthScale, wheelScale, wheelScale);
        const wi = this.vehicle.wheelInfos[i];
        wi.radius = phys.wheelRadius;
        wi.suspensionRestLength = phys.suspensionRestLength;
        const sideSign = i % 2 === 0 ? 1 : -1;
        const zPos = i < 2 ? phys.frontZ : phys.rearZ;
        wi.chassisConnectionPointLocal.set(sideSign * phys.trackX, -0.14, zPos);
        this.wheelMountLocal[i].set(sideSign * phys.trackX, 0.2, zPos);
      }

      this.chassisBody.mass = phys.mass;
      this.chassisBody.updateMassProperties();
    }

    if (config.paint && this.bodyPaintMat) {
      this.bodyPaintMat.color.set(config.paint.hex);
    }

    if (config.wheel && this.rimMat && this.beadlockMat) {
      this.rimMat.color.set(config.wheel.rimColor);
      this.beadlockMat.color.set(config.wheel.accentColor);
      for (const cfg of this.wheelSpokeConfigs) {
        if (cfg.count !== config.wheel.spokes) {
          this._populateSpokes(cfg.group, config.wheel.spokes);
          cfg.count = config.wheel.spokes;
        }
      }
    }

    if (config.stats) {
      const prevCap = this.stats.fuelCapacity;
      const ratio = prevCap > 0 ? this.fuel / prevCap : 1;
      this.stats = { ...config.stats };
      this.fuel = Math.min(this.stats.fuelCapacity, Math.max(this.fuel, ratio * this.stats.fuelCapacity));
      this.fuelPct = Math.round((this.fuel / this.stats.fuelCapacity) * 100);
      this.outOfFuel = this.fuel <= 0.05;

      for (const wi of this.vehicle.wheelInfos) {
        wi.suspensionStiffness = 42 + this.stats.suspensionStiffnessBonus;
        wi.dampingRelaxation = 2.9 + this.stats.dampingBonus;
        wi.dampingCompression = 4.3 + this.stats.dampingBonus;
        wi.rollInfluence = Math.max(0.06, 0.14 - this.stats.rollReduction);
      }
    }
  }

  /**
   * Adjusts headlight beam reach dynamically during Sunset, Night, Rain, and Fog.
   */
  setNightLighting(isDark) {
    this._isNightLighting = Boolean(isDark);
    if (!this.headlightsOn) return;
    const intensity = this._isNightLighting ? 42 : 16;
    const distance = this._isNightLighting ? 84 : 54;
    for (const spot of this.headlights) {
      spot.intensity = intensity;
      spot.distance = distance;
    }
    if (this.beamMat) {
      this.beamMat.uniforms.uOpacity.value = this._isNightLighting ? 0.24 : 0.04;
    }
    if (this.beamCoreMat) {
      this.beamCoreMat.uniforms.uOpacity.value = this._isNightLighting ? 0.36 : 0.06;
    }
    this.headlightMat.emissiveIntensity = this._isNightLighting ? 4.0 : 2.6;
    this.lightBarMat.emissiveIntensity = this._isNightLighting ? 3.4 : 1.9;
  }

  refuel() {
    this.fuel = this.stats.fuelCapacity;
    this.fuelPct = 100;
    this.outOfFuel = false;
  }

  repair() {
    this.damage = 0;
  }

  resetRun() {
    this.refuel();
    this.repair();
    this.distanceM = 0;
    this.airTime = 0;
    this._hasLastDistPos = false;
    this.reset(true);
  }

  /**
   * Lightweight reusable soft-sprite particle & tire-mark pools (zero per-frame allocations for 60 FPS mobile).
   */
  _buildParticles() {
    this.maxParticles = 160;
    this.particleDensity = 1.0;
    this.steeringSensitivity = 1.0;
    this.particles = [];
    this.softParticleTex = createSoftParticleTexture();

    this.dustMat = new THREE.SpriteMaterial({
      map: this.softParticleTex,
      color: '#b89f78',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.sandMat = new THREE.SpriteMaterial({
      map: this.softParticleTex,
      color: '#e0ba74',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.mudMat = new THREE.SpriteMaterial({
      map: this.softParticleTex,
      color: '#3a2515',
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });
    this.waterMat = new THREE.SpriteMaterial({
      map: this.softParticleTex,
      color: '#dff6ff',
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.smokeMat = new THREE.SpriteMaterial({
      map: this.softParticleTex,
      color: '#e6eaee',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });

    this.particleGroup = new THREE.Group();
    this.scene.add(this.particleGroup);

    for (let i = 0; i < this.maxParticles; i++) {
      const sprite = new THREE.Sprite(this.dustMat);
      sprite.visible = false;
      this.particleGroup.add(sprite);
      this.particles.push({
        mesh: sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        type: 'dust',
      });
    }
    this._particleIdx = 0;

    // Object-pooled Tire Marks on mud, sand, snow/ice, and dusty trails
    this.maxTireMarks = 200;
    this.tireMarks = [];
    this._tireMarkIdx = 0;
    this._lastTireMarkPos = [null, null, null, null];
    const markGeo = new THREE.PlaneGeometry(0.54, 0.98);
    markGeo.rotateX(-Math.PI / 2);

    this.markMats = {
      mud: new THREE.MeshBasicMaterial({ color: '#1e1209', transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      sand: new THREE.MeshBasicMaterial({ color: '#8a6230', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      snow: new THREE.MeshBasicMaterial({ color: '#6b8aa3', transparent: true, opacity: 0.56, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
      trail: new THREE.MeshBasicMaterial({ color: '#2b2219', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    };

    this.tireMarkGroup = new THREE.Group();
    this.scene.add(this.tireMarkGroup);
    for (let i = 0; i < this.maxTireMarks; i++) {
      const mesh = new THREE.Mesh(markGeo, this.markMats.trail);
      mesh.visible = false;
      mesh.frustumCulled = true;
      this.tireMarkGroup.add(mesh);
      this.tireMarks.push(mesh);
    }
  }

  setSteeringSensitivity(val) {
    this.steeringSensitivity = Math.max(0.5, Math.min(1.6, Number(val) || 1.0));
  }

  setParticleDensity(factor) {
    this.particleDensity = Math.max(0.25, Math.min(1.0, Number(factor) || 1.0));
  }

  _stampTireMark(wheelIndex, hitPoint, hitNormal, surfaceKind, yaw) {
    const prev = this._lastTireMarkPos[wheelIndex];
    if (prev && Math.hypot(hitPoint.x - prev.x, hitPoint.z - prev.z) < 0.68) return;

    if (!this._lastTireMarkPos[wheelIndex]) {
      this._lastTireMarkPos[wheelIndex] = new THREE.Vector3();
    }
    this._lastTireMarkPos[wheelIndex].set(hitPoint.x, hitPoint.y, hitPoint.z);

    const mesh = this.tireMarks[this._tireMarkIdx];
    this._tireMarkIdx = (this._tireMarkIdx + 1) % this.maxTireMarks;
    mesh.visible = true;
    mesh.material = this.markMats[surfaceKind] || this.markMats.trail;
    mesh.position.set(hitPoint.x, hitPoint.y + 0.09, hitPoint.z);

    // Align quad flush with ground normal & heading yaw
    const up = new THREE.Vector3(hitNormal.x, hitNormal.y, hitNormal.z).normalize();
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    mesh.rotateY(yaw);
  }

  _spawnParticle(pos, type, speedFactor) {
    const p = this.particles[this._particleIdx];
    this._particleIdx = (this._particleIdx + 1) % this.maxParticles;
    p.mesh.visible = true;
    const isMud = type === 'mud';
    const isWater = type === 'water';
    const isSand = type === 'sand';
    const isSmoke = type === 'smoke';
    p.mesh.material = isSmoke
      ? this.smokeMat
      : isWater
      ? this.waterMat
      : isMud
      ? this.mudMat
      : isSand
      ? this.sandMat
      : this.dustMat;
    p.mesh.position.copy(pos);
    const scale = (isSmoke ? 1.15 : isWater ? 0.85 : isMud ? 0.65 : 1.05) + Math.random() * 0.55;
    p.mesh.scale.setScalar(scale);

    p.vel.set(
      (Math.random() - 0.5) * (isWater ? 4.2 : isMud ? 3.0 : isSmoke ? 1.6 : 2.1),
      (isSmoke ? 1.35 : isWater ? 4.0 : isMud ? 3.0 : 1.5) + Math.random() * (isWater ? 3.0 : isMud ? 2.2 : 1.2) + speedFactor * (isSmoke ? 0.45 : 0.85),
      (Math.random() - 0.5) * (isWater ? 4.2 : isMud ? 3.0 : isSmoke ? 1.6 : 2.1)
    );
    p.life = 0;
    p.maxLife = isSmoke
      ? 1.15 + Math.random() * 0.45
      : isWater
      ? 0.52 + Math.random() * 0.25
      : isMud
      ? 0.55 + Math.random() * 0.25
      : 0.82 + Math.random() * 0.4;
    p.type = type;
  }

  /**
   * Resets Jeep upright at spawn (or flipped upright in place when requested).
   */
  reset(toSpawn = true) {
    const targetX = toSpawn ? this._spawnPos.x : this.chassisBody.position.x;
    const targetZ = toSpawn ? this._spawnPos.z : this.chassisBody.position.z;
    const groundY = this.terrain.getHeightAt(targetX, targetZ);

    this.chassisBody.position.set(targetX, groundY + 1.55, targetZ);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);

    // Preserve facing yaw when flipping upright in place
    if (toSpawn) {
      this.chassisBody.quaternion.set(0, 0, 0, 1);
    } else {
      const e = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion(
          this.chassisBody.quaternion.x,
          this.chassisBody.quaternion.y,
          this.chassisBody.quaternion.z,
          this.chassisBody.quaternion.w
        ),
        'YXZ'
      );
      const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.y, 0));
      this.chassisBody.quaternion.set(upright.x, upright.y, upright.z, upright.w);
    }

    this.steerAngle = 0;
    for (let i = 0; i < 4; i++) {
      this.vehicle.applyEngineForce(0, i);
      this.vehicle.setBrake(0, i);
      this.vehicle.setSteeringValue(0, i);
    }
  }

  /**
   * Spawns the Jeep cleanly at an exact world coordinate and heading for Career/Challenge missions.
   */
  resetTo(x, z, yaw = 0, fuelPct = 100) {
    const groundY = this.terrain.getHeightAt(x, z);
    this.chassisBody.position.set(x, groundY + 1.55, z);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    this.chassisBody.quaternion.set(q.x, q.y, q.z, q.w);

    // Sync mesh immediately so CameraManager.snapToVehicle aims downrange on frame 0
    this.chassisMesh.position.set(x, groundY + 1.55, z);
    this.chassisMesh.quaternion.copy(q);

    this.fuel = this.stats.fuelCapacity * (Math.max(5, Math.min(100, fuelPct)) / 100);
    this.fuelPct = Math.round((this.fuel / this.stats.fuelCapacity) * 100);
    this.outOfFuel = false;
    this.damage = 0;
    this.distanceM = 0;
    this.airTime = 0;
    this._hasLastDistPos = false;
    this.steerAngle = 0;
    for (let i = 0; i < 4; i++) {
      this.vehicle.applyEngineForce(0, i);
      this.vehicle.setBrake(0, i);
      this.vehicle.setSteeringValue(0, i);
    }
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    const intensity = this.headlightsOn ? (this._isNightLighting ? 42 : 16) : 0;
    for (const spot of this.headlights) {
      spot.intensity = intensity;
    }
    if (this.headlightBeams) {
      for (const beam of this.headlightBeams) {
        beam.visible = this.headlightsOn;
      }
    }
    if (this.beamMat) {
      this.beamMat.uniforms.uOpacity.value = this.headlightsOn ? (this._isNightLighting ? 0.24 : 0.04) : 0.0;
    }
    if (this.beamCoreMat) {
      this.beamCoreMat.uniforms.uOpacity.value = this.headlightsOn ? (this._isNightLighting ? 0.36 : 0.06) : 0.0;
    }
    this.headlightMat.emissiveIntensity = this.headlightsOn ? (this._isNightLighting ? 4.0 : 2.6) : 0.05;
    this.lightBarMat.emissiveIntensity = this.headlightsOn ? (this._isNightLighting ? 3.4 : 1.9) : 0.05;
    return this.headlightsOn;
  }

  /**
   * Applies control inputs, mud terrain physics, automatic transmission, and updates visuals.
   * @param {{ throttle: number, brake: number, steer: number, handbrake: boolean }} input
   * @param {number} dt
   */
  update(input, dt, weatherWetGrip = 1.0) {
    // 1. Compute signed forward speed along Jeep's +Z axis
    this.chassisBody.quaternion.vmult(new CANNON.Vec3(0, 0, 1), this._tempForward);
    const v = this.chassisBody.velocity;
    this.forwardSpeed = v.x * this._tempForward.x + v.y * this._tempForward.y + v.z * this._tempForward.z;
    const totalSpeedMs = Math.hypot(v.x, v.z);
    this.speedKmh = Math.round(totalSpeedMs * 3.6);

    const chassisX = this.chassisBody.position.x;
    const chassisY = this.chassisBody.position.y;
    const chassisZ = this.chassisBody.position.z;
    this.zone = this.terrain.getZoneAt(chassisX, chassisZ);

    // 2. Smooth speed-sensitive steering (+1 = left -> positive angle turns LEFT)
    const speedFactor = THREE.MathUtils.clamp(1 - totalSpeedMs / 36, 0.48, 1.0);
    const targetSteer = input.steer * this.maxSteerAngle * speedFactor * this.steeringSensitivity;
    const steerLerpSpeed = (input.steer !== 0 ? 7.5 : 10.5) * Math.max(0.75, this.steeringSensitivity);
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, steerLerpSpeed * dt));
    this.vehicle.setSteeringValue(this.steerAngle, 0);
    this.vehicle.setSteeringValue(this.steerAngle, 1);

    // 3. Evaluate mud, ice, sand, water, and wet-weather grip underneath each wheel
    let maxMud = 0;
    let maxIce = 0;
    let maxWater = 0;
    let maxSand = 0;
    let onGround = 0;
    const phys = this.vehicleBasePhysics;
    for (let i = 0; i < 4; i++) {
      const wi = this.vehicle.wheelInfos[i];
      if (wi.isInContact) {
        onGround++;
        const hp = wi.raycastResult.hitPointWorld;
        const m = this.terrain.getMudFactor(hp.x, hp.z);
        const ice = this.terrain.getIceFactor(hp.x, hp.z);
        const water = this.terrain.getWaterDepth(hp.x, hp.z, hp.y);
        const sand = this.terrain.getSandFactor ? this.terrain.getSandFactor(hp.x, hp.z) : 0;
        if (m > maxMud) maxMud = m;
        if (ice > maxIce) maxIce = ice;
        if (water > maxWater) maxWater = water;
        if (sand > maxSand) maxSand = sand;

        // Combine base model grip + tire upgrades + wet rain factor + mud/ice slipperiness
        const baseGrip = (phys.baseGrip + this.stats.tireGripBonus) * weatherWetGrip;
        const mudGrip = (1.75 + this.stats.tireGripBonus * 1.15) * phys.mudBonus * weatherWetGrip;
        let grip = THREE.MathUtils.lerp(baseGrip, mudGrip, m);
        if (sand > 0.3) {
          grip = THREE.MathUtils.lerp(grip, baseGrip * 0.88, sand);
        }
        if (ice > 0.05) {
          const iceGrip = 0.72 * phys.iceBonus + this.stats.tireGripBonus * 0.25;
          grip = THREE.MathUtils.lerp(grip, iceGrip, ice);
        }
        if (input.handbrake && i >= 2) {
          grip = Math.min(grip, 0.85);
        }
        wi.frictionSlip = grip;
      }
    }
    this.wheelsOnGround = onGround;
    this.mudFactor = THREE.MathUtils.lerp(this.mudFactor, maxMud, Math.min(1, dt * 6));
    this.iceFactor = THREE.MathUtils.lerp(this.iceFactor, maxIce, Math.min(1, dt * 6));
    this.sandFactor = maxSand;
    const prevWater = this.waterDepth;
    this.waterDepth = THREE.MathUtils.lerp(this.waterDepth, maxWater, Math.min(1, dt * 7));

    // Trigger splash sound when splashing into shallow river/lake water
    if (this.waterDepth > 0.14 && totalSpeedMs > 2.4) {
      const now = performance.now();
      if ((prevWater < 0.08 && now - this._lastSplashMs > 300) || now - this._lastSplashMs > 620) {
        this._lastSplashMs = now;
        if (this.callbacks.onWaterSplash) {
          this.callbacks.onWaterSplash(Math.min(1, totalSpeedMs / 14));
        }
      }
    }

    // Gentle shallow-water wading drag
    if (this.waterDepth > 0.12 && onGround > 0) {
      const waterDamp = Math.max(0.82, 1 - this.waterDepth * 0.95 * dt);
      v.x *= waterDamp;
      v.z *= waterDamp;
    }

    // Big-air jump detection + surface badge readout
    if (onGround === 0) {
      this.surface = 'AIR';
      this.airTime += dt;
    } else {
      if (this.airTime > 0.65 && this.callbacks.onBigAir) {
        this.callbacks.onBigAir(this.airTime);
      }
      this.airTime = 0;
      if (this.waterDepth > 0.14) {
        this.surface = 'WATER';
      } else if (this.iceFactor > 0.3) {
        this.surface = 'ICE';
      } else if (this.mudFactor > 0.25) {
        this.surface = 'MUD';
      } else if (maxSand > 0.35) {
        this.surface = 'SAND';
      } else {
        this.surface = 'TRAIL';
      }
    }

    // Distance traveled accumulation
    const px = chassisX;
    const pz = chassisZ;
    if (this._hasLastDistPos) {
      const distStep = Math.hypot(px - this._lastPosForDist.x, pz - this._lastPosForDist.z);
      if (distStep > 0.02 && distStep < 5.0) {
        this.distanceM += distStep;
        if (this.callbacks.onDistance) this.callbacks.onDistance(distStep);
      }
    }
    this._lastPosForDist.set(px, 0, pz);
    this._hasLastDistPos = true;
    this._lastPosForDist.set(px, 0, pz);
    this._hasLastDistPos = true;

    // Bonus mud-bogging coin timer
    if (this.mudFactor > 0.35 && totalSpeedMs > 2.2) {
      this._mudCoinTimer += dt;
      if (this._mudCoinTimer >= 1.2) {
        this._mudCoinTimer = 0;
        if (this.callbacks.onMudBonus) this.callbacks.onMudBonus();
      }
    }

    // Apply muddy rolling resistance drag (mitigated by tire upgrades)
    if (this.mudFactor > 0.15 && onGround > 0) {
      const dragCoeff = this.mudFactor * Math.max(0.45, 1.1 - this.stats.mudDragReduction);
      const damp = Math.max(0.85, 1 - dragCoeff * dt);
      v.x *= damp;
      v.z *= damp;
    }

    // Fuel consumption (drains faster on throttle & in deep mud; reduced by Fuel Tank upgrades)
    const fuelBurnBase = 0.22; // gentle idle sip
    const throttleBurn = (input.throttle > 0.01 ? 1.85 : input.brake > 0.01 && this.isReversing ? 1.35 : 0);
    const mudBurn = this.mudFactor > 0.25 && totalSpeedMs > 1.0 ? 0.55 : 0;
    this.fuel = Math.max(0, this.fuel - (fuelBurnBase + throttleBurn + mudBurn) * this.stats.fuelEfficiency * dt);
    this.fuelPct = Math.round((this.fuel / this.stats.fuelCapacity) * 100);
    this.outOfFuel = this.fuel <= 0.05;

    // 4. Smart Acceleration / Brake / Reverse / Handbrake logic
    // Remember verified Cannon-es sign: negative engineForce drives FORWARD (+Z), positive drives REVERSE (-Z).
    let engineForce = 0;
    let frontBrake = 0;
    let rearBrake = 0;
    this.isBraking = false;
    this.isReversing = false;
    this.handbrakeActive = input.handbrake;

    const maxForwardSpeed = 24.5 + this.stats.topSpeedBonusMs;
    const maxReverseSpeed = 9.5 + this.stats.topSpeedBonusMs * 0.3;
    const damageFactor = this.damage >= 100 ? 0.48 : 1 - (this.damage / 100) * 0.18;
    const maxEngineForce = this.baseMaxEngineForce * this.stats.engineMultiplier * damageFactor;
    const brakeScale = this.stats.brakeMultiplier;

    if (!this.outOfFuel && input.throttle > 0.01) {
      if (this.forwardSpeed < -1.0) {
        // Rolling backwards -> brake first before surging forward
        frontBrake = 135 * brakeScale;
        rearBrake = 115 * brakeScale;
        this.isBraking = true;
      } else if (this.forwardSpeed < maxForwardSpeed) {
        const taper = 1 - Math.pow(Math.max(0, this.forwardSpeed) / maxForwardSpeed, 1.8) * 0.65;
        const torqueBoost = this.mudFactor > 0.2 ? 1.22 : 1.0; // Low-range 4x4 grunt in mud!
        engineForce = -maxEngineForce * input.throttle * taper * torqueBoost;
      }
    } else if (input.brake > 0.01) {
      if (this.forwardSpeed > 1.2) {
        // Moving forward -> apply service brakes
        frontBrake = 148 * input.brake * brakeScale;
        rearBrake = 128 * input.brake * brakeScale;
        this.isBraking = true;
      } else if (!this.outOfFuel && this.forwardSpeed > -maxReverseSpeed) {
        // Stopped or already moving backward -> reverse gear
        engineForce = maxEngineForce * 0.65 * input.brake;
        this.isReversing = true;
      } else {
        frontBrake = 90;
        rearBrake = 90;
      }
    } else if (!input.handbrake && Math.abs(this.forwardSpeed) < 0.8) {
      // Gentle hill-hold drag when idling near rest
      frontBrake = 16;
      rearBrake = 16;
    }

    if (input.handbrake) {
      rearBrake = 260 * brakeScale;
      this.isBraking = true;
    }

    // Skid detection for SoundManager tire squeal / gravel slide
    const lateralDirX = -this._tempForward.z;
    const lateralDirZ = this._tempForward.x;
    const lateralSpeed = Math.abs(v.x * lateralDirX + v.z * lateralDirZ);
    this.isSkidding =
      onGround > 0 &&
      totalSpeedMs > 3.5 &&
      ((input.handbrake && Math.abs(this.forwardSpeed) > 3.0) || lateralSpeed > 3.6 || (this.isBraking && totalSpeedMs > 8));

    // Apply 4x4 torque (AWD) across all 4 wheels
    const perWheelForce = engineForce * 0.25;
    for (let i = 0; i < 4; i++) {
      const wheelForce = input.handbrake && i >= 2 ? 0 : perWheelForce;
      this.vehicle.applyEngineForce(wheelForce, i);
      this.vehicle.setBrake(i < 2 ? frontBrake : rearBrake, i);
    }

    // 5. Automatic 5-speed transmission & engine RPM calculation for HUD
    const absFwd = Math.abs(this.forwardSpeed);
    if (this.outOfFuel) {
      this.gear = 'N';
      this.rpm = THREE.MathUtils.lerp(this.rpm, 0, Math.min(1, dt * 6));
    } else if (this.isReversing || this.forwardSpeed < -0.6) {
      this.gear = 'R';
      this.rpm = THREE.MathUtils.clamp(950 + absFwd * 380, 900, 4800);
    } else if (absFwd < 0.65 && input.throttle < 0.05) {
      this.gear = 'N';
      this.rpm = 850 + input.throttle * 1200;
    } else {
      const kmh = this.forwardSpeed * 3.6;
      if (kmh < 18) this.gear = '1';
      else if (kmh < 34) this.gear = '2';
      else if (kmh < 50) this.gear = '3';
      else if (kmh < 68) this.gear = '4';
      else this.gear = '5';

      const gearBands = { 1: [0, 20], 2: [16, 36], 3: [30, 52], 4: [46, 70], 5: [62, 118] };
      const [lo, hi] = gearBands[this.gear];
      const bandT = THREE.MathUtils.clamp((kmh - lo) / (hi - lo), 0, 1);
      const targetRpm = 1400 + bandT * 4300 + input.throttle * 550;
      this.rpm = THREE.MathUtils.lerp(this.rpm, Math.min(6200, targetRpm), Math.min(1, dt * 8));
    }

    // 6. Sync Three.js chassis mesh, lamps, steering wheel, wheels & suspension struts
    this.chassisMesh.position.set(
      this.chassisBody.position.x,
      this.chassisBody.position.y,
      this.chassisBody.position.z
    );
    this.chassisMesh.quaternion.set(
      this.chassisBody.quaternion.x,
      this.chassisBody.quaternion.y,
      this.chassisBody.quaternion.z,
      this.chassisBody.quaternion.w
    );

    // Dynamic brake & reverse lamps
    this.taillightMat.emissiveIntensity = this.isBraking ? 3.2 : 0.65;
    this.reverseLightMat.emissiveIntensity = this.isReversing ? 2.8 : 0.0;

    // Animated cockpit steering wheel & gear shifter
    this.steeringWheelPivot.rotation.z = -this.steerAngle * 3.4;
    const shifterTarget = this.gear === 'R' ? -0.22 : this.gear === 'N' ? 0 : 0.16;
    this.shifterMesh.rotation.x = THREE.MathUtils.lerp(this.shifterMesh.rotation.x, shifterTarget, Math.min(1, dt * 10));

    // Sync wheels + coil-over suspension struts + spawn dirt/mud/sand/water particles & tire marks
    const emitChance = totalSpeedMs > 1.8 ? Math.min(0.92, totalSpeedMs / 10) : 0;
    for (let i = 0; i < 4; i++) {
      // Snapshot contact result BEFORE updateWheelTransform(i), because cannon-es resets
      // wi.isInContact inside its internal castRay() call during updateWheelTransform().
      const wi = this.vehicle.wheelInfos[i];
      const wasInContact = wi.isInContact;
      const hitX = wi.raycastResult.hitPointWorld.x;
      const hitY = wi.raycastResult.hitPointWorld.y;
      const hitZ = wi.raycastResult.hitPointWorld.z;
      const normX = wi.raycastResult.hitNormalWorld.x;
      const normY = wi.raycastResult.hitNormalWorld.y;
      const normZ = wi.raycastResult.hitNormalWorld.z;

      this.vehicle.updateWheelTransform(i);
      const t = wi.worldTransform;
      const mesh = this.wheelMeshes[i];
      mesh.position.set(t.position.x, t.position.y, t.position.z);
      mesh.quaternion.set(t.quaternion.x, t.quaternion.y, t.quaternion.z, t.quaternion.w);

      // Update visible coil-over shock strut connecting wheel well to hub
      const mountWorld = this._tempVec.copy(this.wheelMountLocal[i]);
      mountWorld.applyQuaternion(this.chassisMesh.quaternion).add(this.chassisMesh.position);
      const hubWorld = this._tempVec2.set(t.position.x, t.position.y + 0.05, t.position.z);
      const len = mountWorld.distanceTo(hubWorld);

      const shock = this.shockMeshes[i];
      shock.position.copy(mountWorld).add(hubWorld).multiplyScalar(0.5);
      shock.scale.set(1, Math.max(0.15, len), 1);
      this._tempQuat.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        mountWorld.sub(hubWorld).normalize()
      );
      shock.quaternion.copy(this._tempQuat);

      // Tire marks & surface particles (water spray, mud splashes, golden sand plumes, dust)
      if (wasInContact && totalSpeedMs > 1.2) {
        const hp = { x: hitX, y: hitY, z: hitZ };
        const hn = { x: normX, y: normY, z: normZ };
        const wDepth = this.terrain.getWaterDepth(hp.x, hp.z, hp.y);
        const mudVal = this.terrain.getMudFactor(hp.x, hp.z);
        const sandVal = this.terrain.getSandFactor ? this.terrain.getSandFactor(hp.x, hp.z) : 0;
        const isSnowZone = hp.x > 18 && hp.z > 18;
        const yaw = Math.atan2(this._tempForward.x, this._tempForward.z);

        // Stamp persistent pooled tire tracks on mud, sand, snow, or trail while moving
        if (wDepth <= 0.1 && (mudVal > 0.12 || sandVal > 0.2 || isSnowZone || this.isSkidding || totalSpeedMs > 2.2)) {
          const markKind =
            mudVal > 0.12 ? 'mud' : sandVal > 0.2 ? 'sand' : isSnowZone ? 'snow' : 'trail';
          this._stampTireMark(i, hp, hn, markKind, yaw);
        }

        if ((i >= 2 || mudVal > 0.2 || wDepth > 0.12 || this.isSkidding) && Math.random() < emitChance * dt * (this.isSkidding ? 64 : 48) * this.particleDensity) {
          const onAsphalt = Math.abs(hp.x) < 5.2 && hp.z > -36 && hp.z < 46;
          const type =
            wDepth > 0.12
              ? 'water'
              : this.isSkidding && (onAsphalt || mudVal < 0.12)
              ? 'smoke'
              : mudVal > 0.2
              ? 'mud'
              : sandVal > 0.25
              ? 'sand'
              : 'dust';
          const spawnPt = this._tempVec.set(
            hp.x,
            (type === 'water' ? this.terrain.waterLevel : hp.y) + (type === 'smoke' ? 0.24 : 0.18),
            hp.z
          );
          this._spawnParticle(spawnPt, type, totalSpeedMs / 10);
        }
      }
    }

    // Animate subtle volumetric headlight dust shimmer
    this._beamTime = (this._beamTime || 0) + dt;
    if (this.beamMat?.uniforms?.uTime) this.beamMat.uniforms.uTime.value = this._beamTime;
    if (this.beamCoreMat?.uniforms?.uTime) this.beamCoreMat.uniforms.uTime.value = this._beamTime;

    // 7. Advance soft-sprite particle physics
    for (const p of this.particles) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      const isWater = p.type === 'water';
      const isMud = p.type === 'mud';
      const isSmoke = p.type === 'smoke';
      p.vel.y -= (isWater ? 11.5 : isMud ? 10.5 : isSmoke ? 0.45 : 1.3) * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.maxLife;
      const grow = isSmoke ? 0.65 + (1 - t) * 1.15 : isMud || isWater ? 0.45 + (1 - t) * 0.45 : 0.55 + (1 - t) * 0.75;
      p.mesh.scale.setScalar(Math.max(0.15, grow * (isSmoke ? 0.92 : isWater ? 0.85 : isMud ? 0.62 : 0.72)));
    }
  }

  /**
   * Returns world position and quaternion of the Jeep chassis.
   */
  getWorldTransform(posOut, quatOut) {
    posOut.copy(this.chassisMesh.position);
    quatOut.copy(this.chassisMesh.quaternion);
  }

  /**
   * Releases shared particle and tire-mark geometries/materials for memory cleanup.
   */
  dispose() {
    if (this.softParticleTex) this.softParticleTex.dispose();
    if (this.beamMat) this.beamMat.dispose();
    if (this.beamCoreMat) this.beamCoreMat.dispose();
    if (this.tireMarks && this.tireMarks.length > 0) {
      this.tireMarks[0].geometry.dispose();
    }
    if (this.dustMat) this.dustMat.dispose();
    if (this.sandMat) this.sandMat.dispose();
    if (this.mudMat) this.mudMat.dispose();
    if (this.waterMat) this.waterMat.dispose();
    if (this.smokeMat) this.smokeMat.dispose();
    if (this.markMats) {
      for (const m of Object.values(this.markMats)) m.dispose();
    }
    if (this.particleGroup) this.scene.remove(this.particleGroup);
    if (this.tireMarkGroup) this.scene.remove(this.tireMarkGroup);
  }
}

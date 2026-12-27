import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
  createSoftParticleTexture,
  createHeadlightBeamMaterial,
} from '../graphics/PbrTextures.js';
import {
  createVehicleMaterialPack,
  buildOffRoadWheelGeometries,
  createOffRoadWheelMesh,
  buildMahindraTharModel,
  buildJeepGladiatorMojaveModel,
  buildKawasakiNinjaH2RModel,
} from '../graphics/VehicleModels.js';
import { ModelLoader } from '../graphics/ModelLoader.js';
import { buildCarDriver, buildSportbikeRider } from '../graphics/DriverCharacter.js';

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

    this.bodyPaintMat = new THREE.MeshPhysicalMaterial({
      color: '#d96c1f', // High-gloss Metallic Clearcoat Paint
      roughness: 0.18,
      metalness: 0.65,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 1.0,
      envMapIntensity: 1.6,
    });

    // Shared PBR material pack consuming all procedural UV textures
    this.vehicleMatPack = createVehicleMaterialPack(this.bodyPaintMat);
    this.rimMat = this.vehicleMatPack.materials.rimMat;
    this.beadlockMat = this.vehicleMatPack.materials.beadlockMat;

    // Shared emissive light materials driven by headlights toggle, braking, reversing & night mode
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
    this.lightBarMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#fef08a',
      emissiveIntensity: 1.8,
    });

    const sharedLights = {
      headlightMat: this.headlightMat,
      taillightMat: this.taillightMat,
      reverseLightMat: this.reverseLightMat,
      lightBarMat: this.lightBarMat,
    };

    // Build shared high-poly 64-segment tire + rim geometries once for lean GPU memory
    this.wheelGeos = buildOffRoadWheelGeometries(this.wheelRadius, this.wheelWidth);

    // 1. Mahindra Thar 4x4 (ID: 'trail') + Articulated 3D Driver
    this.tharModel = buildMahindraTharModel(
      this.vehicleMatPack.materials,
      sharedLights,
      this.wheelGeos
    );
    this.tharDriver = buildCarDriver({
      seatX: 0.42,
      seatY: 0.32,
      seatZ: -0.34,
      wheelX: 0.39,
      wheelY: 0.68,
      wheelZ: 0.14,
      jacketColor: '#2c3e50',
      capColor: '#d96c1f',
    });
    this.tharModel.group.add(this.tharDriver.group);
    this.chassisMesh.add(this.tharModel.group);

    // 2. Jeep Gladiator Mojave (ID: 'crawler') + Articulated 3D Driver
    this.gladiatorModel = buildJeepGladiatorMojaveModel(
      this.vehicleMatPack.materials,
      sharedLights,
      this.wheelGeos
    );
    this.gladiatorDriver = buildCarDriver({
      seatX: 0.43,
      seatY: 0.32,
      seatZ: -0.2,
      wheelX: 0.39,
      wheelY: 0.68,
      wheelZ: 0.22,
      jacketColor: '#374151',
      capColor: '#f97316',
    });
    this.gladiatorModel.group.add(this.gladiatorDriver.group);
    this.gladiatorModel.group.visible = false;
    this.chassisMesh.add(this.gladiatorModel.group);

    // 3. Kawasaki Ninja H2R (ID: 'expedition') + Aerodynamic 3D Racing Rider
    this.ninjaModel = buildKawasakiNinjaH2RModel(
      this.vehicleMatPack.materials,
      sharedLights
    );
    this.ninjaRider = buildSportbikeRider({ accentColor: '#59d400' });
    this.ninjaModel.leanGroup.add(this.ninjaRider.group);
    this.ninjaModel.group.visible = false;
    this.chassisMesh.add(this.ninjaModel.group);

    // External .glb / .gltf Loader (auto-loads public/models/*.glb if present, else procedural fallback)
    this.modelLoader = new ModelLoader();
    this.externalModels = {};
    this.customGlbModel = null;
    this.customGlbName = '';
    this.isCockpitView = false;
    this._externalWheelSpin = 0;
    this._preloadExternalModels();

    this.steeringWheelPivot = this.tharModel.steeringWheelPivot;
    this.shifterMesh = this.tharModel.shifterMesh;
    this._motoWheelSpin = 0;

    // Dual-layer volumetric headlight SpotLights + Inner Core & Outer Haze Cones
    this.headlights = [];
    this.headlightBeams = [];
    this.headlightTargets = [];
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
      this.headlightTargets.push(target);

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
  }

  _buildModelVariantAddons() {
    // Full high-poly models are built in _buildVisualChassis via VehicleModels.js.
  }

  _buildVisualWheels() {
    const shockMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      roughness: 0.24,
      metalness: 0.72,
      envMapIntensity: 1.4,
    });
    this.shockMat = shockMat;

    this.wheelMeshes = [];
    this.wheelCalipers = [];
    this.shockMeshes = [];
    this.wheelSpokeConfigs = [];

    // Register spare wheel spoke groups so Garage wheel customization updates them too!
    if (this.tharModel?.spareSpokeGroup) {
      this.wheelSpokeConfigs.push({ group: this.tharModel.spareSpokeGroup, count: 5 });
      this._populateSpokes(this.tharModel.spareSpokeGroup, 5);
    }
    if (this.gladiatorModel?.bedSpareSpokeGroup) {
      this.wheelSpokeConfigs.push({ group: this.gladiatorModel.bedSpareSpokeGroup, count: 5 });
      this._populateSpokes(this.gladiatorModel.bedSpareSpokeGroup, 5);
    }

    for (let i = 0; i < 4; i++) {
      const isLeft = i % 2 === 0;
      const wObj = createOffRoadWheelMesh(this.wheelGeos, this.vehicleMatPack.materials, {
        isLeft,
        caliperMat: this.vehicleMatPack.materials.caliperRed,
      });

      this.wheelSpokeConfigs.push({ group: wObj.spokeGroup, count: 5 });
      this._populateSpokes(wObj.spokeGroup, 5);

      this.scene.add(wObj.group);
      this.wheelMeshes.push(wObj.group);
      this.wheelCalipers.push(wObj.caliper);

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
    const geo = new THREE.BoxGeometry(0.052, spokeCount >= 7 ? 0.05 : 0.072, this.wheelRadius * 0.94);
    for (let s = 0; s < spokeCount; s++) {
      const spoke = new THREE.Mesh(geo, this.rimMat);
      spoke.rotation.x = (s / spokeCount) * Math.PI * 2;
      group.add(spoke);
    }
  }

  /**
   * Applies vehicle model kit (Mahindra Thar 4x4, Jeep Gladiator Mojave, Kawasaki Ninja H2R),
   * paint color, wheel style, and performance upgrade stats from GarageManager.
   */
  applyGarageConfig(config) {
    if (!config) return;

    // 1. Switch High-Poly 3D Vehicle Model
    if (config.vehicle && config.vehicle.physics) {
      const v = config.vehicle;
      const phys = v.physics;
      const isBike = v.id === 'expedition';
      const isMojave = v.id === 'crawler';
      this.vehicleModelId = v.id;
      this.vehicleBasePhysics = { ...phys };
      this.baseMaxEngineForce = phys.baseEngineForce;

      this._syncActiveModelVisibility();

      // Active steering wheel pivot for Cockpit view animation
      if (this.tharModel && v.id === 'trail') {
        this.steeringWheelPivot = this.tharModel.steeringWheelPivot;
      } else if (this.gladiatorModel && isMojave) {
        this.steeringWheelPivot = this.gladiatorModel.steeringWheelPivot;
      }

      // Reposition headlights & volumetric cones to match active vehicle nose
      const lampOffsets = isBike
        ? [
            { x: -0.14, y: 0.34, z: 1.15 },
            { x: 0.14, y: 0.34, z: 1.15 },
          ]
        : isMojave
        ? [
            { x: -0.62, y: 0.37, z: 2.18 },
            { x: 0.62, y: 0.37, z: 2.18 },
          ]
        : [
            { x: -0.58, y: 0.36, z: 2.08 },
            { x: 0.58, y: 0.36, z: 2.08 },
          ];
      for (let h = 0; h < 2; h++) {
        const o = lampOffsets[h];
        if (this.headlights[h]) this.headlights[h].position.set(o.x, o.y + 0.04, o.z + 0.07);
        if (this.headlightBeams[h * 2]) this.headlightBeams[h * 2].position.set(o.x, o.y, o.z);
        if (this.headlightBeams[h * 2 + 1]) this.headlightBeams[h * 2 + 1].position.set(o.x, o.y, o.z);
      }

      // Caliper color: Mojave orange on Gladiator, Brembo red on Thar
      if (this.wheelCalipers && this.vehicleMatPack) {
        const calMat = isMojave
          ? this.vehicleMatPack.materials.orangeAccent
          : this.vehicleMatPack.materials.caliperRed;
        for (const c of this.wheelCalipers) c.material = calMat;
      }

      // Scale & align physics wheels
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
   * Asynchronously checks public/models/vehicles.json and loads real .glb models when present.
   * Loads the active vehicle first for instant startup, attaches articulated 3D drivers/riders,
   * and gracefully falls back to the procedural PBR models if any .glb is absent.
   */
  async _preloadExternalModels() {
    const order = [
      this.vehicleModelId,
      ...['trail', 'crawler', 'expedition'].filter((id) => id !== this.vehicleModelId),
    ];
    for (const id of order) {
      try {
        const loaded = await this.modelLoader.loadVehicleModel(id);
        if (loaded?.group) {
          this._attachDriverToExternal(loaded, id);
          const mountObj = loaded.leanRoot || loaded.group;
          mountObj.visible = false;
          this.chassisMesh.add(mountObj);
          this.externalModels[id] = loaded;
          if (this.vehicleModelId === id && !this.customGlbModel) {
            this._syncActiveModelVisibility();
          }
        }
      } catch {
        // Silent graceful fallback to procedural model
      }
    }
  }

  /**
   * Positions and scales a visible 3D Driver (cars) or MotoGP Rider (Ninja H2R) relative to
   * a normalized .glb bounding box so they always sit cleanly inside the cab or on the saddle.
   */
  _attachDriverToExternal(loaded, id) {
    if (!loaded?.group || loaded.driver) return;
    const isBike = Boolean(loaded.isBike || id === 'expedition');
    const b = loaded.bounds;
    const size = b?.size || new THREE.Vector3(1.9, 1.8, 4.3);
    const center = b?.center || new THREE.Vector3(0, 0, 0);
    const minY = b?.box?.min?.y ?? -0.96;

    if (isBike) {
      // Wrap bike + rider together in a lean pivot at ground contact so both tilt cleanly in corners
      const leanRoot = new THREE.Group();
      const pivotY = minY;
      leanRoot.position.set(0, pivotY, 0);
      loaded.group.position.y -= pivotY;
      leanRoot.add(loaded.group);

      const rider = buildSportbikeRider({ accentColor: '#59d400' });
      const bikeScale = THREE.MathUtils.clamp(size.y / 1.18, 0.88, 1.25);
      rider.group.scale.setScalar(bikeScale);
      // Saddle sits slightly behind center around ~54% height above bottom tire contact
      rider.group.position.set(
        center.x,
        size.y * 0.44,
        center.z - size.z * 0.04
      );
      leanRoot.add(rider.group);

      loaded.leanRoot = leanRoot;
      loaded.driver = rider;
    } else {
      const isMojave = id === 'crawler';
      const seatX = center.x + size.x * 0.19; // Front-left driver seat (+X)
      const seatY = minY + size.y * (isMojave ? 0.43 : 0.42);
      const seatZ = center.z + size.z * (isMojave ? 0.04 : -0.04);
      const wheelZ = seatZ + 0.46;
      const wheelY = seatY + 0.34;
      const driver = buildCarDriver({
        seatX,
        seatY,
        seatZ,
        wheelX: seatX - 0.02,
        wheelY,
        wheelZ,
        jacketColor: isMojave ? '#374151' : '#2c3e50',
        capColor: isMojave ? '#f97316' : '#d96c1f',
      });
      const driverScale = THREE.MathUtils.clamp(size.y / 1.85, 0.88, 1.12);
      driver.group.scale.setScalar(driverScale);
      // Compensate seat offset for driverScale so hips remain exactly on seatX/Y/Z
      driver.group.position.set(
        seatX * (1 - driverScale),
        seatY * (1 - driverScale),
        seatZ * (1 - driverScale)
      );
      loaded.group.add(driver.group);
      loaded.driver = driver;
    }
  }

  /**
   * Ensures only the active model (custom .glb > external .glb > procedural PBR) is visible
   * and toggles the 4 procedural wheel/shock meshes appropriately.
   */
  _syncActiveModelVisibility() {
    const id = this.vehicleModelId;
    const isBike = id === 'expedition';
    const hasCustom = Boolean(this.customGlbModel);
    const extModel = !hasCustom ? this.externalModels[id] : null;
    const useProcedural = !hasCustom && !extModel;

    if (this.tharModel) this.tharModel.group.visible = useProcedural && id === 'trail';
    if (this.gladiatorModel) this.gladiatorModel.group.visible = useProcedural && id === 'crawler';
    if (this.ninjaModel) this.ninjaModel.group.visible = useProcedural && isBike;

    for (const [key, m] of Object.entries(this.externalModels)) {
      const mountObj = m?.leanRoot || m?.group;
      if (mountObj) mountObj.visible = Boolean(extModel && key === id);
    }
    if (this.customGlbModel) {
      const customMount = this.customGlbModel.leanRoot || this.customGlbModel.group;
      if (customMount) customMount.visible = hasCustom;
    }

    const activeExt = this.customGlbModel || extModel;
    const hideProceduralWheels = isBike || Boolean(activeExt && activeExt.wheelPivots.length >= 2);
    for (let i = 0; i < 4; i++) {
      if (this.wheelMeshes[i]) this.wheelMeshes[i].visible = !hideProceduralWheels;
      if (this.shockMeshes[i]) this.shockMeshes[i].visible = !hideProceduralWheels;
    }

    this.setCockpitView(this.isCockpitView);
  }

  /**
   * Loads a user-picked local .glb / .gltf File directly from phone/PC storage for live driving.
   */
  async loadCustomGlbFile(file) {
    const isBike = this.vehicleModelId === 'expedition';
    const prepared = await this.modelLoader.loadCustomFile(file, { isBike });
    if (!prepared) return { ok: false, reason: 'Could not read .glb file' };

    if (this.customGlbModel) {
      const oldMount = this.customGlbModel.leanRoot || this.customGlbModel.group;
      this.chassisMesh.remove(oldMount);
      if (this.customGlbModel.driver) this.customGlbModel.driver.dispose();
      this.modelLoader.disposeModel(this.customGlbModel);
    }

    this._attachDriverToExternal(prepared, this.vehicleModelId);
    this.customGlbModel = prepared;
    this.customGlbName = file.name;
    this._externalWheelSpin = 0;
    this.chassisMesh.add(prepared.leanRoot || prepared.group);
    this._syncActiveModelVisibility();

    return {
      ok: true,
      name: file.name,
      wheelsDetected: prepared.wheelPivots.length,
    };
  }

  /**
   * Removes the active custom .glb model and restores the configured external/procedural vehicle.
   */
  clearCustomGlb() {
    if (!this.customGlbModel) return;
    const oldMount = this.customGlbModel.leanRoot || this.customGlbModel.group;
    this.chassisMesh.remove(oldMount);
    if (this.customGlbModel.driver) this.customGlbModel.driver.dispose();
    this.modelLoader.disposeModel(this.customGlbModel);
    this.customGlbModel = null;
    this.customGlbName = '';
    this._syncActiveModelVisibility();
  }

  /**
   * Hides the active driver/rider head during Cockpit camera mode so the view never clips the helmet.
   */
  setCockpitView(isCockpit) {
    this.isCockpitView = Boolean(isCockpit);
    if (this.tharDriver) this.tharDriver.setHeadVisible(!this.isCockpitView);
    if (this.gladiatorDriver) this.gladiatorDriver.setHeadVisible(!this.isCockpitView);
    if (this.ninjaRider) this.ninjaRider.setHeadVisible(!this.isCockpitView);
    for (const m of Object.values(this.externalModels)) {
      if (m?.driver) m.driver.setHeadVisible(!this.isCockpitView);
    }
    if (this.customGlbModel?.driver) {
      this.customGlbModel.driver.setHeadVisible(!this.isCockpitView);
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

    const maxForwardSpeed = (this.vehicleBasePhysics?.maxSpeedMs || 24.5) + this.stats.topSpeedBonusMs;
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

    // Animated cockpit steering wheel & gear shifter (cars) + Ninja H2R fork/wheel/lean animation
    const isBike = this.vehicleModelId === 'expedition';
    if (this.steeringWheelPivot && !isBike) {
      this.steeringWheelPivot.rotation.z = -this.steerAngle * 3.4;
    }
    if (this.shifterMesh && !isBike) {
      const shifterTarget = this.gear === 'R' ? -0.22 : this.gear === 'N' ? 0 : 0.16;
      this.shifterMesh.rotation.x = THREE.MathUtils.lerp(this.shifterMesh.rotation.x, shifterTarget, Math.min(1, dt * 10));
    }
    if (this.tharDriver && this.tharModel?.group.visible) {
      this.tharDriver.update(this.steerAngle, dt);
    }
    if (this.gladiatorDriver && this.gladiatorModel?.group.visible) {
      this.gladiatorDriver.update(this.steerAngle, dt);
    }
    if (isBike && this.ninjaModel) {
      const rEff = 0.36 * 1.22;
      this._motoWheelSpin += (this.forwardSpeed * dt) / rEff;
      this.ninjaModel.frontWheelMesh.rotation.x = this._motoWheelSpin;
      this.ninjaModel.rearWheelMesh.rotation.x = this._motoWheelSpin;
      this.ninjaModel.frontForkPivot.rotation.y = this.steerAngle * 0.72;
      // Realistic hyperbike lean into corners proportional to steerAngle * speed
      const speedLean = THREE.MathUtils.clamp(totalSpeedMs / 18, 0, 1);
      const targetLean = THREE.MathUtils.clamp(-this.steerAngle * speedLean * 0.78, -0.34, 0.34);
      this.ninjaModel.leanGroup.rotation.z = THREE.MathUtils.lerp(
        this.ninjaModel.leanGroup.rotation.z,
        targetLean,
        Math.min(1, dt * 7.5)
      );
      if (this.ninjaRider) {
        this.ninjaRider.update(this.steerAngle, this.ninjaModel.leanGroup.rotation.z, dt);
      }
    }

    // Animate auto-detected wheels, dynamic lean, and attached 3D driver/rider on external or custom .glb models
    const activeExtModel = this.customGlbModel || this.externalModels?.[this.vehicleModelId];
    const extMount = activeExtModel?.leanRoot || activeExtModel?.group;
    if (activeExtModel && extMount?.visible) {
      if (activeExtModel.wheelPivots.length > 0) {
        for (const wp of activeExtModel.wheelPivots) {
          if (wp.isFront) {
            wp.steerPivot.rotation.y = this.steerAngle;
          }
          wp.spinPivot.rotation.x += (this.forwardSpeed * dt) / Math.max(0.18, wp.radius);
        }
      }
      if (activeExtModel.leanRoot) {
        const speedLean = THREE.MathUtils.clamp(totalSpeedMs / 18, 0, 1);
        const targetLean = THREE.MathUtils.clamp(-this.steerAngle * speedLean * 0.78, -0.34, 0.34);
        activeExtModel.leanRoot.rotation.z = THREE.MathUtils.lerp(
          activeExtModel.leanRoot.rotation.z,
          targetLean,
          Math.min(1, dt * 7.5)
        );
        if (activeExtModel.driver) {
          activeExtModel.driver.update(this.steerAngle, activeExtModel.leanRoot.rotation.z, dt);
        }
      } else if (activeExtModel.driver) {
        activeExtModel.driver.update(this.steerAngle, dt);
      }
    }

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
      // For the 2-wheel Kawasaki Ninja H2R, emit a single centered rear track instead of dual wide 4x4 tracks!
      const emitWheel = isBike ? i === 2 : true;
      if (wasInContact && totalSpeedMs > 1.2 && emitWheel) {
        const trackX = isBike ? this.chassisMesh.position.x - this._tempForward.x * 1.1 : hitX;
        const trackZ = isBike ? this.chassisMesh.position.z - this._tempForward.z * 1.1 : hitZ;
        const hp = { x: trackX, y: hitY, z: trackZ };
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
          this._stampTireMark(isBike ? 0 : i, hp, hn, markKind, yaw);
          if (isBike) {
            const lastIdx = (this._tireMarkIdx - 1 + this.maxTireMarks) % this.maxTireMarks;
            this.tireMarks[lastIdx].scale.set(0.42, 1, 1);
          } else {
            const lastIdx = (this._tireMarkIdx - 1 + this.maxTireMarks) % this.maxTireMarks;
            this.tireMarks[lastIdx].scale.set(1, 1, 1);
          }
        }

        if ((isBike || i >= 2 || mudVal > 0.2 || wDepth > 0.12 || this.isSkidding) && Math.random() < emitChance * dt * (this.isSkidding ? 64 : 48) * this.particleDensity) {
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
            (type === 'water' ? this.terrain.waterLevel : hp.y) + (type === 'smoke' ? 0.22 : 0.16),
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
   * Releases shared particle, tire-mark, wheel geometry, and PBR texture/material resources.
   */
  dispose() {
    if (this.tharDriver) this.tharDriver.dispose();
    if (this.gladiatorDriver) this.gladiatorDriver.dispose();
    if (this.ninjaRider) this.ninjaRider.dispose();
    if (this.customGlbModel && this.modelLoader) {
      if (this.customGlbModel.driver) this.customGlbModel.driver.dispose();
      this.modelLoader.disposeModel(this.customGlbModel);
    }
    if (this.externalModels && this.modelLoader) {
      for (const m of Object.values(this.externalModels)) {
        if (m.driver) m.driver.dispose();
        this.modelLoader.disposeModel(m);
      }
    }
    if (this.vehicleMatPack) this.vehicleMatPack.dispose();
    if (this.wheelGeos) {
      for (const val of Object.values(this.wheelGeos)) {
        if (val && typeof val.dispose === 'function') val.dispose();
      }
    }
    if (this.bodyPaintMat) this.bodyPaintMat.dispose();
    if (this.headlightMat) this.headlightMat.dispose();
    if (this.taillightMat) this.taillightMat.dispose();
    if (this.reverseLightMat) this.reverseLightMat.dispose();
    if (this.lightBarMat) this.lightBarMat.dispose();
    if (this.shockMat) this.shockMat.dispose();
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

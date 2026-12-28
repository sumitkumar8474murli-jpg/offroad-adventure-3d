import * as THREE from 'three';
import { NPC_SPOTS, WOODEN_BRIDGE, WATER_LEVEL } from '../world/Level1WorldData.js';

/**
 * Clean replacement Campaign Levels (old placeholder Levels 1-3 removed completely).
 * Level 1: THE GREAT MOUNTAIN JOURNEY — 15 connected locations, 6 playable stages,
 * interactive Villager & Resort NPCs, Cargo Delivery, real bridge/river/parking checks.
 */
export const CAREER_LEVELS = [
  {
    level: 1,
    id: 'great_mountain_journey',
    title: 'The Great Mountain Journey',
    difficulty: 'Easy',
    missionType: 'Cargo Delivery',
    targetPlaytime: '20–30 min',
    subtitle: 'Village Garage → Wooden Bridge → Mountain Resort (6 Stages)',
    objective: 'Load important cargo from Rohan and deliver it to the Mountain Resort Parking Area.',
    briefing: {
      speaker: 'Rohan · Village Dispatch',
      story:
        'Welcome to the valley! The Mountain Resort urgently needs supply crates delivered before sunset. Load the cargo at the Village Garage, cross the old Wooden Bridge, brave the Muddy Forest Track, climb the Winding Mountain Road past the Viewpoint, wade through the Shallow River Crossing, and park cleanly at the Resort!',
      cargo: 'Alpine Medical & Provision Crates (4×4 Secured)',
      rewards: '1000 Coins · 500 XP · Unlocks Level 2',
      stages: [
        '1. Village Departure — Meet Rohan, load cargo & reach Village Gate',
        '2. Village Road — Drive past Market, Houses & Fields to Village Exit',
        '3. Wooden Bridge — Cross the Flowing River bridge to Bridge Exit',
        '4. Green Forest & Muddy Road — Reach Forest Rest Area',
        '5. Mountain Climb & River Crossing — Viewpoint & Shallow River Exit',
        '6. Final Destination — Greet Ananya & park in the glowing Parking Zone',
      ],
    },
    timeLimitSec: 1800, // Generous 30-min campaign clock
    startPos: { x: -168.5, z: -156.0, yaw: Math.atan2(14, 4.5) },
    timeMode: 'day',
    weatherMode: 'clear',
    trackSafety: false,
    requiresCargo: true,
    startFuelPct: 100,
    rewards: { xp: 500, coins: 1000 },
    checkpoints: [
      {
        stage: 1,
        type: 'cargo',
        x: NPC_SPOTS.cargoZone.x,
        z: NPC_SPOTS.cargoZone.z,
        label: 'Load Cargo at Village Garage',
        tutorial: 'Drive next to the crates & press E/F (or tap Load Cargo).',
        radius: 8.5,
      },
      {
        stage: 1,
        type: 'gate',
        x: -138,
        z: -148,
        label: 'Village Gate Checkpoint',
        tutorial: 'PC: WASD/↑↓←→ Drive · Space HB · H Horn · C Cam · R Reset',
        radius: 9.0,
      },
      {
        stage: 2,
        type: 'checkpoint',
        x: -22,
        z: -115,
        label: 'Village Exit Checkpoint',
        radius: 9.0,
      },
      {
        stage: 3,
        type: 'bridge',
        x: 34,
        z: -115,
        label: 'Bridge Exit (Cross Wooden Bridge)',
        radius: 9.5,
      },
      {
        stage: 4,
        type: 'rest',
        x: 148,
        z: -22,
        label: 'Forest Rest Area Checkpoint',
        radius: 10.0,
      },
      {
        stage: 5,
        type: 'viewpoint',
        x: -72,
        z: 122,
        label: 'Mountain Viewpoint Checkpoint',
        radius: 10.5,
      },
      {
        stage: 5,
        type: 'river_exit',
        x: -148,
        z: 40,
        label: 'River Crossing Exit & Rocky Road',
        radius: 10.5,
      },
      {
        stage: 6,
        type: 'resort_npc',
        x: -158,
        z: -32,
        label: 'Mountain Resort Gate (Meet Ananya)',
        radius: 10.5,
      },
      {
        stage: 6,
        type: 'parking',
        x: NPC_SPOTS.parkingZone.x,
        z: NPC_SPOTS.parkingZone.z,
        label: 'Park Inside Glowing Parking Zone',
        radius: NPC_SPOTS.parkingZone.radius,
        isFinal: true,
      },
    ],
  },
  {
    level: 2,
    id: 'alpine_summit_locked',
    title: 'Alpine Summit Expedition',
    difficulty: 'Medium',
    missionType: 'Coming Next',
    targetPlaytime: 'Locked',
    subtitle: 'Complete Level 1 to unlock Level 2',
    objective: 'Finish The Great Mountain Journey to unlock this expedition.',
    timeLimitSec: 1200,
    startPos: { x: -168.5, z: -156.0, yaw: Math.atan2(14, 4.5) },
    timeMode: 'sunrise',
    weatherMode: 'cloudy',
    trackSafety: true,
    startFuelPct: 100,
    rewards: { xp: 750, coins: 1500 },
    checkpoints: [],
  },
];

export const FREE_DRIVE_DEF = {
  id: 'free_drive',
  title: 'Free Drive / Exploration',
  subtitle: 'Explore all 15 connected mountain locations at your own pace',
  startPos: { x: -168.5, z: -156.0, yaw: Math.atan2(14, 4.5) },
  timeMode: 'day',
  weatherMode: 'clear',
  startFuelPct: 100,
};

function createFriendlyNpcMesh(shirtColor, hatColor) {
  const group = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#d5a077', roughness: 0.62 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.65 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });

  const legs = [
    [-0.115, 0.43, 0],
    [0.115, 0.43, 0],
  ];
  for (const [lx, ly, lz] of legs) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 10), pantsMat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), pantsMat);
    shoe.position.set(lx, 0.05, 0.05);
    group.add(shoe);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 8, 12), shirtMat);
  torso.position.y = 1.08;
  group.add(torso);

  const lArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 10), shirtMat);
  lArm.position.set(-0.29, 1.08, 0);
  lArm.rotation.z = -0.18;
  group.add(lArm);

  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 10), shirtMat);
  rArm.position.set(0.32, 1.34, 0.06);
  rArm.rotation.z = -2.2;
  group.add(rArm);
  group.userData.waveArm = rArm;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), skinMat);
  head.position.y = 1.56;
  group.add(head);
  for (const ex of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eye.position.set(ex, 1.58, 0.15);
    group.add(eye);
  }
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 12), hatMat);
  hat.position.y = 1.71;
  group.add(hat);

  // Subtle glowing marker ring above NPC so players spot them effortlessly
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.44, 24),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide })
  );
  marker.rotation.x = Math.PI / 2;
  marker.position.y = 2.25;
  group.add(marker);
  group.userData.marker = marker;

  return group;
}

function createCargoCratesGroup() {
  const g = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: '#b48349', roughness: 0.85 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72 });

  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.62), crateMat);
  c1.position.set(-0.34, 0.26, 0);
  g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.58), crateMat);
  c2.position.set(0.38, 0.24, 0.04);
  g.add(c2);
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.52), tarpMat);
  c3.position.set(0.02, 0.68, -0.02);
  g.add(c3);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.08), strapMat);
  strap.position.set(0, 0.53, 0.0);
  g.add(strap);

  return g;
}

/**
 * Manages Level 1: THE GREAT MOUNTAIN JOURNEY (6 continuous stages across 15 locations),
 * interactive Villager & Resort NPCs, cargo pallet loading/delivery, bridge & river crossing
 * validation, real glowing Parking Target Zone (zero button-skip!), and progress tracking.
 */
export class MissionManager {
  constructor(scene, terrain, callbacks = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.gameMode = 'free'; // 'free' | 'career'
    this.activeMission = null;
    this.status = 'idle'; // 'idle' | 'active' | 'completed' | 'failed'
    this.checkpointIndex = 0;
    this.timeRemaining = 0;
    this.elapsedTime = 0;
    this.distanceToNext = 0;
    this.progressPct = 0;
    this.stageNumber = 1;
    this.totalStages = 6;
    this.failReason = '';
    this.lastResult = null;

    // Level 1 Cargo & Verification flags
    this.cargoState = 'unloaded'; // 'unloaded' | 'loaded' | 'delivered'
    this.cargoIntegrity = 100;
    this.crossedBridgeDeck = false;
    this.crossedShallowRiver = false;
    this.resortGreeted = false;
    this.parkHoldSec = 0;
    this.parkRequiredSec = 1.2;
    this.contextPrompt = null; // { kind: 'cargo' | 'parking' | 'npc', text, actionLabel?, progress? }
    this.directionAngleRad = 0; // Relative angle to checkpoint for HUD compass arrow
    this.vehicleRef = null;

    this._buildVisuals();
    this._buildNpcsAndCargo();
    this._buildParkingZone();
  }

  _buildVisuals() {
    this.checkpointGroup = new THREE.Group();
    this.checkpointGroup.visible = false;

    this.ringMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.7,
      roughness: 0.25,
      transparent: true,
      opacity: 0.9,
    });
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.28, 10, 32), this.ringMat);
    this.ringMesh.position.y = 4.2;
    this.checkpointGroup.add(this.ringMesh);

    this.beaconMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.6, 48, 14, 1, true), this.beaconMat);
    this.beaconMesh.position.y = 24;
    this.checkpointGroup.add(this.beaconMesh);

    this.haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(3.5, 4.9, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.52,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.haloMesh.position.y = 0.24;
    this.checkpointGroup.add(this.haloMesh);

    this.scene.add(this.checkpointGroup);

    // Floating 3D directional arrow above vehicle pointing straight toward next target
    this.arrowGroup = new THREE.Group();
    this.arrowGroup.visible = false;
    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 1.2,
      roughness: 0.3,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4), arrowMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.48;
    this.arrowGroup.add(cone);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.72), arrowMat);
    shaft.position.z = -0.18;
    this.arrowGroup.add(shaft);
    this.scene.add(this.arrowGroup);
  }

  _buildNpcsAndCargo() {
    // 1. Villager NPC (Rohan) at Village Garage
    this.villagerNpc = createFriendlyNpcMesh('#e67e22', '#7c3228');
    const vy = this.terrain.getHeightAt(NPC_SPOTS.villager.x, NPC_SPOTS.villager.z);
    this.villagerNpc.position.set(NPC_SPOTS.villager.x, vy, NPC_SPOTS.villager.z);
    this.villagerNpc.rotation.y = NPC_SPOTS.villager.yaw;
    this.scene.add(this.villagerNpc);

    // 2. Resort NPC (Ananya) outside Mountain Resort
    this.resortNpc = createFriendlyNpcMesh('#10b981', '#1e3a5f');
    const ry = this.terrain.getHeightAt(NPC_SPOTS.resortHost.x, NPC_SPOTS.resortHost.z);
    this.resortNpc.position.set(NPC_SPOTS.resortHost.x, ry, NPC_SPOTS.resortHost.z);
    this.resortNpc.rotation.y = NPC_SPOTS.resortHost.yaw;
    this.scene.add(this.resortNpc);

    // 3. Pickup Cargo Pallet at Village Garage
    this.groundCargo = createCargoCratesGroup();
    const cy = this.terrain.getHeightAt(NPC_SPOTS.cargoZone.x, NPC_SPOTS.cargoZone.z);
    this.groundCargo.position.set(NPC_SPOTS.cargoZone.x, cy + 0.08, NPC_SPOTS.cargoZone.z);
    this.groundCargo.scale.setScalar(1.25);
    this.scene.add(this.groundCargo);

    // 4. Vehicle-attached Cargo visual (shown once player loads cargo!)
    this.attachedCargo = createCargoCratesGroup();
    this.attachedCargo.visible = false;
  }

  _buildParkingZone() {
    const p = NPC_SPOTS.parkingZone;
    const py = this.terrain.getHeightAt(p.x, p.z) + 0.16;
    this.parkingZoneGroup = new THREE.Group();
    this.parkingZoneGroup.position.set(p.x, py, p.z);
    this.parkingZoneGroup.rotation.y = p.yaw;
    this.parkingZoneGroup.visible = false;

    const borderMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#10b981',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.length), fillMat);
    fill.rotation.x = -Math.PI / 2;
    this.parkingZoneGroup.add(fill);

    const frame = new THREE.Mesh(new THREE.RingGeometry(3.3, 4.3, 32), borderMat);
    frame.rotation.x = -Math.PI / 2;
    frame.position.y = 0.05;
    this.parkingZoneGroup.add(frame);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.parkingPillars = [];
    for (const [cx, cz] of [
      [-p.width / 2, -p.length / 2],
      [p.width / 2, -p.length / 2],
      [-p.width / 2, p.length / 2],
      [p.width / 2, p.length / 2],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 4.5, 8), pillarMat);
      post.position.set(cx, 2.25, cz);
      this.parkingZoneGroup.add(post);
      this.parkingPillars.push(post);
    }

    this.parkingZoneFillMat = fillMat;
    this.scene.add(this.parkingZoneGroup);
  }

  attachVehicle(vehicle) {
    this.vehicleRef = vehicle;
    if (vehicle?.chassisMesh && this.attachedCargo.parent !== vehicle.chassisMesh) {
      vehicle.chassisMesh.add(this.attachedCargo);
    }
    this._updateAttachedCargoMount();
  }

  _updateAttachedCargoMount() {
    if (!this.vehicleRef) return;
    const id = this.vehicleRef.vehicleModelId;
    if (id === 'expedition') {
      // Compact touring delivery box behind Ninja H2R rider
      this.attachedCargo.scale.set(0.36, 0.4, 0.42);
      this.attachedCargo.position.set(0, 0.35, -0.78);
    } else if (id === 'crawler') {
      // Seated squarely inside Jeep Gladiator open truck bed!
      this.attachedCargo.scale.set(0.86, 0.85, 0.92);
      this.attachedCargo.position.set(0, 0.18, -1.28);
    } else {
      // Strapped roof expedition cargo rack on Mahindra Thar 4x4
      this.attachedCargo.scale.set(0.68, 0.56, 0.72);
      this.attachedCargo.position.set(0, 0.92, -0.58);
    }
  }

  startFreeDrive() {
    this.gameMode = 'free';
    this.activeMission = null;
    this.status = 'idle';
    this.checkpointIndex = 0;
    this.stageNumber = 1;
    this.progressPct = 0;
    this.cargoState = 'unloaded';
    this.cargoIntegrity = 100;
    this.parkHoldSec = 0;
    this.contextPrompt = null;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;
    this.groundCargo.visible = true;
    this.attachedCargo.visible = false;
    this.lastResult = null;
  }

  startCareerLevel(levelNum = 1) {
    const def = CAREER_LEVELS[0]; // Only Level 1 is playable right now
    if (Number(levelNum) > 1) return def;
    this.gameMode = 'career';
    this.activeMission = def;
    this.status = 'active';
    this.checkpointIndex = 0;
    this.stageNumber = 1;
    this.timeRemaining = def.timeLimitSec;
    this.elapsedTime = 0;
    this.progressPct = 0;
    this.failReason = '';
    this.lastResult = null;
    this.cargoState = 'unloaded';
    this.cargoIntegrity = 100;
    this.crossedBridgeDeck = false;
    this.crossedShallowRiver = false;
    this.resortGreeted = false;
    this.parkHoldSec = 0;
    this.contextPrompt = null;
    this.groundCargo.visible = true;
    this.attachedCargo.visible = false;
    this.parkingZoneGroup.visible = false;
    this._updateAttachedCargoMount();
    this._positionActiveCheckpoint();
    return def;
  }

  retryCurrentMission() {
    if (this.gameMode === 'career') {
      return this.startCareerLevel(1);
    }
    this.startFreeDrive();
    return null;
  }

  getActiveCheckpoint() {
    if (!this.activeMission || this.status !== 'active') return null;
    return this.activeMission.checkpoints[this.checkpointIndex] || null;
  }

  /**
   * Player-triggered Cargo Loading action (keyboard E/F or touch button).
   * Only allowed when inside the Village Garage Cargo Zone and Stage 1 cargo step is active.
   */
  tryInteract(vehicle) {
    if (this.status !== 'active' || !this.activeMission) return false;
    const cp = this.getActiveCheckpoint();
    if (!cp || cp.type !== 'cargo' || this.cargoState !== 'unloaded') return false;

    const v = vehicle || this.vehicleRef;
    if (!v) return false;
    const dist = Math.hypot(v.chassisBody.position.x - cp.x, v.chassisBody.position.z - cp.z);
    if (dist > cp.radius + 1.5 || v.speedKmh > 12) return false;

    this.cargoState = 'loaded';
    this.groundCargo.visible = false;
    this._updateAttachedCargoMount();
    this.attachedCargo.visible = true;
    this.checkpointIndex += 1;
    this._positionActiveCheckpoint();
    this.contextPrompt = null;

    if (this.callbacks.onCargoLoaded) this.callbacks.onCargoLoaded();
    if (this.callbacks.onCheckpointReached) {
      this.callbacks.onCheckpointReached({
        label: 'Cargo Loaded! Drive to Village Gate',
        stage: 1,
        tutorial: 'PC: WASD/↑↓←→ Drive · Space HB · H Horn · C Cam · R Reset · Esc Pause',
        index: this.checkpointIndex,
        total: this.activeMission.checkpoints.length,
      });
    }
    return true;
  }

  _positionActiveCheckpoint() {
    const cp = this.getActiveCheckpoint();
    if (!cp) {
      this.checkpointGroup.visible = false;
      this.arrowGroup.visible = false;
      this.parkingZoneGroup.visible = false;
      return;
    }

    this.stageNumber = cp.stage || 1;
    const isPark = cp.type === 'parking';
    this.parkingZoneGroup.visible = isPark;
    this.checkpointGroup.visible = !isPark;
    this.arrowGroup.visible = true;

    const groundY = this.terrain.getHeightAt(cp.x, cp.z);
    const y = Math.max(groundY, cp.type === 'bridge' ? WOODEN_BRIDGE.deckY : WATER_LEVEL + 0.5);
    this.checkpointGroup.position.set(cp.x, y, cp.z);

    const col = cp.isFinal ? '#34d399' : cp.type === 'cargo' ? '#38bdf8' : '#fbbf24';
    const emissive = cp.isFinal ? '#10b981' : cp.type === 'cargo' ? '#0284c7' : '#f59e0b';
    this.ringMat.color.set(col);
    this.ringMat.emissive.set(emissive);
    this.beaconMat.color.set(col);
    this.haloMesh.material.color.set(col);
  }

  applyImpactPenalty(intensity) {
    if (this.status !== 'active' || this.cargoState !== 'loaded') return;
    if (intensity > 0.35) {
      this.cargoIntegrity = Math.max(25, this.cargoIntegrity - Math.round(intensity * 6));
    }
  }

  _failMission(reason) {
    if (this.status !== 'active') return;
    this.status = 'failed';
    this.failReason = reason;
    this.contextPrompt = null;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;
    this.lastResult = {
      status: 'failed',
      mode: this.gameMode,
      title: this.activeMission?.title || 'Level 1',
      level: 1,
      stage: this.stageNumber,
      reason,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      cargoIntegrity: Math.round(this.cargoIntegrity),
    };
    if (this.callbacks.onMissionFailed) this.callbacks.onMissionFailed(this.lastResult);
  }

  _completeMission() {
    if (this.status !== 'active') return;
    this.status = 'completed';
    this.progressPct = 100;
    this.cargoState = 'delivered';
    this.attachedCargo.visible = false;
    this.contextPrompt = null;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;

    this.lastResult = {
      status: 'completed',
      mode: 'career',
      title: this.activeMission.title,
      level: 1,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      timeRemaining: Math.round(this.timeRemaining),
      cargoIntegrity: Math.round(this.cargoIntegrity),
      xpReward: this.activeMission.rewards.xp, // Exact 500 XP
      coinReward: this.activeMission.rewards.coins, // Exact 1000 Coins
      unlockedLevel2: true,
      hasNextLevel: false,
    };
    if (this.callbacks.onMissionComplete) this.callbacks.onMissionComplete(this.lastResult);
  }

  update(vehicle, dt, elapsed) {
    this.vehicleRef = vehicle;
    this._updateAttachedCargoMount();

    // Animate friendly NPC waving + glowing ring markers in all modes
    for (const npc of [this.villagerNpc, this.resortNpc]) {
      if (!npc) continue;
      if (npc.userData.waveArm) {
        npc.userData.waveArm.rotation.z = -2.2 + Math.sin(elapsed * 4.5) * 0.28;
      }
      if (npc.userData.marker) {
        npc.userData.marker.position.y = 2.25 + Math.sin(elapsed * 3.2) * 0.14;
      }
    }

    if (this.status !== 'active' || !this.activeMission) return;

    this.elapsedTime += dt;
    this.timeRemaining -= dt;

    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this._failMission('Delivery time expired!');
      return;
    }
    if (vehicle.outOfFuel && vehicle.speedKmh < 1) {
      this._failMission('Ran out of fuel on the mountain trail!');
      return;
    }
    if (vehicle.damage >= 100) {
      this._failMission('Vehicle suffered critical damage!');
      return;
    }

    const vx = vehicle.chassisBody.position.x;
    const vy = vehicle.chassisBody.position.y;
    const vz = vehicle.chassisBody.position.z;

    // Real physical crossing tracking
    if (
      vx >= WOODEN_BRIDGE.x - 12 &&
      vx <= WOODEN_BRIDGE.x + 12 &&
      Math.abs(vz - WOODEN_BRIDGE.z) < 6 &&
      vy >= WATER_LEVEL + 0.9
    ) {
      this.crossedBridgeDeck = true;
    }
    if (vehicle.waterDepth > 0.1 && Math.hypot(vx - (-120), vz - 74) < 18) {
      this.crossedShallowRiver = true;
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;

    // Animate checkpoint ring / parking beacons
    this.ringMesh.rotation.y = elapsed * 1.45;
    this.ringMesh.position.y = 4.2 + Math.sin(elapsed * 3.0) * 0.38;
    this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.6) * 0.08);
    if (this.parkingZoneGroup.visible && this.parkingZoneFillMat) {
      this.parkingZoneFillMat.opacity = 0.2 + Math.sin(elapsed * 4.5) * 0.1;
    }

    const dx = cp.x - vx;
    const dz = cp.z - vz;
    this.distanceToNext = Math.hypot(dx, dz);

    // Floating 3D directional arrow + HUD compass relative direction angle
    this.arrowGroup.position.set(vx, vy + 2.95 + Math.sin(elapsed * 4.2) * 0.12, vz);
    const worldAngle = Math.atan2(dx, dz);
    this.arrowGroup.rotation.y = worldAngle;
    const f = vehicle._tempForward;
    const heading = Math.atan2(f.x, f.z);
    this.directionAngleRad = Math.atan2(Math.sin(worldAngle - heading), Math.cos(worldAngle - heading));

    // Mission Progress percentage (0..100%)
    const totalCps = this.activeMission.checkpoints.length;
    const basePct = (this.checkpointIndex / totalCps) * 100;
    const partial = Math.max(0, 1 - this.distanceToNext / 140) * (100 / totalCps);
    this.progressPct = Math.min(99, Math.round(basePct + partial));

    this.contextPrompt = null;

    // Special Step 1: Cargo Loading (Player must stop/slow near Villager & Cargo pallet and press E/F/button)
    if (cp.type === 'cargo') {
      if (this.distanceToNext <= cp.radius + 1.0) {
        this.contextPrompt = {
          kind: 'cargo',
          text:
            vehicle.speedKmh <= 12
              ? 'Rohan: "Ready to load the Mountain Resort crates!"'
              : 'Slow down near the Village Garage crates to load cargo.',
          actionLabel: vehicle.speedKmh <= 12 ? 'LOAD CARGO [E / F]' : null,
        };
      }
      return;
    }

    // Special Step 6b: REAL Physical Parking Target Zone Verification (no button skip!)
    if (cp.type === 'parking') {
      const upright = vehicle._tempForward && vehicle.chassisBody.quaternion
        ? (() => {
            const q = vehicle.chassisBody.quaternion;
            const upY = 1 - 2 * (q.x * q.x + q.z * q.z);
            return upY > 0.72;
          })()
        : true;
      const inZone = this.distanceToNext <= cp.radius;
      const slowEnough = vehicle.speedKmh <= 5;
      if (inZone && upright && slowEnough) {
        this.parkHoldSec += dt;
        const pct = Math.min(100, Math.round((this.parkHoldSec / this.parkRequiredSec) * 100));
        this.contextPrompt = {
          kind: 'parking',
          text: `HOLD BRAKE TO PARK... ${pct}%`,
          progress: pct,
        };
        if (this.parkHoldSec >= this.parkRequiredSec) {
          this._completeMission();
        }
      } else {
        this.parkHoldSec = Math.max(0, this.parkHoldSec - dt * 1.5);
        if (inZone) {
          this.contextPrompt = {
            kind: 'parking',
            text: upright ? 'Stop completely inside the Parking Zone!' : 'Press R to flip upright first!',
            progress: Math.round((this.parkHoldSec / this.parkRequiredSec) * 100),
          };
        }
      }
      return;
    }

    // Normal / Bridge / Rest / Viewpoint / River / Resort NPC checkpoints
    if (this.distanceToNext <= cp.radius) {
      if (cp.type === 'bridge' && !this.crossedBridgeDeck) {
        this.contextPrompt = {
          kind: 'info',
          text: 'Drive across the solid Wooden Bridge deck first!',
        };
        return;
      }
      if (cp.type === 'resort_npc' && !this.resortGreeted) {
        this.resortGreeted = true;
        if (this.callbacks.onNpcDialog) {
          this.callbacks.onNpcDialog({
            speaker: 'Ananya · Mountain Resort',
            message: 'Welcome! You made it with the cargo intact. Pull into the glowing Parking Area right ahead!',
          });
        }
      }
      this.checkpointIndex += 1;
      this._positionActiveCheckpoint();
      if (this.callbacks.onCheckpointReached) {
        this.callbacks.onCheckpointReached({
          label: cp.label,
          stage: cp.stage,
          tutorial: cp.tutorial || null,
          isRestArea: cp.type === 'rest',
          index: this.checkpointIndex,
          total: totalCps,
        });
      }
    }
  }
}

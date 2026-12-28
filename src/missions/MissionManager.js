import * as THREE from 'three';
import {
  NPC_SPOTS,
  WOODEN_BRIDGE,
  WATER_LEVEL,
  START_SPAWN,
  FUEL_STATIONS,
  KEY_NODES,
  UPPER_FORD,
  ROAD_LENGTH,
  queryRoadAt,
  getRoadPointAtKm,
  getBoundaryHalfWidth,
} from '../world/Level1WorldData.js';

export const CAREER_PROGRESS_KEY = 'offroad_adventure_3d_level1_progress_v1';

function wp(stage, km, label, radius = 18.0) {
  const p = getRoadPointAtKm(km);
  return { stage, type: 'waypoint', x: p.x, z: p.z, label, radius };
}

function nodeKm(pt) {
  return (queryRoadAt(pt.x, pt.z).point.distM / 1000).toFixed(1);
}

export const CAREER_LEVELS = [
  {
    level: 1,
    id: 'great_mountain_journey',
    title: 'The Great Mountain Journey',
    difficulty: 'Easy',
    missionType: 'Cargo Delivery',
    targetPlaytime: '15–25 min',
    subtitle: `${(ROAD_LENGTH / 1000).toFixed(1)} km · 6 Stages · 15 Locations`,
    objective: `Load cargo at Village Garage and stay inside the road boundaries across ${(ROAD_LENGTH / 1000).toFixed(1)} km to the Mountain Resort!`,
    briefing: {
      speaker: 'Rohan · Village Dispatch',
      story:
        'The Mountain Resort urgently needs supply crates delivered across the valley (10.0 km!). Load the cargo at Village Garage, stay within the roadside guardrails/fences/curbs, cross the 104 m Wooden Bridge over the Flowing River, brave the Green Forest & Muddy Road, conquer the Winding Mountain Climb & Shallow River Crossing, and park cleanly at the Mountain Resort!',
      cargo: 'Alpine Medical & Provision Crates (4×4 Secured)',
      rewards: '1000 Coins · 500 XP · Unlocks Level 2',
      stages: [
        '1. Village Departure — Meet Rohan, load cargo & reach Village Gate',
        '2. Village Road (~1.3 km) — Market, Houses, Farms & Crosswalks → Exit',
        '3. Wooden Bridge & River Valley (~1.0 km) — 104 m Bridge & Waterfall',
        '4. Green Forest & Muddy Road (~2.4 km) — Trail Waypoints → Rest Area (Refuel + 50% Repair)',
        '5. Mountain Climb & River Crossing (~4.4 km) — Hairpins, Viewpoint (Refuel + 50% Repair), Ford & Rocks',
        '6. Resort Approach & Parking (~0.9 km) — Meet Ananya & Park inside target zone',
      ],
    },
    timeLimitSec: 2100, // Generous 35-min clock for 10.0 km expedition
    startPos: START_SPAWN,
    timeMode: 'day',
    weatherMode: 'clear',
    trackSafety: false,
    requiresCargo: true,
    startFuelPct: 100,
    rewards: { xp: 500, coins: 1000 },
    checkpoints: [
      { stage: 1, type: 'cargo', x: NPC_SPOTS.cargoZone.x, z: NPC_SPOTS.cargoZone.z, label: 'Load Cargo at Village Garage', radius: 10.5 },
      { stage: 1, type: 'gate', x: KEY_NODES.villageGate.x, z: KEY_NODES.villageGate.z, label: 'Village Gate (Departure)', radius: 14.0 },
      { stage: 2, type: 'checkpoint', x: KEY_NODES.villageHouses.x, z: KEY_NODES.villageHouses.z, label: `Village Houses & Crosswalks (~${nodeKm(KEY_NODES.villageHouses)} km)`, radius: 16.0 },
      { stage: 2, type: 'checkpoint', x: KEY_NODES.villageExit.x, z: KEY_NODES.villageExit.z, label: `Village Exit (~${nodeKm(KEY_NODES.villageExit)} km)`, radius: 16.0 },
      { stage: 3, type: 'bridge', x: KEY_NODES.bridgeExit.x, z: KEY_NODES.bridgeExit.z, label: 'Bridge Exit (Cross 104 m Bridge)', radius: 16.0 },
      { stage: 3, type: 'checkpoint', x: KEY_NODES.valleyExit.x, z: KEY_NODES.valleyExit.z, label: `River Valley Exit (~${nodeKm(KEY_NODES.valleyExit)} km)`, radius: 16.0 },
      wp(4, 2.95, 'Green Forest Trail (~3.0 km)'),
      wp(4, 3.55, 'Muddy Road Entry (~3.6 km)'),
      { stage: 4, type: 'checkpoint', x: KEY_NODES.mudTrack.x, z: KEY_NODES.mudTrack.z, label: `Deep Muddy Road Track (~${nodeKm(KEY_NODES.mudTrack)} km)`, radius: 18.0 },
      wp(4, 4.28, 'Forest Trail Bend (~4.3 km)'),
      { stage: 4, type: 'rest', x: KEY_NODES.restArea.x, z: KEY_NODES.restArea.z, label: `Forest Rest Area (~${nodeKm(KEY_NODES.restArea)} km · Refuel + 50% Repair)`, radius: 18.0, autoService: true, repairPct: 50 },
      wp(5, 5.25, 'Lower Mountain Switchback (~5.3 km)'),
      wp(5, 5.85, 'Mid-Climb Hairpin Turn (~5.9 km)'),
      wp(5, 6.45, 'Alpine Hairpin Bend (~6.5 km)'),
      wp(5, 6.95, 'Upper Ridge Climb (~7.0 km)'),
      { stage: 5, type: 'viewpoint', x: KEY_NODES.viewpoint.x, z: KEY_NODES.viewpoint.z, label: `Mountain Viewpoint (~${nodeKm(KEY_NODES.viewpoint)} km · Refuel + 50% Repair)`, radius: 20.0, autoService: true, repairPct: 50 },
      wp(5, 7.85, 'Descent to River Crossing (~7.9 km)'),
      { stage: 5, type: 'waypoint', x: UPPER_FORD.x, z: UPPER_FORD.z, label: `Shallow River Crossing (~${nodeKm(UPPER_FORD)} km)`, radius: 20.0 },
      wp(5, 8.65, 'Rocky Boulder Trail (~8.7 km)'),
      { stage: 5, type: 'river_exit', x: KEY_NODES.rockyExit.x, z: KEY_NODES.rockyExit.z, label: `River Crossing & Rocky Exit (~${nodeKm(KEY_NODES.rockyExit)} km)`, radius: 18.0 },
      { stage: 6, type: 'resort_npc', x: KEY_NODES.resortGate.x, z: KEY_NODES.resortGate.z, label: 'Mountain Resort Gate (Meet Ananya)', radius: 18.0 },
      { stage: 6, type: 'parking', x: NPC_SPOTS.parkingZone.x, z: NPC_SPOTS.parkingZone.z, label: 'Park Inside Glowing Parking Zone', radius: NPC_SPOTS.parkingZone.radius, isFinal: true },
    ],
  },
  {
    level: 2,
    id: 'desert_canyon_rescue',
    title: 'Desert Canyon Rescue',
    difficulty: 'Medium',
    missionType: 'Emergency Supply',
    targetPlaytime: '15–25 min',
    subtitle: '11.0 km · 6 Stages · 16 Locations · Jeep Gladiator',
    objective: 'Load water & medical supplies into the Gladiator and deliver across 11 km to the Research Camp!',
    timeLimitSec: 2100,
    startPos: START_SPAWN,
    timeMode: 'day',
    weatherMode: 'clear',
    trackSafety: false,
    startFuelPct: 100,
    rewards: { xp: 1000, coins: 2000 },
    checkpoints: [],
  },
  {
    level: 3,
    id: 'jungle_river_expedition',
    title: 'Jungle River Expedition',
    difficulty: 'Hard',
    missionType: 'Rescue & Equipment',
    targetPlaytime: '20–30 min',
    subtitle: '13.0 km · 6 Stages · 12 Locations · Jeep Gladiator',
    objective: 'Deliver rescue & research equipment across the jungle, broken bridge, waterfall storm, and flowing river!',
    timeLimitSec: 2700,
    startPos: START_SPAWN,
    timeMode: 'day',
    weatherMode: 'clear',
    trackSafety: false,
    startFuelPct: 100,
    rewards: { xp: 1500, coins: 3000 },
    checkpoints: [],
  },
];

export const LEVEL1_STAGE_NAMES = {
  1: 'Village Departure',
  2: 'Village Road',
  3: 'Wooden Bridge',
  4: 'Forest & Mud',
  5: 'Mountain Climb',
  6: 'Mountain Resort',
};

export const FREE_DRIVE_DEF = {
  id: 'free_drive',
  title: 'Free Drive / Exploration',
  subtitle: `Roam the entire ${(ROAD_LENGTH / 1000).toFixed(1)} km mountain range`,
  startPos: START_SPAWN,
  timeMode: 'day',
  weatherMode: 'clear',
  startFuelPct: 100,
};

function createFriendlyNpcMesh(shirtColor, hatColor) {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72 });
  const pants = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d5a077', roughness: 0.62 });
  const hat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.65 });
  for (const lx of [-0.115, 0.115]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 8), pants);
    leg.position.set(lx, 0.43, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 6, 10), shirt);
  torso.position.y = 1.08;
  g.add(torso);
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 8), shirt);
  rArm.position.set(0.32, 1.34, 0.06); rArm.rotation.z = -2.2;
  g.add(rArm);
  g.userData.waveArm = rArm;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skin);
  head.position.y = 1.56;
  g.add(head);
  const hatM = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.14, 10), hat);
  hatM.position.y = 1.71;
  g.add(hatM);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.5, 24), new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide }));
  marker.rotation.x = Math.PI / 2; marker.position.y = 2.3;
  g.add(marker);
  g.userData.marker = marker;
  return g;
}

function createCargoCratesGroup() {
  const g = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({ color: '#b48349', roughness: 0.85 });
  const strapMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.52, 0.62), crateMat); c1.position.set(-0.34, 0.26, 0); g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.48, 0.58), crateMat); c2.position.set(0.38, 0.24, 0.04); g.add(c2);
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.52), tarpMat); c3.position.set(0.02, 0.68, -0.02); g.add(c3);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.08), strapMat); strap.position.set(0, 0.53, 0); g.add(strap);
  return g;
}

export class MissionManager {
  constructor(scene, terrain, callbacks = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.gameMode = 'free';
    this.activeMission = null;
    this.status = 'idle';
    this.checkpointIndex = 0;
    this.timeRemaining = 0;
    this.elapsedTime = 0;
    this.distanceToNext = 0;
    this.progressPct = 0;
    this.stageNumber = 1;
    this.totalStages = 6;
    this.failReason = '';
    this.lastResult = null;

    this.cargoState = 'unloaded';
    this.cargoIntegrity = 100;
    this.crossedBridgeDeck = false;
    this.crossedShallowRiver = false;
    this.resortGreeted = false;
    this.parkHoldSec = 0;
    this.parkRequiredSec = 1.2;
    this.contextPrompt = null;
    this.directionAngleRad = 0;
    this.vehicleRef = null;
    this._lastFuelRefillAt = -99;
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 0;

    this._buildVisuals();
    this._buildNpcsAndCargo();
    this._buildParkingZone();
  }

  _buildVisuals() {
    this.checkpointGroup = new THREE.Group();
    this.checkpointGroup.visible = false;
    this.ringMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#f59e0b', emissiveIntensity: 1.7, transparent: true, opacity: 0.9 });
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.36, 10, 32), this.ringMat);
    this.ringMesh.position.y = 5.5;
    this.checkpointGroup.add(this.ringMesh);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    this.beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 110, 14, 1, true), this.beaconMat);
    this.beaconMesh.position.y = 55;
    this.checkpointGroup.add(this.beaconMesh);
    this.haloMesh = new THREE.Mesh(new THREE.RingGeometry(4.4, 6.2, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    this.haloMesh.position.y = 0.28;
    this.checkpointGroup.add(this.haloMesh);
    this.scene.add(this.checkpointGroup);

    this.arrowGroup = new THREE.Group();
    this.arrowGroup.visible = false;
    const arrowMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 1.2 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 4), arrowMat);
    cone.rotation.x = Math.PI / 2; cone.position.z = 0.5;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.72), arrowMat);
    shaft.position.z = -0.18;
    this.arrowGroup.add(cone, shaft);
    this.scene.add(this.arrowGroup);
  }

  _buildNpcsAndCargo() {
    this.villagerNpc = createFriendlyNpcMesh('#e67e22', '#7c3228');
    this.villagerNpc.position.set(NPC_SPOTS.villager.x, this.terrain.getHeightAt(NPC_SPOTS.villager.x, NPC_SPOTS.villager.z), NPC_SPOTS.villager.z);
    this.villagerNpc.rotation.y = NPC_SPOTS.villager.yaw;
    this.scene.add(this.villagerNpc);

    this.resortNpc = createFriendlyNpcMesh('#10b981', '#1e3a5f');
    this.resortNpc.position.set(NPC_SPOTS.resortHost.x, this.terrain.getHeightAt(NPC_SPOTS.resortHost.x, NPC_SPOTS.resortHost.z), NPC_SPOTS.resortHost.z);
    this.resortNpc.rotation.y = NPC_SPOTS.resortHost.yaw;
    this.scene.add(this.resortNpc);

    this.groundCargo = createCargoCratesGroup();
    this.groundCargo.position.set(NPC_SPOTS.cargoZone.x, this.terrain.getHeightAt(NPC_SPOTS.cargoZone.x, NPC_SPOTS.cargoZone.z) + 0.1, NPC_SPOTS.cargoZone.z);
    this.groundCargo.scale.setScalar(1.3);
    this.scene.add(this.groundCargo);

    this.attachedCargo = createCargoCratesGroup();
    this.attachedCargo.visible = false;
  }

  _buildParkingZone() {
    const p = NPC_SPOTS.parkingZone;
    this.parkingZoneGroup = new THREE.Group();
    this.parkingZoneGroup.position.set(p.x, this.terrain.getHeightAt(p.x, p.z) + 0.24, p.z);
    this.parkingZoneGroup.rotation.y = p.yaw;
    this.parkingZoneGroup.visible = false;

    this.parkingZoneFillMat = new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.length), this.parkingZoneFillMat);
    fill.rotation.x = -Math.PI / 2;
    this.parkingZoneGroup.add(fill);
    const frame = new THREE.Mesh(new THREE.RingGeometry(3.5, 4.7, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    frame.position.y = 0.05;
    this.parkingZoneGroup.add(frame);
    const pillarMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.55, depthWrite: false });
    for (const [cx, cz] of [[-p.width / 2, -p.length / 2], [p.width / 2, -p.length / 2], [-p.width / 2, p.length / 2], [p.width / 2, p.length / 2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.2, 8), pillarMat);
      post.position.set(cx, 2.6, cz);
      this.parkingZoneGroup.add(post);
    }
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
      this.attachedCargo.scale.set(0.36, 0.4, 0.42);
      this.attachedCargo.position.set(0, 0.35, -0.78);
    } else if (id === 'crawler') {
      this.attachedCargo.scale.set(0.86, 0.85, 0.92);
      this.attachedCargo.position.set(0, 0.18, -1.28);
    } else {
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

  getSavedProgress() {
    try {
      const raw = localStorage.getItem(CAREER_PROGRESS_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      const maxIdx = CAREER_LEVELS[0].checkpoints.length - 1;
      if (
        !s ||
        s.level !== 1 ||
        typeof s.checkpointIndex !== 'number' ||
        s.checkpointIndex < 1 ||
        s.checkpointIndex > maxIdx ||
        typeof s.spawnX !== 'number' ||
        typeof s.spawnZ !== 'number'
      ) {
        return null;
      }
      return s;
    } catch {
      return null;
    }
  }

  clearSavedProgress() {
    try {
      localStorage.removeItem(CAREER_PROGRESS_KEY);
    } catch {
      // ignore storage errors
    }
  }

  saveProgressSnapshot(vehicle = null, reachedLabel = '') {
    if (this.gameMode !== 'career' || !this.activeMission || this.status !== 'active') return null;
    if (this.checkpointIndex < 1) return null;
    const prevIdx = Math.max(0, this.checkpointIndex - 1);
    const prevCp = this.activeMission.checkpoints[prevIdx];
    const nextCp = this.activeMission.checkpoints[this.checkpointIndex] || prevCp;
    const rq = queryRoadAt(prevCp.x, prevCp.z);
    const spawnYaw = Math.atan2(rq.point.tx, rq.point.tz);
    const snapshot = {
      level: 1,
      checkpointIndex: this.checkpointIndex,
      stage: nextCp.stage || this.stageNumber,
      label: reachedLabel || prevCp.label,
      nextLabel: nextCp.label,
      km: Math.round((rq.point.distM / 1000) * 100) / 100,
      spawnX: rq.point.x,
      spawnZ: rq.point.z,
      spawnYaw,
      cargoState: this.cargoState,
      cargoIntegrity: Math.round(this.cargoIntegrity),
      crossedBridgeDeck: Boolean(this.crossedBridgeDeck),
      crossedShallowRiver: Boolean(this.crossedShallowRiver),
      resortGreeted: Boolean(this.resortGreeted),
      timeRemaining: Math.max(120, Math.round(this.timeRemaining)),
      elapsedTime: Math.round(this.elapsedTime * 10) / 10,
      fuelPct: vehicle ? Math.max(35, Math.round(vehicle.fuelPct ?? 100)) : 100,
      damage: vehicle ? Math.min(85, Math.max(0, Math.round(vehicle.damage ?? 0))) : 0,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(CAREER_PROGRESS_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage errors
    }
    return snapshot;
  }

  startCareerLevel(levelNum = 1, { resetSave = true } = {}) {
    const def = CAREER_LEVELS[0];
    if (Number(levelNum) > 1) return def;
    if (resetSave) this.clearSavedProgress();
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
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    this.groundCargo.visible = true;
    this.attachedCargo.visible = false;
    this.parkingZoneGroup.visible = false;
    this._updateAttachedCargoMount();
    this._positionActiveCheckpoint();
    return def;
  }

  resumeCareerLevel(levelNum = 1) {
    const saved = this.getSavedProgress();
    if (!saved || Number(levelNum) > 1) {
      return { def: this.startCareerLevel(1, { resetSave: false }), saved: null };
    }
    const def = CAREER_LEVELS[0];
    this.gameMode = 'career';
    this.activeMission = def;
    this.status = 'active';
    this.checkpointIndex = Math.min(saved.checkpointIndex, def.checkpoints.length - 1);
    this.stageNumber = saved.stage || def.checkpoints[this.checkpointIndex]?.stage || 1;
    this.timeRemaining = Math.max(120, Number(saved.timeRemaining) || def.timeLimitSec);
    this.elapsedTime = Math.max(0, Number(saved.elapsedTime) || 0);
    this.progressPct = Math.min(99, Math.round(((saved.km || 0) * 1000 / ROAD_LENGTH) * 100));
    this.failReason = '';
    this.lastResult = null;
    this.cargoState = saved.cargoState || 'loaded';
    this.cargoIntegrity = Math.max(25, Math.min(100, Number(saved.cargoIntegrity) || 100));
    this.crossedBridgeDeck = Boolean(saved.crossedBridgeDeck);
    this.crossedShallowRiver = Boolean(saved.crossedShallowRiver);
    this.resortGreeted = Boolean(saved.resortGreeted);
    this.parkHoldSec = 0;
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    const isLoaded = this.cargoState === 'loaded';
    this.groundCargo.visible = !isLoaded;
    this.attachedCargo.visible = isLoaded;
    this.parkingZoneGroup.visible = false;
    this._updateAttachedCargoMount();
    this._positionActiveCheckpoint();
    return { def, saved };
  }

  retryCurrentMission() {
    if (this.gameMode === 'career') return this.startCareerLevel(1, { resetSave: true });
    this.startFreeDrive();
    return null;
  }

  getActiveCheckpoint() {
    if (!this.activeMission || this.status !== 'active') return null;
    return this.activeMission.checkpoints[this.checkpointIndex] || null;
  }

  getStageName() {
    return LEVEL1_STAGE_NAMES[this.stageNumber] || 'Mountain Route';
  }

  tryInteract(vehicle) {
    if (this.status !== 'active' || !this.activeMission) return false;
    const cp = this.getActiveCheckpoint();
    if (!cp || cp.type !== 'cargo' || this.cargoState !== 'unloaded') return false;
    const v = vehicle || this.vehicleRef;
    if (!v) return false;
    const dist = Math.hypot(v.chassisBody.position.x - cp.x, v.chassisBody.position.z - cp.z);
    if (dist > cp.radius + 2.0 || v.speedKmh > 12) return false;

    this.cargoState = 'loaded';
    this.groundCargo.visible = false;
    this._updateAttachedCargoMount();
    this.attachedCargo.visible = true;
    this.checkpointIndex += 1;
    this._positionActiveCheckpoint();
    this.contextPrompt = null;
    this.saveProgressSnapshot(v, 'Cargo Loaded at Village Garage');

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
    this.checkpointGroup.position.set(cp.x, Math.max(groundY, cp.type === 'bridge' ? 4.5 : WATER_LEVEL + 0.5), cp.z);

    const isService = Boolean(cp.autoService);
    const col = cp.isFinal
      ? '#34d399'
      : isService
      ? '#2dd4bf'
      : cp.type === 'cargo'
      ? '#38bdf8'
      : cp.type === 'waypoint'
      ? '#fde047'
      : '#fbbf24';
    const emissive = cp.isFinal
      ? '#10b981'
      : isService
      ? '#14b8a6'
      : cp.type === 'cargo'
      ? '#0284c7'
      : cp.type === 'waypoint'
      ? '#eab308'
      : '#f59e0b';
    this.ringMat.color.set(col);
    this.ringMat.emissive.set(emissive);
    this.beaconMat.color.set(col);
    this.haloMesh.material.color.set(col);
  }

  applyImpactPenalty(intensity) {
    if (this.status !== 'active' || this.cargoState !== 'loaded') return;
    if (intensity > 0.35) this.cargoIntegrity = Math.max(25, this.cargoIntegrity - Math.round(intensity * 5));
  }

  _failMission(reason, extra = {}) {
    if (this.status !== 'active') return;
    this.status = 'failed';
    this.failReason = reason;
    this._outOfRoadSec = 0;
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
      code: extra.code || null,
      failTitle: extra.failTitle || null,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      cargoIntegrity: Math.round(this.cargoIntegrity),
    };
    if (this.callbacks.onMissionFailed) this.callbacks.onMissionFailed(this.lastResult);
  }

  _completeMission() {
    if (this.status !== 'active') return;
    this.status = 'completed';
    this.clearSavedProgress();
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
      xpReward: this.activeMission.rewards.xp,
      coinReward: this.activeMission.rewards.coins,
      unlockedLevel2: true,
      hasNextLevel: false,
    };
    if (this.callbacks.onMissionComplete) this.callbacks.onMissionComplete(this.lastResult);
  }

  update(vehicle, dt, elapsed) {
    this.vehicleRef = vehicle;
    this._updateAttachedCargoMount();

    for (const npc of [this.villagerNpc, this.resortNpc]) {
      if (!npc) continue;
      if (npc.userData.waveArm) npc.userData.waveArm.rotation.z = -2.2 + Math.sin(elapsed * 4.5) * 0.28;
      if (npc.userData.marker) npc.userData.marker.position.y = 2.3 + Math.sin(elapsed * 3.2) * 0.14;
    }

    // Auto Fuel Refill Stations along the ~19.6 km expedition (Rest Area & Viewpoint repair 50%)
    const activeCpForSvc = this.getActiveCheckpoint();
    if (vehicle?.chassisBody && elapsed - this._lastFuelRefillAt > 12) {
      const vx = vehicle.chassisBody.position.x;
      const vz = vehicle.chassisBody.position.z;
      for (let i = 1; i < FUEL_STATIONS.length; i++) {
        const fs = FUEL_STATIONS[i];
        if (activeCpForSvc?.autoService && Math.hypot(fs.x - activeCpForSvc.x, fs.z - activeCpForSvc.z) < 25) {
          continue;
        }
        const isPartialBay = i === 2 || i === 3;
        if (Math.hypot(vx - fs.x, vz - fs.z) < fs.radius && (vehicle.fuelPct < 92 || vehicle.damage > 5)) {
          vehicle.refuel();
          const healed = isPartialBay ? Math.round(vehicle.repair(50) || 0) : Math.round(vehicle.repair() || 0);
          this._lastFuelRefillAt = elapsed;
          if (this.callbacks.onNpcDialog) {
            this.callbacks.onNpcDialog({
              speaker: fs.label,
              message: isPartialBay
                ? `Auto-refueled to 100% & repaired ${healed > 0 ? `${healed}%` : 'up to 50%'} damage!`
                : 'Free fuel & full vehicle tune-up completed!',
            });
          }
          break;
        }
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

    // Real 104 m Wooden Bridge crossing validation
    const onBridgeSpanX =
      vx >= WOODEN_BRIDGE.x - WOODEN_BRIDGE.length * 0.45 &&
      vx <= WOODEN_BRIDGE.x + WOODEN_BRIDGE.length * 0.45;
    if (onBridgeSpanX && Math.abs(vz - WOODEN_BRIDGE.z) < 12 && vy >= WATER_LEVEL + 2.5) {
      this.crossedBridgeDeck = true;
    }
    if (vehicle.waterDepth > 0.1 && Math.hypot(vx - UPPER_FORD.x, vz - UPPER_FORD.z) < 34) {
      this.crossedShallowRiver = true;
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;

    this.ringMesh.rotation.y = elapsed * 1.45;
    this.ringMesh.position.y = 5.5 + Math.sin(elapsed * 3.0) * 0.4;
    this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.6) * 0.08);
    if (this.parkingZoneGroup.visible && this.parkingZoneFillMat) {
      this.parkingZoneFillMat.opacity = 0.2 + Math.sin(elapsed * 4.5) * 0.1;
    }

    const dx = cp.x - vx;
    const dz = cp.z - vz;
    this.distanceToNext = Math.hypot(dx, dz);

    this.arrowGroup.position.set(vx, vy + 3.0 + Math.sin(elapsed * 4.2) * 0.12, vz);
    const worldAngle = Math.atan2(dx, dz);
    this.arrowGroup.rotation.y = worldAngle;
    const f = vehicle._tempForward;
    const heading = Math.atan2(f.x, f.z);
    this.directionAngleRad = Math.atan2(Math.sin(worldAngle - heading), Math.cos(worldAngle - heading));

    // Smooth spline progress percentage (0%..99% across full 10.0 km road!)
    const rq = queryRoadAt(vx, vz);
    this.progressPct = Math.min(99, Math.round(rq.point.t * 100));

    this.contextPrompt = null;

    // Off-Road / Out-of-Bounds & Fall-off Detection synced with both-side physical road boundaries
    if (this._spawnGraceSec > 0) {
      this._spawnGraceSec = Math.max(0, this._spawnGraceSec - dt);
    } else if (cp.type !== 'cargo') {
      const boundaryHalf = getBoundaryHalfWidth(rq.point);
      const maxOffRoadDist = boundaryHalf + 3.2;
      const inRiverBelowBridge =
        Math.abs(vx - WOODEN_BRIDGE.x) < WOODEN_BRIDGE.length * 0.5 &&
        Math.abs(vz - WOODEN_BRIDGE.z) < 42 &&
        vy < WATER_LEVEL + 0.9;
      const fellOffTrack = vy < rq.point.y - 6.0 || inRiverBelowBridge;
      const outsideRoad = rq.dist > maxOffRoadDist;

      if (outsideRoad || fellOffTrack) {
        this._outOfRoadSec += dt;
        this.contextPrompt = {
          kind: 'info',
          text: '⚠ OUT OF ROAD! Returning to checkpoint...',
        };
        if (this._outOfRoadSec >= 0.35) {
          this._failMission(
            fellOffTrack
              ? 'You fell off the track or bridge!'
              : 'You went outside the road boundary limits!',
            { code: 'out_of_road', failTitle: 'OUT OF ROAD! Mission Failed' }
          );
          return;
        }
      } else {
        this._outOfRoadSec = Math.max(0, this._outOfRoadSec - dt * 2.0);
        if (rq.dist > boundaryHalf + 0.4) {
          this.contextPrompt = { kind: 'info', text: '⚠ Stay inside the road boundaries!' };
        }
      }
    }

    if (cp.type === 'cargo') {
      if (this.distanceToNext <= cp.radius + 2.0) {
        this.contextPrompt = {
          kind: 'cargo',
          text:
            vehicle.speedKmh <= 12
              ? 'Rohan: "10.0 km mountain delivery ready — load crates!"'
              : 'Slow down near the Village Garage crates to load cargo.',
          actionLabel: vehicle.speedKmh <= 12 ? 'LOAD CARGO [E / F]' : null,
        };
      }
      return;
    }

    if (cp.type === 'parking') {
      const q = vehicle.chassisBody.quaternion;
      const upright = 1 - 2 * (q.x * q.x + q.z * q.z) > 0.72;
      const inZone = this.distanceToNext <= cp.radius;
      if (inZone && upright && vehicle.speedKmh <= 5) {
        this.parkHoldSec += dt;
        const pct = Math.min(100, Math.round((this.parkHoldSec / this.parkRequiredSec) * 100));
        this.contextPrompt = { kind: 'parking', text: `HOLD BRAKE TO PARK... ${pct}%`, progress: pct };
        if (this.parkHoldSec >= this.parkRequiredSec) this._completeMission();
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

    if (this.distanceToNext <= cp.radius) {
      if (cp.type === 'bridge' && !this.crossedBridgeDeck) {
        this.contextPrompt = { kind: 'info', text: 'Drive across the solid 104 m Wooden Bridge deck first!' };
        return;
      }
      let serviceInfo = null;
      if (cp.autoService) {
        vehicle.refuel();
        const repairLimit = cp.repairPct ?? 50;
        const repairedPct = Math.round(vehicle.repair(repairLimit) || 0);
        this._lastFuelRefillAt = elapsed;
        serviceInfo = { refueled: true, repairedPct, repairLimit };
      }
      if (cp.type === 'resort_npc' && !this.resortGreeted) {
        this.resortGreeted = true;
        if (this.callbacks.onNpcDialog) {
          this.callbacks.onNpcDialog({
            speaker: 'Ananya · Mountain Resort',
            message: 'Incredible 10.0 km drive! Pull into the glowing Parking Area right ahead!',
          });
        }
      }
      this.checkpointIndex += 1;
      this._positionActiveCheckpoint();
      const saved = this.saveProgressSnapshot(vehicle, cp.label);
      if (this.callbacks.onCheckpointReached) {
        this.callbacks.onCheckpointReached({
          label: cp.label,
          stage: cp.stage,
          nextStage: this.stageNumber,
          tutorial: cp.tutorial || null,
          isRestArea: cp.type === 'rest',
          isViewpoint: cp.type === 'viewpoint',
          isWaypoint: cp.type === 'waypoint',
          service: serviceInfo,
          saved,
          index: this.checkpointIndex,
          total: this.activeMission.checkpoints.length,
        });
      }
    }
  }

  dispose() {
    this.checkpointGroup?.removeFromParent();
    this.arrowGroup?.removeFromParent();
    this.parkingZoneGroup?.removeFromParent();
    this.villagerNpc?.removeFromParent();
    this.resortNpc?.removeFromParent();
    this.groundCargo?.removeFromParent();
    this.attachedCargo?.removeFromParent();
  }
}

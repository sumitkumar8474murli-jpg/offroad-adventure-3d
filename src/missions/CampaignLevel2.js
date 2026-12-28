import * as THREE from 'three';
import {
  DESERT_NPC_SPOTS,
  DESERT_KEY_NODES,
  DESERT_START_SPAWN,
  DESERT_FUEL_STATIONS,
  CANYON_BRIDGE,
  DESERT_ROAD_LENGTH,
  queryDesertRoadAt,
  getDesertRoadPointAtKm,
  getDesertBoundaryHalfWidth,
} from '../world/Level2DesertWorld.js';

export const LEVEL2_PROGRESS_KEY = 'offroad_adventure_3d_level2_progress_v1';

function wp2(stage, km, label, radius = 20.0) {
  const p = getDesertRoadPointAtKm(km);
  return { stage, type: 'waypoint', x: p.x, z: p.z, label, radius };
}

function dKmLabel(pt) {
  return (queryDesertRoadAt(pt.x, pt.z).point.distM / 1000).toFixed(1);
}

export const LEVEL2_STAGE_NAMES = {
  1: 'Desert Departure',
  2: 'Sand Dunes',
  3: 'Rocky Canyon',
  4: 'Dust Storm',
  5: 'Dry River Crossing',
  6: 'Research Camp Delivery',
};

export const LEVEL2_DEF = {
  level: 2,
  id: 'desert_canyon_rescue',
  title: 'Desert Canyon Rescue',
  difficulty: 'Medium',
  missionType: 'Emergency Supply',
  targetPlaytime: '15–25 min',
  forcedVehicleId: 'crawler', // Jeep Gladiator 4x4 (gladiator.glb)
  subtitle: `${(DESERT_ROAD_LENGTH / 1000).toFixed(1)} km · 6 Stages · 16 Locations · Jeep Gladiator`,
  objective: 'Load water & medical supplies into the Gladiator and deliver across 11 km to the Research Camp!',
  briefing: {
    speaker: 'Mechanic · Desert Garage',
    story:
      'Welcome, Driver! We have an emergency delivery. Load the supplies into your Gladiator and reach the Research Camp safely. Cross massive sand dunes, the high Canyon Bridge, a heavy Dust Storm, and the rocky Dry River bed — protect the cargo!',
    cargo: 'Emergency Water Boxes & Medical Supply Crates',
    rewards: '2,000 Coins · 1,000 XP · Unlocks Level 3',
    stages: [
      '1. Desert Departure — Load supplies & drive through Desert Village/Market to Desert Gate',
      '2. Sand Dunes — Cross Sand Valley & Large Sand Dunes with sand wheel slip/sink physics',
      '3. Rocky Canyon — Narrow cliff roads, Canyon Bridge & Desert Watchtower → Canyon Exit',
      '4. Dust Storm — Heavy sandstorm warning, low visibility & follow markers to Storm Shelter',
      '5. Dry River Crossing — Rough rocky riverbed & potholes → River Exit near Desert Hill',
      '6. Research Camp Delivery — Descend Desert Hill, greet camp team & park at Parking Area',
    ],
  },
  timeLimitSec: 2100,
  startPos: DESERT_START_SPAWN,
  timeMode: 'day',
  weatherMode: 'clear',
  trackSafety: false,
  requiresCargo: true,
  startFuelPct: 100,
  rewards: { xp: 1000, coins: 2000 },
  checkpoints: [
    { stage: 1, type: 'cargo', x: DESERT_NPC_SPOTS.cargoZone.x, z: DESERT_NPC_SPOTS.cargoZone.z, label: 'Load Water & Medical Supplies', radius: 10.5 },
    { stage: 1, type: 'gate', x: DESERT_KEY_NODES.desertGate.x, z: DESERT_KEY_NODES.desertGate.z, label: `Desert Gate (~${dKmLabel(DESERT_KEY_NODES.desertGate)} km)`, radius: 16.0 },
    wp2(2, 1.8, 'Sand Valley Trail (~1.8 km)', 22.0),
    wp2(2, 2.7, 'Large Sand Dunes Crest (~2.7 km)', 22.0),
    { stage: 2, type: 'checkpoint', x: DESERT_KEY_NODES.sandValleyExit.x, z: DESERT_KEY_NODES.sandValleyExit.z, label: `Sand Valley Exit (~${dKmLabel(DESERT_KEY_NODES.sandValleyExit)} km)`, radius: 20.0 },
    wp2(3, 4.2, 'Rocky Canyon Cliff Track (~4.2 km)', 18.0),
    { stage: 3, type: 'bridge', x: DESERT_KEY_NODES.bridgeExit.x, z: DESERT_KEY_NODES.bridgeExit.z, label: 'Canyon Bridge Exit (Cross 112 m Bridge)', radius: 18.0 },
    { stage: 3, type: 'checkpoint', x: DESERT_KEY_NODES.watchtower.x, z: DESERT_KEY_NODES.watchtower.z, label: `Desert Watchtower (~${dKmLabel(DESERT_KEY_NODES.watchtower)} km)`, radius: 18.0 },
    { stage: 3, type: 'checkpoint', x: DESERT_KEY_NODES.canyonExit.x, z: DESERT_KEY_NODES.canyonExit.z, label: `Canyon Exit (~${dKmLabel(DESERT_KEY_NODES.canyonExit)} km)`, radius: 18.0 },
    { stage: 4, type: 'storm_entry', x: DESERT_KEY_NODES.stormEntry.x, z: DESERT_KEY_NODES.stormEntry.z, label: 'Dust Storm Zone Entry', radius: 22.0 },
    wp2(4, 6.7, 'Storm Marker Beacon (~6.7 km)', 22.0),
    { stage: 4, type: 'shelter', x: DESERT_KEY_NODES.stormShelter.x, z: DESERT_KEY_NODES.stormShelter.z, label: `Storm Shelter (~${dKmLabel(DESERT_KEY_NODES.stormShelter)} km · Refuel + 50% Repair)`, radius: 22.0, autoService: true, repairPct: 50 },
    wp2(5, 8.2, 'Dry River Wash (~8.2 km)', 22.0),
    wp2(5, 8.85, 'Rocky River Bed (~8.9 km)', 22.0),
    { stage: 5, type: 'checkpoint', x: DESERT_KEY_NODES.riverExit.x, z: DESERT_KEY_NODES.riverExit.z, label: `River Exit / Desert Hill (~${dKmLabel(DESERT_KEY_NODES.riverExit)} km)`, radius: 20.0 },
    wp2(6, 9.95, 'Desert Hill Descent (~10.0 km)', 20.0),
    { stage: 6, type: 'camp_gate', x: DESERT_KEY_NODES.campGate.x, z: DESERT_KEY_NODES.campGate.z, label: 'Research Camp Gate (Meet Scientists)', radius: 20.0 },
    { stage: 6, type: 'parking', x: DESERT_NPC_SPOTS.parkingZone.x, z: DESERT_NPC_SPOTS.parkingZone.z, label: 'Research Camp Parking Area', radius: DESERT_NPC_SPOTS.parkingZone.radius, isFinal: true },
  ],
};

function createNpcFigure(shirtHex, hatHex) {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
  const pants = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d5a077', roughness: 0.65 });
  const hat = new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.65 });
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
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.22, 0.14, 10), hat);
  cap.position.y = 1.71;
  g.add(cap);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.48, 20), new THREE.MeshBasicMaterial({ color: '#f59e0b', side: THREE.DoubleSide }));
  marker.rotation.x = Math.PI / 2; marker.position.y = 2.3;
  g.add(marker);
  g.userData.marker = marker;
  return g;
}

function createEmergencyCargoGroup() {
  const g = new THREE.Group();
  const medWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  const waterBlue = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.55 });
  const redCross = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });

  // Water supply boxes
  const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.5, 0.6), waterBlue); w1.position.set(-0.36, 0.25, 0); g.add(w1);
  const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.5, 0.6), waterBlue); w2.position.set(-0.36, 0.25, 0.64); g.add(w2);
  // Medical supply box with red cross
  const med = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.72), medWhite); med.position.set(0.38, 0.29, 0.25); g.add(med);
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.04), redCross); c1.position.set(0.38, 0.59, 0.25);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), redCross); c2.position.set(0.38, 0.59, 0.25);
  g.add(c1, c2);
  return g;
}

export class CampaignLevel2Manager {
  constructor(scene, terrain, callbacks = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.callbacks = callbacks;
    this.levelNumber = 2;

    this.gameMode = 'career';
    this.activeMission = LEVEL2_DEF;
    this.status = 'idle';
    this.checkpointIndex = 0;
    this.timeRemaining = LEVEL2_DEF.timeLimitSec;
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
    this.stormTriggered = false;
    this.stormActive = false;
    this.mechanicGreeted = false;
    this.campGreeted = false;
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
    this.ringMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 1.8, transparent: true, opacity: 0.92 });
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.38, 10, 32), this.ringMat);
    this.ringMesh.position.y = 5.6;
    this.checkpointGroup.add(this.ringMesh);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    this.beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.8, 120, 14, 1, true), this.beaconMat);
    this.beaconMesh.position.y = 60;
    this.checkpointGroup.add(this.beaconMesh);
    this.haloMesh = new THREE.Mesh(new THREE.RingGeometry(4.6, 6.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    this.haloMesh.position.y = 0.3;
    this.checkpointGroup.add(this.haloMesh);
    this.scene.add(this.checkpointGroup);

    this.arrowGroup = new THREE.Group();
    this.arrowGroup.visible = false;
    const arrowMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#ea580c', emissiveIntensity: 1.4 });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.05, 4), arrowMat);
    cone.rotation.x = Math.PI / 2; cone.position.z = 0.52;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.72), arrowMat);
    shaft.position.z = -0.18;
    this.arrowGroup.add(cone, shaft);
    this.scene.add(this.arrowGroup);
  }

  _buildNpcsAndCargo() {
    this.npcs = [];
    const addNpc = (spot, shirt, hat) => {
      const n = createNpcFigure(shirt, hat);
      n.position.set(spot.x, this.terrain.getHeightAt(spot.x, spot.z), spot.z);
      n.rotation.y = spot.yaw;
      this.scene.add(n);
      this.npcs.push(n);
      return n;
    };
    this.mechanicNpc = addNpc(DESERT_NPC_SPOTS.mechanic, '#2563eb', '#f59e0b');
    this.scientistNpc = addNpc(DESERT_NPC_SPOTS.campScientist, '#f8fafc', '#0f172a');
    this.securityNpc = addNpc(DESERT_NPC_SPOTS.campSecurity, '#334155', '#0284c7');

    this.groundCargo = createEmergencyCargoGroup();
    this.groundCargo.position.set(DESERT_NPC_SPOTS.cargoZone.x, this.terrain.getHeightAt(DESERT_NPC_SPOTS.cargoZone.x, DESERT_NPC_SPOTS.cargoZone.z) + 0.1, DESERT_NPC_SPOTS.cargoZone.z);
    this.groundCargo.scale.setScalar(1.3);
    this.scene.add(this.groundCargo);

    this.attachedCargo = createEmergencyCargoGroup();
    this.attachedCargo.visible = false;
  }

  _buildParkingZone() {
    const p = DESERT_NPC_SPOTS.parkingZone;
    this.parkingZoneGroup = new THREE.Group();
    this.parkingZoneGroup.position.set(p.x, this.terrain.getHeightAt(p.x, p.z) + 0.25, p.z);
    this.parkingZoneGroup.rotation.y = p.yaw;
    this.parkingZoneGroup.visible = false;

    this.parkingZoneFillMat = new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.length), this.parkingZoneFillMat);
    fill.rotation.x = -Math.PI / 2;
    this.parkingZoneGroup.add(fill);
    const pillarMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.6, depthWrite: false });
    for (const [cx, cz] of [[-p.width / 2, -p.length / 2], [p.width / 2, -p.length / 2], [-p.width / 2, p.length / 2], [p.width / 2, p.length / 2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.4, 8), pillarMat);
      post.position.set(cx, 2.7, cz);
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
    // Fits directly inside Jeep Gladiator Mojave open rear truck bed!
    this.attachedCargo.scale.set(0.88, 0.86, 0.92);
    this.attachedCargo.position.set(0, 0.2, -1.42);
  }

  getSavedProgress() {
    try {
      const raw = localStorage.getItem(LEVEL2_PROGRESS_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.level !== 2 || typeof s.checkpointIndex !== 'number' || s.checkpointIndex < 1 || s.checkpointIndex >= LEVEL2_DEF.checkpoints.length) return null;
      return s;
    } catch {
      return null;
    }
  }

  clearSavedProgress() {
    try { localStorage.removeItem(LEVEL2_PROGRESS_KEY); } catch {}
  }

  saveProgressSnapshot(vehicle = null, reachedLabel = '') {
    if (this.gameMode !== 'career' || this.status !== 'active' || this.checkpointIndex < 1) return null;
    const prevIdx = Math.max(0, this.checkpointIndex - 1);
    const prevCp = LEVEL2_DEF.checkpoints[prevIdx];
    const nextCp = LEVEL2_DEF.checkpoints[this.checkpointIndex] || prevCp;
    const rq = queryDesertRoadAt(prevCp.x, prevCp.z);
    const snap = {
      level: 2,
      checkpointIndex: this.checkpointIndex,
      stage: nextCp.stage || this.stageNumber,
      stageName: LEVEL2_STAGE_NAMES[nextCp.stage || this.stageNumber] || 'Desert Trail',
      completedStages: Array.from(
        new Set(
          LEVEL2_DEF.checkpoints
            .slice(0, this.checkpointIndex)
            .map((c) => c.stage)
            .filter((st) => st < (nextCp.stage || this.stageNumber))
        )
      ),
      vehicleId: 'crawler',
      label: reachedLabel || prevCp.label,
      nextLabel: nextCp.label,
      km: Math.round((rq.point.distM / 1000) * 100) / 100,
      spawnX: rq.point.x,
      spawnZ: rq.point.z,
      spawnYaw: Math.atan2(rq.point.tx, rq.point.tz),
      cargoState: this.cargoState,
      cargoIntegrity: Math.max(35, Math.round(this.cargoIntegrity)),
      crossedBridgeDeck: Boolean(this.crossedBridgeDeck),
      stormTriggered: Boolean(this.stormTriggered),
      stormActive: Boolean(this.stormActive),
      timeRemaining: Math.max(120, Math.round(this.timeRemaining)),
      elapsedTime: Math.round(this.elapsedTime * 10) / 10,
      fuelPct: vehicle ? Math.max(40, Math.round(vehicle.fuelPct ?? 100)) : 100,
      damage: vehicle ? Math.min(80, Math.max(0, Math.round(vehicle.damage ?? 0))) : 0,
      savedAt: Date.now(),
    };
    try { localStorage.setItem(LEVEL2_PROGRESS_KEY, JSON.stringify(snap)); } catch {}
    return snap;
  }

  getStageName() {
    return LEVEL2_STAGE_NAMES[this.stageNumber] || 'Desert Trail';
  }

  startFreeDrive() {
    this.gameMode = 'free';
    this.status = 'idle';
    this.stormActive = false;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;
    this.attachedCargo.visible = false;
    this.callbacks.onWeatherOverride?.('clear');
  }

  startCareerLevel(_levelNum = 2, { resetSave = true } = {}) {
    if (resetSave) this.clearSavedProgress();
    this.gameMode = 'career';
    this.activeMission = LEVEL2_DEF;
    this.status = 'active';
    this.checkpointIndex = 0;
    this.stageNumber = 1;
    this.timeRemaining = LEVEL2_DEF.timeLimitSec;
    this.elapsedTime = 0;
    this.progressPct = 0;
    this.failReason = '';
    this.lastResult = null;
    this.cargoState = 'unloaded';
    this.cargoIntegrity = 100;
    this.completedStages = [];
    this.crossedBridgeDeck = false;
    this.stormTriggered = false;
    this.stormActive = false;
    this.mechanicGreeted = false;
    this.campGreeted = false;
    this.parkHoldSec = 0;
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    this.groundCargo.visible = true;
    this.attachedCargo.visible = false;
    this.parkingZoneGroup.visible = false;
    this._updateAttachedCargoMount();
    this._positionActiveCheckpoint();
    this.callbacks.onWeatherOverride?.('clear');
    return LEVEL2_DEF;
  }

  resumeCareerLevel() {
    const saved = this.getSavedProgress();
    if (!saved) return { def: this.startCareerLevel(2, { resetSave: false }), saved: null };
    this.gameMode = 'career';
    this.activeMission = LEVEL2_DEF;
    this.status = 'active';
    this.checkpointIndex = Math.min(saved.checkpointIndex, LEVEL2_DEF.checkpoints.length - 1);
    this.stageNumber = saved.stage || 1;
    this.completedStages = Array.isArray(saved.completedStages) ? [...saved.completedStages] : [];
    this.timeRemaining = Math.max(120, Number(saved.timeRemaining) || LEVEL2_DEF.timeLimitSec);
    this.elapsedTime = Math.max(0, Number(saved.elapsedTime) || 0);
    this.progressPct = Math.min(99, Math.round(((saved.km || 0) * 1000 / DESERT_ROAD_LENGTH) * 100));
    this.failReason = '';
    this.lastResult = null;
    this.cargoState = saved.cargoState || 'loaded';
    this.cargoIntegrity = Math.max(35, Math.min(100, Number(saved.cargoIntegrity) || 100));
    this.crossedBridgeDeck = Boolean(saved.crossedBridgeDeck);
    this.stormTriggered = Boolean(saved.stormTriggered);
    this.stormActive = Boolean(saved.stormActive);
    this.mechanicGreeted = true;
    this.campGreeted = saved.stage >= 6 && this.checkpointIndex >= LEVEL2_DEF.checkpoints.length - 1;
    this.parkHoldSec = 0;
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    const isLoaded = this.cargoState === 'loaded';
    this.groundCargo.visible = !isLoaded;
    this.attachedCargo.visible = isLoaded;
    this._updateAttachedCargoMount();
    this._positionActiveCheckpoint();
    this.callbacks.onWeatherOverride?.(this.stormActive ? 'dust_storm' : 'clear');
    return { def: LEVEL2_DEF, saved };
  }

  retryCurrentMission() {
    return this.startCareerLevel(2, { resetSave: true });
  }

  getActiveCheckpoint() {
    if (this.status !== 'active') return null;
    return LEVEL2_DEF.checkpoints[this.checkpointIndex] || null;
  }

  tryInteract(vehicle) {
    if (this.status !== 'active') return false;
    const cp = this.getActiveCheckpoint();
    if (!cp || cp.type !== 'cargo' || this.cargoState !== 'unloaded') return false;
    const v = vehicle || this.vehicleRef;
    if (!v) return false;
    const dist = Math.hypot(v.chassisBody.position.x - cp.x, v.chassisBody.position.z - cp.z);
    if (dist > cp.radius + 2.5 || v.speedKmh > 12) return false;

    this.cargoState = 'loaded';
    this.groundCargo.visible = false;
    this._updateAttachedCargoMount();
    this.attachedCargo.visible = true;
    this.checkpointIndex += 1;
    this._positionActiveCheckpoint();
    this.contextPrompt = null;
    this.saveProgressSnapshot(v, 'Water & Medical Supplies Loaded');
    this.callbacks.onCargoLoaded?.();
    this.callbacks.onCheckpointReached?.({
      label: 'Supplies Loaded! Drive to Desert Gate',
      stage: 1,
      index: this.checkpointIndex,
      total: LEVEL2_DEF.checkpoints.length,
    });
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
    this.checkpointGroup.position.set(cp.x, cp.type === 'bridge' ? CANYON_BRIDGE.deckY : groundY, cp.z);

    const col = cp.isFinal ? '#34d399' : cp.autoService ? '#38bdf8' : cp.type === 'storm_entry' ? '#f97316' : cp.type === 'cargo' ? '#38bdf8' : '#fbbf24';
    this.ringMat.color.set(col);
    this.ringMat.emissive.set(col);
    this.beaconMat.color.set(col);
    this.haloMesh.material.color.set(col);
  }

  applyImpactPenalty(intensity) {
    if (this.status !== 'active' || this.cargoState !== 'loaded') return;
    if (intensity > 0.28) {
      const dmg = Math.round(intensity * 16);
      this.cargoIntegrity = Math.max(0, this.cargoIntegrity - dmg);
      if (this.cargoIntegrity <= 0) {
        this._failMission('Excessive impact destroyed the emergency medical & water supplies!', {
          code: 'cargo_destroyed',
          failTitle: 'CARGO DESTROYED! Mission Failed',
        });
      }
    }
  }

  _failMission(reason, extra = {}) {
    if (this.status !== 'active') return;
    this.status = 'failed';
    this.failReason = reason;
    this.stormActive = false;
    this._outOfRoadSec = 0;
    this.contextPrompt = null;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;
    this.callbacks.onWeatherOverride?.('clear');
    this.lastResult = {
      status: 'failed',
      mode: 'career',
      title: LEVEL2_DEF.title,
      level: 2,
      stage: this.stageNumber,
      reason,
      code: extra.code || null,
      failTitle: extra.failTitle || null,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      cargoIntegrity: Math.round(this.cargoIntegrity),
    };
    this.callbacks.onMissionFailed?.(this.lastResult);
  }

  _completeMission() {
    if (this.status !== 'active') return;
    this.status = 'completed';
    this.clearSavedProgress();
    this.stormActive = false;
    this.progressPct = 100;
    this.cargoState = 'delivered';
    this.attachedCargo.visible = false;
    this.contextPrompt = null;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false;
    this.callbacks.onWeatherOverride?.('clear');

    // Exact requested Research Camp completion dialogue!
    this.callbacks.onNpcDialog?.({
      speaker: 'Dr. Mehta · Research Camp',
      message: "Thank you, Driver! You've delivered the emergency supplies. You saved our research team from a difficult situation.",
    });

    this.lastResult = {
      status: 'completed',
      mode: 'career',
      title: LEVEL2_DEF.title,
      level: 2,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      timeRemaining: Math.round(this.timeRemaining),
      cargoIntegrity: Math.round(this.cargoIntegrity),
      xpReward: LEVEL2_DEF.rewards.xp,
      coinReward: LEVEL2_DEF.rewards.coins,
      unlockedLevel2: false,
      unlockedLevel3: true,
      hasNextLevel: false,
    };
    this.callbacks.onMissionComplete?.(this.lastResult);
  }

  update(vehicle, dt, elapsed) {
    this.vehicleRef = vehicle;
    for (const npc of this.npcs) {
      if (npc.userData.waveArm) npc.userData.waveArm.rotation.z = -2.2 + Math.sin(elapsed * 4.2) * 0.28;
      if (npc.userData.marker) npc.userData.marker.position.y = 2.3 + Math.sin(elapsed * 3.1) * 0.14;
    }

    if (this.status !== 'active') return;
    this.elapsedTime += dt;
    this.timeRemaining -= dt;

    // Exact Stage 1 Mechanic opening greeting
    if (!this.mechanicGreeted && this.stageNumber === 1) {
      this.mechanicGreeted = true;
      this.callbacks.onNpcDialog?.({
        speaker: 'Mechanic · Desert Garage',
        message: 'Welcome, Driver! We have an emergency delivery. Load the supplies into your Gladiator and reach the Research Camp safely.',
      });
    }

    // Ambient Watchtower fuel post
    if (vehicle?.chassisBody && elapsed - this._lastFuelRefillAt > 15) {
      const fs = DESERT_FUEL_STATIONS[1];
      if (Math.hypot(vehicle.chassisBody.position.x - fs.x, vehicle.chassisBody.position.z - fs.z) < fs.radius && vehicle.fuelPct < 88) {
        vehicle.refuel();
        this._lastFuelRefillAt = elapsed;
        this.callbacks.onNpcDialog?.({ speaker: fs.label, message: 'Emergency fuel tank topped up to 100%!' });
      }
    }

    if (this.timeRemaining <= 0) { this._failMission('Rescue delivery time expired!'); return; }
    if (vehicle.outOfFuel && vehicle.speedKmh < 1) { this._failMission('Ran out of fuel in the desert canyon!'); return; }
    if (vehicle.damage >= 100) { this._failMission('Jeep Gladiator suffered critical damage!'); return; }

    const vx = vehicle.chassisBody.position.x;
    const vy = vehicle.chassisBody.position.y;
    const vz = vehicle.chassisBody.position.z;

    if (
      vx >= CANYON_BRIDGE.x - CANYON_BRIDGE.length * 0.46 &&
      vx <= CANYON_BRIDGE.x + CANYON_BRIDGE.length * 0.46 &&
      Math.abs(vz - CANYON_BRIDGE.z) < 12 &&
      vy >= CANYON_BRIDGE.deckY - 2.0
    ) {
      this.crossedBridgeDeck = true;
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;

    this.ringMesh.rotation.y = elapsed * 1.5;
    this.ringMesh.position.y = 5.6 + Math.sin(elapsed * 3.0) * 0.42;
    this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);
    if (this.parkingZoneGroup.visible) {
      this.parkingZoneFillMat.opacity = 0.22 + Math.sin(elapsed * 4.5) * 0.1;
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

    const rq = queryDesertRoadAt(vx, vz);
    this.progressPct = Math.min(99, Math.round(rq.point.t * 100));
    this.contextPrompt = this.stormActive
      ? { kind: 'info', text: '⚠ DUST STORM! Follow navigation markers to Storm Shelter!' }
      : null;

    // Wrong Route Navigation Warning & Off-Road / Canyon Fall Fail Rule
    if (this._spawnGraceSec > 0) {
      this._spawnGraceSec = Math.max(0, this._spawnGraceSec - dt);
    } else if (cp.type !== 'cargo') {
      const bHalf = getDesertBoundaryHalfWidth(rq.point);
      const fellInCanyon =
        Math.abs(vx - CANYON_BRIDGE.x) < CANYON_BRIDGE.length * 0.5 &&
        Math.abs(vz - CANYON_BRIDGE.z) < 38 &&
        vy < CANYON_BRIDGE.deckY - 8;
      const fellOff = fellInCanyon || vy < rq.point.y - 10.0;
      const wrongRouteFar = rq.dist > bHalf + 4.8;

      if (wrongRouteFar || fellOff) {
        this._outOfRoadSec += dt;
        this.contextPrompt = { kind: 'info', text: '⚠ WRONG ROUTE! Return to the canyon trail immediately!' };
        if (this._outOfRoadSec >= 0.5) {
          this._failMission(
            fellOff ? 'You drove off the canyon cliff or bridge!' : 'WRONG ROUTE! You strayed off the desert trail.',
            { code: 'out_of_road', failTitle: 'WRONG ROUTE! Mission Failed' }
          );
          return;
        }
      } else {
        this._outOfRoadSec = Math.max(0, this._outOfRoadSec - dt * 2);
        if (rq.dist > bHalf + 0.3) {
          this.contextPrompt = { kind: 'info', text: '⚠ Wrong Route Warning — steer back between markers!' };
        }
      }
    }

    if (cp.type === 'cargo') {
      if (this.distanceToNext <= cp.radius + 2.5) {
        this.contextPrompt = {
          kind: 'cargo',
          text:
            vehicle.speedKmh <= 12
              ? 'Mechanic: "Load water boxes & medical supplies into the Gladiator!"'
              : 'Stop near the emergency supply crates at Desert Garage.',
          actionLabel: vehicle.speedKmh <= 12 ? 'LOAD SUPPLIES [E / F]' : null,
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
        this.contextPrompt = { kind: 'parking', text: `HOLD BRAKE TO DELIVER... ${pct}%`, progress: pct };
        if (this.parkHoldSec >= this.parkRequiredSec) this._completeMission();
      } else {
        this.parkHoldSec = Math.max(0, this.parkHoldSec - dt * 1.5);
        if (inZone) {
          this.contextPrompt = {
            kind: 'parking',
            text: upright ? 'Stop completely inside Research Camp Parking Area!' : 'Press R to flip upright first!',
            progress: Math.round((this.parkHoldSec / this.parkRequiredSec) * 100),
          };
        }
      }
      return;
    }

    if (this.distanceToNext <= cp.radius) {
      if (cp.type === 'bridge' && !this.crossedBridgeDeck) {
        this.contextPrompt = { kind: 'info', text: 'Drive across the solid 112 m Canyon Bridge first!' };
        return;
      }

      if (cp.type === 'storm_entry' && !this.stormTriggered) {
        this.stormTriggered = true;
        this.stormActive = true;
        this.callbacks.onWeatherOverride?.('dust_storm');
        this.callbacks.onNpcDialog?.({
          speaker: 'Camp Radio · Storm Alert',
          message: 'Warning! A heavy dust storm is approaching. Follow the navigation markers and reach the shelter.',
        });
      }

      let serviceInfo = null;
      if (cp.type === 'shelter') {
        this.stormActive = false;
        this.callbacks.onWeatherOverride?.('clear');
        vehicle.refuel();
        const repairedPct = Math.round(vehicle.repair(cp.repairPct ?? 50) || 0);
        this._lastFuelRefillAt = elapsed;
        serviceInfo = { refueled: true, repairedPct, repairLimit: cp.repairPct ?? 50 };
      }

      if (cp.type === 'camp_gate' && !this.campGreeted) {
        this.campGreeted = true;
        this.callbacks.onNpcDialog?.({
          speaker: 'Security · Research Camp',
          message: 'Glad you made it! Pull into the glowing Parking Area ahead to unload supplies.',
        });
      }

      this.checkpointIndex += 1;
      this._positionActiveCheckpoint();
      const saved = this.saveProgressSnapshot(vehicle, cp.label);
      this.callbacks.onCheckpointReached?.({
        label: cp.label,
        stage: cp.stage,
        nextStage: this.stageNumber,
        isRestArea: cp.type === 'shelter',
        isWaypoint: cp.type === 'waypoint',
        service: serviceInfo,
        saved,
        index: this.checkpointIndex,
        total: LEVEL2_DEF.checkpoints.length,
      });
    }
  }

  dispose() {
    this.checkpointGroup.removeFromParent();
    this.arrowGroup.removeFromParent();
    this.parkingZoneGroup.removeFromParent();
    this.groundCargo.removeFromParent();
    this.attachedCargo.removeFromParent();
    for (const n of this.npcs) n.removeFromParent();
    this.npcs.length = 0;
  }
}

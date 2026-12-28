import * as THREE from 'three';
import {
  JUNGLE_NPC_SPOTS,
  JUNGLE_KEY_NODES,
  JUNGLE_START_SPAWN,
  BROKEN_BRIDGE,
  JUNGLE_ROAD_LENGTH,
  queryJungleRoadAt,
  getJungleRoadPointAtKm,
  getJungleBoundaryHalfWidth,
} from '../world/Level3JungleWorld.js';

export const LEVEL3_PROGRESS_KEY = 'offroad_adventure_3d_level3_progress_v1';

export const LEVEL3_STAGE_NAMES = {
  1: 'Jungle Entry',
  2: 'Muddy Forest Road',
  3: 'Broken Wooden Bridge',
  4: 'Waterfall Valley',
  5: 'River Crossing',
  6: 'Rescue Camp',
};

function wp3(stage, km, label, radius = 20.0) {
  const p = getJungleRoadPointAtKm(km);
  return { stage, type: 'waypoint', x: p.x, z: p.z, label, radius };
}

function jKmLabel(pt) {
  return (queryJungleRoadAt(pt.x, pt.z).point.distM / 1000).toFixed(1);
}

export const LEVEL3_DEF = {
  level: 3,
  id: 'jungle_river_expedition',
  title: 'Jungle River Expedition',
  difficulty: 'Hard',
  missionType: 'Rescue & Equipment',
  targetPlaytime: '20–30 min',
  forcedVehicleId: 'crawler', // Jeep Gladiator 4x4 (gladiator.glb)
  subtitle: `${(JUNGLE_ROAD_LENGTH / 1000).toFixed(1)} km · 6 Stages · 12 Locations · Jeep Gladiator`,
  objective: 'Deliver rescue & research equipment across the jungle, broken bridge, waterfall storm, and flowing river!',
  briefing: {
    speaker: 'Ranger Rao · Jungle Garage',
    story:
      'A research team at Rescue Base needs urgent rescue & river-monitoring equipment. Load the crates into your Gladiator, push through deep muddy tracks and tree roots, cross the broken wooden bridge, brave the Waterfall Valley monsoon, ford the flowing river current, and deliver safely to Rescue Base!',
    cargo: 'Rescue Medical Kits & River-Survey Equipment',
    rewards: '3,000 Coins · 1,500 XP · Expedition Mastery',
    stages: [
      '1. Jungle Entry — Load equipment at Jungle Garage & reach Forest Gate',
      '2. Muddy Forest Road — Deep mud wheel slip, roots & rocks → Forest Rest Area',
      '3. Broken Wooden Bridge — Solid plank/railing bridge over river gorge → Bridge Exit',
      '4. Waterfall Valley — Giant waterfall & heavy monsoon rain → Waterfall Camp',
      '5. River Crossing — Flowing water current & submerged rocks → River Exit',
      '6. Rescue Camp — Mountain Trails, Villages, Research Camp → Park at Rescue Base',
    ],
  },
  timeLimitSec: 2700,
  startPos: JUNGLE_START_SPAWN,
  timeMode: 'day',
  weatherMode: 'clear',
  trackSafety: false,
  requiresCargo: true,
  startFuelPct: 100,
  rewards: { xp: 1500, coins: 3000 },
  checkpoints: [
    { stage: 1, type: 'cargo', x: JUNGLE_NPC_SPOTS.cargoZone.x, z: JUNGLE_NPC_SPOTS.cargoZone.z, label: 'Load Rescue & Research Equipment', radius: 10.5 },
    { stage: 1, type: 'gate', x: JUNGLE_KEY_NODES.forestGate.x, z: JUNGLE_KEY_NODES.forestGate.z, label: `Forest Gate (~${jKmLabel(JUNGLE_KEY_NODES.forestGate)} km)`, radius: 18.0 },
    wp3(2, 2.3, 'Muddy Forest Track (~2.3 km)', 22.0),
    wp3(2, 3.2, 'Tree Root Bog (~3.2 km)', 22.0),
    { stage: 2, type: 'rest', x: JUNGLE_KEY_NODES.restArea.x, z: JUNGLE_KEY_NODES.restArea.z, label: `Forest Rest Area (~${jKmLabel(JUNGLE_KEY_NODES.restArea)} km · Refuel + 50% Repair)`, radius: 22.0, autoService: true, repairPct: 50 },
    wp3(3, 4.9, 'Bridge Approach Gorge (~4.9 km)', 18.0),
    { stage: 3, type: 'bridge', x: JUNGLE_KEY_NODES.bridgeExit.x, z: JUNGLE_KEY_NODES.bridgeExit.z, label: 'Broken Wooden Bridge Exit (Cross 108 m)', radius: 18.0 },
    { stage: 4, type: 'rain_entry', x: JUNGLE_KEY_NODES.waterfallEntry.x, z: JUNGLE_KEY_NODES.waterfallEntry.z, label: 'Waterfall Valley (Heavy Rain Ahead)', radius: 22.0 },
    wp3(4, 7.1, 'Giant Waterfall Overlook (~7.1 km)', 22.0),
    { stage: 4, type: 'wf_camp', x: JUNGLE_KEY_NODES.waterfallCamp.x, z: JUNGLE_KEY_NODES.waterfallCamp.z, label: `Waterfall Camp (~${jKmLabel(JUNGLE_KEY_NODES.waterfallCamp)} km · Refuel + 50% Repair)`, radius: 22.0, autoService: true, repairPct: 50 },
    wp3(5, 8.9, 'Riverbank Approach (~8.9 km)', 22.0),
    { stage: 5, type: 'checkpoint', x: JUNGLE_KEY_NODES.riverMid.x, z: JUNGLE_KEY_NODES.riverMid.z, label: 'Mid-River Crossing (Fight Current!)', radius: 24.0 },
    { stage: 5, type: 'checkpoint', x: JUNGLE_KEY_NODES.riverExit.x, z: JUNGLE_KEY_NODES.riverExit.z, label: `River Crossing Exit (~${jKmLabel(JUNGLE_KEY_NODES.riverExit)} km)`, radius: 22.0 },
    wp3(6, 10.7, 'Mountain Trails Ridge (~10.7 km)', 20.0),
    { stage: 6, type: 'checkpoint', x: JUNGLE_KEY_NODES.jungleVillage.x, z: JUNGLE_KEY_NODES.jungleVillage.z, label: `Small Jungle Villages (~${jKmLabel(JUNGLE_KEY_NODES.jungleVillage)} km)`, radius: 20.0 },
    { stage: 6, type: 'checkpoint', x: JUNGLE_KEY_NODES.researchCamp.x, z: JUNGLE_KEY_NODES.researchCamp.z, label: `Research Camp (~${jKmLabel(JUNGLE_KEY_NODES.researchCamp)} km)`, radius: 20.0 },
    { stage: 6, type: 'rescue_gate', x: JUNGLE_KEY_NODES.rescueGate.x, z: JUNGLE_KEY_NODES.rescueGate.z, label: 'Rescue Base Gate (Scientists Ahead)', radius: 20.0 },
    { stage: 6, type: 'parking', x: JUNGLE_NPC_SPOTS.parkingZone.x, z: JUNGLE_NPC_SPOTS.parkingZone.z, label: 'Rescue Base Parking Area', radius: JUNGLE_NPC_SPOTS.parkingZone.radius, isFinal: true },
  ],
};

function createJungleNpc(shirtHex, hatHex) {
  const g = new THREE.Group();
  const shirt = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
  const pants = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
  const skin = new THREE.MeshStandardMaterial({ color: '#c68e62', roughness: 0.65 });
  const hat = new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.65 });
  for (const lx of [-0.115, 0.115]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.54, 6, 8), pants);
    leg.position.set(lx, 0.43, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 6, 10), shirt);
  torso.position.y = 1.08; g.add(torso);
  const rArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.44, 6, 8), shirt);
  rArm.position.set(0.32, 1.34, 0.06); rArm.rotation.z = -2.2; g.add(rArm);
  g.userData.waveArm = rArm;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skin); head.position.y = 1.56; g.add(head);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.14, 10), hat); cap.position.y = 1.72; g.add(cap);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.48, 20), new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide }));
  marker.rotation.x = Math.PI / 2; marker.position.y = 2.3; g.add(marker);
  g.userData.marker = marker;
  return g;
}

function createEquipmentCargoGroup() {
  const g = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.52 });
  const medMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const crossMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.65), caseMat); c1.position.set(-0.36, 0.26, 0); g.add(c1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.65), caseMat); c2.position.set(0.36, 0.26, 0.04); g.add(c2);
  const med = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.58), medMat); med.position.set(0, 0.23, 0.68); g.add(med);
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.04), crossMat); ch.position.set(0, 0.23, 0.98); g.add(ch);
  const cv = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.04), crossMat); cv.position.set(0, 0.23, 0.98); g.add(cv);
  return g;
}

/**
 * Campaign Level 3: JUNGLE RIVER EXPEDITION (Hard · 6 Stages · 12 Locations · Jeep Gladiator)
 */
export class CampaignLevel3Manager {
  constructor(scene, terrain, callbacks = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.gameMode = 'career';
    this.activeMission = LEVEL3_DEF;
    this.status = 'idle';
    this.checkpointIndex = 0;
    this.stageNumber = 1;
    this.totalStages = 6;
    this.timeRemaining = LEVEL3_DEF.timeLimitSec;
    this.elapsedTime = 0;
    this.distanceToNext = 0;
    this.directionAngleRad = 0;
    this.progressPct = 0;
    this.failReason = '';
    this.lastResult = null;
    this.cargoState = 'unloaded';
    this.cargoIntegrity = 100;
    this.completedStages = [];
    this.crossedBridgeDeck = false;
    this.monsoonTriggered = false;
    this.monsoonActive = false;
    this.rangerGreeted = false;
    this.rescueGreeted = false;
    this.parkHoldSec = 0;
    this._outOfRoadSec = 0;
    this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    this.vehicleRef = null;
    this.npcs = [];

    this._buildCheckpointVisuals();
    this._buildNpcsAndCargo();
    this._buildParkingZone();
  }

  _buildCheckpointVisuals() {
    this.checkpointGroup = new THREE.Group();
    this.ringMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.85, roughness: 0.22, transparent: true, opacity: 0.92 });
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.3, 12, 32), this.ringMat);
    this.ringMesh.position.y = 5.6;
    this.checkpointGroup.add(this.ringMesh);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: '#6ee7b7', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 2.5, 42, 16, 1, true), this.beaconMat);
    beam.position.y = 21; this.checkpointGroup.add(beam);
    this.haloMesh = new THREE.Mesh(new THREE.RingGeometry(4.8, 6.2, 28), new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide, transparent: true, opacity: 0.55, depthWrite: false }));
    this.haloMesh.rotation.x = -Math.PI / 2; this.haloMesh.position.y = 0.3; this.checkpointGroup.add(this.haloMesh);
    this.checkpointGroup.visible = false;
    this.scene.add(this.checkpointGroup);

    this.arrowGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#34d399' });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 1.35), mat); shaft.position.z = -0.15;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.0, 4), mat); head.rotation.x = Math.PI / 2; head.position.z = 0.85;
    this.arrowGroup.add(shaft, head);
    this.arrowGroup.visible = false;
    this.scene.add(this.arrowGroup);
  }

  _buildNpcsAndCargo() {
    const ranger = createJungleNpc('#15803d', '#064e3b');
    const rs = JUNGLE_NPC_SPOTS.rangerNpc;
    ranger.position.set(rs.x, this.terrain.getHeightAt(rs.x, rs.z), rs.z);
    ranger.rotation.y = rs.yaw;
    this.scene.add(ranger); this.npcs.push(ranger);

    const sci = createJungleNpc('#f8fafc', '#0284c7');
    const ss = JUNGLE_NPC_SPOTS.scientistNpc;
    sci.position.set(ss.x, this.terrain.getHeightAt(ss.x, ss.z), ss.z);
    sci.rotation.y = ss.yaw;
    this.scene.add(sci); this.npcs.push(sci);

    this.groundCargo = createEquipmentCargoGroup();
    const cz = JUNGLE_NPC_SPOTS.cargoZone;
    this.groundCargo.position.set(cz.x - 3.6, this.terrain.getHeightAt(cz.x - 3.6, cz.z), cz.z);
    this.scene.add(this.groundCargo);

    this.attachedCargo = createEquipmentCargoGroup();
    this.attachedCargo.visible = false;
  }

  _buildParkingZone() {
    const p = JUNGLE_NPC_SPOTS.parkingZone;
    this.parkingZoneGroup = new THREE.Group();
    this.parkingZoneGroup.position.set(p.x, this.terrain.getHeightAt(p.x, p.z) + 0.25, p.z);
    this.parkingZoneGroup.rotation.y = p.yaw;
    this.parkingZoneGroup.visible = false;
    this.parkingZoneFillMat = new THREE.MeshBasicMaterial({ color: '#10b981', transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.length), this.parkingZoneFillMat);
    fill.rotation.x = -Math.PI / 2; this.parkingZoneGroup.add(fill);
    const pillarMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.6, depthWrite: false });
    for (const [cx, cz] of [[-p.width / 2, -p.length / 2], [p.width / 2, -p.length / 2], [-p.width / 2, p.length / 2], [p.width / 2, p.length / 2]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.4, 8), pillarMat);
      post.position.set(cx, 2.7, cz); this.parkingZoneGroup.add(post);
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
    this.attachedCargo.scale.set(0.88, 0.86, 0.92);
    this.attachedCargo.position.set(0, 0.2, -1.42);
  }

  getSavedProgress() {
    try {
      const raw = localStorage.getItem(LEVEL3_PROGRESS_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || s.level !== 3 || typeof s.checkpointIndex !== 'number' || s.checkpointIndex < 1 || s.checkpointIndex >= LEVEL3_DEF.checkpoints.length) return null;
      return s;
    } catch { return null; }
  }

  clearSavedProgress() {
    try { localStorage.removeItem(LEVEL3_PROGRESS_KEY); } catch {}
  }

  getStageName() {
    return LEVEL3_STAGE_NAMES[this.stageNumber] || 'Jungle Trail';
  }

  saveProgressSnapshot(vehicle = null, reachedLabel = '') {
    if (this.gameMode !== 'career' || this.status !== 'active' || this.checkpointIndex < 1) return null;
    const prevIdx = Math.max(0, this.checkpointIndex - 1);
    const prevCp = LEVEL3_DEF.checkpoints[prevIdx];
    const nextCp = LEVEL3_DEF.checkpoints[this.checkpointIndex] || prevCp;
    const rq = queryJungleRoadAt(prevCp.x, prevCp.z);
    const snap = {
      level: 3,
      checkpointIndex: this.checkpointIndex,
      stage: nextCp.stage || this.stageNumber,
      stageName: LEVEL3_STAGE_NAMES[nextCp.stage || this.stageNumber] || 'Jungle Trail',
      completedStages: Array.from(new Set(LEVEL3_DEF.checkpoints.slice(0, this.checkpointIndex).map((c) => c.stage).filter((st) => st < (nextCp.stage || this.stageNumber)))),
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
      monsoonTriggered: Boolean(this.monsoonTriggered),
      monsoonActive: Boolean(this.monsoonActive),
      timeRemaining: Math.max(120, Math.round(this.timeRemaining)),
      elapsedTime: Math.round(this.elapsedTime * 10) / 10,
      fuelPct: vehicle ? Math.max(40, Math.round(vehicle.fuelPct ?? 100)) : 100,
      damage: vehicle ? Math.min(80, Math.max(0, Math.round(vehicle.damage ?? 0))) : 0,
      savedAt: Date.now(),
    };
    try { localStorage.setItem(LEVEL3_PROGRESS_KEY, JSON.stringify(snap)); } catch {}
    return snap;
  }

  startFreeDrive() {
    this.gameMode = 'free'; this.status = 'idle'; this.monsoonActive = false;
    this.checkpointGroup.visible = false; this.arrowGroup.visible = false;
    this.parkingZoneGroup.visible = false; this.attachedCargo.visible = false;
    this.callbacks.onWeatherOverride?.('clear');
  }

  startCareerLevel(_lvl = 3, { resetSave = true } = {}) {
    if (resetSave) this.clearSavedProgress();
    this.gameMode = 'career'; this.activeMission = LEVEL3_DEF; this.status = 'active';
    this.checkpointIndex = 0; this.stageNumber = 1;
    this.timeRemaining = LEVEL3_DEF.timeLimitSec; this.elapsedTime = 0;
    this.progressPct = 0; this.failReason = ''; this.lastResult = null;
    this.cargoState = 'unloaded'; this.cargoIntegrity = 100;
    this.completedStages = []; this.crossedBridgeDeck = false;
    this.monsoonTriggered = false; this.monsoonActive = false;
    this.rangerGreeted = false; this.rescueGreeted = false;
    this.parkHoldSec = 0; this._outOfRoadSec = 0; this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    this.groundCargo.visible = true; this.attachedCargo.visible = false; this.parkingZoneGroup.visible = false;
    this._updateAttachedCargoMount(); this._positionActiveCheckpoint();
    this.callbacks.onWeatherOverride?.('clear');
    return LEVEL3_DEF;
  }

  resumeCareerLevel() {
    const saved = this.getSavedProgress();
    if (!saved) return { def: this.startCareerLevel(3, { resetSave: false }), saved: null };
    this.gameMode = 'career'; this.activeMission = LEVEL3_DEF; this.status = 'active';
    this.checkpointIndex = Math.min(saved.checkpointIndex, LEVEL3_DEF.checkpoints.length - 1);
    this.stageNumber = saved.stage || 1;
    this.completedStages = Array.isArray(saved.completedStages) ? [...saved.completedStages] : [];
    this.timeRemaining = Math.max(120, Number(saved.timeRemaining) || LEVEL3_DEF.timeLimitSec);
    this.elapsedTime = Math.max(0, Number(saved.elapsedTime) || 0);
    this.progressPct = Math.min(99, Math.round(((saved.km || 0) * 1000 / JUNGLE_ROAD_LENGTH) * 100));
    this.failReason = ''; this.lastResult = null;
    this.cargoState = saved.cargoState || 'loaded';
    this.cargoIntegrity = Math.max(35, Math.min(100, Number(saved.cargoIntegrity) || 100));
    this.crossedBridgeDeck = Boolean(saved.crossedBridgeDeck);
    this.monsoonTriggered = Boolean(saved.monsoonTriggered);
    this.monsoonActive = Boolean(saved.monsoonActive);
    this.rangerGreeted = true;
    this.parkHoldSec = 0; this._outOfRoadSec = 0; this._spawnGraceSec = 2.0;
    this.contextPrompt = null;
    const isLoaded = this.cargoState === 'loaded';
    this.groundCargo.visible = !isLoaded; this.attachedCargo.visible = isLoaded;
    this._updateAttachedCargoMount(); this._positionActiveCheckpoint();
    this.callbacks.onWeatherOverride?.(this.monsoonActive ? 'heavy_rain' : 'clear');
    return { def: LEVEL3_DEF, saved };
  }

  retryCurrentMission() {
    return this.startCareerLevel(3, { resetSave: true });
  }

  getActiveCheckpoint() {
    if (this.status !== 'active') return null;
    return LEVEL3_DEF.checkpoints[this.checkpointIndex] || null;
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
    this.saveProgressSnapshot(v, 'Rescue Equipment Loaded');
    this.callbacks.onCargoLoaded?.();
    this.callbacks.onCheckpointReached?.({ label: 'Equipment Loaded! Drive to Forest Gate', stage: 1, index: this.checkpointIndex, total: LEVEL3_DEF.checkpoints.length });
    return true;
  }

  _positionActiveCheckpoint() {
    const cp = this.getActiveCheckpoint();
    if (!cp) {
      this.checkpointGroup.visible = false; this.arrowGroup.visible = false; this.parkingZoneGroup.visible = false; return;
    }
    this.stageNumber = cp.stage || 1;
    const isPark = cp.type === 'parking';
    this.parkingZoneGroup.visible = isPark;
    this.checkpointGroup.visible = !isPark;
    this.arrowGroup.visible = true;
    const groundY = this.terrain.getHeightAt(cp.x, cp.z);
    this.checkpointGroup.position.set(cp.x, cp.type === 'bridge' ? BROKEN_BRIDGE.deckY : groundY, cp.z);
    const col = cp.isFinal ? '#34d399' : cp.autoService ? '#38bdf8' : cp.type === 'rain_entry' ? '#60a5fa' : '#fbbf24';
    this.ringMat.color.set(col); this.ringMat.emissive.set(col);
    this.beaconMat.color.set(col); this.haloMesh.material.color.set(col);
  }

  applyImpactPenalty(intensity) {
    if (this.status !== 'active' || this.cargoState !== 'loaded') return;
    if (intensity > 0.28) {
      const dmg = Math.round(intensity * 15);
      this.cargoIntegrity = Math.max(0, this.cargoIntegrity - dmg);
      if (this.cargoIntegrity <= 0) {
        this._failMission('Severe impacts destroyed the rescue & survey equipment!', { code: 'cargo_destroyed', failTitle: 'EQUIPMENT DESTROYED! Mission Failed' });
      }
    }
  }

  _failMission(reason, extra = {}) {
    if (this.status !== 'active') return;
    this.status = 'failed'; this.failReason = reason; this.monsoonActive = false;
    this._outOfRoadSec = 0; this.contextPrompt = null;
    this.checkpointGroup.visible = false; this.arrowGroup.visible = false; this.parkingZoneGroup.visible = false;
    this.callbacks.onWeatherOverride?.('clear');
    this.lastResult = { status: 'failed', mode: 'career', title: LEVEL3_DEF.title, level: 3, stage: this.stageNumber, reason, code: extra.code || null, failTitle: extra.failTitle || null, elapsedSec: Math.round(this.elapsedTime * 10) / 10, cargoIntegrity: Math.round(this.cargoIntegrity) };
    this.callbacks.onMissionFailed?.(this.lastResult);
  }

  _completeMission() {
    if (this.status !== 'active') return;
    this.status = 'completed'; this.clearSavedProgress(); this.monsoonActive = false;
    this.progressPct = 100; this.cargoState = 'delivered';
    this.attachedCargo.visible = false; this.contextPrompt = null;
    this.checkpointGroup.visible = false; this.arrowGroup.visible = false; this.parkingZoneGroup.visible = false;
    this.callbacks.onWeatherOverride?.('clear');
    this.callbacks.onNpcDialog?.({
      speaker: 'Dr. Nair · Rescue Base',
      message: 'Incredible driving! You crossed the broken bridge, monsoon valley, and river current to save our expedition team!',
    });
    this.lastResult = { status: 'completed', mode: 'career', title: LEVEL3_DEF.title, level: 3, elapsedSec: Math.round(this.elapsedTime * 10) / 10, timeRemaining: Math.round(this.timeRemaining), cargoIntegrity: Math.round(this.cargoIntegrity), xpReward: LEVEL3_DEF.rewards.xp, coinReward: LEVEL3_DEF.rewards.coins, unlockedLevel2: false, unlockedLevel3: false, hasNextLevel: false };
    this.callbacks.onMissionComplete?.(this.lastResult);
  }

  update(vehicle, dt, elapsed) {
    this.vehicleRef = vehicle;
    for (const npc of this.npcs) {
      if (npc.userData.waveArm) npc.userData.waveArm.rotation.z = -2.2 + Math.sin(elapsed * 4.2) * 0.28;
      if (npc.userData.marker) npc.userData.marker.position.y = 2.3 + Math.sin(elapsed * 3.1) * 0.14;
    }
    if (this.status !== 'active') return;
    this.elapsedTime += dt; this.timeRemaining -= dt;

    if (!this.rangerGreeted && this.stageNumber === 1) {
      this.rangerGreeted = true;
      this.callbacks.onNpcDialog?.({
        speaker: 'Ranger Rao · Jungle Garage',
        message: 'Load the rescue & survey equipment into your Gladiator! Watch for deep mud, the broken bridge, heavy monsoon rain, and the flowing river current.',
      });
    }

    if (this.timeRemaining <= 0) { this._failMission('Expedition time limit expired!'); return; }
    if (vehicle.outOfFuel && vehicle.speedKmh < 1) { this._failMission('Ran out of fuel deep in the jungle!'); return; }
    if (vehicle.damage >= 100) { this._failMission('Jeep Gladiator suffered critical damage!'); return; }

    const vx = vehicle.chassisBody.position.x, vy = vehicle.chassisBody.position.y, vz = vehicle.chassisBody.position.z;
    if (Math.abs(vx - BROKEN_BRIDGE.x) < 12 && vz >= BROKEN_BRIDGE.z - BROKEN_BRIDGE.length * 0.46 && vz <= BROKEN_BRIDGE.z + BROKEN_BRIDGE.length * 0.46 && vy >= BROKEN_BRIDGE.deckY - 2.0) {
      this.crossedBridgeDeck = true;
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;
    this.ringMesh.rotation.y = elapsed * 1.5;
    this.ringMesh.position.y = 5.6 + Math.sin(elapsed * 3.0) * 0.42;
    this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.5) * 0.08);
    if (this.parkingZoneGroup.visible) this.parkingZoneFillMat.opacity = 0.22 + Math.sin(elapsed * 4.5) * 0.1;

    const dx = cp.x - vx, dz = cp.z - vz;
    this.distanceToNext = Math.hypot(dx, dz);
    this.arrowGroup.position.set(vx, vy + 3.0 + Math.sin(elapsed * 4.2) * 0.12, vz);
    const worldAngle = Math.atan2(dx, dz);
    this.arrowGroup.rotation.y = worldAngle;
    const f = vehicle._tempForward;
    const heading = Math.atan2(f.x, f.z);
    this.directionAngleRad = Math.atan2(Math.sin(worldAngle - heading), Math.cos(worldAngle - heading));

    const rq = queryJungleRoadAt(vx, vz);
    this.progressPct = Math.min(99, Math.round(rq.point.t * 100));
    this.contextPrompt = this.monsoonActive ? { kind: 'info', text: '🌧 HEAVY MONSOON! Headlights ON — proceed to Waterfall Camp!' } : null;

    if (this._spawnGraceSec > 0) {
      this._spawnGraceSec = Math.max(0, this._spawnGraceSec - dt);
    } else if (cp.type !== 'cargo') {
      const bHalf = getJungleBoundaryHalfWidth(rq.point);
      const fellInGorge = Math.abs(vx - BROKEN_BRIDGE.x) < 38 && Math.abs(vz - BROKEN_BRIDGE.z) < BROKEN_BRIDGE.length * 0.5 && vy < BROKEN_BRIDGE.deckY - 8;
      const fellOff = fellInGorge || vy < rq.point.y - 10.5;
      const offRoad = rq.dist > bHalf + 5.2;
      if (offRoad || fellOff) {
        this._outOfRoadSec += dt;
        this.contextPrompt = { kind: 'info', text: '⚠ OFF ROAD! Return to the jungle trail immediately!' };
        if (this._outOfRoadSec >= 0.5) {
          this._failMission(fellOff ? 'You plunged off the broken bridge or jungle cliff!' : 'OFF ROAD! You drifted outside the expedition route.', { code: 'out_of_road', failTitle: 'OUT OF ROAD! Mission Failed' });
          return;
        }
      } else {
        this._outOfRoadSec = Math.max(0, this._outOfRoadSec - dt * 2);
      }
    }

    if (cp.type === 'cargo') {
      if (this.distanceToNext <= cp.radius + 2.5) {
        this.contextPrompt = { kind: 'cargo', text: vehicle.speedKmh <= 12 ? 'Press [E] or tap to load Rescue Equipment' : 'Slow down near crates to load equipment', actionLabel: vehicle.speedKmh <= 12 ? 'LOAD EQUIPMENT [E]' : '' };
      }
      return;
    }

    if (cp.type === 'parking') {
      const q = vehicle.chassisBody.quaternion;
      const upright = 1 - 2 * (q.x * q.x + q.z * q.z) > 0.72;
      if (this.distanceToNext <= cp.radius && vehicle.speedKmh <= 6 && upright) {
        this.parkHoldSec += dt;
        this.contextPrompt = { kind: 'park', text: 'Holding position at Rescue Base…', progress: Math.min(1, this.parkHoldSec / 1.5) };
        if (this.parkHoldSec >= 1.5) this._completeMission();
      } else {
        this.parkHoldSec = Math.max(0, this.parkHoldSec - dt * 1.5);
        if (this.distanceToNext <= 22) this.contextPrompt = { kind: 'info', text: 'Park & stop inside the glowing green Rescue Base zone!' };
      }
      return;
    }

    if (this.distanceToNext <= cp.radius) {
      if (cp.type === 'bridge' && !this.crossedBridgeDeck) {
        this.contextPrompt = { kind: 'info', text: 'Drive across the Broken Wooden Bridge deck first!' };
        return;
      }
      let service = null;
      if (cp.type === 'rain_entry' && !this.monsoonTriggered) {
        this.monsoonTriggered = true; this.monsoonActive = true;
        this.callbacks.onWeatherOverride?.('heavy_rain');
        this.callbacks.onNpcDialog?.({ speaker: 'Radio · Expedition HQ', message: 'Monsoon alert in Waterfall Valley! Heavy rain incoming — turn on headlights and reach Waterfall Camp!' });
      }
      if (cp.autoService) {
        vehicle.refuel();
        const beforeDmg = vehicle.damage || 0;
        vehicle.repair(cp.repairPct || 50);
        service = { refueled: true, repairedPct: Math.max(0, Math.round(beforeDmg - (vehicle.damage || 0))) };
        if (cp.type === 'wf_camp' && this.monsoonActive) {
          this.monsoonActive = false;
          this.callbacks.onWeatherOverride?.('clear');
          this.callbacks.onNpcDialog?.({ speaker: 'Waterfall Camp Crew', message: 'Storm cleared! Refueled 100% and repaired up to 50%. Cross the flowing river carefully!' });
        }
      }
      if (cp.type === 'rescue_gate' && !this.rescueGreeted) {
        this.rescueGreeted = true;
        this.callbacks.onNpcDialog?.({ speaker: 'Dr. Nair · Rescue Base', message: 'We see your Gladiator! Pull inside the green helipad parking zone to unload the equipment.' });
      }

      const prevLabel = cp.label;
      const prevStage = cp.stage || this.stageNumber;
      const isWp = cp.type === 'waypoint';
      this.checkpointIndex += 1;
      this._positionActiveCheckpoint();
      this.saveProgressSnapshot(vehicle, prevLabel);
      this.callbacks.onCheckpointReached?.({ label: prevLabel, stage: this.stageNumber, completedStage: this.stageNumber > prevStage ? prevStage : null, index: this.checkpointIndex, total: LEVEL3_DEF.checkpoints.length, service, isWaypoint: isWp });
    }
  }

  dispose() {
    this.checkpointGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.arrowGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.parkingZoneGroup.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.groundCargo.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    this.attachedCargo.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
    for (const npc of this.npcs) {
      npc.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      this.scene.remove(npc);
    }
    this.npcs.length = 0;
    this.scene.remove(this.checkpointGroup);
    this.scene.remove(this.arrowGroup);
    this.scene.remove(this.parkingZoneGroup);
    this.scene.remove(this.groundCargo);
    if (this.attachedCargo.parent) this.attachedCargo.parent.remove(this.attachedCargo);
    this.vehicleRef = null;
  }
}

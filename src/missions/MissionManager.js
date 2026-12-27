import * as THREE from 'three';

/**
 * Sequential Career Mode level definitions aligned to exact open-world terrain landmarks.
 */
export const CAREER_LEVELS = [
  {
    level: 1,
    id: 'first_journey',
    title: 'First Journey',
    subtitle: 'Village Road → Rocky Mountain Pass',
    objective: 'Follow the rocky mountain road through the tunnel to the summit checkpoint.',
    timeLimitSec: 150,
    startPos: { x: 0, z: 0, yaw: 0 },
    timeMode: 'day',
    weatherMode: 'clear',
    trackSafety: false,
    startFuelPct: 100,
    rewards: { xp: 220, coins: 250 },
    checkpoints: [
      { x: 0, z: 22, label: 'Trailhead Gate', radius: 7.5 },
      { x: -10, z: 54, label: 'North Road', radius: 7.5 },
      { x: -46, z: 62, label: 'Mountain Approach', radius: 7.5 },
      { x: -80, z: 62, label: 'Mountain Tunnel', radius: 8.5 },
      { x: -108, z: 92, label: 'Mountain Checkpoint', radius: 9.0, isFinal: true },
    ],
  },
  {
    level: 2,
    id: 'snow_peak',
    title: 'Snow Peak',
    subtitle: 'Slippery Ice · Snow Bridges · VIP Passenger',
    objective: 'Cross slippery snow roads & snow bridges while keeping Passenger Safety high!',
    timeLimitSec: 165,
    startPos: { x: 14, z: 18, yaw: Math.PI * 0.25 },
    timeMode: 'sunrise',
    weatherMode: 'snow',
    trackSafety: true,
    startFuelPct: 100,
    rewards: { xp: 340, coins: 400 },
    checkpoints: [
      { x: 42, z: 46, label: 'Snow Base Camp', radius: 8.0 },
      { x: 76, z: 78, label: 'Ice Lake Drift', radius: 8.5 },
      { x: 58, z: 104, label: 'Snow Bridge West', radius: 8.0 },
      { x: 98, z: 112, label: 'High Snow Bridge', radius: 8.5 },
      { x: 126, z: 126, label: 'Snow Peak Final', radius: 9.0, isFinal: true },
    ],
  },
  {
    level: 3,
    id: 'jungle_survival',
    title: 'Jungle Survival',
    subtitle: 'Mud Tracks · River · Broken Bridge',
    objective: 'Survive deep mud, river crossing & broken bridge before time or fuel runs out!',
    timeLimitSec: 180,
    startPos: { x: 0, z: -22, yaw: Math.PI },
    timeMode: 'sunset',
    weatherMode: 'rain',
    trackSafety: true,
    startFuelPct: 85,
    rewards: { xp: 500, coins: 650 },
    checkpoints: [
      { x: 0, z: -58, label: 'South River Bridge', radius: 8.0 },
      { x: -34, z: -56, label: 'Jungle Mud Entry', radius: 8.0 },
      { x: -58, z: -82, label: 'Broken Bridge Crossing', radius: 8.5 },
      { x: -88, z: -78, label: 'Deep Mud Bog', radius: 8.5 },
      { x: -114, z: -46, label: 'Rocky Jungle Track', radius: 8.5 },
      { x: -128, z: -108, label: 'Final Destination', radius: 9.5, isFinal: true },
    ],
  },
];

export const TIME_TRIAL_DEF = {
  id: 'time_trial',
  title: 'Checkpoint Challenge',
  subtitle: 'All-Biome Sprint · +14s per ring',
  objective: 'Blast through every biome checkpoint ring before the clock hits zero!',
  initialTimeSec: 45,
  bonusPerCheckpointSec: 14,
  startPos: { x: 0, z: 0, yaw: 0 },
  timeMode: 'day',
  weatherMode: 'clear',
  trackSafety: false,
  startFuelPct: 100,
  rewards: { xp: 300, coins: 380 },
  checkpoints: [
    { x: 0, z: 24, label: 'Start Sprint', radius: 8.5 },
    { x: 42, z: 46, label: 'Snow Entry', radius: 8.5 },
    { x: 86, z: 78, label: 'Frozen Flats', radius: 9.0 },
    { x: -80, z: 62, label: 'Mountain Tunnel', radius: 9.5 },
    { x: -58, z: -82, label: 'Broken Bridge', radius: 9.0 },
    { x: 0, z: -58, label: 'South Bridge', radius: 8.5 },
    { x: 42, z: -56, label: 'East River Bridge', radius: 8.5 },
    { x: 82, z: -38, label: 'Lake Overlook Finish', radius: 9.5, isFinal: true },
  ],
};

/**
 * Manages Game Modes ('free' | 'career' | 'time_trial'), sequential Career Mode levels,
 * animated 3D checkpoint rings + vertical light beacon, 3D floating directional arrow,
 * mission timer, passenger safety score, and mission success/failure results.
 */
export class MissionManager {
  /**
   * @param {THREE.Scene} scene
   * @param {import('../physics/Terrain.js').Terrain} terrain
   * @param {Object} callbacks
   */
  constructor(scene, terrain, callbacks = {}) {
    this.scene = scene;
    this.terrain = terrain;
    this.callbacks = callbacks;

    this.gameMode = 'free'; // 'free' | 'career' | 'time_trial'
    this.activeMission = null;
    this.status = 'idle'; // 'idle' | 'active' | 'completed' | 'failed'
    this.checkpointIndex = 0;
    this.timeRemaining = 0;
    this.elapsedTime = 0;
    this.passengerSafety = 100;
    this.distanceToNext = 0;
    this.failReason = '';
    this.lastResult = null;

    this._lastRingAnim = 0;
    this._buildCheckpointVisuals();
    this._buildGuidanceArrow();
  }

  _buildCheckpointVisuals() {
    this.checkpointGroup = new THREE.Group();
    this.checkpointGroup.visible = false;

    this.ringMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 1.8,
      roughness: 0.25,
      transparent: true,
      opacity: 0.92,
    });
    this.ringMesh = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.3, 12, 36), this.ringMat);
    this.ringMesh.position.y = 4.2;
    this.checkpointGroup.add(this.ringMesh);

    // Tall translucent beacon pillar so players can spot checkpoints from across the open world
    this.beaconMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.6, 46, 16, 1, true), this.beaconMat);
    this.beaconMesh.position.y = 23;
    this.checkpointGroup.add(this.beaconMesh);

    // Glowing ground halo
    this.haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(3.4, 4.9, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.haloMesh.position.y = 0.25;
    this.checkpointGroup.add(this.haloMesh);

    this.scene.add(this.checkpointGroup);
  }

  _buildGuidanceArrow() {
    this.arrowGroup = new THREE.Group();
    this.arrowGroup.visible = false;

    const arrowMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#d97706',
      emissiveIntensity: 1.15,
      roughness: 0.3,
    });

    // Sleek floating directional chevron above the Jeep pointing toward next checkpoint
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 4), arrowMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.48;
    this.arrowGroup.add(cone);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.72), arrowMat);
    shaft.position.z = -0.18;
    this.arrowGroup.add(shaft);

    this.scene.add(this.arrowGroup);
  }

  startFreeDrive() {
    this.gameMode = 'free';
    this.activeMission = null;
    this.status = 'idle';
    this.checkpointIndex = 0;
    this.passengerSafety = 100;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.lastResult = null;
  }

  startCareerLevel(levelNum) {
    const def = CAREER_LEVELS.find((l) => l.level === Number(levelNum)) || CAREER_LEVELS[0];
    this.gameMode = 'career';
    this.activeMission = def;
    this.status = 'active';
    this.checkpointIndex = 0;
    this.timeRemaining = def.timeLimitSec;
    this.elapsedTime = 0;
    this.passengerSafety = 100;
    this.failReason = '';
    this.lastResult = null;
    this._positionActiveCheckpoint();
    return def;
  }

  startTimeTrial() {
    this.gameMode = 'time_trial';
    this.activeMission = TIME_TRIAL_DEF;
    this.status = 'active';
    this.checkpointIndex = 0;
    this.timeRemaining = TIME_TRIAL_DEF.initialTimeSec;
    this.elapsedTime = 0;
    this.passengerSafety = 100;
    this.failReason = '';
    this.lastResult = null;
    this._positionActiveCheckpoint();
    return TIME_TRIAL_DEF;
  }

  retryCurrentMission() {
    if (this.gameMode === 'career' && this.activeMission) {
      return this.startCareerLevel(this.activeMission.level);
    }
    if (this.gameMode === 'time_trial') {
      return this.startTimeTrial();
    }
    this.startFreeDrive();
    return null;
  }

  getActiveCheckpoint() {
    if (!this.activeMission || this.status !== 'active') return null;
    return this.activeMission.checkpoints[this.checkpointIndex] || null;
  }

  _positionActiveCheckpoint() {
    const cp = this.getActiveCheckpoint();
    if (!cp) {
      this.checkpointGroup.visible = false;
      this.arrowGroup.visible = false;
      return;
    }

    const groundY = this.terrain.getHeightAt(cp.x, cp.z);
    // Keep ring elevated cleanly above river/bridge water level
    const y = Math.max(groundY, this.terrain.waterLevel + 0.8);
    this.checkpointGroup.position.set(cp.x, y, cp.z);
    this.checkpointGroup.visible = true;
    this.arrowGroup.visible = true;

    // Final finish ring glows bright emerald green!
    const col = cp.isFinal ? '#34d399' : '#fbbf24';
    const emissive = cp.isFinal ? '#10b981' : '#f59e0b';
    this.ringMat.color.set(col);
    this.ringMat.emissive.set(emissive);
    this.beaconMat.color.set(col);
    this.haloMesh.material.color.set(col);
  }

  /**
   * Reduces Passenger Safety Score on hard collisions or severe landing impacts.
   */
  applyImpactPenalty(intensity) {
    if (this.status !== 'active' || !this.activeMission?.trackSafety) return;
    const penalty = Math.max(3, Math.round(intensity * 18));
    this.passengerSafety = Math.max(0, this.passengerSafety - penalty);
    if (this.passengerSafety <= 0) {
      this._failMission('Passenger safety reached 0%!');
    }
  }

  _failMission(reason) {
    if (this.status !== 'active') return;
    this.status = 'failed';
    this.failReason = reason;
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;
    this.lastResult = {
      status: 'failed',
      mode: this.gameMode,
      title: this.activeMission?.title || 'Mission',
      level: this.activeMission?.level || null,
      reason,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      safetyScore: Math.round(this.passengerSafety),
    };
    if (this.callbacks.onMissionFailed) {
      this.callbacks.onMissionFailed(this.lastResult);
    }
  }

  _completeMission() {
    if (this.status !== 'active') return;
    this.status = 'completed';
    this.checkpointGroup.visible = false;
    this.arrowGroup.visible = false;

    const baseXp = this.activeMission.rewards.xp;
    const baseCoins = this.activeMission.rewards.coins;
    const safetyBonus = this.activeMission.trackSafety
      ? Math.round((this.passengerSafety / 100) * 120)
      : 0;
    const timeBonus = Math.max(0, Math.round(this.timeRemaining * 1.5));

    this.lastResult = {
      status: 'completed',
      mode: this.gameMode,
      title: this.activeMission.title,
      level: this.activeMission.level || null,
      elapsedSec: Math.round(this.elapsedTime * 10) / 10,
      timeRemaining: Math.round(this.timeRemaining),
      safetyScore: this.activeMission.trackSafety ? Math.round(this.passengerSafety) : null,
      xpReward: baseXp + Math.round(safetyBonus * 0.5),
      coinReward: baseCoins + safetyBonus + timeBonus,
      hasNextLevel: this.gameMode === 'career' && this.activeMission.level < CAREER_LEVELS.length,
    };

    if (this.callbacks.onMissionComplete) {
      this.callbacks.onMissionComplete(this.lastResult);
    }
  }

  /**
   * Advances timer, animates 3D checkpoint ring & directional arrow, checks captures & fail conditions.
   */
  update(vehicle, dt, elapsed) {
    if (this.status !== 'active' || !this.activeMission) return;

    this.elapsedTime += dt;
    this.timeRemaining -= dt;

    if (this.timeRemaining <= 0) {
      this.timeRemaining = 0;
      this._failMission('Time ran out!');
      return;
    }

    if (vehicle.outOfFuel && vehicle.speedKmh < 1) {
      this._failMission('Ran out of fuel!');
      return;
    }

    // Gentle vertical bump shock check for Passenger Safety in Snow Peak / Jungle Survival
    if (this.activeMission.trackSafety && Math.abs(vehicle.chassisBody.velocity.y) > 9.5) {
      this.passengerSafety = Math.max(0, this.passengerSafety - dt * 10);
      if (this.passengerSafety <= 0) {
        this._failMission('Rough ride injured the passenger!');
        return;
      }
    }

    const cp = this.getActiveCheckpoint();
    if (!cp) return;

    // Pulse & spin glowing checkpoint ring
    this._lastRingAnim = elapsed;
    this.ringMesh.rotation.y = elapsed * 1.45;
    this.ringMesh.position.y = 4.2 + Math.sin(elapsed * 3.0) * 0.4;
    this.haloMesh.scale.setScalar(1 + Math.sin(elapsed * 3.6) * 0.08);

    // Position floating 3D directional arrow above Jeep pointing toward active checkpoint
    const vx = vehicle.chassisBody.position.x;
    const vy = vehicle.chassisBody.position.y;
    const vz = vehicle.chassisBody.position.z;
    const dx = cp.x - vx;
    const dz = cp.z - vz;
    this.distanceToNext = Math.hypot(dx, dz);

    this.arrowGroup.position.set(vx, vy + 2.85 + Math.sin(elapsed * 4.2) * 0.14, vz);
    this.arrowGroup.rotation.y = Math.atan2(dx, dz);

    // Check checkpoint capture
    if (this.distanceToNext <= cp.radius) {
      const isFinal = Boolean(cp.isFinal);
      if (this.gameMode === 'time_trial' && !isFinal) {
        this.timeRemaining += TIME_TRIAL_DEF.bonusPerCheckpointSec;
      }

      if (isFinal) {
        this._completeMission();
      } else {
        this.checkpointIndex += 1;
        this._positionActiveCheckpoint();
        if (this.callbacks.onCheckpointReached) {
          this.callbacks.onCheckpointReached({
            label: cp.label,
            index: this.checkpointIndex,
            total: this.activeMission.checkpoints.length,
            bonusSec: this.gameMode === 'time_trial' ? TIME_TRIAL_DEF.bonusPerCheckpointSec : 0,
          });
        }
      }
    }
  }
}

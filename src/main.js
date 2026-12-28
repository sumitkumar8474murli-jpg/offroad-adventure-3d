import * as THREE from 'three';
import { PhysicsWorld } from './physics/PhysicsWorld.js';
import { Terrain } from './physics/Terrain.js';
import { EnvironmentManager } from './world/EnvironmentManager.js';
import { WeatherManager } from './world/WeatherManager.js';
import { JeepVehicle } from './physics/JeepVehicle.js';
import { InputManager } from './controls/InputManager.js';
import { CameraManager } from './camera/CameraManager.js';
import { SoundManager } from './audio/SoundManager.js';
import { GarageManager } from './garage/GarageManager.js';
import { PlayerManager } from './progression/PlayerManager.js';
import { MissionManager } from './missions/MissionManager.js';
import { CampaignLevel2Manager } from './missions/CampaignLevel2.js';
import { DesertTerrain, DesertEnvironmentManager } from './world/Level2DesertWorld.js';
import { CampaignLevel3Manager } from './missions/CampaignLevel3.js';
import { JungleTerrain, JungleEnvironmentManager } from './world/Level3JungleWorld.js';
import { VEHICLE_MODELS } from './garage/GarageManager.js';
import { FirebaseManager } from './online/FirebaseManager.js';
import { I18nManager } from './i18n/I18nManager.js';
import { HudManager } from './ui/HudManager.js';
import { PostProcessingPipeline } from './graphics/PostProcessing.js';
import { PracticalLightsManager, VolumetricEffectsManager } from './graphics/VolumetricEffects.js';
import './styles.css';

// 5 Graphics Presets: LOW | MEDIUM | HIGH | ULTRA | ULTRA-HIGH (up to 4K-style PC fidelity)
const GRAPHICS_PROFILES = {
  low: { pixelRatioMax: 1.0, shadows: false, shadowSize: 512, far: 540, particleDensity: 0.35, anisotropy: 1 },
  medium: { pixelRatioMax: 1.25, shadows: true, shadowSize: 512, far: 600, particleDensity: 0.6, anisotropy: 2 },
  high: { pixelRatioMax: 1.5, shadows: true, shadowSize: 1024, far: 660, particleDensity: 0.85, anisotropy: 4 },
  ultra: { pixelRatioMax: 2.0, shadows: true, shadowSize: 1536, far: 740, particleDensity: 1.0, anisotropy: 8 },
  ultra_high: { pixelRatioMax: 2.5, shadows: true, shadowSize: 2048, far: 820, particleDensity: 1.0, anisotropy: 16 },
};

function isMobileDevice() {
  return (
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    Math.min(window.innerWidth, window.innerHeight) <= 768
  );
}

function updateLoadingScreen(pct, statusText) {
  const fill = document.getElementById('loading-bar-fill');
  const bar = document.getElementById('loading-progressbar');
  const status = document.getElementById('loading-status');
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (fill) fill.style.width = `${clamped}%`;
  if (bar) bar.setAttribute('aria-valuenow', String(clamped));
  if (status && statusText) status.textContent = statusText;
}

function dismissLoadingScreen() {
  const screen = document.getElementById('loading-screen');
  if (!screen) return;
  screen.classList.add('is-hidden');
  setTimeout(() => {
    if (screen.parentNode) screen.parentNode.removeChild(screen);
  }, 500);
}

function createSkyDome() {
  const skyGeo = new THREE.SphereGeometry(480, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2874b8') },
      horizonColor: { value: new THREE.Color('#dbeaf2') },
      groundColor: { value: new THREE.Color('#7f9468') },
      sunDir: { value: new THREE.Vector3(0.55, 0.48, 0.68).normalize() },
      sunColor: { value: new THREE.Color('#fff5d6') },
      moonDir: { value: new THREE.Vector3(-0.38, 0.44, 0.81).normalize() },
      nightAmt: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      uniform vec3 moonDir;
      uniform float nightAmt;
      uniform float uTime;
      varying vec3 vWorldPosition;
      void main() {
        vec3 dir = normalize(vWorldPosition);
        float h = dir.y;
        vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.52));
        col = mix(groundColor, col, smoothstep(-0.18, 0.04, h));

        float sunAmt = max(dot(dir, sunDir), 0.0);
        float dayFade = 1.0 - nightAmt * 0.92;
        col += sunColor * pow(sunAmt, 12.0) * 0.28 * dayFade;
        col += sunColor * smoothstep(0.996, 0.999, sunAmt) * 1.15 * dayFade;

        if (nightAmt > 0.02) {
          float moonDot = max(dot(dir, moonDir), 0.0);
          vec3 moonCol = vec3(0.76, 0.86, 1.0);
          col += moonCol * pow(moonDot, 16.0) * 0.34 * nightAmt;
          col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9972, 0.9988, moonDot) * 1.65 * nightAmt;
        }

        // Smooth moving sunny morning clouds
        if (h > 0.03) {
          vec2 cuv = dir.xz / (h + 0.16) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float cloud = sin(cuv.x * 2.1 + sin(cuv.y * 1.7)) * cos(cuv.y * 1.9 - cos(cuv.x * 1.4));
          cloud = smoothstep(0.14, 0.76, cloud * 0.5 + 0.5) * smoothstep(0.03, 0.24, h);
          vec3 cloudTint = mix(vec3(0.97, 0.98, 1.0), vec3(0.2, 0.26, 0.38), nightAmt);
          col = mix(col, cloudTint, cloud * (0.42 - nightAmt * 0.2));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

function isMobilePortrait() {
  const isPortrait = window.innerHeight > window.innerWidth;
  if (!isPortrait) return false;
  return (
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0 ||
    Math.min(window.innerWidth, window.innerHeight) <= 768
  );
}

function getLogicalViewport() {
  if (document.documentElement.classList.contains('is-rotated-landscape')) {
    return { w: Math.max(1, window.innerHeight), h: Math.max(1, window.innerWidth) };
  }
  return { w: Math.max(1, window.innerWidth), h: Math.max(1, window.innerHeight) };
}

async function attemptNativeLandscapeLock() {
  try {
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      await screen.orientation.lock('landscape');
    }
  } catch {
    // Silent fallback when browser blocks native orientation lock
  }
}

class OffroadGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.hudContainer = document.getElementById('hud-layer');
    this.gameMode = 'menu'; // 'menu' | 'garage' | 'playing' | 'paused'

    this._applyOrientationClass();
    attemptNativeLandscapeLock();
    updateLoadingScreen(15, 'Initializing 3D renderer...');

    const initVp = getLogicalViewport();
    this.isMobile = isMobileDevice();
    this._fpsFrames = 0;
    this._fpsAccum = 0;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(initVp.w, initVp.h, false);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8e1f0');
    this.scene.fog = new THREE.FogExp2('#cfe3ed', 0.0028);
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    this.camera = new THREE.PerspectiveCamera(58, initVp.w / initVp.h, 0.15, 560);
    this._setupLights();

    this.soundManager = new SoundManager();
    this.garageManager = new GarageManager({
      onChange: (cfg) => {
        if (this.jeep) this.jeep.applyGarageConfig(cfg);
        if (this.hud) this.hud.syncGarageSummary();
      },
    });

    const initialConfig = this.garageManager.getConfig();
    this.i18n = new I18nManager(initialConfig.settings.language || 'en');
    this.i18n.setLanguage(initialConfig.settings.language || 'en');

    this.playerManager = new PlayerManager({
      onAchievement: (ach) => {
        this.soundManager.playChime('upgrade');
        if (this.hud) this.hud.showToast(`Achievement: ${ach.name} (+${ach.xp} XP)`);
      },
      onLevelUp: (lvl) => {
        this.soundManager.playChime('upgrade');
        if (this.hud) {
          this.hud.syncProfileBadge();
          this.hud.showToast(`Level Up! Now Lv.${lvl}`);
        }
      },
    });

    this.firebaseManager = new FirebaseManager({
      onAuthChange: () => {
        if (this.hud) this.hud.syncCloudUI();
        if (this.firebaseManager.user && !this.firebaseManager.user.isLocal) {
          this.firebaseManager.loadCloudSave().then((res) => {
            if (res?.ok && res.data?.garageSave) {
              this.garageManager.importCloudSave(res.data.garageSave);
              if (this.hud) this.hud.showToast('Cloud save restored!');
            }
          });
        }
      },
    });

    updateLoadingScreen(35, 'Building 15-location mountain world...');
    this.activeLevelNum = 1;
    this.physicsWorld = new PhysicsWorld();
    this.terrain = new Terrain(this.scene, this.physicsWorld);
    this.environmentManager = new EnvironmentManager(this.scene, this.physicsWorld, this.terrain);
    this.practicalLights = new PracticalLightsManager(this.scene, 4);
    this.practicalLights.setSources(this.environmentManager.practicalLightSources || []);
    this.volumetricEffects = new VolumetricEffectsManager(this.scene);

    updateLoadingScreen(60, 'Setting up sunny morning sky & weather...');
    this.weatherManager = new WeatherManager(this.scene, this.sunLight, this.hemiLight, this.skyDome, this.renderer);

    this._missionCallbacks = {
      onWeatherOverride: (mode) => {
        if (!this.weatherManager) return;
        this.weatherManager.setWeatherMode(mode);
        if (mode === 'dust_storm') {
          this.jeep?.setNightLighting?.(true);
          this.hud?.showToast('⚠ DUST STORM WARNING! Follow markers to Storm Shelter!');
        } else if (mode === 'heavy_rain') {
          this.jeep?.setNightLighting?.(true);
          this.hud?.showToast('🌧 HEAVY MONSOON! Headlights ON — reach Waterfall Camp!');
        }
      },
      onCargoLoaded: () => {
        this.soundManager.playChime('upgrade');
        this.playerManager.recordCargoLoaded();
        this.hud.showToast(
          this.activeLevelNum === 3
            ? 'Rescue & survey equipment loaded in Gladiator bed!'
            : this.activeLevelNum === 2
            ? 'Water & Medical Supplies loaded in Gladiator bed!'
            : 'Cargo Loaded! Secured on vehicle (100%).'
        );
      },
      onNpcDialog: (dlg) => {
        this.soundManager.playChime('dialogue');
        this.hud.showNpcMessage(dlg.speaker, dlg.message);
      },
      onCheckpointReached: (cp) => {
        this.soundManager.playChime(cp.service ? 'upgrade' : 'coin');
        if (cp.stage && cp.stage > 1) {
          this.playerManager.recordStageCompleted(this.activeLevelNum, cp.stage - 1);
        }
        let msg;
        if (cp.service?.refueled) {
          const spot =
            this.activeLevelNum === 3
              ? cp.label.split('(')[0].trim()
              : this.activeLevelNum === 2
              ? 'Storm Shelter'
              : cp.isViewpoint
              ? 'Mountain Viewpoint'
              : 'Forest Rest Area';
          msg = `${spot}: Refueled 100% & repaired ${cp.service.repairedPct > 0 ? `${cp.service.repairedPct}%` : 'up to 50%'} damage! (Saved)`;
        } else if (cp.isRestArea) {
          msg = `Stage ${cp.stage} Checkpoint: Shelter/Rest Area reached! (Saved)`;
        } else if (cp.tutorial) {
          msg = cp.tutorial;
        } else if (cp.isWaypoint) {
          msg = `Waypoint: ${cp.label}`;
        } else {
          msg = `Checkpoint Saved: ${cp.label}`;
        }
        this.hud.syncProfileBadge();
        this.hud.showToast(msg);
      },
      onMissionComplete: (result) => {
        this.soundManager.playChime('mission_complete');
        this.garageManager.addCoins(result.coinReward);
        this.playerManager.recordMissionComplete({
          levelNumber: result.level,
          cargoIntegrity: result.cargoIntegrity,
          xpReward: result.xpReward,
        });
        this.firebaseManager.syncCloudSave(this.garageManager.save, this.playerManager.profile);
        this.inputManager.setDrivingEnabled(false);
        this.hud.syncProfileBadge();
        this.hud.openResultModal(result);
      },
      onMissionFailed: (result) => {
        this.soundManager.playCollision(0.8);
        this.inputManager.setDrivingEnabled(false);
        this.hud.openResultModal(result);
      },
    };

    this.missionManager = new MissionManager(this.scene, this.terrain, this._missionCallbacks);

    updateLoadingScreen(85, 'Loading real 3D vehicles & drivers...');
    this.jeep = new JeepVehicle(this.scene, this.physicsWorld, this.terrain, {
      onCollision: (intensity) => {
        this.soundManager.playCollision(intensity);
        if (this.cameraManager) this.cameraManager.addShake(intensity);
        if (this.gameMode === 'playing' && this.missionManager) {
          this.missionManager.applyImpactPenalty(intensity);
        }
      },
      onWaterSplash: (intensity) => this.soundManager.playSplash(intensity),
      onDistance: (deltaMeters) => {
        if (this.gameMode === 'playing') {
          this.garageManager.recordDistance(deltaMeters);
          this.playerManager.recordDistance(deltaMeters);
        }
      },
      onBigAir: (airTime) => {
        if (this.gameMode === 'playing') {
          const bonus = Math.min(35, Math.round(airTime * 12));
          this.garageManager.addCoins(bonus);
          this.playerManager.recordBigAir();
          this.soundManager.playChime('coin');
          this.hud.showToast(`Big Air! +${bonus} coins`);
        }
      },
      onMudBonus: () => {
        if (this.gameMode === 'playing') {
          this.garageManager.addCoins(3);
          this.soundManager.playChime('coin');
        }
      },
    });

    this.jeep.applyGarageConfig(initialConfig);
    this.jeep.setSteeringSensitivity(initialConfig.settings.steeringSensitivity ?? 1.0);
    this.missionManager.attachVehicle(this.jeep);

    this.cameraManager = new CameraManager(this.camera, this.canvas, this.terrain);
    this.cameraManager.setSensitivity(initialConfig.settings.cameraSensitivity ?? 1.0);
    this.jeep.reset(true);
    this.cameraManager.snapToVehicle(this.jeep);
    this.cameraManager.setShowroomMode('menu');

    this.weatherManager.setTimeMode(initialConfig.settings.timeMode || 'day');
    this.weatherManager.setWeatherMode(initialConfig.settings.weather || 'clear');

    this.postProcessing = new PostProcessingPipeline(this.renderer, this.scene, this.camera);
    this.applyGraphicsPreset(initialConfig.settings.graphics || (this.isMobile ? 'low' : 'medium'));

    const handleCameraCycle = () => {
      this.cameraManager.cycleMode();
      this.hud.setCameraLabel(this.cameraManager.getModeLabel());
      this.jeep.setCockpitView(this.cameraManager.mode === 'COCKPIT');
    };
    const handleReset = (toSpawn = false) => {
      this.jeep.reset(toSpawn);
      if (toSpawn) this.cameraManager.snapToVehicle(this.jeep);
    };
    const handleToggleHeadlights = () => {
      const isOn = this.jeep.toggleHeadlights();
      this.hud.setHeadlightsState(isOn);
      return isOn;
    };
    const handleToggleMute = () => {
      this.soundManager.unlock();
      this.soundManager.toggleMute();
      this.hud.syncAudioUI();
    };
    const handleInteract = () => {
      this.missionManager.tryInteract(this.jeep);
    };
    const handleTogglePause = () => {
      if (this.gameMode === 'playing') {
        if (this.missionManager.gameMode === 'career' && this.missionManager.status === 'active') {
          this.missionManager.saveProgressSnapshot(this.jeep);
          this.hud.syncProfileBadge();
        }
        this.setGameMode('paused');
        this.hud.openPauseModal();
      } else if (this.gameMode === 'paused') {
        this.hud.closePauseModal();
      } else if (this.gameMode === 'garage') {
        this.setGameMode('menu');
      }
    };

    const switchLevelWorld = (targetLevel = 1) => {
      const nextLvl = targetLevel === 3 ? 3 : targetLevel === 2 ? 2 : 1;
      if (this.activeLevelNum === nextLvl) {
        if (nextLvl === 2 || nextLvl === 3) {
          const gladiator = VEHICLE_MODELS.find((v) => v.id === 'crawler');
          if (gladiator) this.jeep.applyGarageConfig({ ...this.garageManager.getConfig(), vehicle: gladiator });
        }
        return;
      }

      // 100% memory-safe disposal of previous level's scene, terrain chunks, Cannon-es bodies & textures!
      this.missionManager?.dispose?.();
      this.environmentManager?.dispose?.();
      this.terrain?.dispose?.();

      this.activeLevelNum = nextLvl;
      if (nextLvl === 3) {
        this.terrain = new JungleTerrain(this.scene, this.physicsWorld);
        this.environmentManager = new JungleEnvironmentManager(this.scene, this.physicsWorld, this.terrain);
        this.missionManager = new CampaignLevel3Manager(this.scene, this.terrain, this._missionCallbacks);
        const gladiator = VEHICLE_MODELS.find((v) => v.id === 'crawler');
        if (gladiator) this.jeep.applyGarageConfig({ ...this.garageManager.getConfig(), vehicle: gladiator });
        if (this.weatherManager?.weatherMode === 'dust_storm') this.weatherManager.setWeatherMode('clear');
      } else if (nextLvl === 2) {
        this.terrain = new DesertTerrain(this.scene, this.physicsWorld);
        this.environmentManager = new DesertEnvironmentManager(this.scene, this.physicsWorld, this.terrain);
        this.missionManager = new CampaignLevel2Manager(this.scene, this.terrain, this._missionCallbacks);
        const gladiator = VEHICLE_MODELS.find((v) => v.id === 'crawler');
        if (gladiator) this.jeep.applyGarageConfig({ ...this.garageManager.getConfig(), vehicle: gladiator });
      } else {
        this.terrain = new Terrain(this.scene, this.physicsWorld);
        this.environmentManager = new EnvironmentManager(this.scene, this.physicsWorld, this.terrain);
        this.missionManager = new MissionManager(this.scene, this.terrain, this._missionCallbacks);
        this.jeep.applyGarageConfig(this.garageManager.getConfig());
        if (this.weatherManager?.weatherMode === 'dust_storm') {
          this.weatherManager.setWeatherMode('clear');
        }
      }

      this.jeep.terrain = this.terrain;
      this.cameraManager.terrain = this.terrain;
      this.hud.terrain = this.terrain;
      this.hud.environmentManager = this.environmentManager;
      this.hud.missionManager = this.missionManager;
      this.missionManager.attachVehicle(this.jeep);
      this.practicalLights?.setSources(this.environmentManager.practicalLightSources || []);
      this.applyGraphicsPreset(this.activeGraphics);
    };

    const launchCareerLevel = (levelNum = 1, showBriefing = true, resetSave = true) => {
      const target = Number(levelNum) === 3 ? 3 : Number(levelNum) === 2 ? 2 : 1;
      this.soundManager.unlock();
      this.playerManager.markCampaignStarted(target);
      switchLevelWorld(target);
      const def = this.missionManager.startCareerLevel(target, { resetSave });
      this.terrain.streamAround(def.startPos.x, def.startPos.z);
      this.environmentManager.streamAround(def.startPos.x, def.startPos.z);
      this.jeep.resetTo(def.startPos.x, def.startPos.z, def.startYaw ?? def.startPos.yaw, def.startFuelPct);
      this.weatherManager.setTimeMode(def.timeMode);
      this.weatherManager.setWeatherMode(def.weatherMode);
      this.cameraManager.snapToVehicle(this.jeep);
      this.hud.syncProfileBadge();
      const startHint =
        target === 3
          ? 'Stage 1: Load rescue & survey equipment at Jungle Garage!'
          : target === 2
          ? 'Stage 1: Load water & medical supplies into the Gladiator!'
          : 'Stage 1: Meet Rohan & load cargo at Village Garage!';
      if (showBriefing) {
        this.setGameMode('paused');
        this.hud.openBriefingModal(def, () => {
          this.soundManager.playChime('mission_start');
          this.setGameMode('playing');
          this.hud.showToast(startHint);
        });
      } else {
        this.soundManager.playChime('mission_start');
        this.setGameMode('playing');
        this.hud.showToast(startHint);
      }
    };

    const resumeCareerLevel = (explicitLevel = null) => {
      let target = explicitLevel;
      if (!target) {
        let best = null;
        for (const [lvl, key] of [
          [1, 'offroad_adventure_3d_level1_progress_v1'],
          [2, 'offroad_adventure_3d_level2_progress_v1'],
          [3, 'offroad_adventure_3d_level3_progress_v1'],
        ]) {
          try {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const s = JSON.parse(raw);
            if (s && s.checkpointIndex >= 1 && (!best || (s.savedAt || 0) >= (best.savedAt || 0))) {
              best = { ...s, lvl };
            }
          } catch {}
        }
        target = best?.lvl || this.activeLevelNum || this.playerManager.profile.lastPlayedLevel || 1;
      }
      switchLevelWorld(target);
      const existing = this.missionManager.getSavedProgress();
      if (!existing) {
        launchCareerLevel(target, true, true);
        return;
      }
      this.soundManager.unlock();
      this.playerManager.markCampaignStarted(target);
      const { def, saved } = this.missionManager.resumeCareerLevel(target);
      if (!saved) {
        launchCareerLevel(target, false, false);
        return;
      }
      this.terrain.streamAround(saved.spawnX, saved.spawnZ);
      this.environmentManager.streamAround(saved.spawnX, saved.spawnZ);
      this.jeep.resetTo(saved.spawnX, saved.spawnZ, saved.spawnYaw, Math.max(35, saved.fuelPct ?? 100));
      this.jeep.damage = Math.min(85, Math.max(0, saved.damage ?? 0));
      this.weatherManager.setTimeMode(def.timeMode);
      this.weatherManager.setWeatherMode(saved.stormActive ? 'dust_storm' : saved.monsoonActive ? 'heavy_rain' : def.weatherMode);
      this.cameraManager.snapToVehicle(this.jeep);
      this.soundManager.playChime('mission_start');
      this.setGameMode('playing');
      this.hud.syncProfileBadge();
      this.hud.showToast(`Resumed Level ${target} · Stage ${saved.stage} (${(saved.km || 0).toFixed(1)} km)`);
    };

    const launchFreeDrive = () => {
      this.soundManager.unlock();
      switchLevelWorld(1);
      this.missionManager.startFreeDrive();
      this.jeep.resetRun();
      this.setGameMode('playing');
      this.cameraManager.snapToVehicle(this.jeep);
      this.hud.showToast('Free Drive — Explore all 15 connected locations!');
    };

    this.inputManager = new InputManager({
      onCameraCycle: handleCameraCycle,
      onReset: handleReset,
      onToggleHeadlights: handleToggleHeadlights,
      onTogglePause: handleTogglePause,
      onToggleMute: handleToggleMute,
      onHornChange: (pressed) => this.soundManager.setHorn(pressed),
      onInteract: handleInteract,
    });

    this.hud = new HudManager(
      this.hudContainer,
      this.inputManager,
      this.soundManager,
      this.garageManager,
      this.playerManager,
      this.missionManager,
      this.firebaseManager,
      this.i18n,
      this.terrain,
      this.environmentManager,
      this.weatherManager,
      {
        onSelectFreeDrive: launchFreeDrive,
        onSelectCareer: (lvl = 1) => launchCareerLevel(lvl, true, true),
        onContinueCampaign: () => resumeCareerLevel(null),
        onInteract: handleInteract,
        onOpenGarage: () => {
          this.soundManager.unlock();
          switchLevelWorld(1);
          this.missionManager.startFreeDrive();
          this.jeep.reset(true);
          this.setGameMode('garage');
        },
        onOpenMenu: () => {
          switchLevelWorld(1);
          this.missionManager.startFreeDrive();
          this.jeep.reset(true);
          this.hud.syncProfileBadge();
          this.setGameMode('menu');
        },
        onCameraCycle: handleCameraCycle,
        onReset: handleReset,
        onToggleHeadlights: handleToggleHeadlights,
        onToggleMute: handleToggleMute,
        onTogglePause: handleTogglePause,
        onPauseClosed: () => {
          if (this.gameMode === 'paused') this.setGameMode('playing');
        },
        onTimeChange: (mode) => {
          this.garageManager.updateSetting('timeMode', mode);
          this.weatherManager.setTimeMode(mode);
        },
        onWeatherChange: (mode) => {
          this.garageManager.updateSetting('weather', mode);
          this.weatherManager.setWeatherMode(mode);
        },
        onGraphicsChange: (preset) => {
          this.garageManager.updateSetting('graphics', preset);
          this.applyGraphicsPreset(preset);
        },
        onLanguageChange: (lang) => this.i18n.setLanguage(lang),
        onCameraSensChange: (val) => this.cameraManager.setSensitivity(val),
        onSteerSensChange: (val) => this.jeep.setSteeringSensitivity(val),
        onCloudSync: () =>
          this.firebaseManager.syncCloudSave(this.garageManager.save, this.playerManager.profile),
        onRefuel: () => this.jeep.refuel(),
        onRepair: () => this.jeep.repair(),
        onLoadCustomGlb: (file) => this.jeep.loadCustomGlbFile(file),
        onClearCustomGlb: () => this.jeep.clearCustomGlb(),
        getCustomGlbName: () => this.jeep.customGlbName,
        onRestartRun: () => {
          if (this.missionManager.gameMode === 'career') launchCareerLevel(this.activeLevelNum, false, true);
          else launchFreeDrive();
        },
      }
    );
    this.hud.setCameraLabel(this.cameraManager.getModeLabel());

    const unlockOnce = () => this.soundManager.unlock();
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });

    this._autoLandscapeDone = false;
    this._onFirstGestureLandscape = () => {
      if (this._autoLandscapeDone) return;
      this._autoLandscapeDone = true;
      (async () => {
        try {
          if (!document.fullscreenElement && typeof document.documentElement.requestFullscreen === 'function') {
            await document.documentElement.requestFullscreen();
          }
        } catch {}
        await attemptNativeLandscapeLock();
        this._handleResize();
      })();
    };
    window.addEventListener('pointerdown', this._onFirstGestureLandscape, { capture: true, once: true });

    this.clock = new THREE.Clock();
    this._sunOffset = new THREE.Vector3(44, 52, 58);
    this._vehiclePos = new THREE.Vector3();
    this._vehicleQuat = new THREE.Quaternion();
    this._lastDark = false;

    this._onResize = () => this._handleResize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    document.addEventListener('fullscreenchange', this._onResize);

    this.firebaseManager.init().then(() => {
      if (this.hud) this.hud.syncCloudUI();
    });

    this._rafId = requestAnimationFrame(() => this._tick());
    updateLoadingScreen(100, 'Ready for The Great Mountain Journey!');
    setTimeout(() => dismissLoadingScreen(), 280);

    window.__OFFROAD_GAME__ = this;
  }

  _applyOrientationClass() {
    const rotate = isMobilePortrait();
    document.documentElement.classList.toggle('is-rotated-landscape', rotate);
    return rotate;
  }

  applyGraphicsPreset(preset) {
    const p = GRAPHICS_PROFILES[preset] || GRAPHICS_PROFILES.low;
    this.activeGraphics = preset;
    this.isMobile = isMobileDevice();
    const pr = this.isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, p.pixelRatioMax);
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 4;
    const targetShadowSize = this.isMobile ? Math.min(1024, p.shadowSize) : p.shadowSize;

    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = p.shadows;
    this.sunLight.castShadow = p.shadows;
    if (this.sunLight.shadow.mapSize.width !== targetShadowSize) {
      this.sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.camera.far = p.far;
    this.camera.updateProjectionMatrix();

    if (this.terrain?.setTextureAnisotropy) {
      this.terrain.setTextureAnisotropy(Math.min(maxAniso, p.anisotropy));
    }
    if (this.environmentManager?.setTextureAnisotropy) {
      this.environmentManager.setTextureAnisotropy(Math.min(maxAniso, p.anisotropy));
    }
    this.environmentManager.setGraphicsPreset(preset, this.isMobile);
    this.weatherManager.setGraphicsPreset(preset);
    this.practicalLights?.setGraphicsPreset(preset, this.isMobile);
    this.volumetricEffects?.setGraphicsPreset(preset, this.isMobile);
    if (this.postProcessing) {
      const vp = getLogicalViewport();
      this.postProcessing.setGraphicsPreset(preset, this.isMobile);
      this.postProcessing.setSize(vp.w, vp.h, pr);
    }
    if (this.jeep) this.jeep.setParticleDensity(p.particleDensity);
  }

  setGameMode(mode) {
    this.gameMode = mode;
    this.hud.setScreenMode(mode);

    if (mode === 'playing') {
      this.inputManager.setDrivingEnabled(true);
      this.cameraManager.setShowroomMode(null);
      this.cameraManager.snapToVehicle(this.jeep);
      this.jeep.setCockpitView(this.cameraManager.mode === 'COCKPIT');
    } else if (mode === 'paused') {
      this.inputManager.setDrivingEnabled(false);
    } else if (mode === 'garage') {
      this.inputManager.setDrivingEnabled(false);
      this.cameraManager.setShowroomMode('garage');
      this.jeep.setCockpitView(false);
    } else {
      this.inputManager.setDrivingEnabled(false);
      this.cameraManager.setShowroomMode('menu');
      this.jeep.setCockpitView(false);
    }
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight('#bfe0f7', '#6a704a', 0.95);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight('#fff3d4', 2.35);
    sun.position.set(44, 52, 58);
    sun.castShadow = !this.isMobile;
    const initShadow = this.isMobile ? 512 : 1024;
    sun.shadow.mapSize.set(initShadow, initShadow);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 190;
    const d = 56;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight('#9dc2e6', 0.48);
    rim.position.set(-40, 26, -35);
    this.scene.add(rim);
    this.rimLight = rim;
  }

  _handleResize() {
    this._applyOrientationClass();
    const { w, h } = getLogicalViewport();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const p = GRAPHICS_PROFILES[this.activeGraphics] || GRAPHICS_PROFILES.low;
    this.isMobile = isMobileDevice();
    const pr = this.isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, p.pixelRatioMax);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.postProcessing) {
      this.postProcessing.setSize(w, h, pr);
    }
  }

  _tick() {
    this._rafId = requestAnimationFrame(() => this._tick());
    const rawDt = this.clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const elapsed = this.clock.elapsedTime;

    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.35) {
      this.hud.setFps(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;
    }

    const isPlaying = this.gameMode === 'playing';
    const isPaused = this.gameMode === 'paused';
    const input = this.inputManager.update();

    if (!isPaused) {
      if (isPlaying) {
        this.jeep.update(input, dt, this.weatherManager.wetGripFactor);
        this.physicsWorld.step(dt);
        this.missionManager.update(this.jeep, dt, elapsed);
      } else {
        const savedFuel = this.jeep.fuel;
        const savedDist = this.jeep.distanceM;
        this.jeep.update({ throttle: 0, brake: 0, steer: 0, handbrake: true, horn: false }, dt, 1.0);
        this.jeep.fuel = savedFuel;
        this.jeep.distanceM = savedDist;
        this.jeep.fuelPct = Math.round((savedFuel / this.jeep.stats.fuelCapacity) * 100);
        this.physicsWorld.step(dt);
        this.missionManager.update(this.jeep, dt, elapsed);
      }
    }

    this.jeep.getWorldTransform(this._vehiclePos, this._vehicleQuat);
    this.sunLight.target.position.copy(this._vehiclePos);
    this.sunLight.position.copy(this._vehiclePos).add(this._sunOffset);

    this.cameraManager.update(this.jeep, dt, elapsed);
    // Keep sky dome & starfield centered on camera so players never exit the sky across ~19.5 km!
    this.skyDome.position.copy(this.camera.position);
    if (this.weatherManager.stars) this.weatherManager.stars.position.copy(this.camera.position);
    this.weatherManager.update(this.camera.position, dt, elapsed, this._vehiclePos, this.terrain);
    this.terrain.setWetness?.(this.weatherManager.rainIntensity);
    const skySunDir = this.skyDome?.material?.uniforms?.sunDir?.value || null;
    const skySunColor = this.skyDome?.material?.uniforms?.sunColor?.value || null;
    const isDesert = this.activeLevelNum === 2;
    this.environmentManager.update(
      dt,
      elapsed,
      this.weatherManager.isDark,
      this.weatherManager.rainIntensity,
      this._vehiclePos,
      {
        sunDir: skySunDir,
        sunColor: skySunColor,
        fogColor: this.scene.fog?.color,
        fogDensity: this.scene.fog?.density,
      }
    );
    this.practicalLights?.update(this._vehiclePos, dt, elapsed, {
      isDark: this.weatherManager.isDark,
      dustIntensity: this.weatherManager.dustIntensity || 0,
    });
    this.volumetricEffects?.update(dt, elapsed, this.jeep, this.weatherManager, this.camera.position, isDesert);

    if (this.weatherManager.isDark !== this._lastDark) {
      this._lastDark = this.weatherManager.isDark;
      this.jeep.setNightLighting(this.weatherManager.isDark);
    }

    if (this.rimLight) {
      this.rimLight.color.set(this.weatherManager.isDark ? '#8bb6f2' : '#9dc2e6');
      this.rimLight.intensity = this.weatherManager.isDark ? 0.95 : 0.48;
    }

    this.soundManager.update(this.jeep, {
      active: isPlaying,
      throttle: input.throttle,
      isSkidding: this.jeep.isSkidding,
      rainIntensity: this.weatherManager.rainIntensity,
      dustIntensity: this.weatherManager.dustIntensity || 0,
      isDark: this.weatherManager.isDark,
    });

    this.hud.update(this.jeep);
    this.postProcessing.render({
      speedKmh: isPlaying ? this.jeep.speedKmh : 0,
      isDark: this.weatherManager.isDark,
      rainIntensity: this.weatherManager.rainIntensity,
      dustIntensity: this.weatherManager.dustIntensity || 0,
      isDesert,
      timeOfDay: this.weatherManager.timeOfDay,
      sunDir: skySunDir,
      isCockpit: this.cameraManager.mode === 'COCKPIT',
    });
  }

  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('orientationchange', this._onResize);
      document.removeEventListener('fullscreenchange', this._onResize);
    }
    if (this.soundManager) this.soundManager.dispose();
    if (this.postProcessing) this.postProcessing.dispose();
    if (this.practicalLights) this.practicalLights.dispose();
    if (this.volumetricEffects) this.volumetricEffects.dispose();
    if (this.jeep && typeof this.jeep.dispose === 'function') this.jeep.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new OffroadGame();
});

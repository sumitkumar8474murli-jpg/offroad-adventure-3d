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
import { FirebaseManager } from './online/FirebaseManager.js';
import { I18nManager } from './i18n/I18nManager.js';
import { HudManager } from './ui/HudManager.js';
import { PostProcessingPipeline } from './graphics/PostProcessing.js';
import './styles.css';

const GRAPHICS_PROFILES = {
  low: { pixelRatioMax: 1.0, shadows: false, shadowSize: 512, far: 280, particleDensity: 0.35 },
  medium: { pixelRatioMax: 1.25, shadows: true, shadowSize: 512, far: 360, particleDensity: 0.6 },
  high: { pixelRatioMax: 1.5, shadows: true, shadowSize: 1024, far: 440, particleDensity: 0.85 },
  ultra: { pixelRatioMax: 2.0, shadows: true, shadowSize: 1024, far: 520, particleDensity: 1.0 },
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
  const skyGeo = new THREE.SphereGeometry(360, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#2c6aa0') },
      horizonColor: { value: new THREE.Color('#dce3de') },
      groundColor: { value: new THREE.Color('#9c8b70') },
      sunDir: { value: new THREE.Vector3(0.48, 0.42, 0.76).normalize() },
      sunColor: { value: new THREE.Color('#fff2cf') },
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
        vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.55));
        col = mix(groundColor, col, smoothstep(-0.18, 0.04, h));

        // Sun glow & crisp solar disk (day / sunrise / sunset)
        float sunAmt = max(dot(dir, sunDir), 0.0);
        float dayFade = 1.0 - nightAmt * 0.92;
        col += sunColor * pow(sunAmt, 12.0) * 0.28 * dayFade;
        col += sunColor * smoothstep(0.996, 0.999, sunAmt) * 1.15 * dayFade;

        // Realistic Moon disc & cool silvery-blue atmospheric halo (night!)
        if (nightAmt > 0.02) {
          float moonDot = max(dot(dir, moonDir), 0.0);
          vec3 moonCol = vec3(0.76, 0.86, 1.0);
          col += moonCol * pow(moonDot, 16.0) * 0.34 * nightAmt;
          col += vec3(0.92, 0.96, 1.0) * smoothstep(0.9972, 0.9988, moonDot) * 1.65 * nightAmt;
          // Faint cool atmospheric blue Milky Way band
          float band = exp(-pow(abs(dir.x * 0.65 + dir.y * 0.35 - 0.15) * 4.5, 2.0));
          col += vec3(0.06, 0.1, 0.18) * band * smoothstep(0.05, 0.45, h) * nightAmt;
        }

        // Subtle high-altitude drifting clouds
        if (h > 0.03) {
          vec2 cuv = dir.xz / (h + 0.18) * 1.35 + vec2(uTime * 0.008, uTime * 0.003);
          float cloud = sin(cuv.x * 2.1 + sin(cuv.y * 1.7)) * cos(cuv.y * 1.9 - cos(cuv.x * 1.4));
          cloud = smoothstep(0.18, 0.78, cloud * 0.5 + 0.5) * smoothstep(0.03, 0.26, h);
          vec3 cloudTint = mix(vec3(0.95, 0.96, 0.98), vec3(0.18, 0.24, 0.36), nightAmt);
          col = mix(col, cloudTint, cloud * (0.28 - nightAmt * 0.12));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

/**
 * Main entry point orchestrating Phase 5: Desert Dunes, Tire Marks & Particle Trails,
 * Loading Screen, Fullscreen, Advanced Settings (Camera/Steer Sensitivity, Wheel Layout, EN/HI),
 * Firebase Cloud Save & Online Leaderboard, and mobile/PC performance optimization.
 */
function isMobilePortrait() {
  const isPortrait = window.innerHeight > window.innerWidth;
  if (!isPortrait) return false;
  const isTouch =
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0 ||
    Math.min(window.innerWidth, window.innerHeight) <= 768;
  return isTouch;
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

    // Apply CSS 16:9 Landscape fallback immediately before creating renderer/camera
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
    this.scene.background = new THREE.Color('#c8d8e0');
    this.scene.fog = new THREE.FogExp2('#cfd6d2', 0.0034);
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    this.camera = new THREE.PerspectiveCamera(58, initVp.w / initVp.h, 0.15, 480);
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
        if (this.hud) this.hud.showToast(`🏆 Achievement: ${ach.name} (+${ach.xp} XP)`);
      },
      onLevelUp: (lvl) => {
        this.soundManager.playChime('upgrade');
        if (this.hud) {
          this.hud.syncProfileBadge();
          this.hud.showToast(`⭐ Level Up! Now Lv.${lvl}`);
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

    updateLoadingScreen(35, this.i18n.t('loadingWorld'));

    this.physicsWorld = new PhysicsWorld();
    this.terrain = new Terrain(this.scene, this.physicsWorld);
    this.environmentManager = new EnvironmentManager(this.scene, this.physicsWorld, this.terrain);

    updateLoadingScreen(60, this.i18n.t('loadingWeather'));

    this.weatherManager = new WeatherManager(this.scene, this.sunLight, this.hemiLight, this.skyDome, this.renderer);

    this.missionManager = new MissionManager(this.scene, this.terrain, {
      onCheckpointReached: (cp) => {
        this.soundManager.playChime('coin');
        const bonusTxt = cp.bonusSec > 0 ? ` (+${cp.bonusSec}s)` : '';
        this.hud.showToast(`Checkpoint ${cp.index}/${cp.total}${bonusTxt}`);
      },
      onMissionComplete: (result) => {
        this.soundManager.playChime('upgrade');
        this.garageManager.addCoins(result.coinReward);
        this.playerManager.recordMissionComplete({
          mode: result.mode,
          levelNumber: result.level,
          safetyScore: result.safetyScore,
          elapsedSec: result.elapsedSec,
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
    });

    updateLoadingScreen(85, this.i18n.t('loadingVehicles'));

    this.jeep = new JeepVehicle(this.scene, this.physicsWorld, this.terrain, {
      onCollision: (intensity) => {
        this.soundManager.playCollision(intensity);
        if (this.cameraManager) this.cameraManager.addShake(intensity);
        if (this.gameMode === 'playing' && this.missionManager) {
          this.missionManager.applyImpactPenalty(intensity);
        }
      },
      onWaterSplash: (intensity) => {
        this.soundManager.playSplash(intensity);
      },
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

    this.cameraManager = new CameraManager(this.camera, this.canvas, this.terrain);
    this.cameraManager.setSensitivity(initialConfig.settings.cameraSensitivity ?? 1.0);
    this.cameraManager.snapToVehicle(this.jeep);
    this.cameraManager.setShowroomMode('menu');

    this.weatherManager.setTimeMode(initialConfig.settings.timeMode || 'day');
    this.weatherManager.setWeatherMode(initialConfig.settings.weather || 'clear');

    this.postProcessing = new PostProcessingPipeline(this.renderer, this.scene, this.camera);
    this.applyGraphicsPreset(initialConfig.settings.graphics || 'high');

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
    const handleTogglePause = () => {
      if (this.gameMode === 'playing') {
        this.setGameMode('paused');
        this.hud.openPauseModal();
      } else if (this.gameMode === 'paused') {
        this.hud.closePauseModal();
      } else if (this.gameMode === 'garage') {
        this.setGameMode('menu');
      }
    };

    const launchMission = (def) => {
      this.soundManager.unlock();
      if (def) {
        this.jeep.resetTo(def.startPos.x, def.startPos.z, def.startPos.yaw, def.startFuelPct);
        this.weatherManager.setTimeMode(def.timeMode);
        this.weatherManager.setWeatherMode(def.weatherMode);
      } else {
        this.jeep.resetRun();
      }
      this.setGameMode('playing');
      this.cameraManager.snapToVehicle(this.jeep);
    };

    this.inputManager = new InputManager({
      onCameraCycle: handleCameraCycle,
      onReset: handleReset,
      onToggleHeadlights: handleToggleHeadlights,
      onTogglePause: handleTogglePause,
      onToggleMute: handleToggleMute,
      onHornChange: (pressed) => this.soundManager.setHorn(pressed),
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
        onSelectFreeDrive: () => {
          this.missionManager.startFreeDrive();
          launchMission(null);
          this.hud.showToast('Free Drive — Explore freely!');
        },
        onSelectCareer: (level) => {
          const def = this.missionManager.startCareerLevel(level);
          launchMission(def);
          this.hud.showToast(`Level ${def.level}: ${def.title}`);
        },
        onSelectTimeTrial: () => {
          const def = this.missionManager.startTimeTrial();
          launchMission(def);
          this.hud.showToast('Checkpoint Challenge — Go!');
        },
        onOpenGarage: () => {
          this.soundManager.unlock();
          this.missionManager.startFreeDrive();
          this.jeep.reset(true);
          this.setGameMode('garage');
        },
        onOpenMenu: () => {
          this.missionManager.startFreeDrive();
          this.jeep.reset(true);
          this.setGameMode('menu');
        },
        onCameraCycle: handleCameraCycle,
        onReset: handleReset,
        onToggleHeadlights: handleToggleHeadlights,
        onToggleMute: handleToggleMute,
        onTogglePause: handleTogglePause,
        onPauseClosed: () => {
          if (this.gameMode === 'paused') {
            this.setGameMode('playing');
          }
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
        onLanguageChange: (lang) => {
          this.i18n.setLanguage(lang);
        },
        onCameraSensChange: (val) => {
          this.cameraManager.setSensitivity(val);
        },
        onSteerSensChange: (val) => {
          this.jeep.setSteeringSensitivity(val);
        },
        onCloudSync: () =>
          this.firebaseManager.syncCloudSave(this.garageManager.save, this.playerManager.profile),
        onRefuel: () => this.jeep.refuel(),
        onRepair: () => this.jeep.repair(),
        onLoadCustomGlb: (file) => this.jeep.loadCustomGlbFile(file),
        onClearCustomGlb: () => this.jeep.clearCustomGlb(),
        getCustomGlbName: () => this.jeep.customGlbName,
        onRestartRun: () => {
          const def = this.missionManager.retryCurrentMission();
          launchMission(def);
        },
      }
    );
    this.hud.setCameraLabel(this.cameraManager.getModeLabel());

    const unlockOnce = () => this.soundManager.unlock();
    window.addEventListener('pointerdown', unlockOnce, { once: true });
    window.addEventListener('keydown', unlockOnce, { once: true });

    // Silently request Fullscreen + native Landscape lock on first tap/click anywhere (no popup/modal)
    this._autoLandscapeDone = false;
    this._onFirstGestureLandscape = () => {
      if (this._autoLandscapeDone) return;
      this._autoLandscapeDone = true;
      const enterLandscape = async () => {
        try {
          if (!document.fullscreenElement && typeof document.documentElement.requestFullscreen === 'function') {
            await document.documentElement.requestFullscreen();
          }
        } catch {
          // Silently continue with CSS 90deg fallback if fullscreen is unavailable
        }
        await attemptNativeLandscapeLock();
        this._handleResize();
      };
      enterLandscape();
    };
    window.addEventListener('pointerdown', this._onFirstGestureLandscape, { capture: true, once: true });

    this.clock = new THREE.Clock();
    this._sunOffset = new THREE.Vector3(38, 44, 52);
    this._vehiclePos = new THREE.Vector3();
    this._vehicleQuat = new THREE.Quaternion();
    this._lastDark = false;

    this._onResize = () => this._handleResize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
    document.addEventListener('fullscreenchange', this._onResize);

    // Initialize Firebase asynchronously without blocking first paint or offline startup
    this.firebaseManager.init().then(() => {
      if (this.hud) this.hud.syncCloudUI();
    });

    this._rafId = requestAnimationFrame(() => this._tick());

    // Smoothly complete and fade out Loading Screen once first frame is queued
    updateLoadingScreen(100, this.i18n.t('loadingReady'));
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
    const targetShadowSize = this.isMobile ? 512 : Math.min(1024, p.shadowSize);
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
    this.environmentManager.setGraphicsPreset(preset, this.isMobile);
    this.weatherManager.setGraphicsPreset(preset);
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
    const hemi = new THREE.HemisphereLight('#b9d9f5', '#6e5e44', 0.92);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sun = new THREE.DirectionalLight('#fff2d4', 2.25);
    sun.position.set(38, 44, 52);
    sun.castShadow = !this.isMobile;
    const initShadow = this.isMobile ? 512 : 1024;
    sun.shadow.mapSize.set(initShadow, initShadow);
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 175;
    const d = 48;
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
    rim.position.set(-40, 24, -35);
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

    // Live FPS Counter (updated every ~350ms for crisp readable readout)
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
      }
    }

    this.jeep.getWorldTransform(this._vehiclePos, this._vehicleQuat);
    this.sunLight.target.position.copy(this._vehiclePos);
    this.sunLight.position.copy(this._vehiclePos).add(this._sunOffset);

    this.cameraManager.update(this.jeep, dt, elapsed);
    this.weatherManager.update(this.camera.position, dt, elapsed, this._vehiclePos, this.terrain);
    this.environmentManager.update(dt, elapsed, this.weatherManager.isDark, this.weatherManager.rainIntensity);

    if (this.weatherManager.isDark !== this._lastDark) {
      this._lastDark = this.weatherManager.isDark;
      this.jeep.setNightLighting(this.weatherManager.isDark);
    }

    // Cool moon directional rim boost at night
    if (this.rimLight) {
      this.rimLight.color.set(this.weatherManager.isDark ? '#8bb6f2' : '#9dc2e6');
      this.rimLight.intensity = this.weatherManager.isDark ? 0.95 : 0.48;
    }

    this.soundManager.update(this.jeep, {
      active: isPlaying,
      throttle: input.throttle,
      isSkidding: this.jeep.isSkidding,
      rainIntensity: this.weatherManager.rainIntensity,
    });

    this.hud.update(this.jeep);
    this.postProcessing.render({
      speedKmh: isPlaying ? this.jeep.speedKmh : 0,
      isDark: this.weatherManager.isDark,
      rainIntensity: this.weatherManager.rainIntensity,
      isCockpit: this.cameraManager.mode === 'cockpit',
    });
  }

  /**
   * Releases GPU geometries/materials and cancels listeners for low-RAM cleanup.
   */
  dispose() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    if (this._onResize) {
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('orientationchange', this._onResize);
      document.removeEventListener('fullscreenchange', this._onResize);
    }
    if (this.postProcessing) this.postProcessing.dispose();
    if (this.jeep && typeof this.jeep.dispose === 'function') this.jeep.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new OffroadGame();
});

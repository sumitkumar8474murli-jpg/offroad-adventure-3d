import { MUD_PATCHES, getWaterChannelFactor } from '../physics/Terrain.js';
import { ROAD_POINTS, LEVEL1_LOCATIONS, FUEL_STATIONS, WOODEN_BRIDGE } from '../world/Level1WorldData.js';
import { VEHICLE_MODELS, PAINT_COLORS, WHEEL_STYLES, UPGRADE_DEFS } from '../garage/GarageManager.js';
import { CAREER_LEVELS, FREE_DRIVE_DEF } from '../missions/MissionManager.js';

const TIME_OPTIONS = [
  { id: 'auto', label: 'Auto' },
  { id: 'sunrise', label: 'Sunrise' },
  { id: 'day', label: 'Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

const WEATHER_OPTIONS = [
  { id: 'clear', label: 'Clear' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'rain', label: 'Rain' },
  { id: 'heavy_rain', label: 'Storm' },
  { id: 'snow', label: 'Snow' },
  { id: 'fog', label: 'Fog' },
];

const GRAPHICS_OPTIONS = [
  { id: 'low', label: 'LOW' },
  { id: 'medium', label: 'MEDIUM' },
  { id: 'high', label: 'HIGH' },
  { id: 'ultra', label: 'ULTRA' },
  { id: 'ultra_high', label: 'ULTRA-HIGH' },
];

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * Full Phase 5 HudManager: Main Menu, Game Modes & Career Levels, live 3D Garage,
 * Player Profile & Achievements, Online Leaderboard modal, Fullscreen toggle,
 * Virtual Steering Wheel / Buttons toggle, Camera & Steering sensitivity sliders,
 * English/Hindi i18n, Firebase Cloud Save UI, and biome Mini-map with Desert Dunes.
 */
export class HudManager {
  constructor(
    container,
    inputManager,
    soundManager,
    garageManager,
    playerManager,
    missionManager,
    firebaseManager,
    i18n,
    terrain,
    environmentManager,
    weatherManager,
    callbacks
  ) {
    this.container = container;
    this.inputManager = inputManager;
    this.soundManager = soundManager;
    this.garageManager = garageManager;
    this.playerManager = playerManager;
    this.missionManager = missionManager;
    this.firebaseManager = firebaseManager;
    this.i18n = i18n;
    this.terrain = terrain;
    this.environmentManager = environmentManager;
    this.weatherManager = weatherManager;
    this.callbacks = callbacks;

    this.mode = 'menu';
    this.activeGarageTab = 'vehicles';
    this.activeLeaderboardTab = 'xp';
    this.forceTouchVisible = false;

    this._lastSpeed = -1;
    this._lastGear = '';
    this._lastSurface = '';
    this._lastZone = '';
    this._lastHandbrake = null;
    this._lastFuelPct = -1;
    this._lastDamagePct = -1;
    this._lastDistText = '';
    this._lastCoins = -1;
    this._lastTimerText = '';
    this._lastSafety = -1;
    this._lastCpText = '';
    this._toastTimer = null;

    this._render();
    this._bindEvents();
    this._bindVirtualWheel();
    this._syncAudioControls();
    this._syncWorldSettingsUI();
    this._syncCloudUI();
    this._applyLanguage();
    this._applyTouchVisibility();
    this.renderGaragePanel();
    this.syncProfileBadge();
    this.setScreenMode('menu');
  }

  _t(key) {
    return this.i18n ? this.i18n.t(key) : key;
  }

  _render() {
    this.container.innerHTML = `
      <!-- ===== LIVE FPS COUNTER ===== -->
      <div id="fps-counter" class="fps-counter is-good" aria-live="off">60 FPS</div>

      <!-- ===== MAIN MENU OVERLAY ===== -->
      <section id="main-menu-overlay" class="screen-overlay menu-overlay" aria-label="Main Menu">
        <div class="menu-card">
          <div class="menu-eyebrow" data-i18n="eyebrow">LEVEL 1 · CAMPAIGN</div>
          <h1 class="menu-title">OFFROAD<br/>ADVENTURE <span>3D</span></h1>
          <div class="menu-stats">
            <span class="stat-chip coin-chip">🪙 <strong id="menu-coins">1200</strong></span>
            <span class="stat-chip">Lv.<strong id="menu-player-lvl">1</strong> <span id="menu-player-name">Trail Driver</span></span>
          </div>
          <div class="menu-buttons">
            <button id="btn-menu-continue" type="button" class="menu-btn menu-btn-primary" style="display:none">
              <span>CONTINUE JOURNEY</span>
            </button>
            <button id="btn-menu-play" type="button" class="menu-btn menu-btn-primary">
              <span data-i18n="drive">SELECT LEVEL / PLAY</span>
            </button>
            <button id="btn-menu-garage" type="button" class="menu-btn">
              <span data-i18n="garage">GARAGE</span>
            </button>
            <div class="menu-row-split">
              <button id="btn-menu-profile" type="button" class="menu-btn menu-btn-subtle" data-i18n="profile">PROFILE</button>
              <button id="btn-menu-leaderboard" type="button" class="menu-btn menu-btn-subtle" data-i18n="leaderboard">LEADERBOARD</button>
            </div>
            <button id="btn-menu-settings" type="button" class="menu-btn menu-btn-subtle" data-i18n="settings">SETTINGS</button>
          </div>
          <p class="menu-hint">15 Locations · 6 Stages · Village → Bridge → Mountain Resort<br/>PC: WASD/↑↓←→ · Space HB · H Horn · C Cam · E Cargo · R Reset · Esc Pause</p>
        </div>
      </section>

      <!-- ===== GARAGE CUSTOMIZATION DRAWER ===== -->
      <aside id="garage-overlay" class="garage-drawer" aria-label="Jeep Garage">
        <div class="garage-header">
          <div>
            <h2 class="garage-title" data-i18n="garage">GARAGE</h2>
            <p class="garage-subtitle">Unlock Jeeps, style &amp; upgrades</p>
          </div>
          <div class="stat-chip coin-chip">🪙 <strong id="garage-coins">1200</strong></div>
        </div>

        <nav class="garage-tabs" role="tablist" aria-label="Garage categories">
          <button type="button" class="garage-tab is-active" data-tab="vehicles" role="tab" aria-selected="true">Jeeps</button>
          <button type="button" class="garage-tab" data-tab="paint" role="tab" aria-selected="false">Paint</button>
          <button type="button" class="garage-tab" data-tab="wheels" role="tab" aria-selected="false">Wheels</button>
          <button type="button" class="garage-tab" data-tab="upgrades" role="tab" aria-selected="false">Upgrades</button>
        </nav>

        <div id="garage-content" class="garage-content" role="tabpanel"></div>

        <div class="garage-footer">
          <button id="btn-garage-back" type="button" class="menu-btn">Menu</button>
          <button id="btn-garage-drive" type="button" class="menu-btn menu-btn-primary">MODES</button>
        </div>
      </aside>

      <!-- ===== ACTIVE DRIVING HUD (5-Corner Landscape 16:9 Layout) ===== -->
      <div id="driving-hud" class="driving-hud">
        <header class="hud-top">
          <!-- TOP-LEFT: Mini-map + Fuel/Damage + compact biome badges -->
          <div class="hud-top-left">
            <div id="minimap-wrap" class="minimap-wrap" aria-label="Open world mini-map">
              <canvas id="minimap-canvas" width="144" height="144"></canvas>
              <span class="minimap-north" aria-hidden="true">N</span>
            </div>

            <div class="hud-left-info">
              <div class="status-pills">
                <span id="zone-pill" class="zone-pill">VILLAGE</span>
                <span id="surface-pill" class="surface-pill is-trail" aria-live="polite">TRAIL</span>
                <span class="hud-mini-chip">🪙 <strong id="hud-coins">1200</strong></span>
                <span class="hud-mini-chip">📏 <strong id="hud-distance">0 m</strong></span>
              </div>

              <div class="vitals-panel" aria-label="Fuel and vehicle integrity">
                <div class="vital-row">
                  <span class="vital-label">FUEL</span>
                  <div class="vital-track"><div id="hud-fuel-fill" class="vital-fill is-fuel"></div></div>
                  <span id="hud-fuel-val" class="vital-val">100%</span>
                </div>
                <div class="vital-row">
                  <span class="vital-label">DMG</span>
                  <div class="vital-track"><div id="hud-damage-fill" class="vital-fill is-damage"></div></div>
                  <span id="hud-damage-val" class="vital-val">0%</span>
                </div>
              </div>
            </div>
          </div>

          <!-- TOP-CENTER: Stage / Mission Objective / Compass Direction / Cargo Status / Progress Bar -->
          <div class="hud-top-center">
            <div id="mission-hud" class="mission-hud" aria-label="Mission objectives">
              <div class="mission-hud-top">
                <span id="mission-stage-badge" class="mission-stage-badge">STAGE 1/6</span>
                <span id="mission-title" class="mission-title">Great Mountain Journey</span>
                <span id="mission-timer" class="mission-timer">30:00</span>
              </div>
              <div id="mission-objective" class="mission-objective">Load Cargo at Village Garage</div>
              <div class="mission-hud-meta">
                <span class="mission-dir-wrap" title="Direction to checkpoint">
                  <span id="mission-dir-arrow" class="mission-dir-arrow" aria-hidden="true">▲</span>
                  <span id="mission-cp-dist" class="mission-dist">8 m</span>
                </span>
                <span id="mission-cp-badge" class="mission-cp">CP 1/9</span>
                <span id="mission-cargo-badge" class="mission-cargo is-unloaded">CARGO: UNLOADED</span>
              </div>
              <progress id="mission-progress-bar" class="mission-progress" max="100" value="0" aria-label="Mission progress"></progress>
            </div>
          </div>

          <!-- TOP-RIGHT: Compact Single-Row Icon Toolbar -->
          <div class="hud-actions" role="toolbar" aria-label="Vehicle controls">
            <button id="btn-camera" type="button" class="hud-btn hud-btn-primary" aria-label="Switch camera view (shortcut C)" title="Switch Camera (C)">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
              <span id="camera-mode-label" class="cam-label">Follow</span>
            </button>
            <button id="btn-lights" type="button" class="hud-btn hud-btn-icon is-active" aria-label="Toggle headlights (shortcut L)" aria-pressed="true" title="Headlights (L)">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
            </button>
            <button id="btn-mute" type="button" class="hud-btn hud-btn-icon" aria-label="Mute or unmute sound (shortcut M)" aria-pressed="false" title="Mute / Unmute (M)">
              <svg id="icon-sound-on" viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
              <svg id="icon-sound-off" viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>
            </button>
            <button id="btn-horn" type="button" class="hud-btn hud-btn-icon desktop-only" aria-label="Honk horn (hold H)" title="Horn (H)">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>
            </button>
            <button id="btn-reset" type="button" class="hud-btn hud-btn-icon" aria-label="Flip vehicle upright (shortcut R)" title="Flip Upright (R)">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
            </button>
            <button id="btn-fullscreen" type="button" class="hud-btn hud-btn-icon" aria-label="Toggle fullscreen landscape" title="Fullscreen Landscape">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
            </button>
            <button id="btn-hud-profile" type="button" class="hud-btn hud-btn-icon desktop-only" aria-label="Player profile and achievements" title="Profile">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/></svg>
            </button>
            <button id="btn-touch-toggle" type="button" class="hud-btn hud-btn-icon desktop-only" aria-label="Show or hide on-screen touch controls" aria-pressed="false" title="Toggle Touch Controls">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="3"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>
            </button>
            <button id="btn-pause" type="button" class="hud-btn hud-btn-icon" aria-label="Pause & settings menu (shortcut Esc)" title="Pause / Settings (Esc)">
              <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
            </button>
          </div>
        </header>

        <!-- Contextual Cargo Loading / Parking Progress Banner -->
        <div id="context-prompt" class="context-prompt" role="status" aria-live="polite">
          <span id="context-prompt-text"></span>
          <button id="btn-context-action" type="button" class="context-action-btn" style="display:none">LOAD CARGO</button>
          <progress id="context-progress" class="context-progress" max="100" value="0" style="display:none"></progress>
        </div>

        <!-- Friendly NPC Dialogue Banner (Rohan / Ananya) -->
        <div id="npc-banner" class="npc-banner" role="status" aria-live="polite">
          <strong id="npc-speaker"></strong>
          <span id="npc-message"></span>
        </div>

        <div id="alert-banner" class="alert-banner" role="status" aria-live="polite">
          <span id="alert-text">Out of fuel!</span>
          <button id="btn-quick-refuel" type="button" class="alert-btn" data-i18n="refuel">Refuel</button>
          <button id="btn-quick-repair" type="button" class="alert-btn" data-i18n="repair">Repair</button>
        </div>

        <section class="hud-bottom">
          <!-- BOTTOM-LEFT: Steering buttons / Virtual Wheel + Horn (or Desktop hints) -->
          <div class="hud-bottom-left">
            <aside id="desktop-hints" class="desktop-hints" aria-label="Keyboard controls">
              <span><kbd>WASD</kbd>/<kbd>↑↓←→</kbd> Drive</span>
              <span><kbd>Space</kbd> HB</span>
              <span><kbd>H</kbd> Horn</span>
              <span><kbd>E</kbd> Cargo</span>
              <span><kbd>C</kbd> Cam</span>
              <span><kbd>R</kbd> Reset</span>
              <span><kbd>Esc</kbd> Pause</span>
            </aside>

            <div id="touch-left" class="touch-cluster touch-left" aria-label="Steering touch controls">
              <div id="touch-buttons-steer" class="touch-steer-buttons">
                <button id="touch-btn-left" type="button" class="touch-btn touch-steer" aria-label="Steer left" aria-pressed="false">
                  <svg viewBox="0 0 24 24" aria-hidden="true" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
                <button id="touch-btn-right" type="button" class="touch-btn touch-steer" aria-label="Steer right" aria-pressed="false">
                  <svg viewBox="0 0 24 24" aria-hidden="true" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
                </button>
              </div>

              <div id="virtual-wheel-wrap" class="virtual-wheel-wrap" aria-label="Virtual steering wheel">
                <div id="virtual-wheel" class="virtual-wheel">
                  <div class="vwheel-top-mark"></div>
                  <div class="vwheel-spoke-h"></div>
                  <div class="vwheel-spoke-v"></div>
                  <div class="vwheel-hub">4×4</div>
                </div>
              </div>

              <button id="touch-btn-horn" type="button" class="touch-btn touch-horn" aria-label="Horn" aria-pressed="false">
                <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
              </button>
            </div>
          </div>

          <!-- BOTTOM-RIGHT: Speedometer + Gear neatly above Handbrake / Brake / Gas -->
          <div class="hud-bottom-right">
            <div class="telemetry-card" aria-label="Speed and gear readout">
              <div class="gear-box">
                <span class="telemetry-label">GEAR</span>
                <span id="hud-gear" class="gear-value">N</span>
              </div>
              <div class="telemetry-divider" aria-hidden="true"></div>
              <div class="speed-box">
                <div class="speed-row">
                  <span id="hud-speed" class="speed-value">0</span>
                  <span class="speed-unit">KM/H</span>
                </div>
                <div class="rpm-track" aria-hidden="true">
                  <div id="hud-rpm-fill" class="rpm-fill"></div>
                </div>
              </div>
              <div id="hud-hb-badge" class="hb-indicator" aria-hidden="true">HB</div>
            </div>

            <div id="touch-right" class="touch-cluster touch-right" aria-label="Pedal touch controls">
              <button id="touch-btn-handbrake" type="button" class="touch-btn touch-handbrake" aria-label="Handbrake" aria-pressed="false"><span>HB</span></button>
              <button id="touch-btn-brake" type="button" class="touch-btn touch-brake" aria-label="Brake or reverse" aria-pressed="false"><span class="pedal-label">BRK<br/>REV</span></button>
              <button id="touch-btn-gas" type="button" class="touch-btn touch-gas" aria-label="Accelerate gas pedal" aria-pressed="false"><span class="pedal-label">GAS</span></button>
            </div>
          </div>
        </section>
      </div>

      <!-- ===== TOAST NOTIFICATION ===== -->
      <div id="hud-toast" class="hud-toast" role="status" aria-live="polite"></div>

      <!-- ===== GAME MODES <dialog> ===== -->
      <dialog id="mode-dialog" class="pause-dialog mode-dialog" aria-labelledby="mode-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="mode-dialog-title" class="dialog-title" data-i18n="selectMode">SELECT MODE</h1>
            <button id="btn-mode-close" type="button" class="hud-btn hud-btn-icon" aria-label="Close mode selector">✕</button>
          </div>
          <div id="mode-content" class="mode-content"></div>
        </div>
      </dialog>

      <!-- ===== PLAYER PROFILE <dialog> ===== -->
      <dialog id="profile-dialog" class="pause-dialog profile-dialog" aria-labelledby="profile-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="profile-dialog-title" class="dialog-title" data-i18n="playerProfile">PLAYER PROFILE</h1>
            <button id="btn-profile-close" type="button" class="hud-btn hud-btn-icon" aria-label="Close profile">✕</button>
          </div>
          <div id="profile-content" class="profile-content"></div>
        </div>
      </dialog>

      <!-- ===== ONLINE LEADERBOARD <dialog> ===== -->
      <dialog id="leaderboard-dialog" class="pause-dialog leaderboard-dialog" aria-labelledby="leaderboard-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="leaderboard-dialog-title" class="dialog-title" data-i18n="leaderboard">LEADERBOARD</h1>
            <button id="btn-lb-close" type="button" class="hud-btn hud-btn-icon" aria-label="Close leaderboard">✕</button>
          </div>
          <div class="garage-tabs lb-tabs" role="tablist">
            <button type="button" class="garage-tab is-active" data-lb-tab="xp" role="tab" aria-selected="true">XP / Level</button>
            <button type="button" class="garage-tab" data-lb-tab="time" role="tab" aria-selected="false">Best Sprint</button>
          </div>
          <div id="lb-source-badge" class="lb-source-badge">Local / Offline Leaderboard</div>
          <div id="leaderboard-content" class="leaderboard-content"></div>
        </div>
      </dialog>

      <!-- ===== MISSION RESULT <dialog> ===== -->
      <dialog id="result-dialog" class="pause-dialog result-dialog" aria-labelledby="result-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="result-dialog-title" class="dialog-title">MISSION COMPLETE</h1>
          </div>
          <div id="result-content" class="result-content"></div>
          <div id="result-actions" class="dialog-actions"></div>
        </div>
      </dialog>

      <!-- ===== MISSION BRIEFING <dialog> ===== -->
      <dialog id="briefing-dialog" class="pause-dialog briefing-dialog" aria-labelledby="briefing-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="briefing-dialog-title" class="dialog-title">MISSION BRIEFING</h1>
          </div>
          <div id="briefing-content" class="briefing-content"></div>
          <div class="dialog-actions">
            <button id="btn-briefing-start" type="button" class="menu-btn menu-btn-primary" autofocus>BEGIN JOURNEY</button>
          </div>
        </div>
      </dialog>

      <!-- ===== PAUSE / ADVANCED SETTINGS <dialog> ===== -->
      <dialog id="pause-dialog" class="pause-dialog settings-dialog" aria-labelledby="pause-dialog-title">
        <div class="dialog-inner">
          <div class="dialog-header">
            <h1 id="pause-dialog-title" class="dialog-title" data-i18n="paused">PAUSED</h1>
            <button id="btn-dialog-close" type="button" class="hud-btn hud-btn-icon" aria-label="Close menu">✕</button>
          </div>

          <section class="settings-block" aria-label="Time of day">
            <span class="settings-label" data-i18n="timeOfDay">Time of Day</span>
            <div id="time-chips" class="chip-group">
              ${TIME_OPTIONS.map((o) => `<button type="button" class="opt-chip" data-time="${o.id}">${o.label}</button>`).join('')}
            </div>
          </section>

          <section class="settings-block" aria-label="Weather mode">
            <span class="settings-label" data-i18n="weather">Weather</span>
            <div id="weather-chips" class="chip-group">
              ${WEATHER_OPTIONS.map((o) => `<button type="button" class="opt-chip" data-weather="${o.id}">${o.label}</button>`).join('')}
            </div>
          </section>

          <section class="settings-block" aria-label="Graphics quality preset">
            <span class="settings-label" data-i18n="graphicsQuality">Graphics Quality (5 Presets)</span>
            <div id="graphics-chips" class="chip-group chip-group-5">
              ${GRAPHICS_OPTIONS.map((o) => `<button type="button" class="opt-chip" data-graphics="${o.id}">${o.label}</button>`).join('')}
            </div>
          </section>

          <div class="settings-two-col">
            <section class="settings-block" aria-label="Language toggle">
              <span class="settings-label" data-i18n="language">Language</span>
              <div class="chip-group chip-group-2">
                <button type="button" class="opt-chip" data-lang="en">English</button>
                <button type="button" class="opt-chip" data-lang="hi">हिन्दी</button>
              </div>
            </section>
            <section class="settings-block" aria-label="Touch control layout">
              <span class="settings-label" data-i18n="touchLayout">Touch Layout</span>
              <div class="chip-group chip-group-2">
                <button type="button" class="opt-chip" data-touch-layout="buttons" data-i18n="buttons">Buttons</button>
                <button type="button" class="opt-chip" data-touch-layout="wheel" data-i18n="wheel">Wheel</button>
              </div>
            </section>
          </div>

          <section class="settings-block" aria-label="Display">
            <button id="btn-settings-fullscreen" type="button" class="opt-chip is-full" data-i18n="fullscreen">Fullscreen Landscape</button>
          </section>

          <!-- Sensitivity Sliders -->
          <div class="settings-two-col">
            <section class="settings-block" aria-label="Camera sensitivity">
              <div class="settings-row">
                <label for="cam-sens-slider" class="settings-label" data-i18n="cameraSens">Camera Sens</label>
                <span id="cam-sens-readout" class="volume-readout">1.0×</span>
              </div>
              <input type="range" id="cam-sens-slider" class="volume-slider" min="40" max="200" step="10" value="100" />
            </section>
            <section class="settings-block" aria-label="Steering sensitivity">
              <div class="settings-row">
                <label for="steer-sens-slider" class="settings-label" data-i18n="steerSens">Steer Sens</label>
                <span id="steer-sens-readout" class="volume-readout">1.0×</span>
              </div>
              <input type="range" id="steer-sens-slider" class="volume-slider" min="50" max="160" step="10" value="100" />
            </section>
          </div>

          <!-- Separate Music & SFX Volume Sliders -->
          <section class="settings-block" aria-label="Audio settings">
            <div class="settings-two-col">
              <div>
                <div class="settings-row">
                  <label for="music-slider" class="settings-label">Music Volume</label>
                  <span id="music-readout" class="volume-readout">45%</span>
                </div>
                <input type="range" id="music-slider" class="volume-slider" min="0" max="100" step="1" value="45" />
              </div>
              <div>
                <div class="settings-row">
                  <label for="volume-slider" class="settings-label">SFX Volume</label>
                  <span id="volume-readout" class="volume-readout">78%</span>
                </div>
                <input type="range" id="volume-slider" class="volume-slider" min="0" max="100" step="1" value="78" />
              </div>
            </div>
            <div class="volume-controls" style="margin-top:6px">
              <button id="btn-dialog-mute" type="button" class="hud-btn settings-mute-btn is-full" aria-pressed="false">Mute All Audio</button>
            </div>
          </section>

          <!-- Firebase Cloud Save & Google Sign-In -->
          <section class="settings-block" aria-label="Firebase cloud save">
            <div class="settings-row">
              <span class="settings-label" data-i18n="cloudSync">Cloud Save</span>
              <span id="cloud-status-text" class="volume-readout">Offline (localStorage)</span>
            </div>
            <div class="chip-group chip-group-3">
              <button id="btn-cloud-auth" type="button" class="opt-chip" data-i18n="signInGoogle">Sign in with Google</button>
              <button id="btn-cloud-sync" type="button" class="opt-chip" data-i18n="syncNow">Sync Now</button>
              <button id="btn-settings-lb" type="button" class="opt-chip" data-i18n="leaderboard">Leaderboard</button>
            </div>
          </section>

          <div id="pause-actions" class="dialog-actions">
            <button id="btn-pause-resume" type="button" class="menu-btn menu-btn-primary" autofocus data-i18n="resume">Resume</button>
            <button id="btn-pause-modes" type="button" class="menu-btn" data-i18n="changeMode">Levels</button>
            <button id="btn-pause-garage" type="button" class="menu-btn" data-i18n="openGarage">Open Garage</button>
            <button id="btn-pause-restart" type="button" class="menu-btn menu-btn-danger" data-i18n="restart">Restart</button>
            <button id="btn-pause-refuel" type="button" class="menu-btn menu-btn-subtle" data-i18n="refuel">Refuel</button>
            <button id="btn-pause-repair" type="button" class="menu-btn menu-btn-subtle" data-i18n="repair">Repair</button>
            <button id="btn-pause-menu" type="button" class="menu-btn menu-btn-subtle" data-i18n="mainMenu">Main Menu</button>
          </div>
        </div>
      </dialog>
    `;

    this.elMenuOverlay = this.container.querySelector('#main-menu-overlay');
    this.elGarageOverlay = this.container.querySelector('#garage-overlay');
    this.elDrivingHud = this.container.querySelector('#driving-hud');
    this.elGarageContent = this.container.querySelector('#garage-content');
    this.btnMenuContinue = this.container.querySelector('#btn-menu-continue');

    this.elPauseDialog = this.container.querySelector('#pause-dialog');
    this.elPauseTitle = this.container.querySelector('#pause-dialog-title');
    this.elPauseActions = this.container.querySelector('#pause-actions');

    this.elModeDialog = this.container.querySelector('#mode-dialog');
    this.elModeContent = this.container.querySelector('#mode-content');
    this.elProfileDialog = this.container.querySelector('#profile-dialog');
    this.elProfileContent = this.container.querySelector('#profile-content');
    this.elLbDialog = this.container.querySelector('#leaderboard-dialog');
    this.elLbContent = this.container.querySelector('#leaderboard-content');
    this.elLbSource = this.container.querySelector('#lb-source-badge');
    this.elResultDialog = this.container.querySelector('#result-dialog');
    this.elResultTitle = this.container.querySelector('#result-dialog-title');
    this.elResultContent = this.container.querySelector('#result-content');
    this.elResultActions = this.container.querySelector('#result-actions');
    this.elBriefingDialog = this.container.querySelector('#briefing-dialog');
    this.elBriefingContent = this.container.querySelector('#briefing-content');
    this.btnBriefingStart = this.container.querySelector('#btn-briefing-start');

    this.elMenuCoins = this.container.querySelector('#menu-coins');
    this.elMenuPlayerLvl = this.container.querySelector('#menu-player-lvl');
    this.elMenuPlayerName = this.container.querySelector('#menu-player-name');
    this.elGarageCoins = this.container.querySelector('#garage-coins');
    this.elHudCoins = this.container.querySelector('#hud-coins');
    this.elHudDistance = this.container.querySelector('#hud-distance');

    this.elMissionHud = this.container.querySelector('#mission-hud');
    this.elMissionStageBadge = this.container.querySelector('#mission-stage-badge');
    this.elMissionTitle = this.container.querySelector('#mission-title');
    this.elMissionTimer = this.container.querySelector('#mission-timer');
    this.elMissionObjective = this.container.querySelector('#mission-objective');
    this.elMissionCpBadge = this.container.querySelector('#mission-cp-badge');
    this.elMissionCpDist = this.container.querySelector('#mission-cp-dist');
    this.elMissionDirArrow = this.container.querySelector('#mission-dir-arrow');
    this.elMissionCargoBadge = this.container.querySelector('#mission-cargo-badge');
    this.elMissionProgress = this.container.querySelector('#mission-progress-bar');

    this.elContextPrompt = this.container.querySelector('#context-prompt');
    this.elContextPromptText = this.container.querySelector('#context-prompt-text');
    this.btnContextAction = this.container.querySelector('#btn-context-action');
    this.elContextProgress = this.container.querySelector('#context-progress');
    this.elNpcBanner = this.container.querySelector('#npc-banner');
    this.elNpcSpeaker = this.container.querySelector('#npc-speaker');
    this.elNpcMessage = this.container.querySelector('#npc-message');

    this.elSpeed = this.container.querySelector('#hud-speed');
    this.elGear = this.container.querySelector('#hud-gear');
    this.elRpmFill = this.container.querySelector('#hud-rpm-fill');
    this.elZone = this.container.querySelector('#zone-pill');
    this.elSurface = this.container.querySelector('#surface-pill');
    this.elCameraLabel = this.container.querySelector('#camera-mode-label');
    this.elHbBadge = this.container.querySelector('#hud-hb-badge');

    this.elFuelFill = this.container.querySelector('#hud-fuel-fill');
    this.elFuelVal = this.container.querySelector('#hud-fuel-val');
    this.elDamageFill = this.container.querySelector('#hud-damage-fill');
    this.elDamageVal = this.container.querySelector('#hud-damage-val');

    this.elAlertBanner = this.container.querySelector('#alert-banner');
    this.elAlertText = this.container.querySelector('#alert-text');
    this.elToast = this.container.querySelector('#hud-toast');

    this.elTouchLeft = this.container.querySelector('#touch-left');
    this.elTouchRight = this.container.querySelector('#touch-right');
    this.elTouchButtonsSteer = this.container.querySelector('#touch-buttons-steer');
    this.elVirtualWheelWrap = this.container.querySelector('#virtual-wheel-wrap');
    this.elVirtualWheel = this.container.querySelector('#virtual-wheel');
    this.elDesktopHints = this.container.querySelector('#desktop-hints');

    this.btnCamera = this.container.querySelector('#btn-camera');
    this.btnHorn = this.container.querySelector('#btn-horn');
    this.btnLights = this.container.querySelector('#btn-lights');
    this.btnReset = this.container.querySelector('#btn-reset');
    this.btnMute = this.container.querySelector('#btn-mute');
    this.btnTouchToggle = this.container.querySelector('#btn-touch-toggle');
    this.btnPause = this.container.querySelector('#btn-pause');

    this.elIconSoundOn = this.container.querySelector('#icon-sound-on');
    this.elIconSoundOff = this.container.querySelector('#icon-sound-off');
    this.elMusicSlider = this.container.querySelector('#music-slider');
    this.elMusicReadout = this.container.querySelector('#music-readout');
    this.elVolumeSlider = this.container.querySelector('#volume-slider');
    this.elVolumeReadout = this.container.querySelector('#volume-readout');
    this.elCamSensSlider = this.container.querySelector('#cam-sens-slider');
    this.elCamSensReadout = this.container.querySelector('#cam-sens-readout');
    this.elSteerSensSlider = this.container.querySelector('#steer-sens-slider');
    this.elSteerSensReadout = this.container.querySelector('#steer-sens-readout');
    this.elDialogMuteBtn = this.container.querySelector('#btn-dialog-mute');
    this.elCloudStatus = this.container.querySelector('#cloud-status-text');
    this.btnCloudAuth = this.container.querySelector('#btn-cloud-auth');

    this.minimapCanvas = this.container.querySelector('#minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
  }

  _bindVirtualWheel() {
    const wheel = this.elVirtualWheel;
    if (!wheel) return;
    let dragging = false;
    let startCoord = 0;

    const getSteerAxis = (e) =>
      document.documentElement.classList.contains('is-rotated-landscape') ? e.clientY : e.clientX;

    const updateAngle = (delta) => {
      const normalized = Math.max(-1, Math.min(1, -delta / 55)); // Drag left -> +1 steer left!
      wheel.style.transform = `rotate(${-normalized * 75}deg)`;
      this.inputManager.setVirtualWheelSteer(normalized);
    };

    wheel.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      startCoord = getSteerAxis(e);
      try { wheel.setPointerCapture(e.pointerId); } catch {}
      wheel.classList.add('is-pressed');
    }, { passive: false });

    wheel.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateAngle(getSteerAxis(e) - startCoord);
    });

    const release = () => {
      if (!dragging) return;
      dragging = false;
      wheel.classList.remove('is-pressed');
      wheel.style.transform = 'rotate(0deg)';
      this.inputManager.setVirtualWheelSteer(0);
    };

    wheel.addEventListener('pointerup', release);
    wheel.addEventListener('pointercancel', release);
    wheel.addEventListener('lostpointercapture', release);
  }

  async _toggleFullscreen() {
    const doc = document;
    if (!doc.fullscreenElement) {
      try {
        await doc.documentElement.requestFullscreen?.();
        try {
          await screen.orientation?.lock?.('landscape');
        } catch {
          // Browsers like iOS Safari or desktop may disallow orientation.lock(); portrait overlay still guides user.
        }
      } catch {
        this.showToast('Fullscreen unavailable here');
      }
    } else {
      try {
        screen.orientation?.unlock?.();
      } catch {}
      doc.exitFullscreen?.().catch(() => {});
    }
  }

  _bindEvents() {
    this.btnMenuContinue.addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onContinueCampaign) this.callbacks.onContinueCampaign();
    });
    this.btnContextAction.addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onInteract) this.callbacks.onInteract();
    });
    this.container.querySelector('#btn-menu-play').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openModeModal();
    });
    this.container.querySelector('#btn-menu-garage').addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onOpenGarage) this.callbacks.onOpenGarage();
    });
    this.container.querySelector('#btn-menu-profile').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openProfileModal();
    });
    this.container.querySelector('#btn-menu-leaderboard').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openLeaderboardModal();
    });
    this.container.querySelector('#btn-menu-settings').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openSettingsModal(true);
    });

    this.container.querySelector('#btn-mode-close').addEventListener('click', () => {
      if (this.elModeDialog.open) this.elModeDialog.close();
    });
    this.container.querySelector('#btn-profile-close').addEventListener('click', () => {
      if (this.elProfileDialog.open) this.elProfileDialog.close();
    });
    this.container.querySelector('#btn-lb-close').addEventListener('click', () => {
      if (this.elLbDialog.open) this.elLbDialog.close();
    });

    for (const tab of this.container.querySelectorAll('[data-lb-tab]')) {
      tab.addEventListener('click', () => {
        this.soundManager.playChime('click');
        this.activeLeaderboardTab = tab.dataset.lbTab;
        for (const t of this.container.querySelectorAll('[data-lb-tab]')) {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        }
        this._renderLeaderboardRows();
      });
    }

    this.container.querySelector('#btn-hud-profile').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openProfileModal();
    });
    this.container.querySelector('#btn-fullscreen').addEventListener('click', () => {
      this._toggleFullscreen();
    });
    this.container.querySelector('#btn-settings-fullscreen').addEventListener('click', () => {
      this._toggleFullscreen();
    });

    this.container.querySelector('#btn-garage-back').addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onOpenMenu) this.callbacks.onOpenMenu();
    });
    this.container.querySelector('#btn-garage-drive').addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.openModeModal();
    });
    for (const tabBtn of this.container.querySelectorAll('.garage-tab[data-tab]')) {
      tabBtn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        this.activeGarageTab = tabBtn.dataset.tab;
        for (const t of this.container.querySelectorAll('.garage-tab[data-tab]')) {
          const active = t === tabBtn;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        }
        this.renderGaragePanel();
      });
    }

    this.btnCamera.addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onCameraCycle) this.callbacks.onCameraCycle();
      this.btnCamera.blur();
    });

    this.inputManager.bindTouchButton(this.btnHorn, 'horn');
    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-horn'), 'horn');

    this.btnLights.addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onToggleHeadlights) {
        const isOn = this.callbacks.onToggleHeadlights();
        this.setHeadlightsState(isOn);
      }
      this.btnLights.blur();
    });
    this.btnReset.addEventListener('click', (e) => {
      this.soundManager.playChime('click');
      if (this.callbacks.onReset) this.callbacks.onReset(e.shiftKey);
      this.btnReset.blur();
    });
    this.btnMute.addEventListener('click', () => {
      if (this.callbacks.onToggleMute) this.callbacks.onToggleMute();
      this.btnMute.blur();
    });
    this.btnTouchToggle.addEventListener('click', () => {
      this.soundManager.playChime('click');
      this.forceTouchVisible = !this.forceTouchVisible;
      this.btnTouchToggle.classList.toggle('is-active', this.forceTouchVisible);
      this.btnTouchToggle.setAttribute('aria-pressed', String(this.forceTouchVisible));
      this._applyTouchVisibility();
      this.btnTouchToggle.blur();
    });
    this.btnPause.addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onTogglePause) this.callbacks.onTogglePause();
      this.btnPause.blur();
    });

    this.container.querySelector('#btn-quick-refuel').addEventListener('click', () => {
      this.soundManager.playChime('upgrade');
      if (this.callbacks.onRefuel) this.callbacks.onRefuel();
      this.showToast('Tank refueled!');
    });
    this.container.querySelector('#btn-quick-repair').addEventListener('click', () => {
      this.soundManager.playChime('upgrade');
      if (this.callbacks.onRepair) this.callbacks.onRepair();
      this.showToast('Jeep repaired!');
    });

    // Settings selectors
    for (const btn of this.container.querySelectorAll('[data-time]')) {
      btn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        if (this.callbacks.onTimeChange) this.callbacks.onTimeChange(btn.dataset.time);
        this._syncWorldSettingsUI();
      });
    }
    for (const btn of this.container.querySelectorAll('[data-weather]')) {
      btn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        if (this.callbacks.onWeatherChange) this.callbacks.onWeatherChange(btn.dataset.weather);
        this._syncWorldSettingsUI();
      });
    }
    for (const btn of this.container.querySelectorAll('[data-graphics]')) {
      btn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        if (this.callbacks.onGraphicsChange) this.callbacks.onGraphicsChange(btn.dataset.graphics);
        this._syncWorldSettingsUI();
        this.showToast(`Graphics: ${btn.textContent}`);
      });
    }
    for (const btn of this.container.querySelectorAll('[data-lang]')) {
      btn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        this.garageManager.updateSetting('language', btn.dataset.lang);
        if (this.callbacks.onLanguageChange) this.callbacks.onLanguageChange(btn.dataset.lang);
        this._applyLanguage();
        this._syncWorldSettingsUI();
      });
    }
    for (const btn of this.container.querySelectorAll('[data-touch-layout]')) {
      btn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        this.garageManager.updateSetting('touchLayout', btn.dataset.touchLayout);
        this._applyTouchVisibility();
        this._syncWorldSettingsUI();
      });
    }

    // Sensitivity Sliders
    this.elCamSensSlider.addEventListener('input', () => {
      const v = Number(this.elCamSensSlider.value) / 100;
      this.garageManager.updateSetting('cameraSensitivity', v);
      if (this.callbacks.onCameraSensChange) this.callbacks.onCameraSensChange(v);
      this._syncWorldSettingsUI();
    });
    this.elSteerSensSlider.addEventListener('input', () => {
      const v = Number(this.elSteerSensSlider.value) / 100;
      this.garageManager.updateSetting('steeringSensitivity', v);
      if (this.callbacks.onSteerSensChange) this.callbacks.onSteerSensChange(v);
      this._syncWorldSettingsUI();
    });

    // Cloud Save & Leaderboard inside Settings
    this.btnCloudAuth.addEventListener('click', async () => {
      this.soundManager.playChime('click');
      if (this.firebaseManager.user) {
        await this.firebaseManager.signOut();
        this.showToast('Signed out');
      } else {
        const res = await this.firebaseManager.signInWithGoogle(this.playerManager.profile.name);
        if (res.ok) {
          this.showToast(res.mode === 'online' ? 'Signed in with Google!' : 'Local profile linked (offline)');
          if (this.callbacks.onCloudSync) await this.callbacks.onCloudSync();
        } else {
          this.showToast(res.reason || 'Sign-in failed');
        }
      }
      this._syncCloudUI();
    });
    this.container.querySelector('#btn-cloud-sync').addEventListener('click', async () => {
      this.soundManager.playChime('click');
      if (this.callbacks.onCloudSync) {
        const res = await this.callbacks.onCloudSync();
        this.showToast(res?.mode === 'cloud' ? 'Synced to Firebase Cloud!' : 'Saved locally (offline)');
      }
      this._syncCloudUI();
    });
    this.container.querySelector('#btn-settings-lb').addEventListener('click', () => {
      this.closePauseModal();
      this.openLeaderboardModal();
    });

    const closePause = () => {
      if (this.elPauseDialog.open) this.elPauseDialog.close();
    };
    this.container.querySelector('#btn-dialog-close').addEventListener('click', closePause);
    this.container.querySelector('#btn-pause-resume').addEventListener('click', closePause);
    this.container.querySelector('#btn-pause-modes').addEventListener('click', () => {
      closePause();
      this.openModeModal();
    });
    this.container.querySelector('#btn-pause-garage').addEventListener('click', () => {
      closePause();
      if (this.callbacks.onOpenGarage) this.callbacks.onOpenGarage();
    });
    this.container.querySelector('#btn-pause-refuel').addEventListener('click', () => {
      this.soundManager.playChime('upgrade');
      if (this.callbacks.onRefuel) this.callbacks.onRefuel();
      this.showToast('Tank refueled!');
      closePause();
    });
    this.container.querySelector('#btn-pause-repair').addEventListener('click', () => {
      this.soundManager.playChime('upgrade');
      if (this.callbacks.onRepair) this.callbacks.onRepair();
      this.showToast('Jeep repaired!');
      closePause();
    });
    this.container.querySelector('#btn-pause-restart').addEventListener('click', () => {
      this.soundManager.playChime('click');
      closePause();
      if (this.callbacks.onRestartRun) this.callbacks.onRestartRun();
      this.showToast('Restarted!');
    });
    this.container.querySelector('#btn-pause-menu').addEventListener('click', () => {
      this.soundManager.playChime('click');
      closePause();
      if (this.callbacks.onOpenMenu) this.callbacks.onOpenMenu();
    });

    this.elPauseDialog.addEventListener('close', () => {
      this.elPauseDialog.returnValue = '';
      if (this.callbacks.onPauseClosed) this.callbacks.onPauseClosed();
    });

    this.elMusicSlider.addEventListener('input', () => {
      const val = Number(this.elMusicSlider.value);
      this.soundManager.unlock();
      this.soundManager.setMusicVolume(val / 100);
      this.garageManager.updateSetting('musicVolume', val / 100);
      this._syncAudioControls();
    });
    this.elVolumeSlider.addEventListener('input', () => {
      const val = Number(this.elVolumeSlider.value);
      this.soundManager.unlock();
      this.soundManager.setSfxVolume(val / 100);
      this.garageManager.updateSetting('sfxVolume', val / 100);
      this._syncAudioControls();
    });
    this.elDialogMuteBtn.addEventListener('click', () => {
      this.soundManager.unlock();
      if (this.callbacks.onToggleMute) this.callbacks.onToggleMute();
    });

    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-left'), 'left');
    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-right'), 'right');
    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-gas'), 'gas');
    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-brake'), 'brake');
    this.inputManager.bindTouchButton(this.container.querySelector('#touch-btn-handbrake'), 'handbrake');
  }

  _applyLanguage() {
    for (const el of this.container.querySelectorAll('[data-i18n]')) {
      el.textContent = this._t(el.dataset.i18n);
    }
    if (this.elPauseTitle) {
      this.elPauseTitle.textContent = this._settingsFromMenu ? this._t('settings') : this._t('paused');
    }
    this._syncCloudUI();
  }

  _syncCloudUI() {
    if (!this.firebaseManager) return;
    const u = this.firebaseManager.user;
    if (u) {
      this.elCloudStatus.textContent = u.isLocal ? `Local: ${u.displayName}` : `Cloud: ${u.displayName}`;
      this.btnCloudAuth.textContent = this._t('signOut');
    } else {
      this.elCloudStatus.textContent = this.firebaseManager.online ? 'Ready to Sign In' : 'Offline (localStorage)';
      this.btnCloudAuth.textContent = this._t('signInGoogle');
    }
  }

  syncCloudUI() {
    this._syncCloudUI();
  }

  async openLeaderboardModal() {
    await this._renderLeaderboardRows();
    if (!this.elLbDialog.open) this.elLbDialog.showModal();
  }

  async _renderLeaderboardRows() {
    const sortBy = this.activeLeaderboardTab;
    const { source, rows, playerUid } = await this.firebaseManager.getLeaderboard(
      sortBy,
      this.playerManager.profile
    );
    this.elLbSource.textContent =
      source === 'cloud'
        ? '🌐 Live Firebase Cloud Leaderboard'
        : '📱 Offline Leaderboard (Connect Firebase in firebaseConfig.js for global sync)';

    this.elLbContent.innerHTML = `
      <div class="lb-table">
        ${rows.map((r, i) => {
          const isSelf = r.isSelf || r.uid === playerUid;
          const metric =
            sortBy === 'time'
              ? typeof r.bestTimeChallengeSec === 'number'
                ? `${r.bestTimeChallengeSec}s`
                : '—'
              : `${r.xp || 0} XP`;
          return `
            <div class="lb-row ${isSelf ? 'is-self' : ''}">
              <span class="lb-rank">#${i + 1}</span>
              <div class="lb-driver">
                <strong>${r.name || 'Driver'}${isSelf ? ' (You)' : ''}</strong>
                <small>Lv.${r.level || 1} · ${r.missionsCompleted || 0} Deliveries</small>
              </div>
              <span class="lb-score">${metric}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  openBriefingModal(def, onStart) {
    const b = def.briefing;
    this.elBriefingContent.innerHTML = `
      <div class="briefing-hero">
        <div class="briefing-meta-row">
          <span class="mode-badge">LEVEL ${def.level}</span>
          <span class="stat-chip">${def.difficulty}</span>
          <span class="stat-chip">${def.missionType}</span>
          <span class="stat-chip">⏱ ${def.targetPlaytime}</span>
        </div>
        <h2 class="briefing-title">${def.title}</h2>
        <div class="briefing-speaker">${b.speaker}</div>
        <p class="briefing-story">"${b.story}"</p>
      </div>
      <div class="briefing-box">
        <strong>CARGO:</strong> ${b.cargo}<br/>
        <strong>REWARDS:</strong> ${b.rewards}
      </div>
      <ol class="briefing-stages">
        ${b.stages.map((s) => `<li>${s}</li>`).join('')}
      </ol>
      <div class="briefing-controls-hint">
        <strong>PC:</strong> WASD/Arrows · Space HB · H Horn · E/F Load Cargo · C Cam · R Reset · Esc Pause<br/>
        <strong>Mobile:</strong> Left/Right Steer · Gas/Brake/Reverse · HB · Horn · Cam · Pause
      </div>
    `;
    const btn = this.btnBriefingStart;
    const handler = () => {
      btn.removeEventListener('click', handler);
      if (this.elBriefingDialog.open) this.elBriefingDialog.close();
      if (onStart) onStart();
    };
    btn.addEventListener('click', handler);
    if (!this.elBriefingDialog.open) this.elBriefingDialog.showModal();
  }

  showNpcMessage(speaker, message) {
    if (!this.elNpcBanner) return;
    this.elNpcSpeaker.textContent = speaker;
    this.elNpcMessage.textContent = message;
    this.elNpcBanner.classList.add('is-visible');
    if (this._npcTimer) clearTimeout(this._npcTimer);
    this._npcTimer = setTimeout(() => {
      this.elNpcBanner.classList.remove('is-visible');
    }, 5200);
  }

  _getLatestSavedCheckpoint() {
    const keys = [
      'offroad_adventure_3d_level1_progress_v1',
      'offroad_adventure_3d_level2_progress_v1',
      'offroad_adventure_3d_level3_progress_v1',
    ];
    let best = null;
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const s = JSON.parse(raw);
        if (s && s.checkpointIndex >= 1 && (!best || (s.savedAt || 0) >= (best.savedAt || 0))) {
          best = s;
        }
      } catch {}
    }
    return best || this.missionManager?.getSavedProgress?.() || null;
  }

  openModeModal() {
    const p = this.playerManager.getSummary();
    const saved = this._getLatestSavedCheckpoint();
    this.elModeContent.innerHTML = `
      ${saved ? `
        <div class="mode-section-label">SAVED CHECKPOINT</div>
        <div class="mode-alt-grid" style="margin-bottom:10px">
          <button type="button" id="btn-mode-resume" class="mode-card">
            <div class="mode-card-top">
              <div><strong>Continue Level ${saved.level || 1} · Stage ${saved.stage}/6 (${(saved.km || 0).toFixed(1)} km)</strong><small>Last reached: ${saved.label}</small></div>
              <span class="mode-badge">RESUME</span>
            </div>
          </button>
        </div>
      ` : ''}
      <div class="mode-section-label">CAMPAIGN LEVELS</div>
      <div class="career-grid">
        ${CAREER_LEVELS.map((lvl) => {
          const unlocked = lvl.level <= p.unlockedCareerLevel;
          const completed = p.completedLevels.includes(lvl.level);
          const bestCargo = p.bestCargoByLevel?.[lvl.level];
          const badge = completed
            ? 'DONE'
            : unlocked
            ? lvl.comingSoon
              ? 'UNLOCKED · SOON'
              : 'UNLOCKED'
            : 'LOCKED';
          const isSavedThis = saved && Number(saved.level || 1) === lvl.level;
          return `
            <button type="button" class="mode-card ${unlocked ? '' : 'is-locked'} ${completed ? 'is-done' : ''}" data-career-level="${lvl.level}" ${unlocked ? '' : 'disabled'}>
              <div class="mode-card-top">
                <div><strong>Level ${lvl.level} – ${lvl.title}</strong><small>${isSavedThis ? 'Starts fresh from Stage 1' : lvl.subtitle}</small></div>
                <span class="mode-badge ${completed ? 'is-done' : unlocked ? '' : 'is-locked'}">${badge}</span>
              </div>
              <div class="mode-card-meta">
                <span>${lvl.difficulty}</span>
                <span>${lvl.missionType}</span>
                <span>⏱ ${lvl.targetPlaytime}</span>
                <span>🪙 +${lvl.rewards.coins}</span>
                <span>⭐ +${lvl.rewards.xp} XP</span>
                ${bestCargo !== undefined ? `<span>📦 ${bestCargo}%</span>` : ''}
              </div>
            </button>
          `;
        }).join('')}
      </div>

      <div class="mode-section-label">EXPLORATION</div>
      <div class="mode-alt-grid">
        <button type="button" id="btn-start-free" class="mode-card">
          <div class="mode-card-top">
            <div><strong>${FREE_DRIVE_DEF.title}</strong><small>${FREE_DRIVE_DEF.subtitle}</small></div>
            <span class="mode-badge">ROAM</span>
          </div>
        </button>
      </div>
    `;

    const resumeBtn = this.elModeContent.querySelector('#btn-mode-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        this.soundManager.playChime('click');
        if (this.elModeDialog.open) this.elModeDialog.close();
        if (this.callbacks.onContinueCampaign) this.callbacks.onContinueCampaign();
      });
    }
    for (const btn of this.elModeContent.querySelectorAll('[data-career-level]')) {
      btn.addEventListener('click', () => {
        const lvl = Number(btn.dataset.careerLevel);
        this.soundManager.playChime('click');
        if (this.elModeDialog.open) this.elModeDialog.close();
        if (this.callbacks.onSelectCareer) this.callbacks.onSelectCareer(lvl);
      });
    }
    this.elModeContent.querySelector('#btn-start-free').addEventListener('click', () => {
      this.soundManager.playChime('click');
      if (this.elModeDialog.open) this.elModeDialog.close();
      if (this.callbacks.onSelectFreeDrive) this.callbacks.onSelectFreeDrive();
    });

    if (!this.elModeDialog.open) this.elModeDialog.showModal();
  }

  openProfileModal() {
    const p = this.playerManager.getSummary();
    const bestOverall = Object.values(p.bestCargoByLevel || {}).reduce(
      (max, v) => (typeof v === 'number' && v > max ? v : max),
      -1
    );
    this.elProfileContent.innerHTML = `
      <div class="profile-hero">
        <div class="profile-level-badge">LV ${p.level}</div>
        <div class="profile-identity">
          <label for="profile-name-input" class="settings-label">Driver Name</label>
          <div class="profile-name-row">
            <input id="profile-name-input" type="text" maxlength="24" value="${p.name.replace(/"/g, '&quot;')}" class="profile-input" />
            <button id="btn-save-name" type="button" class="opt-chip is-selected">Save</button>
          </div>
          <div class="xp-bar-row">
            <div class="vital-track"><div class="vital-fill is-xp" style="width:${p.xpPct}%"></div></div>
            <span class="xp-text">${p.xp} / ${p.nextXp} XP</span>
          </div>
        </div>
      </div>

      <div class="profile-stats-grid">
        <div class="pstat-card"><span>Distance</span><strong>${this._formatDistance(p.totalDistanceM)}</strong></div>
        <div class="pstat-card"><span>Deliveries</span><strong>${p.missionsCompleted}</strong></div>
        <div class="pstat-card"><span>Unlocked</span><strong>Lv. ${p.unlockedCareerLevel}/3</strong></div>
        <div class="pstat-card"><span>Best Cargo</span><strong>${bestOverall >= 0 ? `${bestOverall}%` : '—'}</strong></div>
      </div>

      <div class="mode-section-label">ACHIEVEMENTS (${p.achievements.length}/${p.achievementsList.length})</div>
      <div class="achievements-grid">
        ${p.achievementsList.map((a) => `
          <div class="ach-card ${a.unlocked ? 'is-unlocked' : ''}">
            <span class="ach-icon">${a.icon}</span>
            <div class="ach-info"><strong>${a.name}</strong><small>${a.desc}</small></div>
            <span class="ach-xp">+${a.xp}</span>
          </div>
        `).join('')}
      </div>
    `;

    this.elProfileContent.querySelector('#btn-save-name').addEventListener('click', () => {
      const val = this.elProfileContent.querySelector('#profile-name-input').value;
      this.playerManager.setName(val);
      this.soundManager.playChime('upgrade');
      this.syncProfileBadge();
      this.showToast('Driver name saved!');
    });

    if (!this.elProfileDialog.open) this.elProfileDialog.showModal();
  }

  openResultModal(result) {
    const isWin = result.status === 'completed';
    const isOutOfRoad = result.code === 'out_of_road' || result.code === 'cargo_destroyed';
    this.elResultTitle.textContent = isWin
      ? 'MISSION COMPLETED!'
      : result.failTitle || 'MISSION FAILED';
    this.elResultTitle.style.color = isWin ? '#5eead4' : '#fca5a5';

    this.elResultContent.innerHTML = isWin
      ? `
        <div class="result-subtitle">${result.title} — Cargo Delivered!</div>
        <div class="profile-stats-grid">
          <div class="pstat-card"><span>Time</span><strong>${formatClock(result.elapsedSec)}</strong></div>
          <div class="pstat-card"><span>Coins</span><strong>🪙 +${result.coinReward}</strong></div>
          <div class="pstat-card"><span>XP Earned</span><strong>+${result.xpReward} XP</strong></div>
          <div class="pstat-card"><span>Cargo</span><strong>${result.cargoIntegrity}%</strong></div>
        </div>
        ${result.unlockedLevel2 ? '<div class="result-unlock-banner">🔓 Level 2: Desert Canyon Rescue Unlocked &amp; Saved!</div>' : ''}
        ${result.unlockedLevel3 ? '<div class="result-unlock-banner">🔓 Level 3: Jungle River Expedition Unlocked &amp; Saved!</div>' : ''}
      `
      : `
        <div class="result-subtitle">${result.title} (Stage ${result.stage || 1}/6)</div>
        <p class="result-fail-reason">${result.reason}</p>
        <div class="profile-stats-grid">
          <div class="pstat-card"><span>Time</span><strong>${formatClock(result.elapsedSec)}</strong></div>
          <div class="pstat-card"><span>Cargo</span><strong>${result.cargoIntegrity ?? 100}%</strong></div>
        </div>
      `;

    const saved = !isWin ? this.missionManager?.getSavedProgress?.() : null;
    this.elResultActions.innerHTML = isOutOfRoad
      ? `
      <button id="btn-result-resume" type="button" class="menu-btn menu-btn-primary">${saved ? `Retry from Checkpoint (Stage ${saved.stage} · ${(saved.km || 0).toFixed(1)} km)` : 'Retry from Checkpoint'}</button>
      ${saved ? '<button id="btn-result-retry" type="button" class="menu-btn">Restart Level</button>' : ''}
      <button id="btn-result-modes" type="button" class="menu-btn">Level Select</button>
      <button id="btn-result-menu" type="button" class="menu-btn menu-btn-subtle">Main Menu</button>
    `
      : saved
      ? `
      <button id="btn-result-resume" type="button" class="menu-btn menu-btn-primary">Resume Stage ${saved.stage} (${(saved.km || 0).toFixed(1)} km)</button>
      <button id="btn-result-retry" type="button" class="menu-btn">Restart Stage 1</button>
      <button id="btn-result-modes" type="button" class="menu-btn">Level Select</button>
      <button id="btn-result-menu" type="button" class="menu-btn menu-btn-subtle">Main Menu</button>
    `
      : `
      <button id="btn-result-retry" type="button" class="menu-btn menu-btn-primary">${isWin ? 'Play Again' : `Retry Level ${result.level || 1}`}</button>
      <button id="btn-result-modes" type="button" class="menu-btn">Level Select</button>
      <button id="btn-result-menu" type="button" class="menu-btn menu-btn-subtle">Main Menu</button>
    `;

    const closeRes = () => { if (this.elResultDialog.open) this.elResultDialog.close(); };
    const resumeBtn = this.elResultActions.querySelector('#btn-result-resume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', () => {
        closeRes();
        if (this.callbacks.onContinueCampaign) this.callbacks.onContinueCampaign();
      });
    }
    const retryBtn = this.elResultActions.querySelector('#btn-result-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        closeRes();
        if (this.callbacks.onRestartRun) this.callbacks.onRestartRun();
      });
    }
    this.elResultActions.querySelector('#btn-result-modes').addEventListener('click', () => {
      closeRes();
      this.openModeModal();
    });
    this.elResultActions.querySelector('#btn-result-menu').addEventListener('click', () => {
      closeRes();
      if (this.callbacks.onOpenMenu) this.callbacks.onOpenMenu();
    });

    if (!this.elResultDialog.open) this.elResultDialog.showModal();
  }

  syncProfileBadge() {
    const p = this.playerManager.getSummary();
    if (this.elMenuPlayerLvl) this.elMenuPlayerLvl.textContent = String(p.level);
    if (this.elMenuPlayerName) this.elMenuPlayerName.textContent = p.name;
    if (this.btnMenuContinue) {
      const saved = this._getLatestSavedCheckpoint();
      if (saved && saved.checkpointIndex >= 1) {
        this.btnMenuContinue.style.display = 'block';
        const span = this.btnMenuContinue.querySelector('span');
        if (span) {
          span.textContent = `CONTINUE · LV.${saved.level || 1} STAGE ${saved.stage} (${(saved.km || 0).toFixed(1)} km)`;
        }
      } else {
        this.btnMenuContinue.style.display = 'none';
      }
    }
  }

  _syncWorldSettingsUI() {
    const s = this.garageManager.save.settings;
    for (const btn of this.container.querySelectorAll('[data-time]')) {
      btn.classList.toggle('is-selected', btn.dataset.time === s.timeMode);
    }
    for (const btn of this.container.querySelectorAll('[data-weather]')) {
      btn.classList.toggle('is-selected', btn.dataset.weather === s.weather);
    }
    for (const btn of this.container.querySelectorAll('[data-graphics]')) {
      btn.classList.toggle('is-selected', btn.dataset.graphics === s.graphics);
    }
    for (const btn of this.container.querySelectorAll('[data-lang]')) {
      btn.classList.toggle('is-selected', btn.dataset.lang === (s.language || 'en'));
    }
    for (const btn of this.container.querySelectorAll('[data-touch-layout]')) {
      btn.classList.toggle('is-selected', btn.dataset.touchLayout === (s.touchLayout || 'buttons'));
    }

    const camS = s.cameraSensitivity ?? 1.0;
    this.elCamSensSlider.value = String(Math.round(camS * 100));
    this.elCamSensSlider.style.setProperty('--attr-min', '40');
    this.elCamSensSlider.style.setProperty('--attr-max', '200');
    this.elCamSensSlider.style.setProperty('--control-value', this.elCamSensSlider.value);
    this.elCamSensReadout.textContent = `${camS.toFixed(1)}×`;

    const steerS = s.steeringSensitivity ?? 1.0;
    this.elSteerSensSlider.value = String(Math.round(steerS * 100));
    this.elSteerSensSlider.style.setProperty('--attr-min', '50');
    this.elSteerSensSlider.style.setProperty('--attr-max', '160');
    this.elSteerSensSlider.style.setProperty('--control-value', this.elSteerSensSlider.value);
    this.elSteerSensReadout.textContent = `${steerS.toFixed(1)}×`;
  }

  _syncAudioControls() {
    const musicPct = Math.round((this.soundManager.musicVolume ?? 0.45) * 100);
    const sfxPct = Math.round((this.soundManager.sfxVolume ?? 0.78) * 100);
    const muted = this.soundManager.muted;

    if (this.elMusicSlider) {
      this.elMusicSlider.value = String(musicPct);
      this.elMusicSlider.style.setProperty('--attr-min', '0');
      this.elMusicSlider.style.setProperty('--attr-max', '100');
      this.elMusicSlider.style.setProperty('--control-value', String(musicPct));
      this.elMusicReadout.textContent = muted ? 'Muted' : `${musicPct}%`;
    }

    this.elVolumeSlider.value = String(sfxPct);
    this.elVolumeSlider.style.setProperty('--attr-min', '0');
    this.elVolumeSlider.style.setProperty('--attr-max', '100');
    this.elVolumeSlider.style.setProperty('--control-value', String(sfxPct));
    this.elVolumeSlider.setAttribute('aria-valuetext', `${sfxPct}%`);
    this.elVolumeReadout.textContent = muted ? 'Muted' : `${sfxPct}%`;

    this.btnMute.setAttribute('aria-pressed', String(muted));
    this.btnMute.classList.toggle('is-muted', muted);
    this.elIconSoundOn.style.display = muted ? 'none' : '';
    this.elIconSoundOff.style.display = muted ? '' : 'none';

    this.elDialogMuteBtn.setAttribute('aria-pressed', String(muted));
    this.elDialogMuteBtn.textContent = muted ? this._t('unmute') : 'Mute All Audio';
  }

  syncAudioUI() {
    this._syncAudioControls();
  }

  _applyTouchVisibility() {
    const showTouch = this.inputManager.isTouchDevice || this.forceTouchVisible;
    const isWheel = (this.garageManager.save.settings.touchLayout || 'buttons') === 'wheel';
    this.elTouchLeft.classList.toggle('is-visible', showTouch);
    this.elTouchRight.classList.toggle('is-visible', showTouch);
    this.elTouchButtonsSteer.style.display = isWheel ? 'none' : 'flex';
    this.elVirtualWheelWrap.style.display = isWheel ? 'flex' : 'none';
    this.elDesktopHints.classList.toggle('is-hidden', showTouch);
  }

  setScreenMode(mode) {
    this.mode = mode;
    this.container.dataset.mode = mode;
    this.elMenuOverlay.classList.toggle('is-open', mode === 'menu');
    this.elGarageOverlay.classList.toggle('is-open', mode === 'garage');
    this.elDrivingHud.classList.toggle('is-open', mode === 'playing' || mode === 'paused');

    if (mode === 'menu' || mode === 'garage') {
      this.syncGarageSummary();
      this.syncProfileBadge();
    }
    if (mode === 'garage') this.renderGaragePanel();
  }

  openPauseModal() {
    this._settingsFromMenu = false;
    this.elPauseTitle.textContent = this._t('paused');
    this.elPauseActions.style.display = 'grid';
    this._syncAudioControls();
    this._syncWorldSettingsUI();
    this._syncCloudUI();
    if (!this.elPauseDialog.open) this.elPauseDialog.showModal();
  }

  openSettingsModal(fromMenu = false) {
    this._settingsFromMenu = Boolean(fromMenu);
    this.elPauseTitle.textContent = fromMenu ? this._t('settings') : this._t('paused');
    this.elPauseActions.style.display = fromMenu ? 'none' : 'grid';
    this._syncAudioControls();
    this._syncWorldSettingsUI();
    this._syncCloudUI();
    if (!this.elPauseDialog.open) this.elPauseDialog.showModal();
  }

  closePauseModal() {
    if (this.elPauseDialog.open) this.elPauseDialog.close();
  }

  syncGarageSummary() {
    const cfg = this.garageManager.getConfig();
    this.elMenuCoins.textContent = String(cfg.coins);
    this.elGarageCoins.textContent = String(cfg.coins);
    this.elHudCoins.textContent = String(cfg.coins);
  }

  renderGaragePanel() {
    const cfg = this.garageManager.getConfig();
    this.elGarageCoins.textContent = String(cfg.coins);

    if (this.activeGarageTab === 'vehicles') {
      const renderStat = (label, val) => `<div class="vstat-row"><span>${label}</span><div class="vstat-track"><div class="vstat-fill" style="width:${val}%"></div></div></div>`;
      const customGlbName = this.callbacks.getCustomGlbName ? this.callbacks.getCustomGlbName() : '';
      this.elGarageContent.innerHTML = `
        <div class="vehicle-list">
          ${VEHICLE_MODELS.map((v) => {
            const owned = cfg.ownedVehicles.includes(v.id);
            const active = cfg.vehicle.id === v.id;
            const status = active ? 'EQUIPPED' : owned ? 'EQUIP' : `🪙 ${v.cost}`;
            return `
              <button type="button" class="vehicle-card ${active ? 'is-selected' : ''}" data-vehicle="${v.id}">
                <div class="vehicle-card-top">
                  <div><strong>${v.name}</strong><small>${v.tagline}</small></div>
                  <span class="wheel-badge ${active ? 'is-equipped' : ''}">${status}</span>
                </div>
                <div class="vehicle-stats">
                  ${renderStat('PWR', v.stats.power)}
                  ${renderStat('GRP', v.stats.grip)}
                  ${renderStat('ARM', v.stats.armor)}
                  ${renderStat('FUEL', v.stats.fuel)}
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="glb-upload-panel">
          <div class="glb-upload-head">
            <strong>Custom 3D Model (.GLB / .GLTF)</strong>
            <small>${customGlbName ? `Active: ${customGlbName}` : 'Auto-detects wheels, scale & clearcoat PBR'}</small>
          </div>
          <div class="glb-upload-actions">
            <input id="glb-file-input" type="file" accept=".glb,.gltf" hidden />
            <button id="btn-upload-glb" type="button" class="glb-upload-btn">📦 Load Custom .GLB Model</button>
            ${customGlbName ? '<button id="btn-reset-glb" type="button" class="glb-reset-btn">Reset</button>' : ''}
          </div>
        </div>
      `;
      for (const btn of this.elGarageContent.querySelectorAll('[data-vehicle]')) {
        btn.addEventListener('click', () => {
          const res = this.garageManager.selectOrBuyVehicle(btn.dataset.vehicle);
          if (res.ok) {
            this.soundManager.playChime(res.purchased ? 'upgrade' : 'click');
            this.showToast(res.purchased ? 'New vehicle unlocked!' : 'Vehicle equipped!');
            this.renderGaragePanel();
            this.syncGarageSummary();
          } else this.showToast(res.reason);
        });
      }

      const fileInput = this.elGarageContent.querySelector('#glb-file-input');
      const uploadBtn = this.elGarageContent.querySelector('#btn-upload-glb');
      const resetGlbBtn = this.elGarageContent.querySelector('#btn-reset-glb');
      if (uploadBtn && fileInput) {
        uploadBtn.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', async () => {
          const file = fileInput.files?.[0];
          if (!file || !this.callbacks.onLoadCustomGlb) return;
          this.showToast('Loading custom 3D model...');
          try {
            const res = await this.callbacks.onLoadCustomGlb(file);
            if (res?.ok) {
              this.soundManager.playChime('upgrade');
              this.showToast(`Loaded ${res.name} (${res.wheelsDetected} wheels detected)`);
              this.renderGaragePanel();
            } else {
              this.showToast(res?.reason || 'Failed to load .glb model');
            }
          } catch {
            this.showToast('Invalid .glb / .gltf file');
          } finally {
            fileInput.value = '';
          }
        });
      }
      if (resetGlbBtn && this.callbacks.onClearCustomGlb) {
        resetGlbBtn.addEventListener('click', () => {
          this.callbacks.onClearCustomGlb();
          this.soundManager.playChime('click');
          this.showToast('Restored default 3D model');
          this.renderGaragePanel();
        });
      }
    } else if (this.activeGarageTab === 'paint') {
      this.elGarageContent.innerHTML = `
        <div class="swatch-grid">
          ${PAINT_COLORS.map((p) => {
            const owned = cfg.ownedPaints.includes(p.id);
            const active = cfg.paint.id === p.id;
            const status = active ? 'EQUIPPED' : owned ? 'OWNED' : `🪙 ${p.cost}`;
            return `
              <button type="button" class="garage-swatch ${active ? 'is-selected' : ''}" data-paint="${p.id}">
                <span class="swatch-dot" style="background:${p.hex}"></span>
                <span class="swatch-name">${p.name}</span>
                <span class="swatch-meta ${active ? 'is-equipped' : ''}">${status}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
      for (const btn of this.elGarageContent.querySelectorAll('[data-paint]')) {
        btn.addEventListener('click', () => {
          const res = this.garageManager.selectOrBuyPaint(btn.dataset.paint);
          if (res.ok) {
            this.soundManager.playChime(res.purchased ? 'upgrade' : 'click');
            this.showToast(res.purchased ? 'New paint unlocked!' : 'Paint equipped!');
            this.renderGaragePanel();
            this.syncGarageSummary();
          } else this.showToast(res.reason);
        });
      }
    } else if (this.activeGarageTab === 'wheels') {
      this.elGarageContent.innerHTML = `
        <div class="wheel-list">
          ${WHEEL_STYLES.map((w) => {
            const owned = cfg.ownedWheels.includes(w.id);
            const active = cfg.wheel.id === w.id;
            const status = active ? 'EQUIPPED' : owned ? 'EQUIP' : `🪙 ${w.cost}`;
            return `
              <button type="button" class="wheel-card ${active ? 'is-selected' : ''}" data-wheel="${w.id}">
                <span class="wheel-preview" style="background:${w.rimColor}; box-shadow: inset 0 0 0 4px ${w.accentColor};"></span>
                <span class="wheel-info"><strong>${w.name}</strong><small>${w.spokes}-Spoke Off-Road</small></span>
                <span class="wheel-badge ${active ? 'is-equipped' : ''}">${status}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
      for (const btn of this.elGarageContent.querySelectorAll('[data-wheel]')) {
        btn.addEventListener('click', () => {
          const res = this.garageManager.selectOrBuyWheel(btn.dataset.wheel);
          if (res.ok) {
            this.soundManager.playChime(res.purchased ? 'upgrade' : 'click');
            this.showToast(res.purchased ? 'New wheels installed!' : 'Wheels equipped!');
            this.renderGaragePanel();
            this.syncGarageSummary();
          } else this.showToast(res.reason);
        });
      }
    } else {
      this.elGarageContent.innerHTML = `
        <div class="upgrade-list">
          ${UPGRADE_DEFS.map((u) => {
            const level = cfg.upgrades[u.key] || 1;
            const cost = this.garageManager.getUpgradeCost(u.key);
            const isMax = cost === null;
            const canAfford = !isMax && cfg.coins >= cost;
            const pips = Array.from({ length: u.maxLevel }, (_, idx) => `<span class="lvl-pip ${idx < level ? 'is-filled' : ''}"></span>`).join('');
            return `
              <div class="upgrade-card">
                <div class="upgrade-info">
                  <div class="upgrade-name-row"><strong>${u.name}</strong><span class="upgrade-lvl">Lv.${level}/${u.maxLevel}</span></div>
                  <small>${u.desc}</small>
                  <div class="lvl-pips">${pips}</div>
                </div>
                <button type="button" class="upgrade-buy-btn ${isMax ? 'is-max' : ''}" data-upgrade="${u.key}" ${isMax || !canAfford ? 'disabled' : ''}>
                  ${isMax ? 'MAX' : `🪙 ${cost}`}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `;
      for (const btn of this.elGarageContent.querySelectorAll('[data-upgrade]')) {
        btn.addEventListener('click', () => {
          const res = this.garageManager.buyUpgrade(btn.dataset.upgrade);
          if (res.ok) {
            this.soundManager.playChime('upgrade');
            this.showToast(`Upgraded to Lv.${res.level}!`);
            this.renderGaragePanel();
            this.syncGarageSummary();
          } else this.showToast(res.reason);
        });
      }
    }
  }

  setCameraLabel(label) {
    this.elCameraLabel.textContent = label;
    this.container.classList.toggle('is-cockpit', label.toUpperCase() === 'COCKPIT');
  }

  setHeadlightsState(isOn) {
    this.btnLights.classList.toggle('is-active', isOn);
    this.btnLights.setAttribute('aria-pressed', String(isOn));
  }

  showToast(message) {
    this.elToast.textContent = message;
    this.elToast.classList.add('is-visible');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.elToast.classList.remove('is-visible');
    }, 2200);
  }

  _formatDistance(meters) {
    if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
    return `${Math.floor(meters)} m`;
  }

  _drawMinimap(vehicle) {
    if (!this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const size = 144;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const radarRange = 300; // 600m diameter zoomed cleanly for 10 km hairpin turns & bridge visibility!
    const scale = (size * 0.5) / radarRange;

    const px = vehicle.chassisBody.position.x;
    const pz = vehicle.chassisBody.position.z;
    const toRadar = (wx, wz) => [cx + (px - wx) * scale, cy + (pz - wz) * scale];

    const mapData = this.terrain?.getMinimapData?.() || {
      theme: 'mountain',
      roadPoints: ROAD_POINTS,
      bridge: WOODEN_BRIDGE,
      fuelStations: FUEL_STATIONS,
      locations: LEVEL1_LOCATIONS,
      patches: MUD_PATCHES,
      getWaterFactor: getWaterChannelFactor,
    };
    const isDesert = mapData.theme === 'desert';
    const isJungle = mapData.theme === 'jungle';

    // Theme-matched radar background
    ctx.fillStyle = isDesert ? '#4a3520' : isJungle ? '#123326' : '#243526';
    ctx.fillRect(0, 0, size, size);

    // Subtle radar grid rings
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.25, 0, Math.PI * 2);
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    // Flowing water (Level 1) or sand dunes/mud patches
    if (mapData.getWaterFactor && !isDesert) {
      for (let x = Math.floor((px - radarRange) / 55) * 55; x <= px + radarRange; x += 55) {
        for (let z = Math.floor((pz - radarRange) / 55) * 55; z <= pz + radarRange; z += 55) {
          if (mapData.getWaterFactor(x, z) > 0.25) {
            const [rx, ry] = toRadar(x, z);
            ctx.fillStyle = 'rgba(41, 148, 184, 0.55)';
            ctx.fillRect(rx - 55 * scale * 0.5, ry - 55 * scale * 0.5, 55 * scale + 1, 55 * scale + 1);
          }
        }
      }
    }
    ctx.fillStyle = isDesert ? 'rgba(218, 165, 92, 0.45)' : 'rgba(92, 56, 26, 0.85)';
    for (const m of mapData.patches || []) {
      if (Math.abs(m.x - px) > radarRange + 25 || Math.abs(m.z - pz) > radarRange + 25) continue;
      const [rx, ry] = toRadar(m.x, m.z);
      ctx.beginPath();
      ctx.arc(rx, ry, Math.max(2.5, (m.rx || 16) * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Continuous winding spline road slice inside radar range
    ctx.strokeStyle = isDesert ? '#f3cfa0' : '#d4b88d';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let drawing = false;
    const pts = mapData.roadPoints || [];
    for (let i = 0; i < pts.length; i += 2) {
      const pt = pts[i];
      if (Math.abs(pt.x - px) < radarRange + 40 && Math.abs(pt.z - pz) < radarRange + 40) {
        const [rx, ry] = toRadar(pt.x, pt.z);
        if (!drawing) { ctx.moveTo(rx, ry); drawing = true; }
        else ctx.lineTo(rx, ry);
      } else {
        drawing = false;
      }
    }
    ctx.stroke();

    // Bridge bar when nearby
    const br = mapData.bridge;
    if (br && Math.abs(br.x - px) < radarRange + 90 && Math.abs(br.z - pz) < radarRange + 90) {
      const [bx, by] = toRadar(br.x, br.z);
      ctx.fillStyle = '#e5a454';
      ctx.fillRect(bx - (br.length * scale) * 0.5, by - 3, br.length * scale, 6);
    }

    // Fuel / Shelter Outposts (red dots)
    for (const fs of mapData.fuelStations || []) {
      if (Math.abs(fs.x - px) > radarRange || Math.abs(fs.z - pz) > radarRange) continue;
      const [fx, fy] = toRadar(fs.x, fs.z);
      ctx.fillStyle = '#f87171';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Named landmark dots when nearby
    const locs = mapData.locations || [];
    const lastId = locs.length > 0 ? locs[locs.length - 1].id : 15;
    for (const loc of locs) {
      if (Math.abs(loc.x - px) > radarRange || Math.abs(loc.z - pz) > radarRange) continue;
      const [lx, ly] = toRadar(loc.x, loc.z);
      ctx.fillStyle = loc.id === 1 ? '#38bdf8' : loc.id === lastId ? '#34d399' : '#fef08a';
      ctx.beginPath();
      ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active checkpoint indicator (clamped to radar edge if far away so you always see direction!)
    const cp = this.missionManager?.getActiveCheckpoint();
    if (cp) {
      let [tx, ty] = toRadar(cp.x, cp.z);
      const dx = tx - cx;
      const dy = ty - cy;
      const d = Math.hypot(dx, dy);
      const maxR = size * 0.44;
      if (d > maxR) {
        tx = cx + (dx / d) * maxR;
        ty = cy + (dy / d) * maxR;
      }
      ctx.save();
      ctx.strokeStyle = cp.isFinal ? 'rgba(52,211,153,0.75)' : 'rgba(251,191,36,0.75)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = cp.isFinal ? '#34d399' : '#fbbf24';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tx, ty, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Player heading triangle at exact radar center
    const f = vehicle._tempForward;
    const angle = Math.atan2(-f.x, -f.z);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#fffaf3';
    ctx.strokeStyle = '#d96c1f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Clean frame border
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  }

  update(vehicle) {
    if (this.mode !== 'playing' && this.mode !== 'paused') return;

    if (vehicle.speedKmh !== this._lastSpeed) {
      this._lastSpeed = vehicle.speedKmh;
      this.elSpeed.textContent = String(vehicle.speedKmh);
    }
    if (vehicle.gear !== this._lastGear) {
      this._lastGear = vehicle.gear;
      this.elGear.textContent = vehicle.gear;
      this.elGear.classList.toggle('is-reverse', vehicle.gear === 'R');
    }
    if (vehicle.zone !== this._lastZone) {
      this._lastZone = vehicle.zone;
      this.elZone.textContent = vehicle.zone;
    }
    if (vehicle.surface !== this._lastSurface) {
      this._lastSurface = vehicle.surface;
      this.elSurface.textContent = vehicle.surface;
      this.elSurface.className = `surface-pill is-${vehicle.surface.toLowerCase()}`;
    }
    if (vehicle.handbrakeActive !== this._lastHandbrake) {
      this._lastHandbrake = vehicle.handbrakeActive;
      this.elHbBadge.classList.toggle('is-active', vehicle.handbrakeActive);
    }

    const rpmPct = Math.min(100, Math.max(vehicle.outOfFuel ? 0 : 8, ((vehicle.rpm - 700) / 5500) * 100));
    this.elRpmFill.style.width = `${rpmPct.toFixed(1)}%`;
    this.elRpmFill.classList.toggle('is-redline', rpmPct > 84);

    if (vehicle.fuelPct !== this._lastFuelPct) {
      this._lastFuelPct = vehicle.fuelPct;
      this.elFuelFill.style.width = `${vehicle.fuelPct}%`;
      this.elFuelVal.textContent = `${vehicle.fuelPct}%`;
      this.elFuelFill.classList.toggle('is-low', vehicle.fuelPct <= 22);
    }

    const dmgPct = Math.round(vehicle.damage);
    if (dmgPct !== this._lastDamagePct) {
      this._lastDamagePct = dmgPct;
      this.elDamageFill.style.width = `${dmgPct}%`;
      this.elDamageVal.textContent = `${dmgPct}%`;
      this.elDamageFill.classList.toggle('is-critical', dmgPct >= 70);
    }

    const distText = this._formatDistance(vehicle.distanceM);
    if (distText !== this._lastDistText) {
      this._lastDistText = distText;
      this.elHudDistance.textContent = distText;
    }

    const coins = Math.floor(this.garageManager.save.coins);
    if (coins !== this._lastCoins) {
      this._lastCoins = coins;
      this.elHudCoins.textContent = String(coins);
    }

    const missionActive = this.missionManager && this.missionManager.status === 'active' && this.missionManager.activeMission;
    this.elMissionHud.classList.toggle('is-visible', Boolean(missionActive));
    if (missionActive) {
      const m = this.missionManager.activeMission;
      const cp = this.missionManager.getActiveCheckpoint();
      this.elMissionTitle.textContent = m.title;
      this.elMissionObjective.textContent = cp ? cp.label : m.objective;
      if (this.elMissionStageBadge) {
        const sName = this.missionManager.getStageName?.() || '';
        this.elMissionStageBadge.textContent = sName
          ? `STAGE ${this.missionManager.stageNumber}/${this.missionManager.totalStages} · ${sName}`
          : `STAGE ${this.missionManager.stageNumber}/${this.missionManager.totalStages}`;
      }

      const tStr = formatClock(this.missionManager.timeRemaining);
      if (tStr !== this._lastTimerText) {
        this._lastTimerText = tStr;
        this.elMissionTimer.textContent = tStr;
        this.elMissionTimer.classList.toggle('is-urgent', this.missionManager.timeRemaining <= 60);
      }

      const cpText = `CP ${this.missionManager.checkpointIndex + 1}/${m.checkpoints.length}`;
      if (cpText !== this._lastCpText) {
        this._lastCpText = cpText;
        this.elMissionCpBadge.textContent = cpText;
      }
      this.elMissionCpDist.textContent = `${Math.round(this.missionManager.distanceToNext)} m`;

      // Rotate relative compass direction arrow toward checkpoint
      if (this.elMissionDirArrow) {
        const deg = -((this.missionManager.directionAngleRad || 0) * 180) / Math.PI;
        this.elMissionDirArrow.style.transform = `rotate(${deg.toFixed(0)}deg)`;
      }

      // Live Cargo status badge
      if (this.elMissionCargoBadge) {
        const cs = this.missionManager.cargoState;
        if (cs === 'loaded') {
          this.elMissionCargoBadge.textContent = `CARGO: ${Math.round(this.missionManager.cargoIntegrity)}%`;
          this.elMissionCargoBadge.className = 'mission-cargo is-loaded';
        } else if (cs === 'delivered') {
          this.elMissionCargoBadge.textContent = 'CARGO: DELIVERED';
          this.elMissionCargoBadge.className = 'mission-cargo is-delivered';
        } else {
          this.elMissionCargoBadge.textContent = 'CARGO: UNLOADED';
          this.elMissionCargoBadge.className = 'mission-cargo is-unloaded';
        }
      }

      // Semantic <progress> Mission Progress bar
      if (this.elMissionProgress) {
        this.elMissionProgress.value = this.missionManager.progressPct || 0;
      }

      // Contextual Load Cargo / Park Holding Progress prompt
      const prompt = this.missionManager.contextPrompt;
      if (prompt) {
        this.elContextPrompt.classList.add('is-visible');
        this.elContextPromptText.textContent = prompt.text;
        if (prompt.actionLabel) {
          this.btnContextAction.style.display = 'inline-flex';
          this.btnContextAction.textContent = prompt.actionLabel;
        } else {
          this.btnContextAction.style.display = 'none';
        }
        if (typeof prompt.progress === 'number') {
          this.elContextProgress.style.display = 'block';
          this.elContextProgress.value = prompt.progress;
        } else {
          this.elContextProgress.style.display = 'none';
        }
      } else {
        this.elContextPrompt.classList.remove('is-visible');
      }
    } else if (this.elContextPrompt) {
      this.elContextPrompt.classList.remove('is-visible');
    }

    if (vehicle.outOfFuel) {
      this.elAlertText.textContent = 'Out of fuel!';
      this.elAlertBanner.classList.add('is-visible');
    } else if (dmgPct >= 90) {
      this.elAlertText.textContent = 'Heavy damage!';
      this.elAlertBanner.classList.add('is-visible');
    } else {
      this.elAlertBanner.classList.remove('is-visible');
    }

    this._drawMinimap(vehicle);
  }

  setFps(fps) {
    if (!this._elFps) {
      this._elFps = this.container.querySelector('#fps-counter');
    }
    if (!this._elFps) return;
    const val = Math.max(1, Math.round(fps));
    this._elFps.textContent = `${val} FPS`;
    this._elFps.classList.toggle('is-good', val >= 50);
    this._elFps.classList.toggle('is-mid', val >= 30 && val < 50);
    this._elFps.classList.toggle('is-low', val < 30);
  }
}

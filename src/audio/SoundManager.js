const AUDIO_PREFS_KEY = 'offroad_adventure_3d_audio_v1';

/**
 * Procedural Web Audio synthesizer generating dynamic Jeep engine rumble/revving,
 * tire skid & wet mud churning sounds, collision impacts, dual-tone Jeep horn,
 * and subtle UI chimes—with zero external audio asset dependencies.
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSubOsc = null;
    this.engineFilter = null;

    this.skidGain = null;
    this.skidFilter = null;
    this.mudGain = null;
    this.mudFilter = null;

    this.hornGain = null;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornActive = false;

    this.initialized = false;
    this.lastImpactTime = 0;

    // Load saved mute/volume preferences
    const saved = this._loadPrefs();
    this.muted = saved.muted;
    this.volume = saved.volume;
  }

  _loadPrefs() {
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          muted: Boolean(parsed.muted),
          volume:
            typeof parsed.volume === 'number'
              ? Math.max(0, Math.min(1, parsed.volume))
              : 0.7,
        };
      }
    } catch {
      // Ignore storage errors in private/restricted contexts
    }
    return { muted: false, volume: 0.7 };
  }

  _savePrefs() {
    try {
      localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({ muted: this.muted, volume: this.volume })
      );
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Creates and starts the Web Audio graph on the first user gesture.
   * Safe to call repeatedly.
   */
  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    // 1. Dynamic 4x4 Engine Synthesizer (sawtooth + square harmonic + deep sub rumble)
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 2.8;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 48;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 96;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'square';
    this.engineSubOsc.frequency.value = 24;

    const osc1Gain = this.ctx.createGain();
    osc1Gain.gain.value = 0.32;
    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.24;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.14;

    this.engineOsc1.connect(osc1Gain).connect(this.engineFilter);
    this.engineOsc2.connect(osc2Gain).connect(this.engineFilter);
    this.engineSubOsc.connect(subGain).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSubOsc.start();

    // 2. Reusable White Noise Buffer for Tire Skid & Mud Churning
    const noiseBuffer = this._createNoiseBuffer(2.0);

    const skidSource = this.ctx.createBufferSource();
    skidSource.buffer = noiseBuffer;
    skidSource.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1200;
    this.skidFilter.Q.value = 3.2;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    skidSource.connect(this.skidFilter).connect(this.skidGain).connect(this.masterGain);
    skidSource.start();

    const mudSource = this.ctx.createBufferSource();
    mudSource.buffer = noiseBuffer;
    mudSource.loop = true;
    this.mudFilter = this.ctx.createBiquadFilter();
    this.mudFilter.type = 'bandpass';
    this.mudFilter.frequency.value = 340;
    this.mudFilter.Q.value = 1.6;
    this.mudGain = this.ctx.createGain();
    this.mudGain.gain.value = 0;
    mudSource.connect(this.mudFilter).connect(this.mudGain).connect(this.masterGain);
    mudSource.start();

    // 2b. Ambient Rain Loop (filtered soft noise scaled by WeatherManager.rainIntensity)
    const rainSource = this.ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'bandpass';
    this.rainFilter.frequency.value = 1650;
    this.rainFilter.Q.value = 0.65;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSource.connect(this.rainFilter).connect(this.rainGain).connect(this.masterGain);
    rainSource.start();

    // 3. Classic Dual-Tone Jeep Horn (F4 + A4 harmony)
    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.value = 0;
    const hornFilter = this.ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.frequency.value = 1900;

    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc1.frequency.value = 349.23; // F4

    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc2.frequency.value = 440.0; // A4

    this.hornOsc1.connect(hornFilter);
    this.hornOsc2.connect(hornFilter);
    hornFilter.connect(this.hornGain).connect(this.masterGain);
    this.hornOsc1.start();
    this.hornOsc2.start();

    this.initialized = true;
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value)));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
    }
    this._applyMasterGain();
    this._savePrefs();
    return this.volume;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyMasterGain();
    this._savePrefs();
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _applyMasterGain() {
    if (!this.initialized || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, now, 0.03);
  }

  /**
   * Updates continuous engine pitch/volume, tire skid noise, and mud squelch each frame.
   */
  update(vehicle, { active = true, throttle = 0, isSkidding = false, rainIntensity = 0 } = {}) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Gentle ambient rain runs in menus too, muted only when master is muted
    if (this.rainGain) {
      const targetRain = rainIntensity > 0.05 ? 0.045 + rainIntensity * 0.095 : 0;
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.25);
    }

    if (!active || vehicle.fuel <= 0.05) {
      // Silence engine smoothly while paused, in menus, or out of fuel
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.skidGain.gain.setTargetAtTime(0, now, 0.05);
      this.mudGain.gain.setTargetAtTime(0, now, 0.05);
      if (this.hornActive) this.setHorn(false);
      return;
    }

    // RPM ranges ~850 idle to 6200 redline
    const rpmNorm = Math.max(0, Math.min(1, (vehicle.rpm - 750) / 5450));
    const gearIndex =
      vehicle.gear === 'R' ? 0.45 : vehicle.gear === 'N' ? 0 : Number(vehicle.gear) * 0.14;
    const baseFreq = 36 + rpmNorm * 88 + gearIndex * 16;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.045);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);

    const filterFreq = 160 + rpmNorm * 620 + throttle * 260;
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.05);

    const engineVol = 0.08 + rpmNorm * 0.11 + throttle * 0.07;
    this.engineGain.gain.setTargetAtTime(engineVol, now, 0.06);

    // Tire skid / gravel drift noise
    const speedNorm = Math.min(1, vehicle.speedKmh / 45);
    const onGround = vehicle.wheelsOnGround > 0;
    const skidVol = onGround && isSkidding ? (0.08 + speedNorm * 0.14) : 0;
    this.skidFilter.frequency.setTargetAtTime(950 + speedNorm * 650, now, 0.05);
    this.skidGain.gain.setTargetAtTime(skidVol, now, 0.05);

    // Mud churning noise
    const mudVol =
      onGround && vehicle.mudFactor > 0.2 && vehicle.speedKmh > 2
        ? vehicle.mudFactor * (0.07 + speedNorm * 0.16)
        : 0;
    this.mudFilter.frequency.setTargetAtTime(240 + speedNorm * 320, now, 0.06);
    this.mudGain.gain.setTargetAtTime(mudVol, now, 0.06);
  }

  /**
   * Plays a crisp water splash burst when entering or plowing through shallow river/lake water.
   */
  playSplash(intensity = 0.5) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const power = Math.max(0.15, Math.min(1, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(0.24);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900 + power * 600, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.16 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now);
  }

  /**
   * Triggers or releases the dual-tone Jeep horn.
   */
  setHorn(pressed) {
    this.unlock();
    this.hornActive = Boolean(pressed);
    if (!this.initialized || !this.hornGain) return;
    const now = this.ctx.currentTime;
    this.hornGain.gain.setTargetAtTime(this.hornActive ? 0.18 : 0, now, 0.015);
  }

  /**
   * Plays a metallic/thud collision impact scaled by impact velocity.
   * @param {number} intensity - Normalized 0..1 impact strength.
   */
  playCollision(intensity = 0.5) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.14) return;
    this.lastImpactTime = now;

    const power = Math.max(0.15, Math.min(1, intensity));

    // Low body thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + power * 45, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(0.32 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);

    // Metallic crunch burst
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this._createNoiseBuffer(0.14);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600 + power * 500;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crunch.connect(filter).connect(nGain).connect(this.masterGain);
    crunch.start(now);
  }

  /**
   * Crisp tactile UI sound for purchases, upgrades, and camera clicks.
   */
  playChime(type = 'click') {
    this.unlock();
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type === 'upgrade' ? 'triangle' : 'sine';

    if (type === 'upgrade') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.06);
      osc.frequency.setValueAtTime(783.99, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'coin') {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.045);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}

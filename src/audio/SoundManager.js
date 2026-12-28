import { WOODEN_BRIDGE, WATERFALL_POS, UPPER_FORD } from '../world/Level1WorldData.js';

const AUDIO_PREFS_KEY = 'offroad_adventure_3d_audio_v2';

/**
 * Procedural Web Audio synthesizer with SEPARATE Music & SFX buses:
 *  - Engine revving/rumble (scales with RPM, gear, Ninja H2R sporty pitch)
 *  - Tire skid/brakes, mud churning, water splash, collisions, dual-tone horn
 *  - Ambient layers: mountain wind, forest birds chirping, flowing river/waterfall roar
 *  - Peaceful acoustic mountain ambient music bed (pentatonic pad + plucked arpeggio)
 *  - Mission start / checkpoint / complete musical stingers
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSubOsc = null;
    this.engineFilter = null;

    this.skidGain = null;
    this.skidFilter = null;
    this.brakeGain = null;
    this.brakeFilter = null;
    this.mudGain = null;
    this.mudFilter = null;
    this.sandGain = null;
    this.sandFilter = null;
    this.rainGain = null;
    this.rainFilter = null;
    this.windGain = null;
    this.windFilter = null;
    this.stormGain = null;
    this.stormFilter = null;
    this.waterGain = null;
    this.waterFilter = null;

    this.hornGain = null;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornActive = false;

    this.initialized = false;
    this.lastImpactTime = 0;
    this._musicTimer = null;
    this._birdTimer = null;
    this._noteIdx = 0;
    this._activeZone = 'VILLAGE';
    this._isDark = false;

    const saved = this._loadPrefs();
    this.muted = saved.muted;
    this.volume = saved.musicVolume; // legacy alias
    this.musicVolume = saved.musicVolume;
    this.sfxVolume = saved.sfxVolume;
  }

  _loadPrefs() {
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return {
          muted: Boolean(p.muted),
          musicVolume: typeof p.musicVolume === 'number' ? Math.max(0, Math.min(1, p.musicVolume)) : 0.45,
          sfxVolume: typeof p.sfxVolume === 'number' ? Math.max(0, Math.min(1, p.sfxVolume)) : 0.78,
        };
      }
    } catch {
      // ignore storage errors
    }
    return { muted: false, musicVolume: 0.45, sfxVolume: 0.78 };
  }

  _savePrefs() {
    try {
      localStorage.setItem(
        AUDIO_PREFS_KEY,
        JSON.stringify({
          muted: this.muted,
          musicVolume: this.musicVolume,
          sfxVolume: this.sfxVolume,
        })
      );
    } catch {
      // ignore
    }
  }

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
    this.masterGain.gain.value = this.muted ? 0 : 1;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    // 1. Engine Synth
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 180;
    this.engineFilter.Q.value = 2.6;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 48;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 96;
    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'square';
    this.engineSubOsc.frequency.value = 24;

    const g1 = this.ctx.createGain(); g1.gain.value = 0.3;
    const g2 = this.ctx.createGain(); g2.gain.value = 0.22;
    const gs = this.ctx.createGain(); gs.gain.value = 0.14;
    this.engineOsc1.connect(g1).connect(this.engineFilter);
    this.engineOsc2.connect(g2).connect(this.engineFilter);
    this.engineSubOsc.connect(gs).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.sfxGain);
    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSubOsc.start();

    // 2. Shared Noise Buffer for Skid, Mud, Rain, Wind & River/Waterfall ambience
    const noiseBuffer = this._createNoiseBuffer(2.5);
    const makeNoiseLoop = (type, freq, q) => {
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = q;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfxGain);
      src.start();
      return { filter, gain };
    };

    ({ filter: this.skidFilter, gain: this.skidGain } = makeNoiseLoop('bandpass', 1200, 3.0));
    ({ filter: this.brakeFilter, gain: this.brakeGain } = makeNoiseLoop('bandpass', 2250, 4.2));
    ({ filter: this.mudFilter, gain: this.mudGain } = makeNoiseLoop('bandpass', 340, 1.5));
    ({ filter: this.sandFilter, gain: this.sandGain } = makeNoiseLoop('bandpass', 880, 0.9));
    ({ filter: this.rainFilter, gain: this.rainGain } = makeNoiseLoop('bandpass', 1650, 0.65));
    ({ filter: this.windFilter, gain: this.windGain } = makeNoiseLoop('lowpass', 420, 0.7));
    ({ filter: this.stormFilter, gain: this.stormGain } = makeNoiseLoop('bandpass', 520, 1.9));
    ({ filter: this.waterFilter, gain: this.waterGain } = makeNoiseLoop('bandpass', 720, 0.55));

    // 3. Dual-Tone Horn (F4 + A4)
    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.value = 0;
    const hornFilter = this.ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.frequency.value = 1900;
    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc1.frequency.value = 349.23;
    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc2.frequency.value = 440.0;
    this.hornOsc1.connect(hornFilter);
    this.hornOsc2.connect(hornFilter);
    hornFilter.connect(this.hornGain).connect(this.sfxGain);
    this.hornOsc1.start();
    this.hornOsc2.start();

    this.initialized = true;
    this._startAmbientSchedulers();
  }

  _startAmbientSchedulers() {
    if (this._musicTimer) clearInterval(this._musicTimer);
    if (this._birdTimer) clearInterval(this._birdTimer);

    // Gentle acoustic mountain pentatonic music bed (C4, D4, E4, G4, A4, C5, D5)
    const melody = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0, 523.25, 440.0, 392.0, 293.66];
    this._musicTimer = setInterval(() => {
      if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted || this.musicVolume < 0.02) {
        return;
      }
      const now = this.ctx.currentTime;
      const freq = melody[this._noteIdx % melody.length];
      this._noteIdx++;

      // Warm plucked note
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.65);
      osc.connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.7);

      // Soft bass root pad every 4th note
      if (this._noteIdx % 4 === 1) {
        const bass = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(freq * 0.5, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.045, now + 0.4);
        bGain.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
        bass.connect(bGain).connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 3.3);
      }
    }, 1150);

    // Cheerful daytime forest/village birds chirping occasionally (Level 1 only, calm weather)
    this._birdTimer = setInterval(() => {
      if (!this.initialized || !this.ctx || this.ctx.state !== 'running' || this.muted || this._isDark || this._isDesert) return;
      if (this._activeZone === 'DUST_STORM') return;
      if (Math.random() > 0.55) return;
      const now = this.ctx.currentTime;
      const base = this._activeZone === 'FOREST' ? 2350 : 1950;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + Math.random() * 500, now);
      osc.frequency.exponentialRampToValueAtTime(base + 780 + Math.random() * 400, now + 0.075);
      osc.frequency.exponentialRampToValueAtTime(base + 220, now + 0.16);
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.19);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.21);
    }, 2400);
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  setMusicVolume(value) {
    this.musicVolume = Math.max(0, Math.min(1, Number(value)));
    this.volume = this.musicVolume;
    if (this.musicVolume > 0 && this.muted) this.muted = false;
    this._applyGains();
    this._savePrefs();
    return this.musicVolume;
  }

  setSfxVolume(value) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(value)));
    if (this.sfxVolume > 0 && this.muted) this.muted = false;
    this._applyGains();
    this._savePrefs();
    return this.sfxVolume;
  }

  setVolume(value) {
    return this.setSfxVolume(value);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyGains();
    this._savePrefs();
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  _applyGains() {
    if (!this.initialized || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.03);
    this.musicGain?.gain.setTargetAtTime(this.musicVolume, now, 0.04);
    this.sfxGain?.gain.setTargetAtTime(this.sfxVolume, now, 0.04);
  }

  update(
    vehicle,
    { active = true, throttle = 0, isSkidding = false, rainIntensity = 0, dustIntensity = 0, isDark = false } = {}
  ) {
    this._activeZone = vehicle?.zone || 'VILLAGE';
    this._isDark = Boolean(isDark);
    const isDesert = vehicle?.terrain?.level === 2;
    this._isDesert = isDesert;
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Ambient Rain
    if (this.rainGain) {
      const targetRain = rainIntensity > 0.05 ? 0.04 + rainIntensity * 0.08 : 0;
      this.rainGain.gain.setTargetAtTime(targetRain, now, 0.25);
    }

    // 2. Mountain / Desert Wind + Swirling Dust Storm layer
    const isStorm = this._activeZone === 'DUST_STORM' || dustIntensity > 0.2;
    if (this.windGain && vehicle?.chassisBody) {
      const alt = Math.max(0, vehicle.chassisBody.position.y);
      const speedWind = Math.min(0.05, vehicle.speedKmh / 2400);
      const windLevel = isStorm
        ? 0.12
        : isDesert
        ? Math.min(0.085, 0.028 + speedWind * 1.1)
        : Math.min(0.07, 0.012 + (alt / 26) * 0.03 + speedWind);
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.35);
      this.windFilter.frequency.setTargetAtTime(
        isStorm
          ? 640 + vehicle.speedKmh * 5
          : isDesert
          ? 380 + Math.sin(now * 0.7) * 85 + vehicle.speedKmh * 3.5
          : 280 + alt * 12 + vehicle.speedKmh * 3,
        now,
        0.35
      );
    }
    if (this.stormGain) {
      const stormLvl = isStorm
        ? Math.max(0.09, Math.min(0.18, 0.09 + dustIntensity * 0.08 + Math.sin(now * 1.3) * 0.025))
        : 0;
      this.stormGain.gain.setTargetAtTime(stormLvl, now, 0.4);
      this.stormFilter.frequency.setTargetAtTime(
        480 + Math.sin(now * 0.9) * 190 + (vehicle?.speedKmh || 0) * 2.5,
        now,
        0.35
      );
    }

    // 3. Flowing River / Waterfall proximity roar (Level 1 & Level 3)
    if (this.waterGain && vehicle?.chassisBody) {
      if (isDesert) {
        this.waterGain.gain.setTargetAtTime(0, now, 0.25);
      } else {
        const px = vehicle.chassisBody.position.x;
        const pz = vehicle.chassisBody.position.z;
        const landmarks = vehicle.terrain?.getSoundLandmarks?.();
        let closest;
        if (Array.isArray(landmarks) && landmarks.length > 0) {
          closest = Infinity;
          for (const lm of landmarks) {
            const d = Math.hypot(px - lm.x, pz - lm.z) * (lm.weight || 1);
            if (d < closest) closest = d;
          }
        } else {
          const dBridge = Math.hypot(px - WOODEN_BRIDGE.x, pz - WOODEN_BRIDGE.z);
          const dWf = Math.hypot(px - WATERFALL_POS.x, pz - WATERFALL_POS.z);
          const dFord = Math.hypot(px - UPPER_FORD.x, pz - UPPER_FORD.z);
          closest = Math.min(dBridge, dWf * 0.7, dFord);
        }
        const prox = Math.max(0, 1 - closest / 200);
        this.waterGain.gain.setTargetAtTime(prox * prox * 0.1, now, 0.25);
      }
    }

    if (!active || vehicle.fuel <= 0.05) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.skidGain.gain.setTargetAtTime(0, now, 0.05);
      this.brakeGain?.gain.setTargetAtTime(0, now, 0.05);
      this.mudGain.gain.setTargetAtTime(0, now, 0.05);
      this.sandGain?.gain.setTargetAtTime(0, now, 0.05);
      if (this.hornActive) this.setHorn(false);
      return;
    }

    const isBike = vehicle.vehicleModelId === 'expedition';
    const rpmNorm = Math.max(0, Math.min(1, (vehicle.rpm - 750) / (isBike ? 7800 : 5450)));
    const gearIdx =
      vehicle.gear === 'R' ? 0.4 : vehicle.gear === 'N' ? 0 : Number(vehicle.gear) * 0.12;
    const baseFreq = (isBike ? 64 : 36) + rpmNorm * (isBike ? 155 : 88) + gearIdx * 18;

    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * (isBike ? 1.5 : 1.99), now, 0.045);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(160 + rpmNorm * 680 + throttle * 260, now, 0.05);
    this.engineGain.gain.setTargetAtTime(0.08 + rpmNorm * 0.11 + throttle * 0.07, now, 0.06);

    const speedNorm = Math.min(1, vehicle.speedKmh / 65);
    const onGround = vehicle.wheelsOnGround > 0;
    this.skidFilter.frequency.setTargetAtTime(950 + speedNorm * 650, now, 0.05);
    this.skidGain.gain.setTargetAtTime(onGround && isSkidding ? 0.08 + speedNorm * 0.14 : 0, now, 0.05);

    // Dedicated Brake Pad / Tire Deceleration Hiss
    if (this.brakeGain) {
      const brakingHard = onGround && vehicle.isBraking && vehicle.speedKmh > 6;
      this.brakeFilter.frequency.setTargetAtTime(1850 + speedNorm * 900, now, 0.04);
      this.brakeGain.gain.setTargetAtTime(brakingHard ? 0.038 + speedNorm * 0.065 : 0, now, 0.04);
    }

    // Mud Churning
    const mudVol =
      onGround && vehicle.mudFactor > 0.2 && vehicle.speedKmh > 2
        ? vehicle.mudFactor * (0.07 + speedNorm * 0.16)
        : 0;
    this.mudFilter.frequency.setTargetAtTime(240 + speedNorm * 320, now, 0.06);
    this.mudGain.gain.setTargetAtTime(mudVol, now, 0.06);

    // Sand / Rock Tire Rolling Texture
    if (this.sandGain) {
      const sandF = vehicle.sandFactor || 0;
      const onRock =
        this._activeZone === 'ROCKY_CANYON' ||
        this._activeZone === 'DRY_RIVER' ||
        this._activeZone === 'ROCKY';
      if (onGround && vehicle.speedKmh > 3 && (sandF > 0.15 || onRock)) {
        const vol = sandF > 0.15 ? sandF * (0.035 + speedNorm * 0.085) : 0.025 + speedNorm * 0.055;
        this.sandFilter.frequency.setTargetAtTime(
          onRock && sandF <= 0.25 ? 1180 + speedNorm * 620 : 620 + speedNorm * 420,
          now,
          0.06
        );
        this.sandGain.gain.setTargetAtTime(vol, now, 0.06);
      } else {
        this.sandGain.gain.setTargetAtTime(0, now, 0.07);
      }
    }
  }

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
    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(now);
  }

  setHorn(pressed) {
    this.unlock();
    this.hornActive = Boolean(pressed);
    if (!this.initialized || !this.hornGain) return;
    this.hornGain.gain.setTargetAtTime(this.hornActive ? 0.18 : 0, this.ctx.currentTime, 0.015);
  }

  playCollision(intensity = 0.5) {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.14) return;
    this.lastImpactTime = now;
    const power = Math.max(0.15, Math.min(1, intensity));

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + power * 45, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    gain.gain.setValueAtTime(0.32 * power, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);

    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this._createNoiseBuffer(0.14);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600 + power * 500;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.18 * power, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    crunch.connect(filter).connect(nGain).connect(this.sfxGain);
    crunch.start(now);
  }

  playChime(type = 'click') {
    this.unlock();
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (type === 'mission_start' || type === 'mission_complete') {
      const notes =
        type === 'mission_complete'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [392.0, 523.25, 659.25];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + idx * 0.095;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t);
        osc.stop(t + 0.45);
      });
      return;
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type === 'upgrade' ? 'triangle' : 'sine';
    if (type === 'upgrade') {
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.06);
      osc.frequency.setValueAtTime(783.99, now + 0.12);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'dialogue') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.setValueAtTime(783.99, now + 0.075);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'coin') {
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.045);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  dispose() {
    if (this._musicTimer) clearInterval(this._musicTimer);
    if (this._birdTimer) clearInterval(this._birdTimer);
    if (this.ctx) this.ctx.close().catch(() => {});
  }
}

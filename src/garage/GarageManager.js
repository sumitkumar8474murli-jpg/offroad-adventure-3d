const STORAGE_KEY = 'offroad_adventure_3d_save_v2';

export const VEHICLE_MODELS = [
  {
    id: 'trail',
    name: 'Mahindra Thar 4x4',
    tagline: 'High-torque 4×4 · 140 KM/H off-road climber',
    cost: 0,
    stats: { power: 82, grip: 84, armor: 76, fuel: 78 },
    physics: {
      baseEngineForce: 13800,
      maxSpeedMs: 39.0, // ~140 KM/H
      wheelRadius: 0.54,
      wheelWidth: 0.42,
      trackX: 1.02,
      frontZ: 1.46,
      rearZ: -1.44,
      suspensionRestLength: 0.48,
      baseGrip: 3.6,
      mudBonus: 1.22,
      iceBonus: 1.12,
      mass: 1350,
      linearDamping: 0.04,
      fuelCapBonus: 0,
    },
  },
  {
    id: 'crawler',
    name: 'Jeep Gladiator Mojave',
    tagline: 'Desert runner · 165 KM/H · Heavy torque',
    cost: 420,
    stats: { power: 92, grip: 94, armor: 92, fuel: 84 },
    physics: {
      baseEngineForce: 18500,
      maxSpeedMs: 46.0, // ~165 KM/H
      wheelRadius: 0.64,
      wheelWidth: 0.49,
      trackX: 1.16,
      frontZ: 1.54,
      rearZ: -1.52,
      suspensionRestLength: 0.54,
      baseGrip: 3.9,
      mudBonus: 1.32,
      iceBonus: 1.24,
      mass: 1520,
      linearDamping: 0.035,
      fuelCapBonus: 20,
    },
  },
  {
    id: 'expedition',
    name: 'Kawasaki Ninja H2R',
    tagline: 'Supercharged hyperbike · 275 KM/H top speed',
    cost: 680,
    stats: { power: 100, grip: 92, armor: 52, fuel: 78 },
    physics: {
      baseEngineForce: 16500,
      maxSpeedMs: 76.5, // ~275 KM/H!
      wheelRadius: 0.42,
      wheelWidth: 0.3,
      trackX: 0.62,
      frontZ: 1.12,
      rearZ: -1.1,
      suspensionRestLength: 0.42,
      baseGrip: 4.35,
      mudBonus: 1.08,
      iceBonus: 1.15,
      mass: 780,
      linearDamping: 0.025,
      fuelCapBonus: 10,
    },
  },
];

export const PAINT_COLORS = [
  { id: 'amber', name: 'Rally Amber', hex: '#d96c1f', cost: 0 },
  { id: 'olive', name: 'Trail Olive', hex: '#556b2f', cost: 80 },
  { id: 'cobalt', name: 'Alpine Blue', hex: '#2563a8', cost: 100 },
  { id: 'crimson', name: 'Canyon Red', hex: '#b83227', cost: 120 },
  { id: 'sand', name: 'Desert Sand', hex: '#c8a97e', cost: 120 },
  { id: 'slate', name: 'Stealth Slate', hex: '#3d454d', cost: 150 },
  { id: 'kawasaki', name: 'Ninja Green', hex: '#59d400', cost: 160 },
  { id: 'pearl', name: 'Granite Pearl', hex: '#d8dde4', cost: 180 },
  { id: 'teal', name: 'Glacier Teal', hex: '#1d7874', cost: 180 },
  { id: 'gold', name: 'Trophy Gold', hex: '#d49a1a', cost: 240 },
];

export const WHEEL_STYLES = [
  { id: 'beadlock', name: 'Beadlock Pro', rimColor: '#343940', accentColor: '#d96c1f', spokes: 5, cost: 0 },
  { id: 'steelie', name: 'Heavy Steel', rimColor: '#232629', accentColor: '#6c757d', spokes: 8, cost: 120 },
  { id: 'alloy', name: 'Silver Alloy', rimColor: '#a8b0b8', accentColor: '#cfd5dc', spokes: 6, cost: 160 },
  { id: 'bronze', name: 'Bronze Rally', rimColor: '#4c3e2c', accentColor: '#b88446', spokes: 5, cost: 220 },
  { id: 'chrome', name: 'Baja Chrome', rimColor: '#d4dae0', accentColor: '#f59e0b', spokes: 7, cost: 280 },
];

export const UPGRADE_DEFS = [
  { key: 'engine', name: 'Engine Power', desc: 'More torque & top speed', maxLevel: 5, baseCost: 120, stepCost: 90 },
  { key: 'tires', name: 'Off-Road Tires', desc: 'Stronger mud, ice & wet grip', maxLevel: 5, baseCost: 110, stepCost: 85 },
  { key: 'suspension', name: 'Suspension', desc: 'Smoother travel & stability', maxLevel: 5, baseCost: 100, stepCost: 80 },
  { key: 'brakes', name: 'Brake System', desc: 'Stronger stopping & handbrake', maxLevel: 5, baseCost: 90, stepCost: 75 },
  { key: 'fuel', name: 'Fuel Tank', desc: 'Larger tank & efficiency', maxLevel: 5, baseCost: 100, stepCost: 80 },
];

function createDefaultSave() {
  return {
    coins: 1200, // Generous starter coins so players can test unlocking vehicles & customization
    totalDistanceM: 0,
    vehicleId: 'trail',
    ownedVehicles: ['trail'],
    paintId: 'amber',
    ownedPaints: ['amber'],
    wheelId: 'beadlock',
    ownedWheels: ['beadlock'],
    upgrades: {
      engine: 1,
      tires: 1,
      suspension: 1,
      brakes: 1,
      fuel: 1,
    },
    settings: {
      graphics:
        typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches ||
          Math.min(window.innerWidth, window.innerHeight) <= 768)
          ? 'low'
          : 'medium', // 'low' | 'medium' | 'high' | 'ultra' | 'ultra_high'
      timeMode: 'day',  // 'auto' | 'sunrise' | 'day' | 'sunset' | 'night'
      weather: 'clear', // 'clear' | 'cloudy' | 'rain' | 'heavy_rain' | 'snow' | 'fog'
      cameraSensitivity: 1.0,
      steeringSensitivity: 1.0,
      touchLayout: 'buttons', // 'buttons' | 'wheel'
      language: 'en', // 'en' | 'hi'
    },
  };
}

/**
 * Manages persistent Garage state (localStorage), economy coins, 3 unlockable Jeep models,
 * paint & wheel customization, performance upgrades, and graphics/weather preferences.
 */
export class GarageManager {
  constructor({ onChange } = {}) {
    this.onChange = onChange;
    this.save = this._load();
    this._distanceCoinBuffer = 0;
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw);
      const defaults = createDefaultSave();
      return {
        ...defaults,
        ...parsed,
        ownedVehicles: Array.isArray(parsed.ownedVehicles)
          ? Array.from(new Set(['trail', ...parsed.ownedVehicles]))
          : ['trail'],
        ownedPaints: Array.isArray(parsed.ownedPaints)
          ? Array.from(new Set(['amber', ...parsed.ownedPaints]))
          : ['amber'],
        ownedWheels: Array.isArray(parsed.ownedWheels)
          ? Array.from(new Set(['beadlock', ...parsed.ownedWheels]))
          : ['beadlock'],
        upgrades: {
          ...defaults.upgrades,
          ...(parsed.upgrades || {}),
        },
        settings: {
          ...defaults.settings,
          ...(parsed.settings || {}),
        },
      };
    } catch {
      return createDefaultSave();
    }
  }

  _persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.save));
    } catch {
      // Ignore storage quota errors
    }
    if (this.onChange) this.onChange(this.getConfig());
  }

  getVehicleModel(id = this.save.vehicleId) {
    return VEHICLE_MODELS.find((v) => v.id === id) || VEHICLE_MODELS[0];
  }

  getPaint(id = this.save.paintId) {
    return PAINT_COLORS.find((p) => p.id === id) || PAINT_COLORS[0];
  }

  getWheelStyle(id = this.save.wheelId) {
    return WHEEL_STYLES.find((w) => w.id === id) || WHEEL_STYLES[0];
  }

  getUpgradeCost(key) {
    const def = UPGRADE_DEFS.find((u) => u.key === key);
    if (!def) return Infinity;
    const lvl = this.save.upgrades[key] || 1;
    if (lvl >= def.maxLevel) return null;
    return def.baseCost + (lvl - 1) * def.stepCost;
  }

  getComputedStats() {
    const u = this.save.upgrades;
    const vModel = this.getVehicleModel();
    return {
      engineMultiplier: 1 + (u.engine - 1) * 0.14,
      topSpeedBonusMs: (u.engine - 1) * 2.2,
      tireGripBonus: (u.tires - 1) * 0.28,
      mudDragReduction: (u.tires - 1) * 0.14,
      suspensionStiffnessBonus: (u.suspension - 1) * 4,
      dampingBonus: (u.suspension - 1) * 0.25,
      rollReduction: (u.suspension - 1) * 0.015,
      brakeMultiplier: 1 + (u.brakes - 1) * 0.18,
      fuelCapacity: Math.max(80, 100 + vModel.physics.fuelCapBonus + (u.fuel - 1) * 25),
      fuelEfficiency: Math.max(0.55, 1 - (u.fuel - 1) * 0.09),
    };
  }

  getConfig() {
    return {
      coins: Math.floor(this.save.coins),
      totalDistanceM: Math.floor(this.save.totalDistanceM),
      vehicle: this.getVehicleModel(),
      ownedVehicles: [...this.save.ownedVehicles],
      paint: this.getPaint(),
      wheel: this.getWheelStyle(),
      ownedPaints: [...this.save.ownedPaints],
      ownedWheels: [...this.save.ownedWheels],
      upgrades: { ...this.save.upgrades },
      stats: this.getComputedStats(),
      settings: { ...this.save.settings },
    };
  }

  selectOrBuyVehicle(vehicleId) {
    const v = this.getVehicleModel(vehicleId);
    if (!v) return { ok: false, reason: 'Invalid vehicle' };

    if (!this.save.ownedVehicles.includes(v.id)) {
      if (this.save.coins < v.cost) {
        return { ok: false, reason: 'Not enough coins' };
      }
      this.save.coins -= v.cost;
      this.save.ownedVehicles.push(v.id);
      this.save.vehicleId = v.id;
      this._persist();
      return { ok: true, purchased: true };
    }

    this.save.vehicleId = v.id;
    this._persist();
    return { ok: true, purchased: false };
  }

  selectOrBuyPaint(paintId) {
    const paint = this.getPaint(paintId);
    if (!paint) return { ok: false, reason: 'Invalid paint' };

    if (!this.save.ownedPaints.includes(paint.id)) {
      if (this.save.coins < paint.cost) return { ok: false, reason: 'Not enough coins' };
      this.save.coins -= paint.cost;
      this.save.ownedPaints.push(paint.id);
      this.save.paintId = paint.id;
      this._persist();
      return { ok: true, purchased: true };
    }

    this.save.paintId = paint.id;
    this._persist();
    return { ok: true, purchased: false };
  }

  selectOrBuyWheel(wheelId) {
    const wheel = this.getWheelStyle(wheelId);
    if (!wheel) return { ok: false, reason: 'Invalid wheel style' };

    if (!this.save.ownedWheels.includes(wheel.id)) {
      if (this.save.coins < wheel.cost) return { ok: false, reason: 'Not enough coins' };
      this.save.coins -= wheel.cost;
      this.save.ownedWheels.push(wheel.id);
      this.save.wheelId = wheel.id;
      this._persist();
      return { ok: true, purchased: true };
    }

    this.save.wheelId = wheel.id;
    this._persist();
    return { ok: true, purchased: false };
  }

  buyUpgrade(key) {
    const def = UPGRADE_DEFS.find((u) => u.key === key);
    if (!def) return { ok: false, reason: 'Invalid upgrade' };
    const currentLevel = this.save.upgrades[key] || 1;
    if (currentLevel >= def.maxLevel) return { ok: false, reason: 'Already maxed' };
    const cost = this.getUpgradeCost(key);
    if (this.save.coins < cost) return { ok: false, reason: 'Not enough coins' };

    this.save.coins -= cost;
    this.save.upgrades[key] = currentLevel + 1;
    this._persist();
    return { ok: true, level: currentLevel + 1 };
  }

  updateSetting(key, value) {
    this.save.settings[key] = value;
    this._persist();
  }

  recordDistance(deltaMeters) {
    if (deltaMeters <= 0) return 0;
    this.save.totalDistanceM += deltaMeters;
    this._distanceCoinBuffer += deltaMeters;
    let earned = 0;
    if (this._distanceCoinBuffer >= 12) {
      earned = Math.floor(this._distanceCoinBuffer / 12);
      this._distanceCoinBuffer -= earned * 12;
      this.save.coins += earned;
      this._persist();
    }
    return earned;
  }

  addCoins(amount) {
    if (amount <= 0) return;
    this.save.coins += Math.round(amount);
    this._persist();
  }

  importCloudSave(cloudGarageSave) {
    if (!cloudGarageSave || typeof cloudGarageSave !== 'object') return;
    const defaults = createDefaultSave();
    this.save = {
      ...defaults,
      ...cloudGarageSave,
      ownedVehicles: Array.isArray(cloudGarageSave.ownedVehicles)
        ? Array.from(new Set(['trail', ...cloudGarageSave.ownedVehicles]))
        : this.save.ownedVehicles,
      ownedPaints: Array.isArray(cloudGarageSave.ownedPaints)
        ? Array.from(new Set(['amber', ...cloudGarageSave.ownedPaints]))
        : this.save.ownedPaints,
      ownedWheels: Array.isArray(cloudGarageSave.ownedWheels)
        ? Array.from(new Set(['beadlock', ...cloudGarageSave.ownedWheels]))
        : this.save.ownedWheels,
      upgrades: { ...defaults.upgrades, ...(cloudGarageSave.upgrades || {}) },
      settings: { ...defaults.settings, ...(cloudGarageSave.settings || {}) },
    };
    this._persist();
  }

  resetProgress() {
    this.save = createDefaultSave();
    this._distanceCoinBuffer = 0;
    this._persist();
  }
}

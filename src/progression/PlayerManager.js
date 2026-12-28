const PROFILE_STORAGE_KEY = 'offroad_adventure_3d_profile_v2';

export const ACHIEVEMENT_DEFS = [
  { id: 'first_drive', name: 'First Tracks', desc: 'Drive 100 meters off-road', icon: '🛞', xp: 40 },
  { id: 'explorer', name: 'Trail Explorer', desc: 'Drive 1.0 km total distance', icon: '🧭', xp: 100 },
  { id: 'cargo_loaded', name: 'Cargo Ready', desc: 'Load delivery crates at Village Garage', icon: '📦', xp: 50 },
  { id: 'mountain_journey', name: 'Mountain Courier', desc: 'Complete Level 1: The Great Mountain Journey', icon: '🏔', xp: 150 },
  { id: 'desert_rescue', name: 'Canyon Rescuer', desc: 'Complete Level 2: Desert Canyon Rescue', icon: '🏜', xp: 200 },
  { id: 'jungle_expedition', name: 'Jungle Pathfinder', desc: 'Complete Level 3: Jungle River Expedition', icon: '🌴', xp: 250 },
  { id: 'perfect_cargo', name: 'Zero Scratch', desc: 'Deliver cargo with ≥ 95% integrity', icon: '🛡', xp: 120 },
  { id: 'big_air', name: 'Sky High', desc: 'Catch air on the trail', icon: '🚀', xp: 80 },
];

export function getXpForNextLevel(level) {
  return 200 + (level - 1) * 140;
}

function createDefaultProfile() {
  return {
    name: 'Trail Driver',
    xp: 0,
    level: 1,
    totalDistanceM: 0,
    missionsCompleted: 0,
    unlockedCareerLevel: 1, // L1 unlocked -> L2 unlocked on L1 completion -> L3 unlocked on L2 completion
    lastPlayedLevel: 1,
    completedLevels: [],
    completedStagesByLevel: {},
    bestCargoByLevel: {},
    hasPlayedCampaign: false,
    achievements: [],
  };
}

/**
 * Manages persistent player profile, XP/Level progression, unlocked Campaign levels
 * (Level 1 -> Level 2 -> Level 3), completed stages, stats & Achievements in localStorage.
 */
export class PlayerManager {
  constructor({ onAchievement, onLevelUp } = {}) {
    this.onAchievement = onAchievement;
    this.onLevelUp = onLevelUp;
    this.profile = this._load();
    this._saveCounter = 0;
  }

  _load() {
    try {
      const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return createDefaultProfile();
      const parsed = JSON.parse(raw);
      const def = createDefaultProfile();
      return {
        ...def,
        ...parsed,
        name:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name.trim().slice(0, 24)
            : def.name,
        unlockedCareerLevel: Math.max(1, Math.min(3, Number(parsed.unlockedCareerLevel) || 1)),
        lastPlayedLevel: Math.max(1, Math.min(3, Number(parsed.lastPlayedLevel) || 1)),
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
        completedStagesByLevel:
          parsed.completedStagesByLevel && typeof parsed.completedStagesByLevel === 'object'
            ? parsed.completedStagesByLevel
            : {},
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
        bestCargoByLevel:
          parsed.bestCargoByLevel && typeof parsed.bestCargoByLevel === 'object'
            ? parsed.bestCargoByLevel
            : {},
      };
    } catch {
      return createDefaultProfile();
    }
  }

  _persist() {
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // ignore storage errors
    }
  }

  setName(newName) {
    const clean = String(newName || '').trim().slice(0, 24);
    this.profile.name = clean || 'Trail Driver';
    this._persist();
    return this.profile.name;
  }

  markCampaignStarted(levelNumber = null) {
    this.profile.hasPlayedCampaign = true;
    if (levelNumber) this.profile.lastPlayedLevel = Math.max(1, Math.min(3, Number(levelNumber) || 1));
    this._persist();
  }

  setLastPlayedLevel(levelNumber) {
    this.profile.lastPlayedLevel = Math.max(1, Math.min(3, Number(levelNumber) || 1));
    this._persist();
  }

  recordStageCompleted(levelNumber, stageNumber) {
    const lvl = Number(levelNumber);
    const st = Number(stageNumber);
    if (!lvl || st < 1 || st > 6) return;
    const prev = Array.isArray(this.profile.completedStagesByLevel[lvl])
      ? this.profile.completedStagesByLevel[lvl]
      : [];
    if (!prev.includes(st)) {
      this.profile.completedStagesByLevel[lvl] = [...prev, st].sort((a, b) => a - b);
      this._persist();
    }
  }

  addXp(amount) {
    if (amount <= 0) return { leveledUp: false, level: this.profile.level };
    this.profile.xp += Math.round(amount);
    let leveledUp = false;
    while (this.profile.xp >= getXpForNextLevel(this.profile.level)) {
      this.profile.xp -= getXpForNextLevel(this.profile.level);
      this.profile.level += 1;
      leveledUp = true;
    }
    this._persist();
    if (leveledUp && this.onLevelUp) this.onLevelUp(this.profile.level);
    return { leveledUp, level: this.profile.level };
  }

  unlockAchievement(id) {
    if (this.profile.achievements.includes(id)) return false;
    const def = ACHIEVEMENT_DEFS.find((a) => a.id === id);
    if (!def) return false;
    this.profile.achievements.push(id);
    this._persist();
    this.addXp(def.xp);
    if (this.onAchievement) this.onAchievement(def);
    return true;
  }

  recordDistance(deltaMeters) {
    if (deltaMeters <= 0) return;
    this.profile.totalDistanceM += deltaMeters;
    this._saveCounter += deltaMeters;
    if (this.profile.totalDistanceM >= 100) this.unlockAchievement('first_drive');
    if (this.profile.totalDistanceM >= 1000) this.unlockAchievement('explorer');
    if (this._saveCounter >= 25) {
      this._saveCounter = 0;
      this._persist();
    }
  }

  recordBigAir() {
    this.unlockAchievement('big_air');
  }

  recordCargoLoaded() {
    this.unlockAchievement('cargo_loaded');
  }

  recordMissionComplete({ levelNumber = 1, cargoIntegrity = 100, xpReward = 500 }) {
    this.addXp(xpReward);
    this.profile.missionsCompleted += 1;
    this.profile.lastPlayedLevel = levelNumber;
    if (!this.profile.completedLevels.includes(levelNumber)) {
      this.profile.completedLevels.push(levelNumber);
    }
    this.profile.completedStagesByLevel[levelNumber] = [1, 2, 3, 4, 5, 6];
    if (levelNumber === 1 && this.profile.unlockedCareerLevel < 2) {
      this.profile.unlockedCareerLevel = 2; // Unlock Level 2: Desert Canyon Rescue!
    }
    if (levelNumber === 2 && this.profile.unlockedCareerLevel < 3) {
      this.profile.unlockedCareerLevel = 3; // Unlock Level 3: Jungle River Expedition!
    }
    const prev = this.profile.bestCargoByLevel[levelNumber] ?? -1;
    if (cargoIntegrity > prev) {
      this.profile.bestCargoByLevel[levelNumber] = Math.round(cargoIntegrity);
    }
    if (levelNumber === 1) this.unlockAchievement('mountain_journey');
    if (levelNumber === 2) this.unlockAchievement('desert_rescue');
    if (levelNumber === 3) this.unlockAchievement('jungle_expedition');
    if (cargoIntegrity >= 95) this.unlockAchievement('perfect_cargo');
    this._persist();
  }

  getSummary() {
    const nextXp = getXpForNextLevel(this.profile.level);
    return {
      ...this.profile,
      nextXp,
      xpPct: Math.min(100, Math.round((this.profile.xp / nextXp) * 100)),
      achievementsList: ACHIEVEMENT_DEFS.map((a) => ({
        ...a,
        unlocked: this.profile.achievements.includes(a.id),
      })),
    };
  }
}

const PROFILE_STORAGE_KEY = 'offroad_adventure_3d_profile_v2';

export const ACHIEVEMENT_DEFS = [
  { id: 'first_drive', name: 'First Tracks', desc: 'Drive 100 meters off-road', icon: '🛞', xp: 40 },
  { id: 'explorer', name: 'Trail Explorer', desc: 'Drive 1.0 km total distance', icon: '🧭', xp: 100 },
  { id: 'cargo_loaded', name: 'Cargo Ready', desc: 'Load delivery crates at Village Garage', icon: '📦', xp: 50 },
  { id: 'mountain_journey', name: 'Mountain Courier', desc: 'Complete Level 1: The Great Mountain Journey', icon: '🏔', xp: 150 },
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
    unlockedCareerLevel: 1, // Level 1 unlocked, Level 2 locked until Level 1 completion!
    completedLevels: [],
    bestCargoByLevel: {},
    hasPlayedCampaign: false,
    achievements: [],
  };
}

/**
 * Manages persistent player profile, XP/Level progression, unlocked Campaign levels
 * (Level 1 unlocked -> Level 2 unlocked on completion), stats & Achievements in localStorage.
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
        unlockedCareerLevel: Math.max(1, Math.min(2, Number(parsed.unlockedCareerLevel) || 1)),
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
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

  markCampaignStarted() {
    this.profile.hasPlayedCampaign = true;
    this._persist();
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
    if (!this.profile.completedLevels.includes(levelNumber)) {
      this.profile.completedLevels.push(levelNumber);
    }
    if (levelNumber === 1 && this.profile.unlockedCareerLevel < 2) {
      this.profile.unlockedCareerLevel = 2; // Unlock Level 2!
    }
    const prev = this.profile.bestCargoByLevel[levelNumber] ?? -1;
    if (cargoIntegrity > prev) {
      this.profile.bestCargoByLevel[levelNumber] = Math.round(cargoIntegrity);
    }
    if (levelNumber === 1) this.unlockAchievement('mountain_journey');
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

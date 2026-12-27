const PROFILE_STORAGE_KEY = 'offroad_adventure_3d_profile_v1';

export const ACHIEVEMENT_DEFS = [
  { id: 'first_drive', name: 'First Tracks', desc: 'Drive 100 meters off-road', icon: '🛞', xp: 40 },
  { id: 'explorer', name: 'Trail Explorer', desc: 'Drive 1.0 km total distance', icon: '🧭', xp: 100 },
  { id: 'first_mission', name: 'First Journey', desc: 'Complete Career Level 1', icon: '🏔', xp: 120 },
  { id: 'snow_master', name: 'Snow Peak Pro', desc: 'Complete Career Level 2', icon: '❄', xp: 160 },
  { id: 'jungle_survivor', name: 'Jungle Survivor', desc: 'Complete Career Level 3', icon: '🌴', xp: 200 },
  { id: 'safe_driver', name: 'VIP Chauffeur', desc: 'Finish a level with ≥ 80% Passenger Safety', icon: '🛡', xp: 120 },
  { id: 'time_racer', name: 'Speed Demon', desc: 'Finish a Time / Checkpoint Challenge', icon: '⏱', xp: 140 },
  { id: 'big_air', name: 'Sky High', desc: 'Land a Big Air jump', icon: '🚀', xp: 80 },
];

/**
 * XP required to advance from the given level to the next level.
 */
export function getXpForNextLevel(level) {
  return 180 + (level - 1) * 110;
}

function createDefaultProfile() {
  return {
    name: 'Trail Driver',
    xp: 0,
    level: 1,
    totalDistanceM: 0,
    missionsCompleted: 0,
    timeChallengesCompleted: 0,
    bestTimeChallengeSec: null,
    unlockedCareerLevel: 1, // 1..3
    completedLevels: [],
    bestSafetyByLevel: {},
    achievements: [],
  };
}

/**
 * Manages persistent player profile, editable name, XP/Level progression,
 * unlocked Career levels, aggregate driving stats, and unlockable Achievements.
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
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 24) : def.name,
        unlockedCareerLevel: Math.max(1, Math.min(3, Number(parsed.unlockedCareerLevel) || 1)),
        completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
        achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
        bestSafetyByLevel: parsed.bestSafetyByLevel && typeof parsed.bestSafetyByLevel === 'object'
          ? parsed.bestSafetyByLevel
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
      // Ignore storage quota errors
    }
  }

  setName(newName) {
    const clean = String(newName || '').trim().slice(0, 24);
    this.profile.name = clean || 'Trail Driver';
    this._persist();
    return this.profile.name;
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
    if (leveledUp && this.onLevelUp) {
      this.onLevelUp(this.profile.level);
    }
    return { leveledUp, level: this.profile.level };
  }

  unlockAchievement(id) {
    if (this.profile.achievements.includes(id)) return false;
    const def = ACHIEVEMENT_DEFS.find((a) => a.id === id);
    if (!def) return false;
    this.profile.achievements.push(id);
    this._persist();
    this.addXp(def.xp);
    if (this.onAchievement) {
      this.onAchievement(def);
    }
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

  recordMissionComplete({ mode, levelNumber, safetyScore, elapsedSec, xpReward }) {
    this.addXp(xpReward);

    if (mode === 'career' && levelNumber) {
      this.profile.missionsCompleted += 1;
      if (!this.profile.completedLevels.includes(levelNumber)) {
        this.profile.completedLevels.push(levelNumber);
      }
      if (levelNumber < 3 && this.profile.unlockedCareerLevel < levelNumber + 1) {
        this.profile.unlockedCareerLevel = levelNumber + 1;
      }
      if (typeof safetyScore === 'number') {
        const prev = this.profile.bestSafetyByLevel[levelNumber] ?? -1;
        if (safetyScore > prev) {
          this.profile.bestSafetyByLevel[levelNumber] = Math.round(safetyScore);
        }
        if (safetyScore >= 80) {
          this.unlockAchievement('safe_driver');
        }
      }
      if (levelNumber === 1) this.unlockAchievement('first_mission');
      if (levelNumber === 2) this.unlockAchievement('snow_master');
      if (levelNumber === 3) this.unlockAchievement('jungle_survivor');
    } else if (mode === 'time_trial') {
      this.profile.timeChallengesCompleted += 1;
      if (
        typeof elapsedSec === 'number' &&
        (this.profile.bestTimeChallengeSec === null || elapsedSec < this.profile.bestTimeChallengeSec)
      ) {
        this.profile.bestTimeChallengeSec = Math.round(elapsedSec * 10) / 10;
      }
      this.unlockAchievement('time_racer');
    }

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

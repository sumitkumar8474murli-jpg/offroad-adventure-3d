import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig.js';

const LOCAL_LEADERBOARD_KEY = 'offroad_adventure_3d_leaderboard_v1';
const LOCAL_CLOUD_USER_KEY = 'offroad_adventure_3d_user_v1';

/**
 * Sample regional/offline leaderboard rivals so the Leaderboard modal always looks
 * competitive and ranks the player live even without Firebase credentials configured.
 */
const OFFLINE_SEED_RIVALS = [
  { uid: 'npc_1', name: 'Arjun_4x4', level: 8, xp: 4120, missionsCompleted: 3, bestTimeChallengeSec: 68.4 },
  { uid: 'npc_2', name: 'CanyonWolf', level: 6, xp: 2890, missionsCompleted: 3, bestTimeChallengeSec: 74.2 },
  { uid: 'npc_3', name: 'SnowDrifter', level: 5, xp: 2140, missionsCompleted: 2, bestTimeChallengeSec: 81.9 },
  { uid: 'npc_4', name: 'MudRunnerIN', level: 4, xp: 1460, missionsCompleted: 2, bestTimeChallengeSec: 89.5 },
  { uid: 'npc_5', name: 'DuneNomad', level: 3, xp: 940, missionsCompleted: 1, bestTimeChallengeSec: 96.3 },
  { uid: 'npc_6', name: 'TrailRookie', level: 2, xp: 420, missionsCompleted: 1, bestTimeChallengeSec: 112.8 },
];

/**
 * Modular Firebase service supporting:
 *   - Google Sign-In / Sign-Out (Firebase Auth)
 *   - Cloud Save & Progress Sync (Firestore: garage, upgrades, unlocked Jeeps, player profile)
 *   - Online Leaderboard (XP, Level, and best Time Challenge records)
 * Falls back gracefully to localStorage when offline or when firebaseConfig is empty.
 */
export class FirebaseManager {
  constructor({ onAuthChange } = {}) {
    this.onAuthChange = onAuthChange;
    this.configured = isFirebaseConfigured();
    this.online = false;
    this.app = null;
    this.auth = null;
    this.db = null;
    this.user = null;
    this.lastSyncAt = null;
    this._authMod = null;
    this._fsMod = null;

    this._loadLocalUser();
  }

  _loadLocalUser() {
    try {
      const raw = localStorage.getItem(LOCAL_CLOUD_USER_KEY);
      if (raw) {
        this.user = JSON.parse(raw);
      }
    } catch {
      this.user = null;
    }
  }

  /**
   * Initializes Firebase lazily via CDN/package dynamic imports only if configured.
   * Never throws or blocks offline startup.
   */
  async init() {
    if (!this.configured) {
      this.online = false;
      return { mode: 'offline', configured: false };
    }

    try {
      const appPkg = 'firebase/app';
      const authPkg = 'firebase/auth';
      const fsPkg = 'firebase/firestore';
      const [appMod, authMod, fsMod] = await Promise.all([
        import(/* @vite-ignore */ appPkg),
        import(/* @vite-ignore */ authPkg),
        import(/* @vite-ignore */ fsPkg),
      ]);
      this._authMod = authMod;
      this._fsMod = fsMod;
      this.app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(firebaseConfig);
      this.auth = authMod.getAuth(this.app);
      this.db = fsMod.getFirestore(this.app);
      this.online = true;

      authMod.onAuthStateChanged(this.auth, (fbUser) => {
        if (fbUser) {
          this.user = {
            uid: fbUser.uid,
            displayName: fbUser.displayName || 'Driver',
            email: fbUser.email || '',
            photoURL: fbUser.photoURL || '',
            isLocal: false,
          };
        } else {
          this.user = null;
        }
        if (this.onAuthChange) this.onAuthChange(this.user);
      });

      return { mode: 'online', configured: true };
    } catch {
      // Package not installed or offline network -> graceful localStorage fallback
      this.online = false;
      return { mode: 'offline', configured: this.configured };
    }
  }

  /**
   * Signs in with Google via Firebase Auth (or creates a local offline profile badge when unconfigured).
   */
  async signInWithGoogle(fallbackName = 'Trail Driver') {
    if (this.online && this.auth && this._authMod) {
      try {
        const provider = new this._authMod.GoogleAuthProvider();
        const result = await this._authMod.signInWithPopup(this.auth, provider);
        const u = result.user;
        this.user = {
          uid: u.uid,
          displayName: u.displayName || fallbackName,
          email: u.email || '',
          photoURL: u.photoURL || '',
          isLocal: false,
        };
        if (this.onAuthChange) this.onAuthChange(this.user);
        return { ok: true, mode: 'online', user: this.user };
      } catch (err) {
        return { ok: false, reason: err?.message || 'Sign-in cancelled' };
      }
    }

    // Offline local profile fallback
    this.user = {
      uid: 'local_player',
      displayName: fallbackName,
      email: 'Offline Save (localStorage)',
      photoURL: '',
      isLocal: true,
    };
    try {
      localStorage.setItem(LOCAL_CLOUD_USER_KEY, JSON.stringify(this.user));
    } catch {
      // ignore storage errors
    }
    if (this.onAuthChange) this.onAuthChange(this.user);
    return { ok: true, mode: 'offline', user: this.user };
  }

  async signOut() {
    if (this.online && this.auth && this._authMod) {
      try {
        await this._authMod.signOut(this.auth);
      } catch {
        // ignore
      }
    }
    this.user = null;
    try {
      localStorage.removeItem(LOCAL_CLOUD_USER_KEY);
    } catch {
      // ignore
    }
    if (this.onAuthChange) this.onAuthChange(null);
  }

  /**
   * Uploads player profile, garage coins, unlocked Jeeps, paint/wheels, and upgrades to Firestore
   * (or mirrors to localStorage leaderboard when offline).
   */
  async syncCloudSave(garageSave, playerProfile) {
    const uid = this.user?.uid || 'local_player';
    const payload = {
      uid,
      name: playerProfile.name || this.user?.displayName || 'Trail Driver',
      level: playerProfile.level || 1,
      xp: this._totalCumulativeXp(playerProfile),
      missionsCompleted: playerProfile.missionsCompleted || 0,
      bestTimeChallengeSec: playerProfile.bestTimeChallengeSec ?? null,
      garageSave,
      playerProfile,
      updatedAt: Date.now(),
    };

    // Always mirror into local leaderboard cache so offline mode stays up to date
    this._upsertLocalLeaderboard(payload);
    this.lastSyncAt = payload.updatedAt;

    if (this.online && this.db && this._fsMod && this.user && !this.user.isLocal) {
      try {
        const ref = this._fsMod.doc(this.db, 'players', uid);
        await this._fsMod.setDoc(ref, payload, { merge: true });
        return { ok: true, mode: 'cloud', syncedAt: payload.updatedAt };
      } catch (err) {
        return { ok: false, mode: 'offline', reason: err?.message || 'Cloud sync failed' };
      }
    }

    return { ok: true, mode: 'local', syncedAt: payload.updatedAt };
  }

  /**
   * Fetches saved progress from Firestore when signed into a live Firebase account.
   */
  async loadCloudSave() {
    if (!this.online || !this.db || !this._fsMod || !this.user || this.user.isLocal) {
      return { ok: false, mode: 'offline', data: null };
    }
    try {
      const ref = this._fsMod.doc(this.db, 'players', this.user.uid);
      const snap = await this._fsMod.getDoc(ref);
      if (!snap.exists()) return { ok: true, mode: 'cloud', data: null };
      return { ok: true, mode: 'cloud', data: snap.data() };
    } catch (err) {
      return { ok: false, mode: 'offline', reason: err?.message || 'Load failed', data: null };
    }
  }

  _totalCumulativeXp(profile) {
    let total = profile.xp || 0;
    for (let l = 1; l < (profile.level || 1); l++) {
      total += 180 + (l - 1) * 110;
    }
    return total;
  }

  _upsertLocalLeaderboard(entry) {
    try {
      const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
      const list = raw ? JSON.parse(raw) : [...OFFLINE_SEED_RIVALS];
      const idx = list.findIndex((item) => item.uid === entry.uid);
      const row = {
        uid: entry.uid,
        name: entry.name,
        level: entry.level,
        xp: entry.xp,
        missionsCompleted: entry.missionsCompleted,
        bestTimeChallengeSec: entry.bestTimeChallengeSec,
      };
      if (idx >= 0) list[idx] = row;
      else list.push(row);
      localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  }

  /**
   * Returns top players sorted by either 'xp' (XP/Level) or 'time' (fastest Time Challenge).
   */
  async getLeaderboard(sortBy = 'xp', currentProfile = null) {
    let rows = [];
    let source = 'local';

    if (this.online && this.db && this._fsMod) {
      try {
        const colRef = this._fsMod.collection(this.db, 'players');
        const q =
          sortBy === 'time'
            ? this._fsMod.query(colRef, this._fsMod.orderBy('bestTimeChallengeSec', 'asc'), this._fsMod.limit(20))
            : this._fsMod.query(colRef, this._fsMod.orderBy('xp', 'desc'), this._fsMod.limit(20));
        const snap = await this._fsMod.getDocs(q);
        rows = snap.docs.map((d) => d.data());
        source = 'cloud';
      } catch {
        // Fallback below
      }
    }

    if (rows.length === 0) {
      try {
        const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
        rows = raw ? JSON.parse(raw) : [...OFFLINE_SEED_RIVALS];
      } catch {
        rows = [...OFFLINE_SEED_RIVALS];
      }
      source = 'local';
    }

    // Ensure current player is always represented live in the ranking
    const playerUid = this.user?.uid || 'local_player';
    if (currentProfile) {
      const playerRow = {
        uid: playerUid,
        name: currentProfile.name || 'Trail Driver',
        level: currentProfile.level || 1,
        xp: this._totalCumulativeXp(currentProfile),
        missionsCompleted: currentProfile.missionsCompleted || 0,
        bestTimeChallengeSec: currentProfile.bestTimeChallengeSec ?? null,
        isSelf: true,
      };
      const existing = rows.findIndex((r) => r.uid === playerUid);
      if (existing >= 0) rows[existing] = playerRow;
      else rows.push(playerRow);
    }

    if (sortBy === 'time') {
      rows = rows.slice().sort((a, b) => {
        const ta = typeof a.bestTimeChallengeSec === 'number' ? a.bestTimeChallengeSec : Infinity;
        const tb = typeof b.bestTimeChallengeSec === 'number' ? b.bestTimeChallengeSec : Infinity;
        if (ta !== tb) return ta - tb;
        return (b.xp || 0) - (a.xp || 0);
      });
    } else {
      rows = rows.slice().sort((a, b) => {
        if ((b.level || 1) !== (a.level || 1)) return (b.level || 1) - (a.level || 1);
        return (b.xp || 0) - (a.xp || 0);
      });
    }

    return { source, rows: rows.slice(0, 12), playerUid };
  }
}

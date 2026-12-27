# OFFROAD ADVENTURE 3D

A modular 3D off-road Jeep driving game built with **Three.js**, **Cannon-es**, and **Vite**, supporting both PC and mobile browsers.

## Features
- **Open World Map** — Village Hub, Rocky Mountains (with tunnel), Snow Peak (slippery ice & snow bridges), Dense Jungle (mud tracks & broken bridge), River/Lake Valley (water crossings & waterfall), and Desert Dunes (sand dunes, desert rocks & cacti).
- **3 Unlockable 4×4 Jeeps** — Classic Trail Jeep, Heavy 4×4 Rock Crawler, and Snow/Expedition Rig with customizable paints, wheel styles, and 5 upgrade tracks saved to `localStorage`.
- **Physics & Effects** — 4×4 suspension physics, steering/handbrake, object-pooled tire marks on mud/sand/snow/trails, and dust/sand/mud/water splash plumes.
- **Game Modes & Progression** — Free Drive, 3 sequential Career Levels, Time/Checkpoint Challenge, Player Profile, XP/Leveling, and 8 Achievements.
- **Dynamic Environment** — Day/Night cycle, weather modes (Clear, Cloudy, Rain, Storm, Snow, Fog), procedural Web Audio sound system, and Low/Medium/High/Ultra graphics presets.
- **Controls & Settings** — PC (`WASD`/Arrows, `Space`, `F`, `C`, `Esc`) and mobile touch controls (`Buttons` or draggable `Virtual Steering Wheel`), Fullscreen toggle, sensitivity sliders, and English / हिन्दी localization.
- **Firebase Ready (Optional)** — Modular `FirebaseManager.js` with Google Sign-In, Cloud Save sync, and Online Leaderboard, falling back gracefully to `localStorage` offline.

## Local Development
```bash
npm install
npm run dev
```

## Production Build & Deploy
```bash
npm run build
```
Includes ready-to-use `vercel.json` and `netlify.toml` configurations (`npm run build` → `dist`).

To enable optional live Firebase Cloud Save & Leaderboard, add these environment variables in your host (or `src/online/firebaseConfig.js`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

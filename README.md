# OFFROAD ADVENTURE 3D

A modular 3D off-road driving game built with **Three.js**, **Cannon-es**, and **Vite**, supporting Android Chrome, desktop Chrome, and Microsoft Edge.

## Level 1: The Great Mountain Journey
- **Continuous 15-Location Connected World (520 × 520 m):**
  1. Village Garage → 2. Village Market → 3. Village Houses → 4. Village Roads → 5. Wooden Bridge → 6. Flowing River & Waterfall → 7. Green Forest → 8. Muddy Road → 9. Rest Area → 10. Winding Mountain Road (guardrails) → 11. Mountain Viewpoint → 12. Shallow River Crossing → 13. Rocky Road → 14. Mountain Resort → 15. Final Parking Area.
- **6 Playable Stages (Cargo Delivery · Easy · ~20–30 min):**
  - Stage 1 – Village Departure (Villager NPC Rohan, Mission Briefing, interactive Cargo Loading, Village Gate)
  - Stage 2 – Village Road (Market, Houses, Fields, Safe Pedestrian NPCs, Village Exit)
  - Stage 3 – Wooden Bridge (Physically solid deck over the Flowing River + Bridge Exit)
  - Stage 4 – Green Forest & Muddy Road (Mud splashes, tire marks, Forest Rest Area)
  - Stage 5 – Mountain Climb & River Crossing (Guardrail switchbacks, Viewpoint, Shallow River Crossing, River Exit)
  - Stage 6 – Final Destination (Mountain Resort NPC Ananya + real glowing Parking Target Zone holding verification)
- **Rewards & Progression:** Completing Level 1 awards **1000 Coins** and **500 XP**, unlocks **Level 2**, and saves progress to `localStorage` (with optional Firebase sync).

## Vehicles & Cameras
- Real `.glb` models with articulated 3D drivers/riders: **Mahindra Thar 4×4**, **Jeep Gladiator Mojave**, and **Kawasaki Ninja H2R** (plus custom `.glb` upload in Garage).
- **3 Smooth Cameras (`C`):** Third-Person Follow, Cockpit, and Free Orbit.

## Controls
- **PC:** `W`/`↑` Gas · `S`/`↓` Brake/Reverse · `A`/`←` `D`/`→` Steer · `Space` Handbrake · `H` Horn · `E`/`F` Load Cargo · `C` Camera · `L` Headlights · `R` Reset · `M` Mute · `Esc` Pause.
- **Mobile Landscape:** Responsive touch steering (Buttons or Virtual Wheel), Gas, Brake/Reverse, Handbrake, Horn, Camera, Pause, and contextual Load Cargo button.

## Graphics & Audio
- **5 Graphics Presets:** `LOW`, `MEDIUM`, `HIGH`, `ULTRA`, `ULTRA-HIGH` (mobile auto-defaults to `LOW` for smooth 60 FPS WebGL).
- **Web Audio:** Engine revving, brakes/skids, mud, water splashes, collisions, dual-tone horn, mountain wind, birds, flowing river/waterfall ambience, acoustic mountain music bed, and mission stingers with separate **Music** & **SFX** sliders.

## Local Development & Build
```bash
npm install
npm run dev
npm run build
```
Includes ready-to-use `vercel.json` and `netlify.toml` configs (`npm run build` → `dist`).

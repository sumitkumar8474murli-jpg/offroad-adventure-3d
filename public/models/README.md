# External 3D Vehicle Models (`.glb` / `.gltf`)

Drop real 3D vehicle models into this folder and the game will automatically load them using Three.js `GLTFLoader` + local `DRACOLoader` (`/draco/`), normalize scale/alignment, enable shadows, apply clearcoat PBR enhancements, and auto-detect wheel meshes for steering and spinning.

| Vehicle ID | Vehicle Name | Expected File |
|---|---|---|
| `trail` | Mahindra Thar 4x4 | `public/models/thar.glb` |
| `crawler` | Jeep Gladiator Mojave | `public/models/gladiator.glb` |
| `expedition` | Kawasaki Ninja H2R | `public/models/ninja_h2r.glb` |

If any `.glb` file is not present yet, the game gracefully falls back to the built-in high-detail procedural PBR model with zero errors.

You can also test any `.glb` or `.gltf` file live from your phone or PC using the **Load Custom .GLB Model** button inside the **Garage**.

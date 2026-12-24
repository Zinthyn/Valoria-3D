# Zinthyn — Kilima Living World V6 HD (Unreal-Caliber 3D RPG & Developer Portfolio)

A playable **HD 3D fantasy village & interactive developer portfolio** powered by **Vite + Three.js + 4x MSAA & SMAA + Outdoor HDR Sky IBL + Multi-Layer PBR Terrain + Local WASM Draco Decoder + Steering AI + 6 Playable RPG Quests**.

---

## Quick Start (Runs Out of the Box!)

1. Extract **`zinthyn-kilima-world-v6-hd.zip`** into a fresh folder.
2. Open PowerShell inside that folder and run:
   ```powershell
   npm install
   npm run dev
   ```
3. Open **`http://localhost:5173`** in your browser!

---

## Upgrade Locally to TRUE 2K / 4K Original Textures (No 100MB Upload Limit!)

Because chat uploads are capped at 100 MB, this zip includes compact web-ready `.glb` files so you can launch right away. To inject your **full original untouched 4K `.glb` models** locally with **zero spiky mesh tearing** and **crystal-clear 2K/4K textures**:

### Option A — 1-Click Local 4K Script (Recommended)
Run this in PowerShell inside the extracted project folder, pointing `-Source` to your original untouched models folder:

```powershell
# Crisp 2K WebP (fast 60 FPS + huge visual jump, GitHub Pages friendly)
.\upgrade-to-4k.ps1 -Source "C:\Users\zinthyn\Downloads\Game Folder" -TextureSize 2048

# OR Full Native 4K WebP (maximum ultra-HD detail on local PC!)
.\upgrade-to-4k.ps1 -Source "C:\Users\zinthyn\Downloads\Game Folder" -TextureSize 4096
```

### Option B — Direct Raw Drag-and-Drop
You can also copy any raw untouched 4K `.glb` straight into `public/models/` (matching the existing filename in `characters/`, `animals/`, `buildings/`, `structures/`, `nature/`, or `props/`), then press **`Ctrl + Shift + R`** in your browser. Three.js automatically applies **16x Anisotropic Filtering**, **4x MSAA + SMAA**, and **Outdoor HDR IBL** to every texture!

---

## V6 HD Visual & Gameplay Upgrades

* **Zero Primitive Triangles or Shapes:** Removed all cone wildflowers, blocky sphere clouds, pointed cone mountains, triangular flame cones, neon floor rings, and boxy butterfly planes — replaced with **HD hand-painted botanical wildflowers**, **volumetric FBM cumulus clouds**, **sculpted alpine ridges**, **Fresnel sparkling GLSL water**, **painted Monarch/Morpho butterfly wings**, and **layered additive fire sprites**.
* **Fixed Broken/Spiky Models:** Restored pristine `BerryBushes.glb`, `MossyRock.glb`, and `Anvil.glb` and made the runtime geometry sanitizer 100% interleaved-buffer-safe.
* **New Default Rigged Hero + Zero Clones:** Replaced the static A-pose character with **Zinthyn the Ranger** (`ReindeerNPC.glb`) featuring a synthesized grounded breathing `Idle` + smooth `Walking` and `Running` crossfading, alongside **6 strictly unique rigged villagers** and **6 strictly unique animated wild animals**.
* **True Unreal-Grade HD Lighting:** Procedural Outdoor HDR Sky/Sun/Ground-Bounce PMREM IBL, player-following texel-snapped 2048px soft shadows (6x sharper!), 4x MSAA HalfFloat `EffectComposer`, `SMAAPass`, adaptive clarity sharpening, and 512px normal-mapped Cobblestone / Dirt / Meadow Grass terrain.

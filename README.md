# ICE BREAKER — Explore. Break. Build. Discover.

A first-person ice-mining, construction and discovery game for iPhone, delivered as an installable,
offline-capable PWA built with Three.js + Vite. No accounts, no ads, no backend, no paid APIs.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also on your LAN: open the printed Network URL on the iPhone)
npm run build      # production build in dist/ (with service worker + manifest)
npm run preview    # serve the production build
npm run icons      # regenerate the PWA icons from scripts/make-icons.mjs
```

### Install on iPhone
The game must be served over **HTTPS** for the service worker (offline play) to register.
`.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`
(enable *Settings → Pages → Source: GitHub Actions* once). Any static HTTPS host works too
(the build uses relative paths).

Open the URL in **Safari → Share → Add to Home Screen**. The game launches full screen, portrait,
and keeps working offline after the first load. Progress is stored locally in IndexedDB.

## How it plays (tycoon)

- Resources come from **nodes grouped in named zones** (Ice field, Crystal grove, Mineral quarry, Ice
  pinnacles, Northern ice, Frozen lake; every other region has its own nodes). The terrain itself is not
  dug. A depleted node leaves a remnant that grows back and respawns (45 s for ice, longer for rarer ones).
- **Tap a node** and your miner walks over and works it. **Standing near a zone**, the miner keeps
  harvesting the nearest nodes on its own until the backpack is full.
- **Entering the base** empties the backpack into the Storage (before you have one, walking past the Sales station sells it).
- The base is compact: Storage in the centre, the machine row behind it with short conveyors, and the
  other buildings around the plaza; resource zones sit right outside the base.
- **Shop** (big button / top-right): buy and upgrade every building, tools and vehicles. Tap a building in
  the world to open its panel.
- Unique finds sit inside glittering ice mounds; break them to add them to the collection.

| Action | iPhone (portrait) | Desktop |
|---|---|---|
| Move | Put a finger anywhere and drag (floating joystick) | WASD / arrows |
| Send the miner / open a building | Tap a node or a building | Click |
| Zoom camera | Pinch with two fingers | Mouse wheel |
| Shop | Shop button | Wrench button (top right) |
| Ride / get off | Hand button near vehicles | E |
| Map / inventory / menu | Top-right buttons | M / Tab / Esc |

## What is implemented

**Milestone 1 — Playable core (done)**
- PWA: manifest (fullscreen, portrait), service worker precache, iOS meta tags, icons, rotate-to-portrait hint.
- Frozen Valley: 160×64×160 m smooth voxel ice field (surface nets), chunked meshing, ice spires,
  cliffs with overhangs, a frozen lake, natural worm caves, a hidden crystal chamber behind the north
  cliff and a deep ancient grotto; layered materials (snow → ice → compact ice → ancient ice → bedrock,
  with crystal and mineral veins and rock outcrops).
- First-person controller with capsule collision against the ice field, buildings, trees and formations.
- Mining with progressive damage: per-material durability, three crack stages (decals), chips, dents,
  then a break that excavates a crater, throws physical fragments and drops resources. Tunnels and holes
  are permanent and saved. Different sounds per material and tool, camera shake, hit feedback.
- Destructible formations (ice boulders, crystal clusters, violet crystals, mineral rocks) with a crack
  shader driven by per-instance damage; they regrow after a while so regions never run dry.
- Resource drops that bounce, settle and fly into the backpack; capacity limits.
- Hands + 5 tools with distinct models, animations and stats (pickaxe, reinforced pickaxe, heavy hammer,
  pneumatic hammer, industrial drill).
- IndexedDB save with backup slot, autosave (every 40 s, on key events and when the app is hidden),
  manual save, export/import, delete.

**Milestone 2 — Base & economy (done)**
- Central headquarters with cabin and sales station prebuilt; construction plots for storage, workshop,
  crew quarters, crusher, purifier and smelter, each upgradeable (3–4 levels) and visibly rising when built.
- Backpack / storage / collection inventories; sales (per item or whole backpack); auto-sale rules
  (keep / sell / keep a minimum) applied on deposit and on production; collection finds are never sold.
- Contracts board: 3 offers built from resources you can actually obtain, accept up to 3, deliver from
  storage + backpack, refresh timer.
- Processing: crusher (ice → commercial blocks), purifier (pure → premium ice), smelter (ore → ingots),
  pulling from storage, with conveyors carrying product into the warehouse; production continues while
  the game is closed (capped at 8 h).
- Guided objectives with a compass marker.

**Milestone 3 — Industry (done)**
- Production chains with 6 machines: crusher, purifier, smelter, sorter (common → pure ice), compactor
  (blocks → compressed ice) and separator (crystal → crystal components).
- Energy: power plant (3 levels) + a small base grid; every machine draws kW and slows down proportionally
  when demand exceeds supply.
- Logistics: after researching *Conveyor belts*, route each machine's output to storage, to a direct-sale
  chute or into another machine (e.g. Crusher → Compactor). Belts in the world follow the chosen route.
- Workers and automation: crew quarters, hiring, 5 roles, training, offline output, visible agents.

**Milestone 4 — Exploration (done)**
- World map with 5 regions, each generated with its own terrain, materials, mood and secrets:
  Frozen Valley (base), Crystal Caves (cavern network, headlamp, violet geode hall), Ancient Glacier
  (crevasses, fossil blocks), Frozen Industrial (abandoned station, tanks, cranes, salvageable scrap) and
  The Abyss (terraced pit with violet crystal and the Monolith). Regions unlock with requirements + cost
  or through a *New territory* expedition; holes, formations and finds are saved per region.
- 21 unique discoveries across the five categories, with an outpost in every region to return.
- Six vehicles from the Workshop/Garage: snowmobile, exploration crawler (long-range find scanner),
  cargo truck, excavator (digs with the bucket), mobile drill rig (drills straight down) and industrial
  truck. Vehicles travel with you between regions and can be recalled to the garage.
- Museum that exhibits every find on pedestals and pays a reward per completed category.

**Milestone 5 — Advanced systems (done)**
- Laboratory with a 16-node tech tree in Extraction / Industry / Exploration (tool power, yields, machine
  speed, storage, power grid, scanner, region access, vehicles, expedition speed and slots). Research runs in
  real time, also while the game is closed.
- Expeditions: pick mission type (extraction, minerals, fossils, archaeology, science, new territory),
  destination, crew and optional vehicle; they run in real time and report their rewards.
- Large projects: the Great Drill (4 stages, then passive deep extraction every hour) and the Export Port
  (3 stages, then +15% on every sale), each growing visibly stage by stage.

**Look**: procedural triplanar detail texture (fine grain, crack networks, frost) with per-pixel bump on
all terrain, procedural planks / corrugated metal / concrete / brick / worn paint on buildings and vehicles,
image-based lighting from the sky, and a cinematic grade (split toning, contrast, vignette, grain) on
Medium and High.

## Architecture

```
src/
  core/      Game loop & orchestration, events, seeded noise
  render/    Renderer & quality tiers, sky/aurora/fog/mountains/snow/trees, shaders, icon renderer
  world/     VoxelField (signed field + carve + raycast), TerrainGen, SurfaceNets, ChunkManager,
             Props (destructible formations), Discoveries
  player/    Input (touch + keyboard/mouse), Player (physics), ViewModel (hands & tools)
  mining/    MiningSystem (damage → break → excavation → yields), Effects (fragments, particles,
             cracks), Pickups
  economy/   Economy (inventory, sales, auto-sale, contracts, buildings, production), Workers
  base/      Base layout, procedural building models, worker agents
  audio/     Procedural Web Audio
  ui/        HUD, menus, panels, i18n, icons, styles
  save/      IndexedDB persistence + settings
  data/      Materials, resources, tools, buildings, collection, workers
```

Mobile performance choices: one field array per region with 16³ chunk meshing (only touched chunks are
remeshed) drawn as 32×32 m column groups (~25 terrain draw calls), static building parts merged per
material (a fully built base is ~300 draw calls including the shadow pass), instancing for formations, trees, fragments, pickups and conveyor items, a pooled point-light
set assigned to the nearest lamps, pooled particles/decals, distance culling, scalable quality
(pixel ratio, shadows, bloom, draw distance, snow density) with automatic downgrade if the frame rate drops.

## Testing checklist
1. New game → hold ⛏ on snow/ice: cracks grow, then the ice breaks and drops fly into the backpack.
2. Walk to the sales station (compass marker) → sell. Build Storage → deposit happens when you use it.
3. Build the Workshop → craft the Reinforced pickaxe → switch tools from the tool bar.
4. Build the Crusher → put common ice in storage → watch blocks ride the conveyor.
5. Build the Crew quarters → hire a miner → the worker walks to an ice face; output shows per minute.
6. Craft the Snowmobile at the Workshop → walk to it → Ride → drive with the joystick, look-drag to orbit.
7. Find the cave in the north cliff (compass marker) and the crystal chamber inside.
8. Look for golden shimmers in the snow and dig: unearth a discovery, then open Inventory → Collection.
9. Close the app, reopen → Continue: position, holes, buildings, crew and production are restored, with
   an "offline production" summary.

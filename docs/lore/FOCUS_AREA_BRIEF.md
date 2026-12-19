> ⚠️ **SPOILERS.** This file names discoveries, points of interest and mechanisms in the Arrival
> Basin focus area. Creative director: stop reading here unless you want the opening area spoiled.

# Arrival Basin focus-area brief (D-032)

Agents-only brief for **T-M2-A3-20** (D-028). Defines the experiential purpose, deliberate
composition, points of interest (land and underwater), placement rules for `@A2`, interaction and
feedback expectations for `@A5`, and art/audio cues for `@A4` and `@A6` across the ~300 m
**Arrival Basin focus area** (`X ∈ [−128, 128] m`, `Z ∈ [−128, 128] m`).

Supersedes the earlier scattered-pool layout in [BASIN_PLACEMENT.md](BASIN_PLACEMENT.md) for the
western/northern sea bathymetry while keeping all 13 existing `arrival_basin` discovery IDs and
spawn `[16, 8, 80]` intact (D-005).

---

## 1. Purpose of the focus area

The focus area must feel like a complete, rewarding 10–15 minute slice of **Beyond the Known**
even before the player leaves the starting region:

1. **Immediate pull from spawn:** Standing at `[16, 8, 80]` facing north (`−Z`), the player sees a
   clear primary architectural destination (`Split-Blade Archway`, ~33 m ahead) framing an open,
   deep sea beyond, with the `Inert Survey Craft` resting right beside them (`9 m` east-southeast)
   and the `Coastal Aperture` & `Eastern Headland` visible across the amphitheatre.
2. **Deliberate curiosity loop (Land → Shore → Sea → Realisation):**
   - **Terrace & Archway (minutes 0–3):** Scan the inert craft, walk through the tall split-blade
     piers, follow the dry stepped sluice channels down to the humming central terrace, and test
     both the **scanner** and **signal receiver**.
   - **Shore & Living Shelf (minutes 3–6):** Reach the real waterline, observe moonless vertical
     tide pools and rhythmic coastal fronds, listen to the harmless **Chime-Shell Grazers** on the
     rock shelf, and inspect the uncorroded alloy joint and carved ratio plinth.
   - **Coastal Mechanism (minutes 6–8):** Operate the three-pillar recessed hatch overlooking the
     sea (`puz_basin_upper_conduit`, knowledge-free `1:2:3` alignment) for immediate physical,
     visual and musical feedback.
   - **Into the Real Sea (minutes 8–15):** Swim out over the shallow shelf (`−4 m`), dive through
     the **Sunken Rib Arch (`−10 m`)** where stone architecture continues unbroken underwater and
     wall flutes sing cleanly, then push down to the **Deep Seabed Resonator (`−20 m`)** where the
     receiver signal peaks and glowing fronds frame the deep floor.
3. **First earned understanding:** Even inside the focus area, connecting observations in the
   journal (or solving the coastal mechanism) earns the first two Layer A insights
   (`ins_hollow_world` and `ins_harmonic_grammar`), proving the core loop: _observe → connect →
   understand_.

---

## 2. Six deliberate points of interest (land and underwater)

Every object in the focus area serves one of these six POIs, a connecting path, or a framing
sightline. Remove any prop, boulder or plant cluster that does not serve one of these roles.

| POI   | Name                                             | Zone & Depth                                  | Discovery / Puzzle IDs                                                                               | What draws the player                                                                                                                                              | What they do & feel                                                                                                                                                              |
| ----- | ------------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Arrival Terrace & Survey Craft**               | Dry terrace (`Y = +8 m`)                      | `basin_silent_craft`                                                                                 | Intact craft resting 9 m from spawn on a flat stone pad; cool hull silhouette against dark basalt                                                                  | **Scan** (`hold`): learns the drive is undamaged and deflected toward a signal directly below; sets the opening question                                                         |
| **2** | **Split-Blade Archway & Sounding Terrace**       | Upper-to-lower slope (`Y = +6 m` → `+2.75 m`) | `basin_split_blade_arches`, `basin_dry_channels`, `basin_subterranean_hum`, `basin_hollow_sounding`  | **Primary destination from spawn:** tall canted piers framing the sea, stepped stone channels leading straight downhill, steady low hum rising from the floor vent | **Scan** piers & channels, **Listen** at the vent with receiver, **Scan** bedrock sounding slab for the first hollow-crust anomaly                                               |
| **3** | **Tidal Shore & Chime-Shell Shelf**              | Shoreline (`Y = −1.5 m` to `+1.5 m`)          | `basin_radial_tide_pools`, `basin_tide_glass_fronds`, `basin_chime_shell_echo`                       | Glint of open sea, rhythmic upwelling pools, swaying translucent stalks, small shelled grazers moving on wet stone                                                 | **Approach** tide pools (`proximity`), **Scan** submerged stalks, **Listen** / approach grazers to hear their harmonic ping linger over hollow floor                             |
| **4** | **Coastal Aperture & Ratio Plinth**              | Northern shore (`Y = +1.1 m` to `+1.3 m`)     | `basin_uncorroded_alloy`, `basin_coastal_glyphs`, `basin_sealed_aperture`, `puz_basin_upper_conduit` | Three waist-high stone-and-alloy pillars beside a flush hatch and a carved plinth overlooking the deep sea                                                         | **Scan** unblemished alloy joint, **Read** notched ratio plinth, **Interact** with pillars (`1:2:3`) for immediate hatch recess shift, triad chord and luminous lock bar         |
| **5** | **Sunken Rib Arch** _(new underwater POI)_       | Mid-depth sea shelf (`Y = −10 m`)             | `basin_sunken_rib_arch`, `basin_submerged_vent_flute`                                                | Dark curved stone ribs visible from the headland and shore descending smoothly into clear teal-blue water; stronger receiver pull underwater                       | **Dive** through the arch, **Scan** the unbroken submerged masonry, **Listen** to fluted wall vents that sing far cleaner underwater than in air                                 |
| **6** | **Deep Seabed Resonator** _(new underwater POI)_ | Deep sea pocket (`Y = −20 m`)                 | `basin_seabed_resonator`                                                                             | Strongest, cleanest receiver pulse in the focus area; pale citron bioluminescent fronds ringing a sunken alloy dish on the −20 m shelf                             | **Deep dive** (requires deliberate breath management), **Scan** the seabed dish to confirm the deep harmonic source and spot the shelf continuing north toward `submerged_ruins` |

**Flank framing (optional high-ground views, not required for the core loop):**

- **Southeastern Overlook (`[64, 15.26, 64]`, `basin_compact_horizon`):** Wide amphitheatre view of
  the whole focus area and open sea, plus two distant horizon silhouettes (`silent_city` to NNW,
  `the_fracture` to ENE).
- **Eastern Headland (`[32, 12, -24]`, `basin_gravity_reading`):** Elevated stone datum post
  looking straight down into the clear sea so players can spot POI 5 (`Sunken Rib Arch`) from dry
  land before diving.

---

## 3. Placement & composition notes for `@A2` (`T-M2-A2-20`, `T-M2-A2-21`, `T-M2-A2-22`)

### A. Spawn & required sightlines

Keep spawn at **`[16, 8, 80]`** facing north (`−Z`, yaw `0°`):

1. **From spawn (`[16, 8, 80]`):**
   - **Primary destination (dead ahead, slightly left):** POI 2 `Split-Blade Archway` at `[8, 6, 48]`
     (`33 m` away), framing the glint of the open sea beyond.
   - **Secondary POI 1 (immediate right):** POI 1 `Survey Craft` at `[24, 8, 84]` (`9 m` away,
     clear of cliff clutter).
   - **Secondary POI 2 (mid-distance ahead-left / ahead-right):** The open sea horizon (`X < 0`)
     and the silhouette of the `Eastern Headland` (`[32, 12, -24]`) framing the bowl.
   - Keep `≥ 33%` open sky and no ridge higher than `Y = +7 m` between `Z = 80` and `Z = 40` along
     `X ∈ [−8, +24]`.
2. **From Split-Blade Archway (`[8, 6, 48]`):** Unbroken downward path along `Dry Stepped Channels`
   (`[-8, 3.13, 28]`) straight to the `Acoustic Vent` (`[0, 2.75, 12]`) and `Radial Tide Pools`
   (`[-20, 0.19, 12]`).
3. **From Eastern Headland (`[32, 12, -24]`):** Clear downward sightline across the shoreline into
   the `−10 m` `Sunken Rib Arch` (`[-46, -10, -14]`) and `Coastal Aperture` (`[-26, 1.13, -56]`).
4. **From Coastal Aperture (`[-26, 1.13, -56]`):** Both `Notched Plinth` (`[-22, 1.19, -52]`) and
   the underwater drop-off toward POI 5 & POI 6 visible in one turn.

### B. A real sea (replacing the small pools)

Per D-032, replace the small isolated western pool with a **wide, deep coastal sea** (`Y = 0 m`
surface) spanning the western and northwestern basin (`X ≤ −16 m`, opening continuously to the
western/northern tile edge with a distant horizon water plane):

- **Shallow wading & shore shelf (`Y = 0 m` to `−3 m`):** `X ∈ [−34, −16] m`, `Z ∈ [−40, +24] m`.
  Home to `basin_radial_tide_pools` (`[-20, 0.19, 12]`) and `basin_tide_glass_fronds`
  (`[-16, -1.5, -8]`). Easy walk-in entry and climb-out slope (`≤ 15°`).
- **Mid-depth submerged shelf (`Y = −8 m` to `−12 m`):** `X ∈ [−58, −34] m`, `Z ∈ [−32, +8] m`.
  Home to **POI 5: Sunken Rib Arch** (`[-46, -10, -14]`, flanking flute vent `[-50, -11.5, -22]`).
  Clear enough to see from the surface on medium/high visibility; reachable on half a breath.
- **Deep seabed pocket (`Y = −18 m` to `−22 m`):** `X ∈ [−88, −56] m`, `Z ∈ [−62, −28] m`.
  Home to **POI 6: Deep Seabed Resonator** (`[-68, -20, -44]`). Surrounded by stepped rock walls
  that shelter the pocket and open northward toward the future M3 shelf (`Z = −128 m`).
- **Terrain flexibility:** Exact `X/Z` coordinates for POI 5 and POI 6 may shift by `±8 m` during
  `T-M2-A2-21` sculpting so long as POI 5 sits at `−9 m` to `−12 m` depth on the mid shelf and
  POI 6 sits at `−18 m` to `−22 m` depth in the deep pocket with a clear swim line between them.

### C. Purposeful prop, rock and plant placement (`T-M2-A2-22`)

- **Paths:** Frame the walk from Spawn → Archway → Dry Channels → Sounding Vent → Tide Pools →
  Chime-Shell Shelf → Coastal Aperture with low guide-stones and edge clusters. No random boulders
  blocking lines of sight.
- **Plants:** Cluster coastal fans/cups along wet shore joints (`Y = −1 m` to `+2 m`) and place
  tall swaying fronds underwater beside POI 5 and ringing POI 6 (`−10 m` and `−20 m`) so living
  flora visually marks underwater destinations.
- **Rocks:** Use rocks to shape the headland rim, shelter the arrival pad, and form natural
  underwater archways/shelves leading from POI 5 to POI 6. Remove any isolated filler scatter.

---

## 4. Interaction, tool & feedback notes for `@A5` (`T-M2-A5-20`, `T-M2-A5-21`, `T-M2-A5-22`)

All interactions obey **D-006 (knowledge never gates mechanisms)** and **D-019 (no combat)**.

### A. Swimming & diving envelope (`T-M2-A5-20`)

- **Neutral buoyancy:** With no vertical input, the player holds their current depth (`Space`
  ascends, `C` dives; no automatic surfacing while breath > 0).
- **Breath pacing for POI 5 & POI 6:**
  - From surface (`Y = 0`) to POI 5 (`Y = −10 m`) and back should consume roughly **35–45%** of a
    full breath bar, leaving comfortable time to scan and listen.
  - From surface (`Y = 0`) to POI 6 (`Y = −20 m`), scanning the resonator, and returning should
    consume roughly **70–85%** of a full breath bar — exciting and tangible, with assisted ascent
    safely returning the player if they linger too long (D-029).

### B. Focus-area POI interactions & feedback (`T-M2-A5-22`)

Every POI must deliver **immediate multi-sensory feedback** (view-model tool response + audio cue +
visual/world reaction + journal recording notification):

| POI | Target / Entity                                                                                    | Trigger verb                   | World & tool feedback                                                                                                                                                                        | Discovery / Puzzle recorded                                                        |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | Survey Craft (`[24, 8, 84]`)                                                                       | `scan` (hold)                  | Scanner sweep pulse + hull readout chime + journal entry                                                                                                                                     | `basin_silent_craft`                                                               |
| 2   | Split-Blade Piers (`[8, 6, 48]`), Dry Channels (`[-8, 3.13, 28]`), Sounding Slab (`[20, 4.38, 4]`) | `scan` (hold)                  | Scanner sweep + deep hollow echo return on sounding slab                                                                                                                                     | `basin_split_blade_arches`, `basin_dry_channels`, `basin_hollow_sounding`          |
| 2   | Acoustic Vent (`[0, 2.75, 12]`)                                                                    | `listen` (interact / receiver) | Surface receiver anchor peaks here (~12 s beat swell) + subtle shimmer/dust cue                                                                                                              | `basin_subterranean_hum`                                                           |
| 3   | Tide Pools (`[-20, 0.19, 12]`)                                                                     | `proximity`                    | Water-well sound + gentle notification on first visit                                                                                                                                        | `basin_radial_tide_pools`                                                          |
| 3   | Coastal Fronds (`[-16, -1.5, -8]`)                                                                 | `scan` (hold)                  | Scanner sweep + frond sway pulse                                                                                                                                                             | `basin_tide_glass_fronds`                                                          |
| 3   | Chime-Shell Shelf (`[-4, 1.5, -24]`)                                                               | `listen` / `scan`              | Grazer tucks against stone and emits resonant harmonic ping                                                                                                                                  | `basin_chime_shell_echo`                                                           |
| 4   | Alloy Lip (`[-12, 1.25, -40]`), Ratio Plinth (`[-22, 1.19, -52]`)                                  | `scan` / `read`                | Crisp metallic resonance on alloy; clear text card on plinth                                                                                                                                 | `basin_uncorroded_alloy`, `basin_coastal_glyphs`                                   |
| 4   | Three-Pillar Hatch (`[-26, 1.13, -56]`)                                                            | `interact` (`use`)             | Each pillar cycles `1–4` with distinct pitch + notch lift; `1:2:3` immediately opens hatch recess, plays triad chord, lights lock bar, fires `notifyPuzzleSolved('puz_basin_upper_conduit')` | `basin_sealed_aperture` + `puz_basin_upper_conduit` (earns `ins_harmonic_grammar`) |
| 5   | Sunken Rib Arch (`[-46, -10, -14]`)                                                                | `scan` (hold underwater)       | Underwater scanner sweep + stone resonance ping                                                                                                                                              | `basin_sunken_rib_arch`                                                            |
| 5   | Submerged Vent Flute (`[-50, -11.5, -22]`)                                                         | `listen` (underwater)          | Pure sustained underwater harmonic note + caption                                                                                                                                            | `basin_submerged_vent_flute`                                                       |
| 6   | Deep Seabed Resonator (`[-68, -20, -44]`)                                                          | `scan` (hold underwater)       | Primary submerged receiver anchor (`1.5×` gain below `Y = −1 m`); scan triggers warm harmonic swell + citron rim pulse                                                                       | `basin_seabed_resonator`                                                           |

### C. Signal receiver anchors

Update `src/gameplay/receiver.ts` anchors when `T-M2-A2-21` reshapes the sea:

- **Surface anchor:** `[0, 1.5, 12]` (`basin_subterranean_hum`, 12 s beat modulation).
- **Submerged anchor:** Move from old pool pocket `[-48, -7, -32]` to **POI 6 Deep Seabed
  Resonator** `[-68, -20, -44]` (`submerged: true`, `1.5×` gain below `Y = −1 m`), so pulling out
  the receiver on the shore or in shallow water visibly and audibly leads the player down through
  POI 5 (`Sunken Rib Arch`) straight to POI 6.

---

## 5. Art & soundscape handoff notes for `@A4` and `@A6`

- **For `@A4` (`T-M2-A4-21`, `T-M2-A4-22`):**
  - Keep one coherent coastal palette: dark weathered volcanic basalt, pale slate-grey ancient
    stonework, warm brushed matte alloy accents (`#B78962`), and pale citron-bioluminescent highlights
    exclusively on active conduits and deep fronds (never neon clutter).
  - POI 5 (`Sunken Rib Arch`) and POI 6 (`Deep Seabed Resonator`) need bold, unmistakable
    silhouettes readable in underwater blue-teal fog at 15–25 m range.
- **For `@A6` (`T-M2-A6-20`, `T-M2-A6-21`, `T-M2-A6-22`):**
  - Three distinct layered ambience beds across the focus area: (1) dry upper terrace wind and
    distant surf, (2) shoreline lap and tide-pool upwelling, (3) deep underwater low-pass hush
    where the subterranean chord becomes clearer with depth.
  - All 6 POIs and both Layer A insights (`ins_hollow_world`, `ins_harmonic_grammar`) are wired in
    content JSON (`T-M2-A3-21`) so journal recording and connection testing can be verified in the
    focus area.

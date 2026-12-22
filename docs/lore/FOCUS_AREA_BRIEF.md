> ⚠️ **Spoilers.** Names discoveries, places and mechanisms in the opening area.

# Arrival Basin: the opening area

What the first 300 m of the Arrival Basin (`X ∈ [−128, 128] m`, `Z ∈ [−128, 128] m`) are for, on land
and under water. For the sea it replaces the pool layout in [BASIN_PLACEMENT.md](BASIN_PLACEMENT.md).

---

## 1. What it is for

A complete, rewarding 10–15 minutes before the player leaves the starting region:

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

## 2. Six points of interest

Every object here belongs to one of these six places, a path between them or a sightline.

| POI   | Name                                       | Zone & Depth                                  | Discovery / Puzzle IDs                                                                               | What draws the player                                                                                                                                              | What they do & feel                                                                                                                                                              |
| ----- | ------------------------------------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Arrival Terrace & Survey Craft**         | Dry terrace (`Y = +8 m`)                      | `basin_silent_craft`                                                                                 | Intact craft resting 9 m from spawn on a flat stone pad; cool hull silhouette against dark basalt                                                                  | **Scan** (`hold`): learns the drive is undamaged and deflected toward a signal directly below; sets the opening question                                                         |
| **2** | **Split-Blade Archway & Sounding Terrace** | Upper-to-lower slope (`Y = +6 m` → `+2.75 m`) | `basin_split_blade_arches`, `basin_dry_channels`, `basin_subterranean_hum`, `basin_hollow_sounding`  | **Primary destination from spawn:** tall canted piers framing the sea, stepped stone channels leading straight downhill, steady low hum rising from the floor vent | **Scan** piers & channels, **Listen** at the vent with receiver, **Scan** bedrock sounding slab for the first hollow-crust anomaly                                               |
| **3** | **Tidal Shore & Chime-Shell Shelf**        | Shoreline (`Y = −1.5 m` to `+1.5 m`)          | `basin_radial_tide_pools`, `basin_tide_glass_fronds`, `basin_chime_shell_echo`                       | Glint of open sea, rhythmic upwelling pools, swaying translucent stalks, small shelled grazers moving on wet stone                                                 | **Approach** tide pools (`proximity`), **Scan** submerged stalks, **Listen** / approach grazers to hear their harmonic ping linger over hollow floor                             |
| **4** | **Coastal Aperture & Ratio Plinth**        | Northern shore (`Y = +1.1 m` to `+1.3 m`)     | `basin_uncorroded_alloy`, `basin_coastal_glyphs`, `basin_sealed_aperture`, `puz_basin_upper_conduit` | Three waist-high stone-and-alloy pillars beside a flush hatch and a carved plinth overlooking the deep sea                                                         | **Scan** unblemished alloy joint, **Read** notched ratio plinth, **Interact** with pillars (`1:2:3`) for immediate hatch recess shift, triad chord and luminous lock bar         |
| **5** | **Sunken Rib Arch**                        | Mid-depth sea shelf (`Y = −10 m`)             | `basin_sunken_rib_arch`, `basin_submerged_vent_flute`                                                | Dark curved stone ribs visible from the headland and shore descending smoothly into clear teal-blue water; stronger receiver pull underwater                       | **Dive** through the arch, **Scan** the unbroken submerged masonry, **Listen** to fluted wall vents that sing far cleaner underwater than in air                                 |
| **6** | **Deep Seabed Resonator**                  | Deep sea pocket (`Y = −20 m`)                 | `basin_seabed_resonator`                                                                             | Strongest, cleanest receiver pulse in the focus area; pale citron bioluminescent fronds ringing a sunken alloy dish on the −20 m shelf                             | **Deep dive** (requires deliberate breath management), **Scan** the seabed dish to confirm the deep harmonic source and spot the shelf continuing north toward `submerged_ruins` |

**Flank framing (optional high-ground views):**

- **Southeastern Overlook (`[64, 15.26, 64]`, `basin_compact_horizon`):** Wide amphitheatre view of
  the whole focus area and open sea, plus two distant horizon silhouettes (`silent_city` to NNW,
  `the_fracture` to ENE).
- **Eastern Headland (`[32, 12, -24]`, `basin_gravity_reading`):** Elevated stone datum post
  looking straight down into the clear sea so players can spot POI 5 (`Sunken Rib Arch`) from dry
  land before diving.

---

## 3. Layout

### A. Sightlines

The player starts at **`[16, 8, 80]`** facing north (`−Z`):

1. **From spawn (`[16, 8, 80]`):**
   - **Primary destination (dead ahead, slightly left):** POI 2 `Split-Blade Archway` at `[8, 6, 48]`
     (`33 m` away), framing the glint of the open sea beyond.
   - **Secondary POI 1 (immediate right):** POI 1 `Survey Craft` at `[24, 8, 84]` (`9 m` away,
     clear of cliff clutter).
   - **Secondary POI 2 (mid-distance ahead-left / ahead-right):** The open sea horizon (`X < 0`)
     and the silhouette of the `Eastern Headland` (`[32, 12, -24]`) framing the bowl.
   - At least a third is open sky, with no ridge higher than `Y = +7 m` between `Z = 80` and `Z = 40` along
     `X ∈ [−8, +24]`.
2. **From Split-Blade Archway (`[8, 6, 48]`):** Unbroken downward path along `Dry Stepped Channels`
   (`[-8, 3.13, 28]`) straight to the `Acoustic Vent` (`[0, 2.75, 12]`) and `Radial Tide Pools`
   (`[-20, 0.19, 12]`).
3. **From Eastern Headland (`[32, 12, -24]`):** Clear downward sightline across the shoreline into
   the `−10 m` `Sunken Rib Arch` (`[-46, -10, -14]`) and `Coastal Aperture` (`[-26, 1.13, -56]`).
4. **From Coastal Aperture (`[-26, 1.13, -56]`):** Both `Notched Plinth` (`[-22, 1.19, -52]`) and
   the underwater drop-off toward POI 5 & POI 6 visible in one turn.

### B. The sea

A wide, deep coastal sea (`Y = 0 m` surface) fills the western and northwestern basin (`X ≤ −16 m`)
and runs on to a distant water horizon:

- **Shallow wading & shore shelf (`Y = 0 m` to `−3 m`):** `X ∈ [−34, −16] m`, `Z ∈ [−40, +24] m`.
  Home to `basin_radial_tide_pools` (`[-20, 0.19, 12]`) and `basin_tide_glass_fronds`
  (`[-16, -1.5, -8]`). Easy walk-in entry and climb-out slope (`≤ 15°`).
- **Mid-depth submerged shelf (`Y = −8 m` to `−12 m`):** `X ∈ [−58, −34] m`, `Z ∈ [−32, +8] m`.
  Home to **POI 5: Sunken Rib Arch** (`[-46, -10, -14]`, flanking flute vent `[-50, -11.5, -22]`).
  Clear enough to see from the surface on medium/high visibility; reachable on half a breath.
- **Deep seabed pocket (`Y = −18 m` to `−22 m`):** `X ∈ [−88, −56] m`, `Z ∈ [−62, −28] m`.
  Home to **POI 6: Deep Seabed Resonator** (`[-68, -20, -44]`). Surrounded by stepped rock walls
  that shelter the pocket and open northward toward the shelf at `Z = −128 m`.

### C. Paths, plants and rocks

- **Paths:** Low guide-stones and edge clusters frame the walk from Spawn → Archway → Dry Channels →
  Sounding Vent → Tide Pools → Chime-Shell Shelf → Coastal Aperture.
- **Plants:** Coastal fans and cups cluster along wet shore joints (`Y = −1 m` to `+2 m`), and tall
  swaying fronds stand underwater beside POI 5 and ringing POI 6 (`−10 m` and `−20 m`) so living
  flora marks underwater destinations.
- **Rocks:** They shape the headland rim, shelter the arrival pad, and form natural underwater arches
  and shelves leading from POI 5 to POI 6.

---

## 4. What the player does

### A. Swimming and diving

- **Neutral buoyancy:** With no vertical input, the player holds their current depth (`Space`
  ascends, `C` dives; no automatic surfacing while breath > 0).
- **Breath pacing for POI 5 & POI 6:**
  - From surface (`Y = 0`) to POI 5 (`Y = −10 m`) and back takes roughly **35–45%** of a
    full breath bar, leaving comfortable time to scan and listen.
  - From surface (`Y = 0`) to POI 6 (`Y = −20 m`), scanning the resonator, and returning takes
    roughly **70–85%** of a full breath bar — exciting and tangible, with assisted ascent
    safely returning the player if they linger too long.

### B. Feedback at each place

Everything answers at once: the tool in hand, a sound, something in the world and the journal.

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

### C. Signals

- **Surface anchor:** `[0, 1.5, 12]` (`basin_subterranean_hum`, 12 s beat modulation).
- **Submerged anchor:** **POI 6 Deep Seabed Resonator** `[-68, -20, -44]`, stronger under water, so pulling out
  the receiver on the shore or in shallow water visibly and audibly leads the player down through
  POI 5 (`Sunken Rib Arch`) straight to POI 6.

---

## 5. Look and sound

- One coherent coastal palette: dark weathered volcanic basalt, pale slate-grey ancient stonework,
  warm brushed matte alloy accents (`#B78962`), and pale citron-bioluminescent highlights only on
  active conduits and deep fronds.
- The Sunken Rib Arch and the Deep Seabed Resonator have bold silhouettes that read through blue-teal
  water at 15–25 m.
- Three layered ambiences: dry upper terrace wind and distant surf, shoreline lap and tide-pool
  upwelling, and a deep underwater hush where the subterranean chord becomes clearer with depth.

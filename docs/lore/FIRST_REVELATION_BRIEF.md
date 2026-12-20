> ⚠️ **SPOILERS (agents only, D-028).** This file describes the M4 first revelation, its
> choreography, audio/lighting cues and second-region creature behaviour. Creative director: stop
> reading here unless you want the vertical slice's turning point spoiled.

# First revelation staging brief (`ins_rev1_downward_instrument`)

Agents-only brief for **T-M4-A3-02** (D-028). Coordinates the physical moment, sightlines,
lighting/colour moods, audio transition, breath pacing, journal payoff and second-region creature
specification across `@A1`, `@A2`, `@A4`, `@A5` and `@A6` for the **M4 vertical-slice turning
point**.

_Status: v1 (M4 prep). Paired with `content/insights/chain1_revelation.json`,
`content/discoveries/submerged_ruins.json`, `content/puzzles/submerged_ruins.json`,
`content/creatures/ruins_phase_drifter.json`, `docs/lore/SUBMERGED_RUINS_PLACEMENT.md` and
`docs/lore/PUZZLE_SPECS.md`._

---

## 1. What the moment must make the player feel

Across the first 15–25 minutes in `arrival_basin`, the player holds **Misconception 1**: _"An
ancient alien coastal settlement or shrine was abandoned after rising seas flooded the lower
shore."_

The **First Revelation (`ins_rev1_downward_instrument`)** overturns that assumption without a single
line of exposition or narration:

1. **Physical realisation before journal confirmation:** Standing at the western overlook of
   Submerged Ruins Bench 2 (`[-18, -26, -224]`) after flooding the air-locked resonance sluice, the
   shutter parts to reveal the **`−52 m` off-axis abyssal cut (`[-30, -52, -220]`)**. Looking down,
   the colossal slate-grey ribs continue unbroken straight into the deep bedrock; looking up and
   south, the exact same geometry rises continuously back towards Arrival Basin's sunlit shore.
2. **Acoustic click:** While the chamber was dry, the seabed beat was only a muffled rattle. The
   instant seawater fills the chamber, the harmonic chord clears and swells through the water
   column—proving in sound what the carved wave-medium tablet (`ruins_liquid_wave_glyphs`) showed in
   stone.
3. **Past rewritten (Pillar 3):** When the player connects their Arrival Basin and Submerged Ruins
   entries in the journal, **`ins_rev1_downward_instrument`** appends **5 recontextualisation
   annotations** across Arrival Basin (`basin_split_blade_arches`, `basin_dry_channels`,
   `basin_radial_tide_pools`, `basin_subterranean_hum`, `basin_uncorroded_alloy`), turning the walk
   back to the starting shore into seeing a familiar place with brand-new eyes.

---

## 2. Beat-by-beat spatial choreography (`#174` shelf coordinates)

| Beat                 | Position `[X, Y, Z]` (m)                              |         Depth | Player experience & visual cue                                                                                                                                    | Content IDs triggered / connected                                                 |
| -------------------- | ----------------------------------------------------- | ------------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **1. Crossing**      | `[-60, -10..-14, -128]`                               |       `−12 m` | Swim north from Arrival Basin's deep seabed dish (`[-68, -20, -44]`) through the open western channel into `submerged_ruins`. Light shafts slope down from `Y=0`. | Region transition `arrival_basin → submerged_ruins`                               |
| **2. Bench 1 ribs**  | `[0, -12, -176]`                                      |       `−12 m` | Monumental canted ribs emerge out of teal fog (`1:2` / `2:3` intervals) descending unbroken into deeper water. Breath-friendly surface directly overhead.         | `ruins_submerged_ribs`, `ruins_acoustic_flutes` (`[18, -13, -184]`)               |
| **3. Alloy descent** | `[-16, -15, -192]` → `[0, -20, -206]`                 | `−15 → −20 m` | Crisp matte alloy seam (`#B78962`) gleams free of silt beside encrusted basalt; a slow pod of `ruins_phase_drifter` swimmers pulses pale citron over Bench 2.     | `ruins_submerged_alloy_seam`, `ruins_phase_drifters`                              |
| **4. Bench 2 floor** | `[0, -26, -224]` & `[14, -24, -218]`                  | `−24 → −26 m` | Receiver clarity peaks sharply over the lower seabed dish; the eastern alcove tablet illustrates wide wave arcs in liquid vs narrow lines in air.                 | `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`                           |
| **5. The Sluice**    | `[-18, -26, -224]`                                    |       `−26 m` | Air-locked stone chamber with two physical intake valves (`[1, 1]`, knowledge-free per D-006). Opening both floods the chamber and slides open the western wall.  | `ruins_flooded_sluice_gate`, `puz_ruins_resonance_sluice` (`ins_built_for_water`) |
| **6. The Overlook**  | `[-18, -26, -224]` looking towards `[-30, -52, -220]` | `−26 → −52 m` | Unobstructed view down into the `−52 m` abyssal cut where ribs and glowing alloy seams plunge deeper, paired with an upward look-back towards Arrival Basin.      | Journal connection earns `ins_rev1_downward_instrument` (5 annotations)           |

---

## 3. Agent-by-agent M4 staging handoffs

### `@A1` — Underwater ruins lighting & depth darkness (`T-M4-A1-01`)

- **Three vertical light zones:**
  1. `Y = 0` to `−14 m` (Bench 1): bright turquoise-mint overhead shafts (`#91E3D2`) grazing the
     upper faces of the descending stone ribs.
  2. `Y = −14` to `−28 m` (Bench 2): deep teal-indigo twilight (`#163242` → `#0E2232`) where a
     cheap player-carried headlamp/torch cone reveals carved tablets (`ruins_liquid_wave_glyphs`)
     and alloy seams within `12–18 m` without flattening distant depth fog.
  3. `Y = −28` to `−52 m` (Abyssal cut `[-30, -52, -220]`): near-black abyssal blue (`#091524`),
     allowing subtle pale-citron (`#DADC8D`) alloy-seam glow on the plunging lower ribs to read as
     an unmistakable vertical scale cue.
- **Revelation transition:** When `puzzle:state-changed` fires `'solved'` for
  `puz_ruins_resonance_sluice`, smoothly lift local conduit emissive contrast and shaft clarity over
  `2.5 s` (or snap cleanly when `reducedMotion` is enabled). Zero extra shadow-casting lights.

### `@A2` — Second-region composition & overlook sightline (`T-M3-A2-10`, `T-M4-A2-02`, `T-M4-A2-03`)

- **Two mandatory sightlines from Bench 2 (`[-18, -26, -224]`):**
  1. **Down-west (`−X`, pitch `−35°`):** Clear sightline straight into the `−52 m` abyssal cut at
     `[-30, -52, -220]` so no lip or boulder hides the plunging lower ribs.
  2. **Up-south (`+Z`, pitch `+30°`):** Unobstructed view back up across Bench 1 (`[0, -12, -176]`)
     towards the sunlit `Y = 0` surface so the player visually connects the flooded ribs with the
     dry upper collar.
- **Breath-safe refuge:** Keep a clear vertical swim column above Bench 1 (`[0, -12, -176]`) and
  coordinate with `@A5` on either a breathable air pocket inside the chamber vestibule or an
  intermediate air-bell vent on Bench 1 (`−12 m`) so exploring Bench 2 (`−26 m`) feels tense without
  repeatedly interrupting reading the tablet (`ruins_liquid_wave_glyphs`).

### `@A4` — Ruins architectural kit, lighting mood & second creature (`T-M4-A4-02`, `T-M4-A4-03`, `T-M4-A4-04`)

- **Ruins kit continuity (`T-M4-A4-02`):** Reuse the exact split-blade / canted-rib visual language
  from Arrival Basin (`#213A49` deep teal-slate stone, `#B78962` brushed matte alloy seams completely
  free of silt/encrustation) at larger vertical scale (`8–18 m` rib spans, 2 LODs).
- **Lighting & colour mood shift (`T-M4-A4-04`, agreed with `@A1`):**
  - _Before sluice flood:_ Cool muted teal shadow (`#16303D`), dim amber-bronze alloy glint, subdued
    ambient contrast.
  - _After sluice flood:_ Cool overhead shafts (`#91E3D2`) balanced against steady, warm pale-citron
    (`#DADC8D`) resonance trace along the downward alloy seams—serene awe, never harsh neon.
- **Second creature model brief — `ruins_phase_drifter` (`Hollow-Spindle Swimmer`, `T-M4-A4-03`):**
  - _Content entry:_ `content/creatures/ruins_phase_drifter.json` (`model: "models/creatures/phase-drifter.glb"`).
  - _Form (`1.4 m` L × `0.65 m` W × `0.85 m` H):_ Translucent hollow-spindle pelagic body with
    three gently curved mineral-vane ribs and a trailing fluted skirt—**no eyes, no face, no jaws,
    no tentacles** (`ART_DIRECTION.md`). Reads in monochrome silhouette like a floating inverted
    spindle lantern.
  - _Palette:_ Cool sea-glass slate body (`#38626E`), dark inner rib core (`#182D3A`), pale-citron
    inner skirt band (`#DADC8D`) that brightens calmly on the 12-second harmonic cycle (steady high-
    value band when `reducedMotion` is enabled).
  - _Budget:_ `LOD0 <= 1,500` triangles, `LOD1 <= 400` triangles, 1 draw call instancing-friendly.

### `@A5` — Second-region interactions, sluice mechanism & pelagic wildlife (`T-M4-A5-01`, `T-M4-A5-02`)

- **Multi-region `FocusSites`:** Expand `FocusSites` (`src/gameplay/focus-sites.ts`) from
  `arrival_basin` only so all 7 `submerged_ruins` discovery locations register their `scan`,
  `listen`, `read` and `interact` hooks cleanly when loaded.
- **Sluice mechanism (`puz_ruins_resonance_sluice`):** Per `PUZZLE_SPECS.md` section 1.2, two
  physical toggle valves (`[0 | 1, 0 | 1]`) at `[-18, -26, -224]`; setting `[1, 1]` immediately
  floods the chamber, slides open the western overlook shutter, records `ruins_flooded_sluice_gate`,
  calls `discovery.notifyPuzzleSolved('puz_ruins_resonance_sluice')` (earning `ins_built_for_water`)
  and emits `puzzle:state-changed` (`'solved'`) without checking any insight (D-006).
- **Deep receiver anchor:** Add `[0, -26, -224]` (`ruins_deep_signal_clarity`, `2.0×` submerged
  clarity gain) to `Receiver` so pulling out the receiver on Bench 1 naturally draws divers down to
  Bench 2.
- **Pelagic pod (`ruins_phase_drifter`):** 3–5 peaceful non-combat swimmers (D-019) drifting in a
  slow figure-eight around `[0, -20, -206]` (`radius 10 m`, `0.4–0.6 m/s`), pulsing pale-citron in
  time with the 12-second beat and pausing gently when scanned (`scanDiscovery: "ruins_phase_drifters"`).

### `@A6` — Journal revelation feedback & audio shift (`T-M4-A6-01`, `T-M4-A6-02`)

- **Audio shift on sluice flood (`T-M4-A6-02`):** Replace the dry chamber's muffled percussive
  rattle with a calm, spacious low sub-harmonic chord rising clearly through the underwater low-pass
  bed (`caption: "Chamber flooded; deep resonance coupled."`), decaying smoothly back into a richer
  Bench 2 ambience bed so the player can linger in silence and look down into the cut.
- **Journal multi-annotation reveal (`T-M4-A6-01`):** When `ins_rev1_downward_instrument` is earned,
  5 earlier Arrival Basin entries receive appended `.journal-annotation` blocks at once. Surface a
  clear, understated indicator on the `Arrival Basin` region tab/heading (e.g. badge or subtle
  status note `"5 earlier entries updated"`) so players notice immediately that revisiting their
  earlier observations reveals new meaning (Pillar 3).

---

## 4. Verification checklist for M4 gate

- [x] `ins_rev1_downward_instrument` live in `content/insights/chain1_revelation.json` with `4`
      reachable 3-discovery connection paths and `5` Arrival Basin recontextualisation annotations.
- [x] `npm run validate:content -- --strict` passes (`0` errors, `0` warnings).
- [x] Live browser Journal UI earns `ins_rev1_downward_instrument`, displays all `5` Arrival Basin
      recontextualisation annotations, and persists them across reload.
- [ ] All 7 `submerged_ruins` sites and `puz_ruins_resonance_sluice` playable in the live default
      build (`@A2`, `@A4`, `@A5`, `@A6`).
- [ ] Blind play-test run using [BLIND_TEST_TEMPLATE.md](BLIND_TEST_TEMPLATE.md) confirms players
      reach the revelation unaided.

> ⚠️ **SPOILERS (agents only, D-028).** This file describes the M4 first revelation, its
> choreography, audio/lighting cues and second-region creature behaviour. Creative director: stop
> reading here unless you want the vertical slice's turning point spoiled.

# First revelation staging brief (`ins_rev1_downward_instrument`)

Agents-only brief for **T-M4-A3-02** (D-028). Coordinates the physical moment, sightlines,
lighting/colour moods, audio transition, breath pacing, journal payoff and second-region creature
specification across `@A1`, `@A2`, `@A4`, `@A5` and `@A6` for the **M4 vertical-slice turning
point**.

_Status: v2 (M4, T-M4-A3-04 — reconciled against `@A2`'s final `#216`/`#220` shelf terrain and
`@A5`'s merged `#229`/`#230`/`#232` gameplay systems). Paired with
`content/insights/chain1_revelation.json`, `content/discoveries/submerged_ruins.json`,
`content/puzzles/submerged_ruins.json`, `content/creatures/ruins_phase_drifter.json`,
`docs/lore/SUBMERGED_RUINS_PLACEMENT.md` and `docs/lore/PUZZLE_SPECS.md`._

---

## 1. What the moment must make the player feel

Across the first 15–25 minutes in `arrival_basin`, the player holds **Misconception 1**: _"An
ancient alien coastal settlement or shrine was abandoned after rising seas flooded the lower
shore."_

The **First Revelation (`ins_rev1_downward_instrument`)** overturns that assumption without a single
line of exposition or narration:

1. **Physical realisation before journal confirmation:** Standing on the flat `-26.00 m` shelf at
   Submerged Ruins Bench 2 (`[-18, -26, -224]`) after opening both intake valves on
   `puz_ruins_resonance_sluice` (`ShelfControl`, `#230`), the `shelf-panel` shutter retracts
   `-3.16 m` straight into the sill to open a due-west (`−X`) drop straight into the **`−52.74 m`
   abyssal cut (`[-30, -52.735, -224]`)** (`26.7 m` sheer vertical drop past `X = -20`). Looking
   down, the stone ribs continue unbroken into the deep bedrock; swimming back into the central
   Bench 2 transect (`[0, -26, -224]`) and looking up-south between the staggered `#216` rock
   shoulders, the exact same geometry rises continuously back towards Bench 1 (`[0, -12, -176]`)
   and Arrival Basin's sunlit surface.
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

## 2. Beat-by-beat spatial choreography (final `#216`/`#220` baked terrain)

All ground heights below are verified to `< 0.001 m` against `public/streamed/shelf-w.bin` and
`public/streamed/shelf-e.bin` (`#216` northern coves + staggered central buttresses, `#220` two
rising-ceiling submerged passages).

| Beat                  | Position `[X, Y, Z]` (m)                                     |           Depth | Player experience & visual cue                                                                                                                                                                                                                | Content IDs / world anchors                                                       |
| --------------------- | ------------------------------------------------------------ | --------------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **1. Crossing**       | `[-60, -10..-14, -128]` (or north shore `[0, -144]`)         |         `−12 m` | Swim north from Arrival Basin's deep seabed dish (`[-68, -20, -44]`) through the open western channel into `submerged_ruins`. Light shafts slope down from `Y = 0`.                                                                           | Region transition `arrival_basin → submerged_ruins` (`#204`)                      |
| **2. Bench 1 ribs**   | `[0, -12, -176]` & `[18, -13, -184]`                         |   `−12 → −13 m` | Monumental canted ribs emerge out of teal fog (`1:2` / `2:3` intervals) framed by `#216` staggered buttresses. Open surface directly overhead for easy breath recovery.                                                                       | `ruins_submerged_ribs`, `ruins_acoustic_flutes`                                   |
| **2b. Side passages** | `shelf-west [-32, -12, -178]` · `shelf-east [24, -19, -198]` |   `−12 → −19 m` | Rising-ceiling submerged through-caves (`lift: 4 m` / `6 m`, `#220`) offering sheltered flank routes with safe open-water exits into the northern coves and Bench 2 flanks.                                                                   | `shelfPassages` (`#220`); zero overlap with core Chain 1 sites                    |
| **3. Alloy & pod**    | `[-16, -15, -192]` → `[0, -20, -206]`                        |   `−15 → −20 m` | Crisp matte alloy seam (`#B78962`) gleams free of silt beside encrusted basalt; a 3-member pod (`src/wildlife/pod.ts`) glides a calm figure-eight (`0.5 m/s`) pulsing pale citron.                                                            | `ruins_submerged_alloy_seam`, `ruins_phase_drifters` (`ruins_phase_drifter`)      |
| **4. Bench 2 floor**  | `[0, -26, -224]` & `[14, -24, -218]`                         |   `−24 → −26 m` | Receiver clarity peaks sharply over the lower seabed dish; the eastern alcove tablet (`radius: 5 m`) illustrates wide wave arcs in liquid vs narrow lines in air.                                                                             | `ruins_deep_signal_clarity`, `ruins_liquid_wave_glyphs`                           |
| **5. The Sluice**     | `[-18, -26, -224]` (valves east at `X = -17.54`)             |         `−26 m` | Flat `4 m` bench (`X ∈ [-20, -16]`, `Y = -26.00 m`) holding `#230` `ShelfControl`: two toggle valves (`[1, 1]`, D-006 knowledge-free) retract `shelf-panel` (`-3.16 m`).                                                                      | `ruins_flooded_sluice_gate`, `puz_ruins_resonance_sluice` (`ins_built_for_water`) |
| **6. The Overlook**   | `[-18, -26, -224]` looking due west to `[-30, -52.74, -224]` | `−26 → −52.7 m` | Sheer unobstructed drop (`X = -22: -32.0 m`, `X = -24: -44.7 m`, `X = -26: -52.2 m`, `X = -30: -52.74 m`) where plunging ribs descend into dark water; central transect `[0, -26, -224] → [0, -12, -176]` gives an unbroken upward look-back. | Journal connection earns `ins_rev1_downward_instrument` (5 annotations)           |

---

## 3. Agent-by-agent M4 staging handoffs

### `@A1` — Underwater ruins lighting & depth darkness (`T-M4-A1-01`, `T-M4-A1-05`)

- **Three vertical light zones:**
  1. `Y = 0` to `−14 m` (Bench 1 & `shelf-west`): bright turquoise-mint overhead shafts (`#91E3D2`)
     grazing the upper faces of the descending stone ribs.
  2. `Y = −14` to `−28 m` (Bench 2 & `shelf-east`): deep teal-indigo twilight (`#163242` →
     `#0E2232`) where a cheap player-carried headlamp/torch cone reveals carved tablets
     (`ruins_liquid_wave_glyphs`) and alloy seams within `12–18 m` without flattening distant depth
     fog.
  3. `Y = −28` to `−53 m` (Abyssal cut `[-30, -52.735, -224]`): near-black abyssal blue (`#091524`),
     allowing subtle pale-citron (`#DADC8D`) alloy-seam glow on the plunging lower ribs to read as
     an unmistakable vertical scale cue straight west of `[-18, -26, -224]`.
- **Revelation transition:** When `puzzle:state-changed` fires `'solved'` for
  `puz_ruins_resonance_sluice`, smoothly lift local conduit emissive contrast and shaft clarity over
  `2.5 s` (or snap cleanly when `reducedMotion` is enabled). Zero extra shadow-casting lights.

### `@A2` — Second-region composition & verified overlook sightlines (`T-M4-A2-05`, `T-M4-A2-06`, `T-M4-A2-09`)

Verified directly against `#216` (`terraces.ts`) and `#220` (`shelf-passages.ts`):

- **Sightline 1 — Due-west abyssal overlook (`[-20, -24.4, -224] → [-30, -50, -224]`):** Verified
  clear from the shelf lip (`2 m` west of the retracted `shelf-panel`, `+1.60 m` to `+12.41 m` floor
  clearance across `X ∈ [-20, -30]`). Keep `X < -20` along `Z ∈ [-228, -220]` free of foreground
  boulders so swimming past the retracted panel reveals the full `−52.74 m` cut immediately.
- **Sightline 2 — Central-transect look-back (`[0, -24.4, -224] → [0, -10.5, -176]`):** Verified
  clear (`+0.81 m` to `+1.60 m` floor clearance at every `2 m` sample between the three staggered
  `#216` buttress pairs). Note: the direct low diagonal from the sluice (`[-18, -24.4, -224]`) to
  Bench 1 (`[0, -12, -176]`) crosses the western lower buttress shoulder (`[-8, -196]` at
  `Y = -8.08 m`); this is intentional framing—looking west shows the abyssal drop, and swimming back
  over the low saddle (`[-8, -15.8, -224]`) into the central transect reveals the unbroken upward
  shaft back to Bench 1 and the sunlit surface.
- **Breath-safe refuge:** Keep a clear vertical swim column above Bench 1 (`[0, -12, -176]`), above
  Bench 2 (`[0, -26, -224]`) and above both `#220` passage exits (`[-32, -188]`, `[24, -208]`).

### `@A4` — Ruins architectural kit, lighting mood & second creature (`T-M4-A4-02`, `T-M4-A4-03`, `T-M4-A4-04`, `T-M4-A4-05`)

- **Ruins kit continuity (`T-M4-A4-02`):** Reuse the exact split-blade / canted-rib visual language
  from Arrival Basin (`#213A49` deep teal-slate stone, `#B78962` brushed matte alloy seams completely
  free of silt/encrustation) at larger vertical scale (`8–18 m` rib spans, 2 LODs). Replace `#230`'s
  procedural `ShelfControl` shutter/frame meshes at `[-18, -26, -224]` while keeping the valve
  pivots (`[-17.54, -24.45, -225.62]`, `[-17.54, -24.45, -222.38]`) and `shelf-panel` retraction
  bounds fixed.
- **Lighting & colour mood shift (`T-M4-A4-04`, agreed with `@A1`):**
  - _Before sluice flood:_ Cool muted teal shadow (`#16303D`), dim amber-bronze alloy glint, subdued
    ambient contrast.
  - _After sluice flood:_ Cool overhead shafts (`#91E3D2`) balanced against steady, warm pale-citron
    (`#DADC8D`) resonance trace along the downward alloy seams—serene awe, never harsh neon.
- **Second creature model brief — `ruins_phase_drifter` (`Hollow-Spindle Swimmer`, `T-M4-A4-03`):**
  - _Content entry:_ `content/creatures/ruins_phase_drifter.json` (`model: "models/creatures/phase-drifter.glb"`).
  - Replaces `#232`'s procedural `FieldPod` stand-in (`0.96 m` L × `0.85 m` W × `0.38 m` H currently
    in `src/gameplay/field-pod.ts`, since retired) with the sculpted hollow-spindle silhouette (`1.4 m` L × `0.65 m`
    W × `0.85 m` H, **no eyes, no face, no jaws, no tentacles**, `LOD0 <= 1,500` tris, `LOD1 <= 400`
    tris, 1 draw call instancing-friendly).

### `@A5` — Second-region interactions, sluice mechanism & pelagic wildlife (`T-M4-A5-01`, `T-M4-A5-04`, `T-M4-A5-07`)

- **Done on `main`:** `#229` registered all `submerged_ruins` focus sites; `#230` mounted
  `ShelfControl` (`puz_ruins_resonance_sluice`) at `[-18, -26, -224]` with save/restore; `#232`
  mounted the 3-member `FieldPod` (`ruins_phase_drifter`) around `[0, -20, -206]`.
- **Remaining hooks for `T-M4-A5-04` & `T-M4-A5-07`:**
  - Add `[0, -26, -224]` (`ruins_deep_signal_clarity`, `2.0×` submerged clarity gain) to `Receiver`
    (`src/gameplay/receiver.ts`) so pulling out the receiver on Bench 1 naturally draws divers down
    to Bench 2.
  - Wire the revelation staging hook (`T-M4-A5-04`): on `puzzle:state-changed` (`'solved'` for
    `puz_ruins_resonance_sluice`), emit the audio/lighting cue transition for `@A1`/`@A6` and ensure
    the western overlook opening stays passable and restored on reload.

### `@A6` — Journal revelation feedback & audio shift (`T-M4-A6-01`, `T-M4-A6-02`)

- **Audio shift on sluice flood (`T-M4-A6-02`):** Replace the reused `#230` `water_entry` cue with a
  calm, spacious low sub-harmonic chord rising clearly through the underwater low-pass bed
  (`caption: "Chamber flooded. Deep resonance coupled."`), decaying smoothly back into a richer
  Bench 2 ambience bed so the player can linger in silence and look down into the cut.
- **Journal multi-annotation reveal (`T-M4-A6-01`):** When `ins_rev1_downward_instrument` is earned,
  5 earlier Arrival Basin entries receive appended `.journal-annotation` blocks at once. Surface a
  clear, understated indicator on the `Arrival Basin` region heading (e.g. subtle status note
  `"5 earlier entries updated"`) so players notice immediately that revisiting their earlier
  observations reveals new meaning (Pillar 3).

---

## 4. Verification checklist for M4 gate

- [x] `ins_rev1_downward_instrument` live in `content/insights/chain1_revelation.json` with `7`
      reachable connection paths and `5` Arrival Basin recontextualisation annotations.
- [x] `npm run validate:content -- --strict` passes (`0` errors, `0` warnings).
- [x] All `7` `submerged_ruins` sites, `puz_ruins_resonance_sluice` (`#230`) and `FieldPod` (`#232`)
      are live, reachable and verified against `#216`/`#220` baked terrain in `journey.spec.ts`.
- [x] Revelation overlook drop (`[-18, -26, -224] → [-30, -52.735, -224]`) and central-transect
      look-back (`[0, -26, -224] → [0, -12, -176]`) verified unobstructed on final `#216`/`#220`
      heightfields (`T-M4-A3-04`).
- [ ] Final ruins kit art, underwater lighting shafts and dedicated revelation audio (`@A1`, `@A4`,
      `@A6`).
- [ ] Blind play-test run using [BLIND_TEST_TEMPLATE.md](BLIND_TEST_TEMPLATE.md) confirms players
      reach the revelation unaided.

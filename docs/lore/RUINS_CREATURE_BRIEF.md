> ⚠️ **SPOILERS (agents only, D-028).** This file describes the second region's native creature,
> its behaviour loop, art silhouette and gameplay integration. Creative director: stop reading here
> unless you want the second region's wildlife spoiled before meeting it in play.

# Second-region creature brief: Hollow-Spindle Swimmer (`ruins_phase_drifter`)

Agents-only brief for **T-M4-A3-07** (D-028). Reconciles `content/creatures/ruins_phase_drifter.json`
and `ruins_phase_drifters` (`content/discoveries/submerged_ruins.json`) with Agent 5's live
`Pod` (`src/wildlife/pod.ts`), Agent 4's creature art upgrade
(`T-M4-A4-03`), and Agent 6's underwater audio plan (`T-M4-A6-02`).

_Status: v1 (M4, T-M4-A3-07). Aligned with `src/contracts/content.ts`, `docs/design/ART_DIRECTION.md`,
`docs/technical/PERFORMANCE.md`, and DECISIONS.md (D-005, D-006, D-019, D-028)._

---

## 1. Content contract (`content/creatures/ruins_phase_drifter.json`)

- **Stable ID:** `ruins_phase_drifter` (permanent, D-005; never rename).
- **Display name (British English):** `Hollow-Spindle Swimmer`
- **Regions:** `["submerged_ruins"]` (expands to include `"drowned_expanse"` once M5 region JSON
  lands).
- **Model path (`assets/`-relative):** `models/creatures/phase-drifter.glb` (replaces `#232`'s
  procedural stand-in once `T-M4-A4-03` lands).
- **Linked scan discovery:** `ruins_phase_drifters` (`type: "organism"`, `trigger: "scan"`,
  anchor `[0, -20, -206]`, `radius: 8 m`, `reveals: ["pat_radial_pulse_sync", "pat_liquid_coupling"]`).
- **Spoiler tier:** `1`

---

## 2. Ecological role & canon rules (`UNIVERSE_BIBLE.md` Era 2)

Per **D-019**, the Hollow-Spindle Swimmer is **100% peaceful and non-hostile**: zero combat, zero
contact damage, zero blocking colliders, zero flee panic.

- **Living harmonic indicator:** Evolved inside Orelis's submerged standing-wave column, the pod
  naturally congregates over Bench 2's central transition (`[0, -20, -206]`) directly along the
  sightline between Bench 1 (`[0, -12, -176]`) and the Bench 2 resonance dish (`[0, -26, -224]`).
- **Why it helps a blind player without UI markers (Pillar 5):**
  1. From Bench 1 (`-12 m`), the three calm pale-citron rims pulsing together every `12 s` draw a
     diver's eye straight down the central transect between `#216`'s staggered rock buttresses.
  2. Their `12 s` pulse phase matches `basin_subterranean_hum`, `basin_radial_tide_pools`,
     `basin_tide_glass_fronds` and `ruins_deep_signal_clarity`, letting attentive players recognise
     the shared planetary rhythm across flora, fauna and seabed acoustics (setting up M6's optional
     `ins_opt_living_instruments` synthesis).
  3. Scanning any member of the pod gently settles all three into a calm `3 s` hover, rewarding
     patient underwater observation without punishing movement.

---

## 3. Behaviour (`src/wildlife/pod.ts`, drawn by `src/wildlife/pod-view.ts`)

| What                    | How                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Pod**                 | Three, at `phase = [0, 2.1, 4.2]`. They keep 1.7 m from each other.                                                                                                                                                            |
| **Course**              | A figure of eight round `[0, -20, -206]`, `±9 m` in Z and `±3 m` in X, down the open lane between the buttresses. It used to lie across the lane and climbed both walls. They swim it by steering, so a push only delays them. |
| **Stroke**              | All three draw in and push off together on the beat, then glide. The mean stays near `0.5 m/s`. Each push leaves a widening ring of pale light behind.                                                                         |
| **12-second light**     | The band swells on `cos(elapsed * π / 6)` with a crest on the beat, and lights the hollow and the thin flesh from inside. **Never add a flash off the beat:** the exact period is the evidence.                                |
| **Coming to look**      | After `3.5 s` of somebody hanging still and quiet within `15 m`, the nearest one comes to `2.3 m` (`4.6 m` from a vehicle) with its open end towards them, and goes slowly round for up to `17 s`. One at a time.              |
| **Motors**              | Noise above `0.42` within `18 m` shuts all three: bands dark, bodies drawn in, silent, hanging where they are. They open about five seconds after it stops. Quiet running does not trouble them.                               |
| **Something enormous**  | They stop, rise a little and turn to follow it while it is within `26 m`.                                                                                                                                                      |
| **Scan**                | All three hover for `3 s` and face whoever scanned them.                                                                                                                                                                       |
| **After the mechanism** | The band's lowest light is higher. This follows the physical mechanism, never the journal.                                                                                                                                     |
| **Reduced motion**      | Steady band, steady `0.5 m/s`, no rings and no rolling.                                                                                                                                                                        |
| **Sound**               | `water_hum` on the beat within `10 m`, captioned. Nothing while they are shut.                                                                                                                                                 |
| **Never**               | Flee, touch, block or hurt anybody. Nothing here is saved.                                                                                                                                                                     |

---

## 4. Silhouette, palette and drop-in GLB contract (for `@A4`, `T-M4-A4-03`)

- **Dimensions & orientation:** `1.40 m` long, `+Z` forward, `0.65 m` wide and `0.85 m` high, with
  the origin at the visual centre. The scanner's target is `0.9 m` below that.
- **Form (`docs/design/ART_DIRECTION.md` — _Living forms_):**
  - Translucent-feeling **hollow spindle** body with a clean open central aperture readable in
    profile even at `160 px` monochrome greyscale.
  - Three gently curved mineral-vane side ribs tapering into a continuous trailing fluted skirt.
  - **No eyes, no face, no jaws, no tentacles, no articulated limbs.**
- **Material slots & palette (`sRGB` inputs):**
  1. `drifter_body` (outer spindle & curved ribs): cool sea-glass slate (`#38626E`, roughness
     `0.55`, metalness `0.05`) with deep inner rib shadow (`#182D3A`) via vertex tinting.
  2. `drifter_rim` (inner skirt ring, lit by `hollow()` in `src/wildlife/skin.ts`): pale citron (`#DADC8D`,
     emissive `#DADC8D`, zero cast point lights).
     The skin adds eighteen veins, rows of small lamps between them, and light through the flesh.
- **Detail:** two levels, two draws for the whole pod, from
  `assets/models/creatures/phase-drifter.glb`: at most `1,500` triangles each, and `400` beyond
  `22 m`. The normals are worked out again on loading, smooth along the flesh and sharp round the
  slots in the sides, so that the open body reads from arm's length.

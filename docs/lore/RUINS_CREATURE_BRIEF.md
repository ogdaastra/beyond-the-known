> ⚠️ **SPOILERS (agents only, D-028).** This file describes the second region's native creature,
> its behaviour loop, art silhouette and gameplay integration. Creative director: stop reading here
> unless you want the second region's wildlife spoiled before meeting it in play.

# Second-region creature brief: Hollow-Spindle Swimmer (`ruins_phase_drifter`)

Agents-only brief for **T-M4-A3-07** (D-028). Reconciles `content/creatures/ruins_phase_drifter.json`
and `ruins_phase_drifters` (`content/discoveries/submerged_ruins.json`) with Agent 5's live
`FieldPod` implementation (`src/gameplay/field-pod.ts`, `#232`), Agent 4's creature art upgrade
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

## 3. Live gameplay behaviour contract (agreed with `@A5`, `src/gameplay/field-pod.ts`, `#232`)

All parameters below match `#232` so A3 content text, A4 model exports and A5 runtime behaviour
stay locked together:

| Aspect                       | Specification                                                                                                                                                | Implementation reference (`#232`)                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| **Pod size & spacing**       | `3` individuals staggered evenly around the loop (`phase = [0, 2.1, 4.2] rad`)                                                                               | `FieldPod.members` (`ruins_phase_drifters`, `_2`, `_3`)                 |
| **Path & speed**             | Horizontal figure-eight (`±9 m` X × `±3 m` Z) centred on `[0, -20, -206]`; arc-length-corrected cruise `0.5 m/s` with gentle `±0.25 m` vertical undulation   | `FieldPod.update`, floor clearance `Math.max(floor + 1, y + 1.4 + ...)` |
| **Water & streaming safety** | Hide and detach focus when `heightAt(px, pz)` is `null` (unloaded tile) or `>= -1.6 m` (too shallow), or when camera exceeds `48 m` horizontal range         | Prevents dry clipping or phantom focus spheres                          |
| **12-second harmonic pulse** | Inner pale-citron rim cycles smoothly on `cos(elapsed * π / 6)` (`12 s` period, matching `Receiver` and `basin_subterranean_hum`)                            | `glow.emissiveIntensity = 2.6 + 1.9 * cos(elapsed * π / 6)`             |
| **Reduced-motion mode**      | Holds steady readable rim luminance (`emissiveIntensity = 2.6`) and removes lateral roll (`rotation.z = 0`) while retaining gentle cruise                    | `this.reduced()` check in `FieldPod.update`                             |
| **Scan response**            | Completing a scan on any pod member sets `rest = 3 s` across all three members, easing speed smoothly (`1 - exp(-5 * dt)`) into a calm hover before resuming | `scanner:scan-completed` listener                                       |
| **Focus & targeting**        | All `3` moving members share `discoveryId('ruins_phase_drifters')` with ground-pivot offset `py - 0.9 m` and `radius: 8 m` (zero blocking physics colliders) | Registered in `FocusSites` (`#232`)                                     |

### Optional M4 polish hooks (for `@A5` / `@A6` when ready)

1. **Post-sluice response (optional, D-006 safe):** When `puzzle:state-changed` fires `'solved'`
   for `puz_ruins_resonance_sluice`, the pod's pale-citron rim pulse may hold a slightly warmer
   baseline (`+0.4` emissive floor) as the deep seabed chord clears—purely reactive to physical
   mechanism state, never to journal insights.
2. **Close-range underwater hum (`@A6` `T-M4-A6-02`):** Subtle soft water-coupled harmonic chime
   within `10 m` on the 12-second peak, captioned `"Soft rhythmic hum in the water."` when captions
   are enabled.

---

## 4. Silhouette, palette and drop-in GLB contract (for `@A4`, `T-M4-A4-03`)

Replaces `#232`'s procedural sphere/torus stand-in without requiring code changes to `FieldPod`'s
kinematics or targeting:

- **Dimensions & orientation:**
  - `1.40 m` length (`+Z` forward matching `Math.atan2(dx, dz)` yaw in `FieldPod.update`, or note
    forward axis cleanly in the mesh factory), `0.65 m` width (`X`), `0.85 m` height (`Y`).
  - Origin at visual centre `[0, 0, 0]`, `+Y` up, scale applied `(1, 1, 1)` (preserves `FieldPod`'s
    `py - 0.9 m` focus offset and `floor + 1.0 m` seabed clearance).
- **Form (`docs/design/ART_DIRECTION.md` — _Living forms_):**
  - Translucent-feeling **hollow spindle** body with a clean open central aperture readable in
    profile even at `160 px` monochrome greyscale.
  - Three gently curved mineral-vane side ribs tapering into a continuous trailing fluted skirt.
  - **No eyes, no face, no jaws, no tentacles, no articulated limbs.**
- **Material slots & palette (`sRGB` inputs):**
  1. `drifter_body` (outer spindle & curved ribs): cool sea-glass slate (`#38626E`, roughness
     `0.55`, metalness `0.05`) with deep inner rib shadow (`#182D3A`) via vertex tinting.
  2. `drifter_rim` (inner skirt ring, driven by `FieldPod`'s 12 s pulse): pale citron (`#DADC8D`,
     emissive `#DADC8D`, zero cast point lights). Keeping the inner rim as a named material/mesh
     lets `FieldPod` animate its `emissiveIntensity` directly on the imported GLB.
- **LOD & draw-call budget:**
  - `LOD0`: `<= 1,500` triangles (`assets/models/creatures/phase-drifter.glb`, meshopt compressed).
  - `LOD1`: `<= 400` triangles (far silhouette past `22 m`).
  - `<= 2` draw calls per swimmer (ideally `1` shared body + `1` emissive rim material across all
    3 pod members, well inside the `<= 15k` creature cap in `ART_DIRECTION.md`).

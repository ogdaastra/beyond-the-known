> ⚠️ **SPOILERS.** This file describes a creature's behaviour. Creative director: stop reading
> here unless you want to know it before you meet it in play.

# First harmless creature brief: Chime-Shell Grazer (`basin_chime_shell`)

For agents only (coordinator relabel under D-028). Provides the gameplay behaviour
specification for Agent 5 (`T-M2-A5-05`) and the visual/technical model specification for Agent 4
(`T-M2-A4-04`), paired with `content/creatures/basin_chime_shell.json`.

_Status: v1 (M2, T-M2-A3-02). Aligned with `src/contracts/content.ts`, `docs/design/ART_DIRECTION.md`,
`docs/technical/PERFORMANCE.md`, and DECISIONS.md (D-005, D-019, D-020)._

---

## 1. Content contract (`content/creatures/basin_chime_shell.json`)

- **Stable ID:** `basin_chime_shell` (permanent; never rename).
- **Display name (British English):** `Chime-Shell Grazer`
- **Regions:** `["arrival_basin"]` (expands to include `"silent_city"` once M5 region JSON lands).
- **Model path (`assets/`-relative):** `models/creatures/chime-shell.glb` (per `ART_DIRECTION.md`,
  stage the M2 placeholder at `assets/models/placeholder/chime-shell.glb` and final asset at
  `assets/models/creatures/chime-shell.glb`).
- **Spoiler tier:** `0`
- **Scan hook note:** `scanDiscovery` is omitted in `T-M2-A3-02` so this PR validates cleanly before
  Arrival Basin discoveries merge; once `T-M2-A3-03` lands on `main`, scanning or listening near a
  grazer pairs with Arrival Basin's coastal organism evidence (`basin_chime_shell_echo`).

---

## 2. Behaviour specification (for Agent 5 — `T-M2-A5-05`)

Per **D-019**, the Chime-Shell Grazer is **100% peaceful and non-hostile**: zero combat, zero health
or damage state, zero chase behaviour, and never blocks narrow player traversal.

### Habitat & placement in Arrival Basin

- **Primary Arrival Basin cluster:** `3` to `5` individuals on the low weathered stone terrace east
  of the tidal pool, centred near `[-4, 1.5, -24]` (`X ∈ [−12, +4] m`, `Z ∈ [−34, −14] m`).
- **Surface constraints:** Clamp feet `Y` to `WorldService.heightAt(x, z)`; keep wander targets on
  dry or damp rock above `Y = +0.4 m` (turn gently back before entering water `surfaceY <= 0 m` or
  slopes steeper than `30°`).

### Three-state kinematic loop

| State           | Entry condition                                                       | Motion & posture                                                                                                                                     | Audio, visual & caption cue                                                                                                                                                                                                                      |
| --------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1. `graze`**  | Default idle / wander state                                           | Alternates `3–6 s` stationary grazing pauses with short, slow curved glides (`0.25–0.38 m/s`, turn rate `≤ 1.2 rad/s`) inside a `6–8 m` home radius. | Quiet mineral scrape only at close range (`≤ 4 m`, optional ambient detail); underside rim dimmed/tucked.                                                                                                                                        |
| **2. `tuck`**   | Player enters within `3.5 m` (or sprints/lands within `6.0 m`)        | Stops horizontal motion; lowers shell `0.05 m` flush to the rock over `0.35 s` (simple vertical/tilt transform; zero skeletal rig required).         | Emits one clear, pure harmonic chime (`audio:cue`, `8 s` per-creature cooldown so lingering never spams sound) + reveals pale-citron underside rim (`#DADC8D`) for `4 s`. Accessible caption when enabled: _"[Clear mineral chime, long echo]"_. |
| **3. `resume`** | Player moves beyond `4.5 m`, **or** crouches/stands quietly for `5 s` | Smoothly lifts `0.05 m` back to grazing height over `0.5 s` and resumes `graze`. _(Rewards calm, observant players!)_                                | Pale-citron rim eases back to resting shadow over `1.5 s`.                                                                                                                                                                                       |

### Interaction, physics & CPU budget

- **Collider & focus:** Register each active instance in `CollisionGroup: 'creature'` (e.g. small
  sphere `radius: 0.25 m` or box `halfExtents: [0.22, 0.12, 0.18]`) so `InteractionSystem` and
  `ScannerSystem` can focus it cleanly without snagging the player's step-up capsule.
- **Simulation cost:** Pure deterministic `60 Hz` kinematic update (`SYSTEM_ORDER.gameplay`), zero
  dynamic rigid-body physics, `< 0.10 ms` total CPU across all active instances in the basin.

---

## 3. Silhouette, palette and technical brief (for Agent 4 — `T-M2-A4-04`)

Designed strictly within `docs/design/ART_DIRECTION.md` (_Living forms_ and _Technical art
constraints_) so a procedural Blender/Node placeholder reads immediately at M2 and upgrades cleanly
later:

- **Form & silhouette (`0.45 m` L × `0.35 m` W × `0.22 m` H):**
  - Three overlapping, gently asymmetric faceted mineral plates forming a low segmented carapace
    over a recessed dark foot skirt.
  - **No eyes, no face, no antennae, no articulated insect legs** (`ART_DIRECTION.md`: _"Avoid
    faces, limbs and regular architectural spacing"_). Reads in monochrome silhouette like a living
    layered slate limpet.
  - Pivot at base centre `[0, 0, 0]`, `+Y` up, forward along `−Z` (matching kit orientation), scale
    applied (`1, 1, 1`).
- **Colour & reduced-motion readability (`sRGB` inputs):**
  - _Upper shell plates:_ Arrival Basin built/slate stone (`#56616A`, roughness `0.80`, metalness
    `0.0`) with salt-pale weathered ridge edges (`#B6B9AA`).
  - _Recessed foot skirt:_ Deep joint shadow (`#233040`, roughness `0.65`).
  - _Living resonant rim:_ Sheltered inner bevel in pale citron (`#DADC8D`, subtle un-blinking
    emissive or high-value diffuse tint, zero cast point lights). When `reducedMotion` is active,
    the steady high-value rim band and tucked silhouette distinguish the creature clearly without
    relying on bobbing or hue alone.
- **Triangle & LOD budget:**
  - **M2 placeholder (`assets/models/placeholder/chime-shell.glb`):** `120–400` triangles (three
    bevelled mineral wedges + recessed base), vertex-tinted or shared material library surface (`1`
    draw call, instancing-friendly).
  - **Target asset (`assets/models/creatures/chime-shell.glb`):** `LOD0 ≤ 1,500` triangles,
    `LOD1 ≤ 400` triangles (well inside the `≤ 15k` creature cap in `ART_DIRECTION.md`).

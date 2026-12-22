> ⚠️ **Spoilers.** This file describes a creature's behaviour.

# Chime-Shell Grazer (`basin_chime_shell`)

The first harmless animal. It lives in the `arrival_basin` and later in the `silent_city`, and its
echo is the evidence in `basin_chime_shell_echo`.

---

## 1. Behaviour

Peaceful: no combat, no health, no chasing, and it never blocks a narrow way.

### Where it lives

- **Primary Arrival Basin cluster:** `3` to `5` individuals on the low weathered stone terrace east
  of the tidal pool, centred near `[-4, 1.5, -24]` (`X ∈ [−12, +4] m`, `Z ∈ [−34, −14] m`).
- **Ground:** Dry or damp rock above `Y = +0.4 m`. It turns gently back before water and before slopes
  steeper than `30°`.

### What it does

| State           | Entry condition                                                       | Motion & posture                                                                                                                                     | Audio, visual & caption cue                                                                                                                                            |
| --------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. `graze`**  | Default idle / wander state                                           | Alternates `3–6 s` stationary grazing pauses with short, slow curved glides (`0.25–0.38 m/s`, turn rate `≤ 1.2 rad/s`) inside a `6–8 m` home radius. | Quiet mineral scrape only at close range (`≤ 4 m`, optional ambient detail); underside rim dimmed/tucked.                                                              |
| **2. `tuck`**   | Player enters within `3.5 m` (or sprints/lands within `6.0 m`)        | Stops horizontal motion; lowers shell `0.05 m` flush to the rock over `0.35 s`.                                                                      | Emits one clear, pure harmonic chime (at most every `8 s`) and reveals pale-citron underside rim (`#DADC8D`) for `4 s`. Caption: _"[Clear mineral chime, long echo]"_. |
| **3. `resume`** | Player moves beyond `4.5 m`, **or** crouches/stands quietly for `5 s` | Smoothly lifts `0.05 m` back to grazing height over `0.5 s` and resumes `graze`. _(Rewards calm, observant players!)_                                | Pale-citron rim eases back to resting shadow over `1.5 s`.                                                                                                             |

---

## 2. Look

- **Form & silhouette (`0.45 m` L × `0.35 m` W × `0.22 m` H):**
  - Three overlapping, gently asymmetric faceted mineral plates forming a low segmented carapace
    over a recessed dark foot skirt.
  - **No eyes, no face, no antennae, no articulated insect legs**. Reads in monochrome silhouette like a living
    layered slate limpet.
- **Colour:**
  - _Upper shell plates:_ Arrival Basin built/slate stone (`#56616A`, roughness `0.80`, metalness
    `0.0`) with salt-pale weathered ridge edges (`#B6B9AA`).
  - _Recessed foot skirt:_ Deep joint shadow (`#233040`, roughness `0.65`).
  - _Living resonant rim:_ Sheltered inner bevel in pale citron (`#DADC8D`), a steady soft
    glow. The rim band and tucked silhouette read clearly even without movement or colour.

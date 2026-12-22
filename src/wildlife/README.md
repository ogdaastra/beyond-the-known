# src/wildlife

Animals that live in the sea whether or not anybody is watching. `LivingSea` is one system: it reads
the explorer, the lamps, the noise, the hour and the ground, moves everything, and draws it.

| File                               | Holds                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `living-sea.ts`                    | The system: senses, who frightens whom, sounds, scan sites, drawing.                 |
| `sea.ts`                           | What an animal can know (`Sea`, `Visitor`, `Lamp`) and how one body swims (`Rover`). |
| `shoal.ts`, `wick.ts`, `lancer.ts` | One class for each way of living. No scene, so each can be tested alone.             |
| `warden.ts`, `beds.ts`             | The same, for one that keeps its ground and for rooted ones.                         |
| `colossus.ts`, `round.ts`          | The largest: a closed course, a long spine, and the water it moves.                  |
| `pod.ts`, `pod-view.ts`            | A group on a shared course, with a moving scan target on each body.                  |
| `sighting.ts`                      | Which animal the scanner is pointed at.                                              |
| `flesh.ts`, `bodies.ts`            | Tapered bodies, fins and crests built in code, one geometry for each species.        |
| `skin.ts`                          | How bodies bend, beat, shine and are marked, added to the standard material.         |
| `motes.ts`                         | Silt, spray, sparks and glows: one set of points for all of them.                    |

## Content

A creature in `content/creatures/` with a `habit` lives here. `grounds` says where, how many and how
far they range. `round` is a closed course for one that roams. The body belongs to the habit, so a new
species needs a body in `bodies.ts` and an entry in `skins`.

For the group with one shared discovery, the site in content sets the centre of its course and
the scan radius. `main.ts` gives the same members to the sea, the scanner and the audio system.
The simulation clock keeps the swimming stroke, the light and the sound together. The group
is drawn in two calls at either level of detail. Its resting state ends on load.

## Rules

- Nothing here is random and nothing is saved. The largest animal's place follows from the hour, so
  it is where it should be after a load. The rest start again near home.
- No combat (D-058). One animal shoves. It warns first, forgets quickly, and never takes the last of
  anybody's condition or hull.
- Scan sites `yield`: a passing animal never takes the focus from a place, a tool or a door.
- Every call has a caption the first time and then only after a pause. The `_on` cue is the same
  sound without one.
- An animal more than 75 m from the camera is not drawn. Shoals and beds further than that are not
  moved either.
- Allocate nothing in `update`. Reuse the buffers that are there.

`window.__BTK__.livingSea` exists in dev builds and with `?debug`, for tests and for looking.

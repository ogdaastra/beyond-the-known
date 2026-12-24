> ⚠️ **Spoilers.** How the work on the region under the trench is divided. This page goes away when the region is finished.

# The parts of the Sounding

What the region is, and why, is in [lore/THE_SOUNDING.md](lore/THE_SOUNDING.md). Read that first. This page says who
makes what, in which files, so that nobody waits for anybody and nobody writes in the same file.

## Rules for every part

- **Start from `claude/project-thread-1q4sw8`, and open your pull request against it, not against `main`.** The region goes
  live in one piece. Nothing of it may reach `main` by itself. The seabed thread joins the parts.
- CI does not run on drafts, so mark yours ready when it is done. Then tell the seabed thread. It merges.
- Take the shared branch into yours when you start and again just before you finish. Tell the seabed thread at once if you need a number, a
  hook or a shape of the land changed. Do not edit another part's files.
- **orlando plays blind.** No find, name, place, number of a place, map or picture of it goes to them, in a message, a
  checklist, an attached file or the title of a pull request. A picture for your own eyes is fine.
- Positions come from `src/world/sounding/plan.ts`. Ask the ground for its level (`world.heightAt(x, z, below)`, with `below`
  a little above the floor you mean, because there are up to five floors over each other). The rooms and ways stay
  where they are. Boulders, ledges and the roughness of the rock may still change a little.
- New text on the screen needs a rule in `src/ui/quiet.css`.
- Count separate things drawn and processor time. A level may add no more than about 40 draws and 1.5 ms a frame
  over the empty rooms. Batch what repeats, and leave out what is on another level (`levelAt`).
- Tests: a whole run under five minutes, and only what changed until the end. Browser tests go in `tests/e2e/sounding-<part>.spec.ts`.
- To look at a place: `npm run dev -- --port 5199`, then
  `node /mnt/project-files/sounding/look.cjs --out /tmp/look name=x,y,z@tx,ty,tz`. It keeps the explorer alive and draws only for the pictures. At most
  a few pictures for each thing you make.

## The shared numbers

`plan.ts` has the four levels (floor, roof, foot and halls), the two holes, the ways between the rooms, the straight hole,
the gas under the roofs, the brine, the chimneys and which of them boil over, the falling sand, the draught, the shelf that the old stand
is on, the clear places, and the way that the great one goes round. `levelAt(y)` says which level a depth is on, `within(at)` whether
somebody is in the region, and `BEAT` is the 12 seconds that everything keeps.

| Level | Floor | Roof | Ends at | Home of its plants and animals |
| ----- | ----- | ---- | ------- | ------------------------------ |
| Fall  | -424  | -349 | -442    | `sounding_fall`                |
| Wood  | -545  | -452 | -562    | `sounding_wood`                |
| Kilns | -655  | -572 | -668    | `sounding_kilns`               |
| Still | -745  | -676 | below   | `sounding_still`               |

## Who owns what

### Seabed (this branch)

`tools/terrain/**` but the scatter tool, `public/streamed/**`, `src/world/sounding/plan.ts`, `src/world/world.ts`, `src/world/far-places.ts`,
`src/world/old-land.ts`, `content/regions/**`, `docs/lore/THE_SOUNDING.md`, `docs/ROADMAP.md`, and the hooks in `src/main.ts`.

### Light and water

The light and the colour of the water of each level, and everything natural that shines or moves but cannot be touched.
`src/rendering/**` (above all `sea-optics.ts`, `sea-light.ts`, `place-light.ts`, `sea-drift.ts`), `src/world/sounding/scene.ts` and
new files beside it but `works-*.ts`. Crystal spars, falling sand and the sand that runs into the hole, embers and glow
over the chimneys, the skin of the brine, the shimmer of warm water, ooze that hangs in the last room.

- At present the warm light that comes out of the floor of the trench goes on for ever below it. It has to end at about 330 m.
- Each level needs its own answer to: what lights it, how far can somebody see, what is the first thing they see on the way in.
- The trench above must look as it does now.

### Plants

`src/scenery/**`, and the `new Scenery({…})` and `new Stir({…})` blocks in `src/main.ts`. Twelve or more new kinds, three for each level
at least, each made for its level: what hangs from the roof, what grows on the falling sand, what lives on heat, what lives on bones.

- `Scenery` knows one land under the land (`hollow`). It has to know five: that one and these four, each with its own squares, floor and
  roof, found by `levels`. Kinds say where they live by `home` (`sounding_wood` and so on). Only the level that the
  player is on is drawn and planted.
- Append new kinds at the end of the list. The order of the list decides where the old ones grow.
- `src/audio/**` and what can be gathered or breathed from are not yours.

### Animals and giants

`src/wildlife/**`, `src/sounding-life.ts`, `src/audio/sounding-life-sounds.ts`, `content/creatures/sounding_*.json`,
`content/discoveries/the_sounding_animals.json`, `tests/e2e/sounding-life.spec.ts`. Shoals, crawlers, grazers in a herd, the one that lies in wait, the armoured
one, and the great one.

- orlando has decided: most are harmless. A few keep their ground: they **warn first**, so that it can be seen and heard, and only if somebody
  stays do they strike, once, and let go.
- The great one takes the way `round` in the plan, the whole of it, and so is seen over the trench too. Its call goes
  out every `BEAT` seconds as `audio:cue` `sounding_call` at its place, and its wake moves whoever is near (`world.addWaterMover`).
- When `puzzle:state-changed` says that `puz_sounding_answer` is solved, it comes to `post` and answers there. After a loaded save it does not do so again.
- Discoveries of animals need `living: "fauna"`.

### Dangers, air and gear

`src/expedition/**`, `src/player/**`, `src/contracts/content.ts`, `src/sounding-dangers.ts`, `src/audio/sounding-danger-sounds.ts`,
`tools/terrain/scatter/**`, `content/items/*-sounding.json`, `content/recipes/*-sounding.json`, `content/deposits/sounding.json`, `content/modules/**`,
`content/vehicles/**`, `tests/integration/deeper-suits.test.ts`, `tests/e2e/sounding-gear.spec.ts`.

- The draught at the hole and the warm water that lifts, sand that falls on somebody, water that scalds, chimneys that boil over (seen and heard
  7 seconds before), brine, cold and dark at the bottom.
- Air: gas under the roofs (`domes`), bladders in the Wood that can be breathed from, domes over the Kilns, none in the Still. Running out of
  air under a roof must not trap anybody.
- Three suits: to about 560, 690 and 820 m. A breath bulb. Two frames each for the Manta and the Atlas. Habitat pieces that can
  stand down there. The schema stops `ratedMetres` at 400, and habitats refuse to be deeper than 90 m.
- What the first piece of each level is made of can be reached with what the player already wears, and the test for the way down says so.
- Materials that lie or grow, with models of their own. The new deposits are a file of their own, written by the scatter tool.

### Finds, sounds and story

`content/discoveries/the_sounding.json`, `content/insights/the_sounding.json`, `content/puzzles/the_sounding.json`, `content/structures/the_sounding.json`,
`content/story/**`, `src/world/sounding/works-*.ts`, `src/sounding-works.ts`, `src/sounding-voice.ts`, `src/audio/**` but the other two parts' sound files,
`src/gameplay/focus-sites.ts`, `docs/lore/DISCOVERY_NETWORK.md`, `tests/e2e/sounding-works.spec.ts`.

- The eight places and their small things, the bones, the shed skin, and the stand with four tuned bars on the shelf
  (`post`): puzzle `puz_sounding_answer`, goal 1, 2, 3, 4.
- Two insights, one or two open questions, and a layer of depth for each new suit (the last one now ends at 330). The rules for all of these are in
  project memory, `story-and-findings`. No text says outright what it all means until enough of it has been found.
- How each level sounds, the music there, and no hum from the open sea.

## How the parts meet

| Between               | How                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| Finds → Animals       | The event `puzzle:state-changed` for `puz_sounding_answer`                                        |
| Animals → everybody   | The cue `sounding_call`, every `BEAT` seconds, with its place                                     |
| Light and Dangers     | `draught(seconds)`, `sandfalls`, `boiling(n, seconds)`, `lakes` and `BRINE`: one draws, one hurts |
| Plants and Dangers    | Bladders to breathe from, and all that can be gathered, are Dangers' own models                   |
| Everybody → `main.ts` | The hooks are there already, each in a file of its own. Only Plants edits its own two blocks      |

Eruptions are the one thing with two halves: **Dangers** draws the jet itself with its `vent-plume.ts`, and **Light** the steady glow and embers.

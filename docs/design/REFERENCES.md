# Reference guide

**The target:** the beauty and unease of a Subnautica dive, the pull of a No Man's Sky horizon,
and a handcrafted planet that becomes stranger as you learn to read it. The games set the
feeling. [Art direction](ART_DIRECTION.md) sets our shapes, materials and colours.
[Design pillars](DESIGN_PILLARS.md) decide how it plays.

## Four games, four jobs

| Reference | Take this, not its look |
| --- | --- |
| [Subnautica](https://store.steampowered.com/app/264710/Subnautica/) | **Primary.** Make the shallows welcoming and the deeper water enticing but risky. Use light, visibility, sound and living glow to make depth readable and give players somewhere to look. |
| [Subnautica 2](https://www.unknownworlds.com/en/news/subnautica-2-early-access-released) | Study underwater layering and habitat motion: shafts, suspended matter, and life at different distances. Keep clear water between layers. Do not copy a biome or chase its rendering budget. |
| [Subnautica: Below Zero](https://store.steampowered.com/app/848450/Subnautica_Below_Zero/) | Study the physical feel of gear and vehicles: readable silhouettes, visible attachment points, and feedback when you use them. Do not borrow vehicle shapes, HUDs or recipes. |
| [No Man's Sky](https://www.nomanssky.com/) | Make one horizon imply a much bigger world: bold sky, a distinct landmark at distance, and a stronger view as you approach. Not procedural scale or its palette. |

Use real references for forms: **basalt and tufa** for the Basin's mass and erosion, **kelp**
for vertical underwater growth, **bioluminescent life** for believable light placement. Start
from one of these and apply our colour script rather than importing a game's visual identity.

Other games are optional, not mood boards. Reach for Journey to solve a sightline problem,
The Witness to teach without a marker, or Outer Wilds to connect evidence. State the technique
in one sentence. If you cannot name the problem it solves, don't open the image.

## Working with references

- No reference-image pass at session start. For visual work, start with one in-game view and
  study at most one relevant game frame and one real photo by default. For feel or interaction,
  a written principle is enough if it answers the question. Review the result in the game,
  not beside the source to see if it matches.
- In the PR, name the principle and the player-facing change. Example: "Used Journey's
  single-horizon-landmark principle; you can now spot the gap from spawn without a marker."
- The [old image catalogue](references/manifest.json) is optional and remains available with
  its credits. Open only the entries you need; the legacy fetch script downloads the whole
  collection and is not part of the workflow.
- Reference only: don't copy, trace, redistribute or ship game art, UI, layouts, sound or
  story material. Use official spoiler-free material only. Keep reference images out of git
  and the build, and retain the credited source and licence for any real photo used in a
  review. Game assets remain self-made or CC0, never AI-generated (D-032, D-033).

## What to build next

1. **Make the first shore-to-dive trip worth taking.** Polish the existing Basin route, not a
   new region. Give the player one destination visible from arrival and something strange
   enough to investigate without an arrow. Underwater, make the change in light, sound and
   visibility feel like entering a different place. Keep the route legible on Low.
2. **Pay off curiosity in play.** Use an existing upgrade first, such as the dive lamp. Show
   a place the player wants to reach, let a discovery change what they can see or do there,
   and reward the trip with evidence that changes the meaning of something they saw earlier.
   Keep mechanisms responsive to the right action regardless of journal state.
3. **Then prototype one vehicle, one meaningful material and one fitted upgrade.** Pick a
   traversal problem the existing tools cannot already make interesting. Make the material
   findable by reading the environment, not repeating a grind. The upgrade earns its place
   if it changes where the player wants to go or what they can notice. Use placeholders before
   committing to a vehicle roster, crafting economy, or map expansion.

Before scaling any of this, watch a fresh player without coaching. In the first minute, can
they point to somewhere they want to go and tell you why? After the outing, can they name what
changed and what they want to explore next? A green scripted route is a regression check,
not an answer to those questions.

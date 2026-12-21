# Reference bundle

Ten games in the same genre and eleven groups of real places that already look alien. They are
here so every agent works from the same mood, not so anyone can copy them. The visual board
(launch kit, "Reference board") shows all of them side by side.

## Rules

1. **Reference, never source.** Nothing from these games goes into the repository or the
   build: no screenshots, textures, models, sounds, names, creatures, layouts or UI. Do not trace
   or paint over them. Our assets stay CC0 or self-made (D-032, D-033), and nothing is AI-generated.
2. **Take the principle, not the picture.** Write down _why_ a frame works (value groups, one
   landmark, colour by depth) and build that idea with our own shapes and the colour script in
   [ART_DIRECTION.md](ART_DIRECTION.md). If a view of ours could be mistaken for one of these
   games, it is too close.
3. **Game images stay out of git.** They are official store screenshots, fetched on demand.
   Real-world photos are Wikimedia Commons files: credit the author and licence (listed in
   `references/manifest.json`) wherever one is shown, and keep them out of the build too.
4. **No story material.** Only store screenshots are used, never wikis, walkthroughs or
   videos. Mood only.

## Look at them

```bash
python3 docs/design/references/fetch.py /tmp/btk-references
```

The script downloads every image in [references/manifest.json](references/manifest.json)
(about 11 MB) into the folder you name. Open them with the Read tool. To change the list, edit
`references/make_manifest.py` and run it again.

## What to take from each game

| Game           | Take this                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subnautica     | Depth is the map: colour, fog distance and light change with every band of depth, so the player knows how deep and how far from safety they are. Bioluminescence is wayfinding. |
| Outer Wilds    | Progress is knowledge, not gear. A small handcrafted world dense with clues, a log that connects them, silhouettes that read from far away. Warm light is safety.               |
| No Man's Sky   | A bold sky colour sets the mood of a whole biome; flora reads by silhouette first. Take the confident palettes, not the procedural sameness.                                    |
| ABZÛ           | Underwater can be bright and saturated. Schools of creatures give motion and scale; light shafts and a clear surface-to-depth gradient do the rest.                             |
| The Witness    | Flat colour fields and clean shapes beat texture detail. Landmarks visible from almost anywhere. The environment teaches the rules without words.                               |
| Firewatch      | Layered silhouettes and two-tone gradients give depth cheaply. One limited palette per time of day.                                                                             |
| Sable          | Line and flat colour with large negative space. Ruins tell the history of the place to anyone who looks.                                                                        |
| Heaven's Vault | An unknown script understood from context: the player guesses, the journal records the guess, later evidence confirms or overturns it.                                          |
| Myst           | Mechanisms explain themselves to careful observation. Every machine looks like it does something.                                                                               |
| Journey        | One landmark on the horizon pulls the player through. Few elements, done very well; wordless storytelling.                                                                      |

## Real places to build from

| Group                | Use it for                                                                       |
| -------------------- | -------------------------------------------------------------------------------- |
| Basalt columns       | Natural geometry that looks built: piers, stepping stones, "is this made?" doubt |
| Kelp forest          | Vertical growth below water, light shafts, hanging forms under bridges           |
| Slot canyons         | Narrow skylights, flowing carved walls, one beam of light as a goal              |
| Tufa towers          | Pale mineral spires standing out of still water                                  |
| Travertine terraces  | Salt-pale stepped shelves with shallow pools                                     |
| Sandstone pillars    | Stacks fading into haze: three value groups, interrupted skylines                |
| Dragon's blood trees | Real plants that already look alien: umbrella canopies, bare branching           |
| Bioluminescence      | Living light at night as clue and wayfinding                                     |
| Desert rock massifs  | Huge dark masses over warm sand: scale and shade                                 |
| Hoodoos              | Fluted, banded spires: erosion that reads as history                             |
| Sea stacks at dusk   | Dark silhouettes on a pale horizon, for the dawn and dusk sky studies            |

## Who uses what

- **Art (A4)**: colour, value groups and materials. Check each new region against two game
  frames and two photos before and after, and say which in the PR.
- **World (A2)**: landmarks, sightlines and the walk between them (Journey, The Witness,
  sandstone pillars, sea stacks).
- **Universe and gameplay (A3, A5)**: how evidence is read and recorded (Outer Wilds,
  Heaven's Vault, Myst). Mechanisms, not story.
- **Experience (A6)**: how little HUD these games need. Fewer words on screen, more in the world.

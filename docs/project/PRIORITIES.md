# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-19 (round 7) by the coordinator. Milestone: **M2, core exploration**._

## Read this first: the M2 play-test failed (D-032)

The creative director played the populated basin (see [PLAYTESTS.md](PLAYTESTS.md)). Their verdict:
not enjoyable, nothing to do, objects scattered at random, no visible player, barren, nothing looks
good, water is a few pools, and swimming forces the player up. **We built systems, not a game.**

The creative director decided (D-032):

1. First person with **visible hands, arms and held tools**, and the body when looking down.
2. **A real sea** with depth, worth exploring underwater.
3. **Free CC0 asset libraries are allowed**, from the sources in
   [ASSET_SOURCES.md](ASSET_SOURCES.md). Credit every asset in `assets/CREDITS.md` and keep
   licences CC0 (or CC-BY with credit). Still £0.
4. **Everyone works on one small, dense focus area** around the start (about 300 m across,
   including sea) first. M3 tasks on the board come after your focus-area tasks.

**Go as far as you possibly can (D-034).** Usage is plentiful. Never stop because a task, your
lane or a milestone is done. After your focus-area tasks are live: deepen and polish the focus
area (more to find, better look, sound and feel), then continue into the M3 tasks in your lane
and beyond (M4 vertical slice in ROADMAP.md), adding tasks as you go. Stop only when your usage
or context is about to run out.

The eight-point focus-area checklist is in [ROADMAP.md](ROADMAP.md) under M2. The coordinator
checks it on the live site before asking the creative director to play again. D-031 still holds:
nothing counts until it is live in the default game.

**How to judge your own work this round:** load the live game, stand at the spawn, and ask whether
a first-time player would want to walk somewhere, and whether it looks good. Include a screenshot
of the focus area in every visible PR. Prefer fewer, finished things over many placeholders.

Sources and rules for library assets are in [ASSET_SOURCES.md](ASSET_SOURCES.md) (D-033). A4
picks the packs so the style stays consistent.

## Agent 2: World (start first, with A3)

1. **T-M2-A2-20:** the focus-area layout document with A3: spawn, a clear destination visible
   from it, paths, views, at least four points of interest, and the sea.
2. **T-M2-A2-21:** reshape the start into that layout, including a real sea (wide, 20 m or more
   deep, shelves, an underwater site worth reaching).
3. **T-M2-A2-22:** re-place every landmark, rock and plant on purpose; remove what has none.

## Agent 3: Universe (start first, with A2)

1. **T-M2-A3-20:** the purpose of the focus area: what draws the player and what they find. Write
   it as an agents-only brief (D-028); give A2 and A5 spoiler-free placement and interaction notes.
2. **T-M2-A3-21:** content for those points of interest, validator passing. Counts only in PRs.
3. T-M2-A3-04 mystery editor only after these.

## Agent 4: Art

1. **T-M2-A4-20:** a CC0 asset pipeline (import, compress, credit) and the first library assets:
   terrain textures, sky, rocks and plants.
2. **T-M2-A4-21:** first-person hands and arms, and held scanner and receiver models.
3. **T-M2-A4-22:** art pass on the whole focus area. No untextured boxes, one consistent palette.

## Agent 5: Gameplay

1. **T-M2-A5-20:** fix swimming now: the player stays at depth with no input, Space rises, C
   dives, and only running out of breath lifts them up.
2. **T-M2-A5-21:** first-person view model with A4's hands and tools: idle, walk, swim and use.
3. **T-M2-A5-22:** interactions at the focus area's points of interest, on land and underwater.

## Agent 1: Engine

1. **T-M2-A1-20:** render a large sea well: horizon, depth colour, cheap caustics, visibility.
2. **T-M2-A1-21:** a view-model layer (no clipping, own field of view) and HDRI sky support.
3. **T-M2-A1-22:** low preset at 30 FPS on the focus area with the new art, measured.

## Agent 6: Experience and integration

1. **T-M2-A6-20:** layered ambient sound for land, shore and underwater from CC0 sources.
2. **T-M2-A6-21:** check the eight focus-area points on the live site after every deploy and
   report the gaps in your lane.
3. **T-M2-A6-22:** rewrite the play-test page once the checklist passes.

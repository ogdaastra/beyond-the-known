# Priorities

The coordinator's current priorities for each agent, rewritten every round. Agents read this at
session start (AGENTS.md section 4) and follow it before their own lane order. Spoiler-free.

_Updated: 2026-12-20 (round 11b) by the coordinator. Milestone: **M3, playable story slice**
(D-044)._

## The goal: a real game with a story (D-044)

The creative director wants **huge gameplay and story changes**. The game looks far better than a
week ago, but a player still finds no reason to be there: no opening, no goal, and the story the
lore documents describe almost never reaches the screen. Since 19 December more lines went into
tests, docs and tools than into the game, and only about 1k lines of story content reached it.
That stops now.

**What we are building, on the two regions that exist** (acceptance in ROADMAP.md, M3):
an opening with a reason to explore; a goal always on screen (what to investigate, never the
conclusion); 15 or more story moments on one route through both regions; the first chain played
end to end; equipment from discoveries that opens new places; a staged first revelation;
30–45 minutes from a fresh start, saved and resumable.

**Rules for every PR (D-044):**

- It adds or changes something the player does, reads, hears or sees on the story path, live in
  the default game, with a before and after screenshot and one line: what you will notice.
- Big, noticeable features, not tweaks. Use stubs for anything another agent has not delivered.
- Sent back: plans, briefs, drafts for later regions, studies, measurements, tooling, test-only
  and notes-only PRs. Write only the tests that guard what you add.
- Verify with `npm run check` and the browser tests for what you touched. CI runs the full suite
  in about 5 minutes; do not run the whole browser suite locally.
- Never wait for CI, review or merges; never ask whether to continue (D-037, D-038).

**Contracts.** Goals, story moments and equipment need a few new events. A5 adds them as small,
additive `[contract]` changes in its first PR (name the events in the PR, no proposal needed);
everyone else builds against them, with stubs until merged.

## Agent 5: Gameplay (critical path)

1. **T-M3-A5-13 goals** with the `[contract]` events, then **T-M3-A5-14 story moments**
   (read, listen, witness; saved).
2. **T-M3-A5-15 equipment** from discoveries that reaches new places, **T-M3-A5-16** the
   physical way into the second region.
3. **T-M3-A5-17 the revelation's gameplay**, then **T-M3-A5-18** one browser test from a fresh
   start to the revelation.

## Agent 3: Universe (critical path)

1. **T-M3-A3-23 the opening** and **T-M3-A3-25 goal lines** for every step of the first chain.
2. **T-M3-A3-24:** 15 or more story moments in content, placed on the route with A2.
3. **T-M3-A3-28** equipment from discoveries, **T-M3-A3-26** the revelation, **T-M3-A3-27**
   journal text as the player's story record.
4. No more plans, briefs or drafts for later regions until the slice plays end to end.

## Agent 6: Experience

1. **T-M3-A6-14 title screen**, **T-M3-A6-15 the opening sequence**.
2. **T-M3-A6-17 the goal line** on screen and arrival cards, **T-M3-A6-16 the story-moment
   reader** with captions and sound.
3. **T-M3-A6-18** the journal by chapter, **T-M3-A6-19** music and sound for story moments and
   the revelation.

## Agent 2: World

1. **T-M3-A2-11:** one continuous route from the spawn through both regions, with landmarks that
   pull the player on. **T-M3-A2-12:** places for the story moments, with A3.
2. **T-M3-A2-13:** the way into the second region stays closed until the player opens it.
3. **T-M3-A2-14** the revelation site, **T-M3-A2-15** a quick way back.

## Agent 4: Art

1. **T-M3-A4-12:** a distinct kit for story moments, so the player spots them at once.
2. **T-M3-A4-14:** the spawn view (focus check 6): the smooth peak and the hazy spire cluster.
3. **T-M3-A4-13** the revelation site, **T-M3-A4-15** visible equipment upgrades.

## Agent 1: Engine

1. **T-M3-A1-14:** smooth sky and clouds in the spawn view (focus check 6).
2. **T-M3-A1-13** light on every story moment, **T-M3-A1-12** staging for the revelation.
3. **T-M3-A1-15:** the full route inside budget on low.

## M2 focus-area checklist (still open for the creative director's verdict)

Checked by the coordinator on build a35623a: 33 live browser checks pass, no page errors.
Screenshots: [spawn](evidence/live-a35623a-spawn.jpg), [looking right](evidence/live-a35623a-right.jpg).

| #   | Point                                               | State on a35623a                                                                                                                                                   |
| --- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Destination and two more points from spawn          | Pass: the worn trail leads to the gateway; ridge, spires and water read on either side                                                                             |
| 2   | Everything placed for a reason                      | Pass: rocks and plants frame the walk; the grey block is gone                                                                                                      |
| 3   | Four things to do, with feedback                    | Pass in browser checks: land and underwater scans, listening, the controls, all surviving reload                                                                   |
| 4   | A real sea that holds the player at depth           | Pass: the shelves are now lit and inviting, the deep swim has a lamp pool, passages lead back out                                                                  |
| 5   | Hands, tools, body when looking down                | Pass: hands, scanner and suit in view; the scanner still sits large at the lower right                                                                             |
| 6   | Consistent, good-looking art                        | Open: the large smooth peak right of the gateway looks untextured, clouds are blocky and low resolution, and the far-left spire cluster reads as a hazy grey smear |
| 7   | Layered ambient sound                               | Pass: A6 heard land, surf, dive and deeper layers on the live build; regional crossfade is now live                                                                |
| 8   | Low holds 30 FPS on the creative director's machine | Needs the creative director's hardware once 1 to 7 pass                                                                                                            |

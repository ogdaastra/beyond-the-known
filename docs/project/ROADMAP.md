# Roadmap

What each milestone means for the player and when it counts as finished. The work itself, in order and
with its checks, is in [features.json](features.json). List it with `python3 tools/guards/features.py M5`.

A milestone is finished when all its features pass in the live game, not on a date. Reaching one is not
a reason to stop: carry on into the next.

| Milestone | The player can…                                                    | State                                |
| --------- | ------------------------------------------------------------------ | ------------------------------------ |
| M0 to M2  | walk, swim, scan, listen, record and save in a real place          | Built                                |
| M3        | play a first journey with a story, from title to revelation        | Built, waiting for people to play it |
| **M4**    | live a complete expedition in the first two regions                | **Current**                          |
| M5        | explore all six regions with every vehicle                         | Next, after the director's yes       |
| M6        | follow the whole mystery to its end in a living, distinctive world | Later                                |
| M7        | play it all without help, trouble or prior knowledge               | Later                                |
| M8        | play the finished game in any supported browser                    | Later                                |

## M3: the first journey

Title, opening, a direction to follow, at least 15 story moments, a chain of discoveries, equipment that
opens new places, and a staged first revelation, saved and resumable. All of it is in the live game.

What is left needs people: whether a first-time player understands it and takes 30 to 45 minutes, and
whether the director's laptop holds its frame rate. The director's play-test on 19 December found an
early version not enjoyable. Nearly everything has changed since, so their next play-test answers that
as well.

## M4: a complete expedition

The first two regions, finished: gather, salvage, build a home, make and pilot vehicles, live through
day, night and weather, meet wildlife, get into trouble and out again, discover something, come home and
continue later. 30 to 60 minutes of polished play that stand for the whole game.

**Gate.** The director plays it and decides whether it is compelling. If it isn't, improve what they name
before building new regions. While waiting for them, keep working on M4 features and on anything in later
milestones that does not depend on the answer, such as vehicles, survival and sound.

## M5: the whole planet

The Silent City, the Drowned Expanse, the Fracture and the Hollow, each reached on foot, by water or by
vehicle and each worth going back to. All five vehicles, later equipment, remote homes, and clues that
connect regions. Rough terrain for the first two is in place.

Bring one region to the full standard before starting the next. A region that is only terrain adds
walking, not game.

## M6: the whole mystery

Every thread and its resolution, 150 to 250 discoveries that each deserve their place, optional mysteries,
living ecosystems, homes worth returning to, distinct looks and sound, and play that continues after the
end. No placeholder is left in ordinary play.

## M7: other people

The game is played from a fresh save to the end with ordinary controls, in awkward orders and at awkward
moments. Then people who know nothing about it play, and their curiosity, confusion and theories decide
what changes. The director arranges them.

## M8: release

Old saves, browsers, accessibility, performance on real hardware, credits, and a check of the public
address from a clean profile. The director says when it is released.

## What could go wrong

| Risk                                 | What keeps it in check                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| Systems without a reason to use them | Each feature is something the player does, and M4 needs one joined-up expedition |
| It works but looks plain             | Two visual passes and before and after pictures for everything visible           |
| Browser performance                  | Budgets checked per pull request, and real numbers from the director's laptop    |
| Horizon's moving interior            | A small prototype in M4 before the vehicle is designed in full                   |
| The mystery confuses or bores        | The graph validator, the M4 gate and early blind tests                           |
| Too much scope for one developer     | One finished region at a time, and the out-of-scope list in the game design      |

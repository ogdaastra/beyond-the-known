---
name: play-check
description: Run the game and play it like a person would, locally or on the live site. Use to see whether a change works in the real game, to check a deployment, or to find the weakest part of the current build.
---

# Play the game

Passing tests show that code does what its author expected. This shows what the player gets.

## Start it

- Local, production build: `npm run build && npm run preview`, then http://localhost:4173.
- Live: https://beyond-the-known-smoky.vercel.app. Compare `window.__BTK_STATUS__.version` with
  `git rev-parse --short origin/main`.

Drive it with a short Playwright script in your scratch folder. `tests/enter-game.ts` gets through the
title screen, and `playwright.config.ts` has the launch options software rendering needs. Use a fresh
browser profile, one browser at a time, and take screenshots at each step so you can look at them.

## Play it

- Start a new game and use only the keyboard and mouse.
- Reach the thing you changed the way a player would. If that is far, load a prepared save for the
  close look, and still check once that the way there exists.
- Try it wrong as well: too early, twice, with a full pack, while paused, half-way through a save.
- Save, reload the page, choose Continue and look again.
- Watch for page errors, overlapping text, missing captions, and moments where you would not know
  what to do next.

## Longer runs

```bash
npx playwright test -c tests/route first-journey.spec.ts --workers=1                  # local build
npx playwright test -c tests/route/live.config.ts first-journey.spec.ts --workers=1   # live site
```

## Report

Say what you did, what you saw, and the weakest moment. Keep story details out of it. Fix what you can
now and put the rest in `docs/project/NOTES.md`.

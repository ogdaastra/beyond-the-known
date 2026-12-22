# Continuous journeys

After building, run one targeted check from the repository root.

- `npx playwright test -c tests/route first-journey.spec.ts --workers=1`
  plays from New game through the opening, 15 separate reader displays
  with captions, site lights and three-note phrases,
  two journal connections, three upgrades, travel between regions and the
  staged change. It then reloads and uses Continue to check the saved
  investigation, visible world changes and equipment.
- `npx playwright test -c tests/route crossing.spec.ts --workers=1`
  follows the simpler surface route and verifies a regional caption underwater.

To play the same journeys on the live site, use its config:
`npx playwright test -c tests/route/live.config.ts first-journey.spec.ts --workers=1`.

Both use fresh profiles and the production build on low. The diagnostics
expose the camera and events for steering and assertions. Player input drives
movement and interaction. Neither check sets positions, writes progress or
modifies the simulation clock. Their durations depend on the renderer and
cannot estimate a blind playthrough.

Keep these checks outside the per-PR smoke budget. The shorter e2e cases
use debug positioning to cover individual interactions and checkpoints.

# Live site checks

The final steps in the existing Deploy workflow open the public root in a fresh
Chrome profile, compare the game version to the checked-out commit, verify that
the main content renders and keep a small spawn screenshot for three days.
They run only when the upload succeeds. Check the **focus-area** artifact in
Actions, then look at the live build with the `play-check` skill.
This is a post-upload check. A failure does not roll back the upload.

## Recheck a deployment

Use a checkout of the deployed revision with dependencies and Chromium available.
The live config opens the Vercel site (`LIVE_URL` overrides it), with no local preview server and one worker.

```sh
npx playwright test -c tests/live deployed.spec.ts
```

The test retries a stale version for up to 75 seconds. A matching version must
boot and advance frames. The screenshot is in `test-results/live`. A local feature
branch will fail the revision comparison until deployed.

## Review merged changes

Match each merged PR's player-facing claim to a browser check on the same build.
For example, after the revision check passes, run any relevant subset.

```sh
npx playwright test -c tests/live basin-art.spec.ts ledges.spec.ts shore.spec.ts
npx playwright test -c tests/live audio.spec.ts receiver.spec.ts wildlife.spec.ts
npx playwright test -c tests/live mechanism.spec.ts journal.spec.ts playtest.spec.ts
```

Running without filenames includes all production browser tests, including
fixture paths. Inspect the default route separately. Debug injection proves
event handling only. For a player-facing claim, also verify that normal play
can trigger the effect. The screenshot cannot establish sound, purposeful
placement, player enjoyment or hardware FPS. Retest those on the relevant
route and keep any unverified items open. Never upload saves or journal text.

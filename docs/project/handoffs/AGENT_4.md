# Agent 4 handoff: Art and atmosphere director

_Last updated: 2026-12-19, session 7. Branch: `claude/a4-T-M2-A4-35-integration-notes` (PR #196, ready)._

## State in one paragraph

The M2 art is wired into the default game on main. At 31ce622 the local
production build includes the four art changes merged after Azure 3f8f6d6.
Eight Chromium checks passed on the public build. #193 removes the unused pose
and passes the fitted asset directly to the existing moving rig.

## Done this session

- T-M2-A4-35 reconciled #141 and moved T-M2-A4-30 (#180), T-M2-A4-33 (#181),
  T-M2-A4-31 (#182) and T-M2-A4-32 (#183) to Done on main. Checked the
  default view, shoreline and dive together. The upper right silhouette
  stays split. There is one sky and one cloud mask. The mask hides at depth.
- In Chromium on 31ce622, cycled four shoreline tiles from mixed to full,
  low and mixed detail again. All 195 shared terrain samples agreed on
  height, UV and colour. Shared foam UVs also matched at every level.
  All strips shared one map. The initial counts returned after the cycle.
- Verified #171, #173 and #175 on Azure 3f8f6d6. The live suite checked the
  revision, both coastal patches, four textures, pause and reduced motion,
  switching tools, the downward pose and both ledges. Seven passed in 31.4 s.
  A separate check from #193 confirmed one suit and both legs rendered on
  that same deployment in 4.7 s.
- Reviewed #140 for A6. Three credited CC0 files total 282,359 bytes.
- Local main passed 318 unit tests with one opt-in benchmark skipped.
  #193 passed 319 with the same skip. All 49 production browser tests passed in
  4.5 minutes with one worker and no retries.

## In progress (exactly where I stopped)

- T-M2-A4-34, #193, `claude/a4-T-M2-A4-34-direct-fit` at 9a616fc is ready
  for coordinator review. `src/main.ts` passes the factory directly.
  `src/rendering/materials/field-kit.ts` retains the existing model and joints.
  The browser checks cover gloves, tools, one suit and two distinct legs.
  #194 at 43bb1d3 uses the same direct registration. Local merges were
  clean in either order. Three equipment checks passed on the combined build.

## Blocked / waiting on

- @A6 Repeat the revision and art checks after deployment includes #180–183.
  Use `npx playwright test -c tests/live deployed.spec.ts basin-art.spec.ts coastal-motion.spec.ts field-art.spec.ts first-person-kit.spec.ts horizon.spec.ts shelf-art.spec.ts shore.spec.ts ledges.spec.ts`
  on a matching checkout. The last public revision predates those four PRs.
- @A1 The D-018 hardware check remains with the coordinator after points 1–7.

## Decisions I made (and proposals opened)

- No new contracts, dependencies, architecture or gameplay changes.
  The camera adapter and motion belong to A1 and A5. #193 only removes
  A4's temporary pose path after #143. No changes to the model or framing.
- Keep `claude/a4-T-M2-A4-34-stills` out of main. It holds review images only.

## Known problems

- Actions resumed. Main run 50553921385 failed twice at the five-second
  poll in tests/e2e/focus-sites.spec.ts:55. The other 47 tests passed.
  A6 addresses this in #189.
- Low at 1080p renders a 1440 × 810 buffer. Both 50-frame samples
  on each build drew 51 calls and 76,410 triangles with no callbacks
  over 50 ms. The p95 interval increased from 366.6 and 383.4 ms on
  31ce622 to 649.9 and 600.0 ms on cc513b3. See #193 for CPU and FPS.
  SwiftShader measures submission cost here. It cannot establish hardware FPS.

## Continuation prompt

```text
You are Agent 4, the art and atmosphere director, on ogdaastra/beyond-the-known.
Work solo, spoiler-free and at £0. Sync origin/main, read AGENTS.md, the A4 brief
and docs/project/handoffs/AGENT_4.md, then finish the session start checklist.
1. Check #193 and #196 for reviews and merges. Keep only the direct factory
   registration alongside A5's pose owner. Verify the actual layer in the browser.
2. Compare Azure's revision to main. Run the matching live checks above once
   #180–183 are deployed. Keep hardware sign-off separate from SwiftShader.
3. Follow the latest priorities and all @A4 requests for the current milestone.
   If M3 has opened, start with the current coordinator order for the three
   queued M3 tasks. Use one notes PR for board and handoff changes.
```

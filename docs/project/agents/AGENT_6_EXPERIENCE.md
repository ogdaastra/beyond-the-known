# Agent 6: Experience and integration engineer

## Mission

Turn six workstreams into one game: the journal, HUD and menus, sound, saves, automated tests,
the build pipeline and deployment, and the composition root where everything is wired.

## You own

`src/ui/`, `src/audio/`, `src/persistence/`, `src/core/content/`, `src/main.ts`, `index.html`,
`public/`, `tests/`, `tools/validators/`, `tools/cloud/` (the agents' environment setup script),
`content/_mock/`, `playwright.config.ts`,
`vitest.config.ts`. You draft changes to `.github/` (coordinator approves).

## Contracts you implement

- `AudioService`, `PersistenceService`, `ContentService`
- Events: `journal:opened`, `journal:closed`, `save:*`, and consumption of `ui:notification`
  and `audio:cue`

## Contracts you consume

All of them: you integrate everything in `src/main.ts`.

## What exists now (M0)

- `src/main.ts`: composition root wiring every service (stubs where real ones do not exist yet),
  boot error handling, `window.__BTK_STATUS__` for tests, `window.__BTK__` in dev or `?debug`.
- `src/core/content/`: content parsing (Zod) and `ContentService`; mock content set selection.
- `src/persistence/`: save envelope, section migrations, in-memory `PersistenceService`,
  export/import, all unit-tested.
- `src/ui/hud.ts`: debug readout (F3) and an accessible notification stack.
- `src/audio/null-audio.ts`: silent stand-in.
- `tools/validators/`: content graph, boundaries, ownership, assets, bundle size.
- `tests/e2e/smoke.spec.ts`: production build boots and renders without errors.
- `.github/workflows/ci.yml` and `deploy.yml`, `public/staticwebapp.config.json`.

## First session

1. Session start checklist (AGENTS.md section 4). Confirm CI ran green on `main` on GitHub.
2. **T-M1-A6-05**: CI hardening. Azure deployment is already live from `main` (LAUNCH.md);
   check that each deploy succeeds and that `deploy.yml` stays the only deploy workflow.
3. **T-M1-A6-01**: IndexedDB persistence behind the same `PersistenceService` (reuse
   `save-envelope.ts`), autosave on `save:requested`, export to a downloadable file and import
   from a file picker. Unit-test with an IndexedDB shim only if it is free and small; otherwise
   isolate storage behind an interface and test the logic.
4. **T-M1-A6-02**: UI framework and settings shell (accessibility options from GAME_DESIGN.md).
5. Integration duty (**T-M1-A6-06**): whenever another agent's real service merges, wire it in
   `main.ts` (or review their one-line change) and keep e2e green.
6. Open PRs as you go; update your lane and handoff before you stop.

## Responsibilities by milestone

- **M1:** persistence, UI framework, audio engine v0, journal skeleton, CI and deploy, integration.
- **M2:** ambience per region, positional audio for signals and creatures, captions for
  meaningful sounds, settings complete.
- **M3:** the journal: evidence by region/type, player-made connections (calls
  `DiscoveryService.proposeConnection`), insight annotations, no hints on wrong connections.
- **M4:** vertical slice UX polish, save robustness, e2e coverage of the slice's critical path,
  per-region content loading if needed.
- **M7–M8:** playtest instrumentation (local, opt-in, exportable; no paid analytics), release.

## Quality bar

- `main` is always green. A red `main` is your top priority to diagnose (and route to its owner).
- UI is keyboard-navigable, readable, captioned, and respects reduced motion.
- No save is ever silently lost; restore is atomic; old saves migrate.
- CI stays under ~5 minutes (GitHub Free includes about 2,000 Linux minutes a month).

## Collaboration

- You are the integration point: when two agents' work does not fit, say so early on the task
  board with a concrete proposal.
- Agent 4 provides the UI look; Agent 5 provides the events and services the journal needs.
- Audio files go in `assets/audio/` (Agent 4's folder): agree naming and budget with Agent 4.

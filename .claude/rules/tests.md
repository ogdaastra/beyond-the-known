---
paths:
  - 'tests/**'
  - 'src/**/*.test.ts'
  - 'tools/**/*.test.ts'
  - 'playwright.config.ts'
---

# Tests

- Rules live in classes without a scene, so test them alone with Vitest. Use a browser test for what
  only a real page shows: wiring, input, rendering, saving and reloading.
- Drive browser tests with ordinary keys and mouse. A prepared pack or a debug position is fine for a
  short check of one feature, but say so, and never count it as proof that a player can get there.
- Use `tests/enter-game.ts` to go through the title screen.
- Wait for a state, not for a time. Software rendering is slow and uneven.
- If a browser job fails in CI, read its log. Re-run it once if the cause looks like the machine. If
  it fails again it is a real failure.

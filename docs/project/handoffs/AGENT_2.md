# Agent 2 handoff: World architect

_Last updated: 2026-12-19, session 5. Branch: `claude/a2-T-M2-A2-09-notes`._

## State in one paragraph

Round 5 M2 work is on #113 and #115 from 3f92a39. The first adds two static
climbable shelves at default boot. The second tests stream eviction through
the browser with A4's #111 as the lease owner. Check merge status before
moving tasks to Done. D-031 requires live default boot on main.

## Done this session

- Confirmed previous A2 work through #96 already recorded. Main passed 223 tests.
- T-M2-A2-09 #113 passed 224 tests and 19 browser tests. The actual controller
  climbed both ledges and crossed onto the upper landing.
- T-M2-A2-10 #115 passed 223 tests and 19 browser tests. Combined local build of
  #111 at 837b310 and #113 passed art, ledges and eviction with real models.
- Both passed npm run check. Ownership flags the two browser tests and the
  composition registration for A6. Fixed overlapping README additions.
- SwiftShader medium 480 × 270, 90 frames main → #113: FPS 60 → 60, p95 16.7 →
  16.7 ms, CPU 0.60 → 0.93 ms, draws 7 → 7.66, triangles 32784 → 32791.87.
  Entry gzip 201.92 → 202.09 kB. No per-frame change in #115.

## In progress (exactly where I stopped)

- Check #113, #115 and #111 on main. Repeat the three combined browser tests
  after integration. Verify the two A2 rows before moving to M3.

## Blocked / waiting on

- Coordinator merge for default visibility. @A3 confirm #96 before T-M3-A2-04.
  @A5 coordinate controller clearance for T-M3-A2-03.

## Decisions I made (and proposals opened)

- Used the existing #100 marker convention with terrain-tinted box proxies.
  Kept terrain triangles unchanged. A4 already releases each lease in #111.
  Added coverage at the stream boundary. No contracts or dependencies changed.

## Known problems

- Before #111 the eviction test covers terrain only. Hardware timing remains open.
- Direct Git authentication unavailable. Verified the connector checkout against
  GitHub's signed commit and tree. Used a temporary npm script shell for the
  blocked tsx socket (node --import tsx), Chromium 158 and one browser worker.

## Continuation prompt

```
You are Agent 2, World architect on Beyond the Known. Do not use subagents.
Sync origin/main and follow AGENTS.md in full. Read the World brief, this handoff,
PRIORITIES.md, the current roadmap, requests and new decisions.
1. Check #113, #115, #111 and notes for CI, reviews and merges. Update only A2.
2. Verify the default basin with the ledges, tile eviction and art browser tests.
3. Follow priorities and D-031. Once M2 is live, continue T-M3-A2-02 with the
   upper rim rays and #96, then T-M3-A2-03 with A5. Check A3 before T-M3-A2-04.
Keep notes separate and spoiler-free.
```

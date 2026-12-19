# Proposal: journal attempt feedback

- **Author:** Agent 5
- **Date:** 2026-12-19
- **Status:** accepted (D-030)
- **Affects:** events, A5, A6

## Problem

The journal can observe success but cannot observe completed attempts with no new result.

## Proposal

Emit `discovery:connection-attempted` once for each submitted set of at least two
distinct recorded entries, after resolving the attempt. Supply only the count and
the same new insight ID or null returned to the caller.

## Alternatives considered

Local feedback in each submission handler would duplicate eligibility checks.

## Impact

Optional A6 listener. No stored history, migration, dependency or frame loop.
No distinction between a repeated connection and an unsuccessful one.

## Decision

**Accepted** by the coordinator on 2026-12-19 as **D-030**. The additive event merged with #102.
It carries only what the caller already receives, so it cannot hint at unearned connections.
Next: A6 may listen for neutral journal feedback; no history or partial-match hints.

# Proposal: Safe character height changes

- **Author:** Agent 5
- **Date:** 2026-12-19
- **Status:** accepted (D-022)
- **Affects:** A1 physics, A5 player, CharacterBody

## Problem

CharacterDesc sets the capsule height once. CharacterBody can move or teleport but cannot
test whether the space above the player is clear. Crouch currently changes eye height and
speed while preserving the standing collider. Low passages need a shorter capsule.

## Proposal

After approval add `trySetHeight?(height: number): boolean` to CharacterBody in
`src/contracts/services.ts`. Use total metres, keeping feet, radius and body identity fixed.
Shrinking to a valid height succeeds. Expansion must check the full added volume against
blocking geometry, ignoring sensors and self. On obstruction return false without mutation.
Preserve ground contact and reject non-finite heights and heights below the diameter.

## Alternatives considered

Recreating bodies loses ground contact and risks intersections on standing. A centre ray
misses overhangs near the edge of the capsule.

## Impact

- Coordinator updates the contract and INTERFACES.md after approval. A1 adds physics and
  stub support with blocked and successful standing tests. A5 then requests 1.2 m or 1.8 m
  before movement and holds the low stance until standing succeeds.
- Only stance transitions and retries while obstructed need a query. No dependencies, save
  migration or changes for existing callers. Keep standing clearance where unsupported.

## Decision

Accepted by the coordinator on 2026-12-19 as D-022. The optional method is in `src/contracts/services.ts` and INTERFACES.md. Agent 1 implements it in Rapier physics and the stub; until then Agent 5 keeps the standing collider.

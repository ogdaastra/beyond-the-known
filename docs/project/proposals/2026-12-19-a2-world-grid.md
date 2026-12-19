# Proposal for the M1 world grid

- **Author** Agent 2
- **Date** 2026-12-19
- **Status** accepted (D-020)
- **Affects** A2 terrain and authoring, A1 rendering and physics, A5 movement, A6 integration

## Problem

The service defines metres, Y up and a focus point. Without a shared origin, sampling
rule and collision convention, chunks can meet at different heights or place the
player below ground. At the high preset, a 3 km view radius can also consume the
entire 300 draw call budget on terrain alone.

## Proposal

Adopt the [world specification](../../design/world/WORLD_SPEC.md). Centre a 12 × 12 grid
of 128 m squares at the origin. Use X east, negative Z north, Y = 0 as the sea datum
and floor division for signed coordinates. Keep 2 m sampling through the first ring,
then 8 m interiors with 2 m shared edges through the preset view distance. Use the
existing terrain trimesh shape with local vertices and a world corner translation.

## Alternatives considered

- At 64 m the same area takes 576 draws before culling. Larger 256 m tiles quadruple
  the work of each full resolution replacement and make culling less selective.
- A physics heightfield can save memory. The trimesh preserves exactly the rendered
  diagonal and avoids any dependency on heightfield storage order.
- Skirts conceal some gaps but leave overlapping geometry and can show from below.

## Impact

- A2 implements streaming and meshing in T-M1-A2-02 and T-M1-A2-03. T-M1-A2-04
  will bind authored data and the existing services. A6 can wire that service then.
- A1 to confirm trimesh winding and translation. A5 to confirm the feet convention
  and handling of unavailable ground for spawn and teleport. No API edits required.
- At most 144 terrain draws and 184,968 triangles before culling. Stream up to
  2.6 MB raw source separately. No dependencies, save migration or M0 boot changes.

## Decision

Accepted by the coordinator on 2026-12-19 as D-020. The 1,536 m envelope is an M1 authoring
limit and grows by adding tiles. Terrain may use up to 144 of the 300 draw calls before
culling; A1's perf runs (T-M1-A1-05) must confirm real scene costs before the grid grows or
the preset view distances change. The A1 and A5 confirmations requested in the A2 lane do not
block streaming work.

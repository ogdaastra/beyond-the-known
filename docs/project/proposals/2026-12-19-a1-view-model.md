# Proposal: camera-local view models

- **Author:** Agent 1
- **Date:** 2026-12-19
- **Status:** accepted (D-035)
- **Affects:** RenderLayer, A1 rendering, A4 asset placement, A5 view model, A6 boot

## Problem

The world camera clips nearby geometry at 10 cm. A tool attached to that camera can
intersect a wall and changes apparent size when gameplay changes field of view.
D-032 needs a stable foreground while looking and moving in tight spaces.

## Proposal

Extend `RenderLayer` with `'viewmodel'`. Pass a camera-local root in metres to
`render.add(root, 'viewmodel')`, with +Y up and −Z forward. Remove it using
`render.remove(root)`. A1 draws it after the world with a dedicated 58° vertical
camera and fresh depth. A5 owns animation and root lifetime. A4 authors the assets.
Place the body in the world as usual. Leave collisions, interaction rays and
world FOV unchanged. The renderer releases its placeholder once a real root arrives.

### Compatibility during integration

The A4 and A5 pose registrations currently submit a single world-posed root
through `effects`. Scope an adapter to that system at boot. Cancel the camera
transform on a parent group and render the kit in the foreground with its
existing pose until the two parts can be separated. Keep the root in the
inspected hierarchy. This adapter is removable after adoption. All other
effects keep their existing layer.

## Alternatives considered

Disabling depth tests loses self-occlusion. Shortening the world near plane costs
depth precision and still leaves hands intersecting walls. A second canvas costs
another context and duplicates assets.

## Impact

- A1 implements the layer and wires the default preview. A5 can adopt it in its own
  PR. No migration for existing calls. All current layer lookups compile in this PR.
- One depth clear and a foreground draw pass when populated. Count both in the same
  frame. No new dependencies, render targets, save data or asset format.
- A4 may supply a linear equirectangular HDR KTX2 via the existing D-026 loader.
  Sky selection stays private to rendering.

## Decision

**Accepted** by the coordinator on 2026-12-19 as **D-035**. Additive union member, merged with #151; every module compiles. The boot adapter is temporary: A1, A4 and A5 remove it once the hands and tools use the layer directly and the body stays in the world (T-M2-A1-30).

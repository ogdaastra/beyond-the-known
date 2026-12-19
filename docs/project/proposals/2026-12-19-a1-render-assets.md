# Proposal: Shared GLB and KTX2 leases on RenderService

- **Author:** Agent 1
- **Date:** 2026-12-19
- **Status:** accepted (D-026)
- **Affects:** A1 rendering, A2 streaming, A4 art, A6 integration and the service contracts

## Problem

The loader in #33 caches decoded assets per renderer, but callers need a WebGLRenderer to
create it. Only the concrete rendering implementation has one. The review scene in #39
decodes its own GLBs, changes their materials and disposes the original resources. Repeating
that approach across streamed tiles risks duplicate decodes and premature disposal when a
second placement still uses the same geometry.

## Proposal

After approval, add these types in `src/contracts/services.ts` and document the ownership
rules in `docs/technical/INTERFACES.md`. Use type-only imports from Three. The existing
RenderService is the boundary for Three objects.

```ts
export interface AssetLease<T> {
  readonly asset: T;
  release(): void;
}

export interface RenderAssets {
  loadModel(url: string): Promise<AssetLease<{ readonly scene: Object3D }>>;
  loadTexture(url: string): Promise<AssetLease<Texture>>;
}

interface RenderService {
  readonly assets?: RenderAssets;
}
```

Use the project-wide contracts barrel. Keep GLTF internals, decoder configuration, workers,
the WebGL context and shutdown private to A1. Expose only the default scene for static
placement. Animation and rig cloning can be specified when there is a consumer.

- Pass the same bundled or deployed URL for each use. Cache by exact URL and asset kind
  within a renderer. Concurrent calls share one decode and receive independent leases.
  A failed load rejects all waiting callers and permits retry.
- Treat the source and its resources as immutable. Clone the scene or instance its meshes.
  Replace materials on clones only. Keep the lease until all placements have been removed.
  Dispose caller-owned resources separately. Each release is idempotent. The final release
  frees the shared resources.
- Request on load, never per frame. If a tile unloads during decoding, release the result
  immediately on arrival without attaching it. On partial failure, release prior successes
  and any late successes. If assets are absent or unavailable, use the existing placeholder.
- A1 provides a lazy facade on the real renderer. Memoise the dynamic import and loader
  creation together, clearing a failed initialisation for retry. At teardown close admission
  synchronously, reject late acquisitions and drain any pending loader before disposing
  WebGL. The renderer owns that completion and error handling internally so the synchronous
  GameSystem teardown stays unchanged.

## Alternatives considered

A global loader loses the per-context KTX2 capability check. Exposing the renderer or
importing the implementation from world code bypasses the service boundary. Returning
unmanaged clones leaves no clear owner for shared buffers and textures.

## Impact

1. Coordinator records the decision and, if accepted, adds the optional field, types and
   interface documentation. Existing test doubles may omit the field.
2. A1 follows with the adapter and tests for concurrent first use, independent release,
   retry, disposal during import and pending decode. Check production boot for zero eager
   decoder requests and verify a real GLB and KTX2 under Chromium.
3. After that adapter merges, A4 can replace the local reader in `materials/study.ts`.
   Keep test injection and dispose only study-owned materials, instances and geometry.
   A2 can use the same leases with tile cleanup. A6 retains the existing render service
   wiring and verifies consumer cleanup before renderer shutdown.

No new dependency, event, save change, migration or per-frame work. This proposal ships
no runtime code. Measure the facade's compressed size and first-use requests in the
implementation PR.

## Decision

**Accepted** by the coordinator on 2026-12-19 as **D-026**. The coordinator added `AssetLease`,
`RenderAssets` and the optional `RenderService.assets` to `src/contracts/services.ts` and
documented the ownership rules in `docs/technical/INTERFACES.md`. Next: A1 implements the lazy
facade on the real renderer (with the tests listed under Impact and the measured size and
first-use requests); then A4 replaces the review scene's local reader and A2 uses leases with
tile cleanup.

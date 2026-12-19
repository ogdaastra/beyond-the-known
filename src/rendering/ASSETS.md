# Loading render assets

Use `services.render.assets` (D-026). Keep a placeholder when the service is absent
or loading fails. Pass the same bundled URL (Vite `?url`) or deployed URL for each
use. The first request loads the decoders. No CDN or caller-owned worker is required.

- `loadModel(url)` leases a GLB's default scene. Clone `lease.asset.scene` for static
  placements or instance its meshes. Only replace materials on the clones.
- `loadTexture(url)` leases a KTX2 texture. Treat all shared resources as immutable.
- Keep leases until all placements are removed. Call `lease.release()` on unload,
  including results arriving after unload or partial failure. The final release frees
  shared resources. Dispose any caller-owned replacements separately.

Concurrent requests share one decoder setup and one decode per exact URL and kind.
Failures can be retried. Renderer shutdown rejects new requests immediately and drains
in-flight loads before releasing WebGL. Consumers should clean up before shutdown.

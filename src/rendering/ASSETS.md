# Loading render assets

Dynamically import `./asset-loader` when the first region needs art. Create one
`createAssetLoader(service.renderer)` per renderer. Pass bundled URLs (Vite
`?url` imports) or deployed URLs to `loadModel` for a GLB or `loadTexture` for KTX2.
Three supplies the meshopt decoder and Basis transcoder. No CDN is required.

Each call returns a lease. Clone `lease.asset.scene` for static placements or instance its
meshes. Treat shared geometries, textures and materials as immutable. Keep the lease until
all of its placements have been removed, then call `lease.release()`. The last release frees
shared resources. Failed requests can be retried. At shutdown remove all placements and
`await loader.dispose()` before disposing the renderer. This drains pending loads and
invalidates every lease. Assets are loaded on demand and the boot scene needs no decoder.

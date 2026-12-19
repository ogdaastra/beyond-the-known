# Northern shelf survey

From the mainland, follow the western water north. A 56 m section of the
boundary sits 12 to 18 m underwater. Swim through the middle and bear east
to reach the first terrace. The central transect descends past two benches
at 12 and 26 m depth. Stay east of the deeper cut for a gradual approach.

## Editing

Edit the southern banks in `tools/world-editor/blockout/focus.ts` and the
northern profiles in `shelf.ts`. Run `npx tsx tools/world-editor/blockout/basin.ts`
to regenerate both rows of the basin and both northern files. Their three
shared rows are identical, including the normal samples. Keep the spawn,
world origin and sea level fixed.

## Checks

- Run `npm test -- tools/world-editor/blockout tools/world-editor/regions.test.ts`.
  This checks the bake, continuous swim route, eastern shore, depth bands,
  reference points, region coverage and streaming.
- Run `npm run build` then `npm run test:e2e -- shelf.spec.ts tile-eviction.spec.ts`.
  Cross the boundary with the default controller, save, reload, swim back,
  then check the tile and model lifetimes through eviction and re-entry.

The existing default world loader reads all six entries in
`public/streamed/world.json`. At spawn the northern pair uses low detail.
Both receive colliders as the player enters the northern half of the basin.
Far water remains cosmetic outside the authored perimeter.

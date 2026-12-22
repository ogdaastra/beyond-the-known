# Basin landmark studies

In `?lookdev`, select **Landmarks** repeatedly to cycle the 13 placement studies
and two distant profiles. The first view is study 3. Orbit and compare LODs in
place. Kit resets the scene. Each study is framed independently at review scale.

For composition, use `landmarkGeometry(key, level)` at unit scale in metres.
Keys follow the placement brief's table order, then its distant views in reading
order. These are art keys only. Keep world IDs in authored data. Local ground
is Y = 0, the origin is the placement anchor and travel is toward −Z.
Share a vertex-colour material, reuse geometry per key and level, and dispose
geometry on final release. Each study has one opaque batch. The twelve surviving placements in the game also get a fitted relief from `landmark-cuts.ts` on full tiles. The tile releases that geometry separately from its shared GLB lease. LOD 1 drops
chamfers and small trim while preserving height. Distant forms can start at 1.

Each face projects its local coordinates along the dominant normal at 2.6 m per
repeat. The default basin maps the shared rock texture onto this stream. The
review scene keeps the untinted light study. The central opening stays clear
across three metres at walking height in both levels. Terrain, collision and
behaviour remain independent of the visible kit.

The ridge carries a high fork, the upper turn has one tall swept end and
the shore uses three short, unequal crowns. The low step side pieces merge into
one per side and the two rings lose two segments to keep both levels together
inside the pipeline cap. The central opening stays clear in the distance.

## Default basin

The composition root passes marker data and grid size to `attachBasinArt` before
streaming starts. Each resident tile borrows a single shared model by URL. Each
numbered row uses one named mesh at the tile's detail level. The spawn point
and two unplaced horizon studies are excluded. Both plant patches follow the
same tile events. On replacement or eviction, detach meshes before returning
the lease. A late decode immediately returns its lease. Only resident plant batches receive the environment pose.

Regenerate both levels from the repository root with

```sh
node --import tsx --input-type=module -e "import {basinModel} from './tools/asset-pipeline/basin.ts'; import {writeFileSync} from 'node:fs'; writeFileSync('assets/models/placeholder/basin.glb',(await basinModel()).glb)"
```

## Folded bay

The first northern site uses one pair of ribs and a second rotated
pair five metres behind it. The opening is 4 m wide and 5 m high.
The slot above is one metre wide. Both levels keep the same extremities
and warm seams. The inner folds retire at 18 m. The sea hides both at
54 m. The starting view has no additional draw or asset transfer.

The other three bays follow their content anchors. One model lease serves
all eight scanned feet. The shelf rock is a 1.5 m high scan before scaling,
with its long axis along the wall. The rock reduces at 13 m and retires at
38 m, while the tall ribs remain visible beyond the footings.

## Close inspection

The three carving profiles in `story-kit.ts` share a two-sided socket. At close range
`chasing.ts` adds a different pattern of wires, ribs and lenses to each. `filigree.ts`
builds them in the same local metres as the cut plates and supplies the raised details
on submerged architecture. Keep reactive glass in the existing inlay batch so focus,
recording and reload all repaint it with the original signal.

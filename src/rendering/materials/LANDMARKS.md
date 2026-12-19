# Basin landmark studies

In `?lookdev`, select **Landmarks** repeatedly to cycle the 13 placement studies
and two distant profiles. The first view is study 3. Orbit and compare LODs in
place. Kit resets the scene. Each study is framed independently at review scale.

For composition, use `landmarkGeometry(key, level)` at unit scale in metres.
Keys follow the placement brief's table order, then its distant views in reading
order. These are art keys only. Keep world IDs in authored data. Local ground
is Y = 0, the origin is the placement anchor and travel is toward −Z.
Share a vertex-colour material, reuse geometry per key and level, and dispose
geometry on final release. Each placement has one opaque batch. LOD 1 drops
chamfers and small trim while preserving height. Distant forms can start at 1.

These are static, self-made silhouette proxies. Surface finishes, transparency,
terrain cuts, collisions and behaviour are outside this pass. No runtime world
placement or content import is part of the review.

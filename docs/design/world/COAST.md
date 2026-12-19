# Basin terrain pass

The [bake](BLOCKOUT.md) samples the authored profiles, sculpts the eastern
benches and two groups of crests on the 2 m lattice, and writes the same four
tiles. The high south wall and southwest approach retain their original grades.
The crest groups are local rock forms. Keep distant art separate from the
streamed meshes as specified in [WORLD_SPEC.md](WORLD_SPEC.md).

For a traversal check start at the unchanged feet position (16, 8, 80),
walk north across Z = 0 and continue to (16, 12, −80). No step along
this line rises more than 0.9 m per 2 m. From here the central 120° of the
northward view stays below eye level. The east and west profiles frame this
opening. Check distant silhouettes with A4 as they become available.

The last northern shelf reserves room for a future connection. The open
horizon still needs the distant ocean surface. The local survey ends at the
tile edge. Keep the steep lip until there is ground beyond it.

The second pass lowers a saddle below the pad and cuts two shallow passes in
the perimeter. The five standing views in `blockout/views.test.ts` use the
full collision triangles at 25 cm intervals with a conservative 1.55 m eye.
The distant probes test foreground clearance against provisional tips only.
Retest with actual art, fog and water when integrated.

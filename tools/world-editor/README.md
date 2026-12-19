# World editor v1

Run `npm run dev` and open [the survey](http://localhost:5173/tools/world-editor/).
This separate Vite page is excluded from the production game. It reads the tiles in
`public/streamed/world.json` and shows the test pair when the layout is absent.

- North is up. Colours span the local height range. The optional grid marks 32 m intervals.
- Click to sample the 2 m lattice or focus the map and use arrow keys and Enter.
  Blank gaps have no ground. The marker list shows X, Y, Z in metres.
- The first marker becomes spawn. Select a point or list row to edit it. Use **Set as spawn** to change spawn, or remove a point with ×.
- Enter an unused stable ID, display name and biome. Export a region definition for
  `content/regions/`. Bounds cover the whole survey. Refine them and add adjacency
  before committing. Run `npm run validate:content` to check project-wide references.
- Export all markers separately for placement work. This scratch list is outside the
  region schema. Changes live only in the page until downloaded.

## Placement handoff

Select a **landmark** (circle) or **structure** (square) and enter a unique
snake_case placement ID. The gold point marks spawn. The ring and tick show
selection and facing. Enter yaw in degrees around +Y, starting at north (−Z)
and turning toward west (−X) at 90°. Use the base centre of a structure as its
anchor. Position is [east, up, south] in metres at the sampled ground point.

**Export placements** downloads `<region>-placements.json`. Version 1 carries
`region`, the selected spawn ID in `spawn`, and a `placements` list. Each entry
has `id`, `kind`, `position` and `yawDegrees`. IDs must be distinct from each
other and the region ID. Replace the temporary marker IDs before handoff.
The editor cannot check other files for ID collisions.

A4 can use the positions and rotations to stage models. A3 can copy the region
and positions into the matching definitions. Keep the placement file outside
the content folders. It is an editor export with no game loader dependency.

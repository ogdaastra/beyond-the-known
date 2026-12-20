# World editor v2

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

## Paths and points of interest

Choose a region under **Start a survey** to load an example grounded on
the shipped tiles. The basin route connects the pad to the north shore.
The second route crosses the upper and lower shelves. Switching examples
replaces the current work after confirmation. These are editing examples.
The start of a path is not an instruction to move the game spawn.

1. Select a marker and tick **Point of interest**. A diamond marks it
   on the map. The original landmark or structure kind is preserved.
2. Choose **New path** and enter a unique ID. While tracing, click the
   map or press Enter to add points. An existing marker can be reused.
   Choose **Stop tracing** to go back to ordinary marker placement.
3. **Add selected** adds a list selection to the path. **Undo stop**
   removes the last reference. **Delete path** keeps its markers. A point
   in use is protected against deletion. A loop may return to its start.
4. **Export survey with paths** downloads a v2 JSON file containing the
   v1 placement fields, a list of marker IDs in `pointsOfInterest` and
   ordered `paths` with `id` and `stops`. The length sums straight 3D
   segments. Check grades, obstructions and swimming in the game.
   The original placement and region downloads remain separate.

Survey files are for authoring only. The game uses the baked tiles and
its existing placement data. Keep the files outside content directories.

Run `npx playwright test -c tools/world-editor/playwright.config.ts`
from the repository root to check both examples, trace a new path and
verify the downloaded files in Chromium.

## Field surveys for placement

Choose **Basin paths and points** or **Northern paths and points** in
**Start a survey**. The practice examples remain available separately.
The full surveys open with seven paths across the two regions. Multiple
paths can share a marker. Use **Export survey with paths** to reproduce
[the basin file](../../docs/design/world/surveys/basin.json) or
[the northern file](../../docs/design/world/surveys/north.json).

For content placement, resolve each stop through the matching placement
ID and copy its position in metres. Start with the 19 basin or 10 northern
points of interest. The basin pad is a separate start marker. The first
northern point is the survey origin only. A line between stops shows
their survey order. Swim clearance and walkability are tested separately.

After moving terrain, verify the downloads and run
`npm test -- tools/world-editor/routes.test.ts`. It checks the current
coordinates in both content directories against the grounded surveys,
without importing content text or IDs into the editor.

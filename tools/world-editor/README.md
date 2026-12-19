# World editor v0

Run `npm run dev` and open [the survey](http://localhost:5173/tools/world-editor/).
This separate Vite page is excluded from the production game. It reads the tiles in
`public/streamed/world.json` and shows the test pair when the layout is absent.

- North is up. Colours span the local height range. The optional grid marks 32 m intervals.
- Click to sample the 2 m lattice or focus the map and use arrow keys and Enter.
  Blank gaps have no ground. The marker list shows X, Y, Z in metres.
- The first marker becomes spawn. Select any marker to change spawn, or remove it with ×.
- Enter an unused stable ID, display name and biome. Export a region definition for
  `content/regions/`. Bounds cover the whole survey. Refine them and add adjacency
  before committing. Run `npm run validate:content` to check project-wide references.
- Export all markers separately for placement work. This scratch list is outside the
  region schema. Changes live only in the page until downloaded.

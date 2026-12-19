# Region survey

The basin covers all four tile interiors with half-open X and Z intervals
[−128, 128) and Y in [−40, 96). This leaves room for the swim bed, the
highest crest, and headroom. No other region is live yet, so its adjacency
list is empty. Add both directions when a neighbouring volume and a route
are authored. Mere contact need not imply a traversable route.

Run `npm test -- tools/world-editor/regions.test.ts` after editing the survey.
It checks active volumes against the D-020 grid, spawn containment, overlap,
and reciprocal links across shared faces. It also feeds the shipped tiles
through the worker kernel, samples ground and headroom at 2 m pitch, and
checks residency and teardown on a loop through all four quadrants.

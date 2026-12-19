# Region survey

Both regions span X in [−128, 128). The basin covers the four central tiles
with Z in [−128, 128) and Y in [−40, 96). The two northern tiles span Z in
[−256, −128) and Y in [−64, 48). A position at Z = −128 remains in the basin.
The shared western channel connects both volumes in both directions.

Run `npm test -- tools/world-editor/regions.test.ts` after editing the survey.
This checks active volumes against the D-020 grid, spawn containment, overlap
and reciprocal links across shared faces. It feeds the shipped tiles through
the worker kernel, samples ground and headroom at 2 m pitch, and checks
region changes, detail levels and teardown on the round trip.

# Return routes

Run `npm run test:e2e -- --workers=1` against the production build.
The tests use the debug spawn shortcut to isolate the start of each
leg. Movement under test comes from the normal player controls.

| Area                    | Browser coverage in tests/e2e                                                             |
| ----------------------- | ----------------------------------------------------------------------------------------- |
| Pad, seam and slopes    | trail and basin cover the walk out, back and restored ground                              |
| Climb and dry passage   | ledges covers both climbs, passage covers each direction                                  |
| Outer rim               | rim tests both edges and the walk back                                                    |
| Inlet                   | inlet walks out of water onto dry ground                                                  |
| Crossing                | crossing and returns cover both directions through the gap, shelf restores after crossing |
| Upper shelf             | north and returns pass through the two banks in both directions                           |
| Central descent         | terraces dives through the middle, returns checks the path to the upper shelf             |
| Both submerged passages | caves swims north, returns swims south. Each tests a vertical escape under one roof       |

The full-detail mesh check in `returns.test.ts` samples both shoulders
every 25 cm. It casts at three heights in both directions against the
same stone transforms used for collision. The browser checks separately
exercise the controller against the cave shells, current and seams.

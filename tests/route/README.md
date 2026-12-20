# Continuous regional crossing

After building, run `npm run test:e2e -- -c tests/route --workers=1` from the
repository root. This longer check uses the production browser configuration
and a fresh profile. From the default spawn it walks to the inlet, swims at
the surface, dives and verifies the new regional caption underwater. It
reads the debug camera and region and selects low quality. All movement
uses keyboard input without teleporting or modifying the simulation clock.

Keep this separate from the per-PR smoke budget. For the interactions along
the route, the normal `journey.spec.ts` suite visits each site with debug
positioning, exercises the field inputs and verifies checkpoints after reload.

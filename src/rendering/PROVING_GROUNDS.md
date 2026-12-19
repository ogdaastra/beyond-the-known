# M1 proving grounds

Call `buildTestEnvironment(render, physics)` before spawning. The returned group owns the
test colliders, geometry, lights and materials. Call its `dispose()` before swapping in a
streamed world. The one-argument call provides a visual preview only.

Start at (0, 0, 12) facing −Z. Distances are metres.

| Location                  | Exercise                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| X = −6, −10, −14 at Z = 4 | Walk up 15°, 30° and 50° slopes with 8 m runs. A 45° limit should reject the last slope.                                 |
| X = 6, 10, 14 at Z = 4    | Try ten steps of 15, 25 and 50 cm respectively. A 32 cm autostep should reject the last flight.                          |
| Z = 6                     | Compare a metre cube with a 1.8 m post. Floor ticks are 1 m apart.                                                       |
| Z = −58                   | Walk under the 8 m clearance. Count metre bands on the east pier. The west pier is 44 m tall.                            |
| +X from spawn             | Follow the paint east. Posts are 20 m apart. The mock shoreline is at X = 200.                                           |
| (205, 0, 0)               | Drop into a 10 m deep pool. The surface is passable from either side. Use the submerged flight at Z = 12 to return west. |

Water state comes from the mock world service. The range provides geometry for movement and
collision tests. It does not implement swimming. Paint has no collider.

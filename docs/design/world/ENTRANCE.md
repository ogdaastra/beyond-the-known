# Basin passage trial

The default basin places the #92 profile at (58, 4.8, 14), pointing north
across the level eastern terrace. The far mouth is at Z = 4. Approach
from the upper path or enter from the far end. The two-way standing
controller check is in `tests/e2e/passage.spec.ts`.

Four hand-drawn sections span 10 m. Both ends stay open. The inner faces
point into the passage and the outer faces face the sky and banks. The same
48 vertices and 92 triangles serve rendering and a static terrain trimesh.
The shell uses the tile finish. It follows tile replacement and disposal.
Low detail retains the visible profile only.

Keep both toes buried. The 1.6 m central strip has more than 2 m clearance.
The height tiles remain continuous under the passage. The floor is the
only walking level for height queries and restore. Keep the roof out of
jump range from adjacent placements.

Run `npm test -- tools/world-editor/blockout/entrance.test.ts src/world/world.test.ts`
after editing `src/world/entrance.ts`. Check both banks, the standing travel
strip and the relationship between the visible shell and its physics shape.

# Cave entrance study

Run `npx vitest run tools/world-editor/blockout/entrance.test.ts` to check
the offline prototype. The arch uses four hand-drawn sections over 10 m,
with both ends open. Its toes extend below the local ground. The inner faces
point into the passage and the outer faces face the sky and banks. The same
48 vertices and 92 triangles serve rendering and a static terrain trimesh.

For a trial placement, use a level cut 10 m wide with the near centre at
local (0, 0, 0), travel toward −Z and keep the roof inaccessible from above.
Match banks to the outer shoulders. Leave the existing height tiles continuous
under the passage. The 1.6 m central strip has more than 2 m clearance.
Check bank intersections, lighting and controller sweeps before shipping.

Keep this study out of boot. A future placement should share the tile's
transform and lifetime, releasing geometry and collider at unload. A second
walkable level above the floor would need a separate design for ground
queries and restore. This prototype intentionally tests one floor only.

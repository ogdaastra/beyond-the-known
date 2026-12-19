# src/gameplay (Agent 5)

Interactions, puzzles, wildlife behaviour and environmental interactions.

Register `new InteractionSystem()` in the composition root. When adding an interactable,
pass its stable EntityId as the solid collider's `userData` and call
`interactions.register(id, verb)`. Keep the returned cleanup and call it on unload.
Duplicate registrations throw. A single target can have multiple colliders.

The first solid hit within three metres of the camera determines focus. Terrain and
unregistered solids block the ray. The player and trigger volumes are excluded.
`interaction:focus-changed` reports target and verb, or nulls on loss. Listen for
`interaction:performed` to react to the primary action. An action can be performed
without prior discoveries. Scanner timing and completion belong to the scanner.

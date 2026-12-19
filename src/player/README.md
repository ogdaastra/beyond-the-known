# src/player (Agent 5)

Register `new FirstPersonController()` after the debug orbit system in the init list so
its spawn event takes over the camera. Movement runs at the fixed simulation rate.
The view interpolates feet and eye height without head bob. Options include sensitivity
(radians per pixel), invertY, toggleSprint and toggleCrouch. Crouch requests a 1.2 m
capsule and standing requests 1.8 m. A blocked stand keeps the low view and speed until
the body confirms clearance. Bodies without trySetHeight retain standing collision
clearance while the eye and speed still change.

Input (`InputService`), first-person controller, equipment (scanner, receiver).
`null-input.ts` is the M0 stand-in; `default-bindings.ts` is the default key map
(`KeyboardEvent.code` values).

Use `new BrowserInput(canvas, clock)` as the input service. Dispose it on teardown.
Click the canvas to lock the pointer. Rebind with physical key codes or locked mouse
buttons (`Mouse0`, `Mouse1`, `Mouse2` for left, middle, right). An empty list unbinds.
A press and the summed mouse delta are visible throughout one clock frame, including
every fixed step. Treat the delta as a borrowed value and apply it once per frame.

Register `persistence.register(player.saveProvider())` once. Initialise the controller
after orbit and before save controls load the slot. Spawn and restore require loaded
terrain at the destination. Preload that ground before calling either operation.
The v1 player section stores a copy of feet in metres, yaw and pitch in radians, mode
and capsule stance. Loading resets interpolation, velocity and buffered input. Held
actions resume on the next simulation step. Missing sections leave the spawn intact.
Add future one-version upgrades to `playerMigrations` in `player-save.ts`.

For streamed relocation, call `player.setRelocating(true)` before awaiting ground
preparation, then restore and release the hold in a finally block with
`player.setRelocating(false)`. The hold suppresses simulation and camera focus updates
from the previous location. Restore itself sets focus at the prepared destination.
Skip provider registration in an orbit-only session with no active character.

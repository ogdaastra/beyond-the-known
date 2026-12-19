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

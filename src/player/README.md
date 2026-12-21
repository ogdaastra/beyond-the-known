# src/player (Agent 5)

Register `new FirstPersonController()` after the debug orbit system in the init list so
its spawn event takes over the camera. Movement runs at the fixed simulation rate.
The view interpolates feet and eye height without head bob. Options include sensitivity
(radians per pixel), invertY, toggleSprint and toggleCrouch. Crouch requests a 1.2 m
capsule and standing requests 1.8 m. A blocked stand keeps the low view and speed until
the body confirms clearance. Bodies without trySetHeight retain standing collision
clearance while the eye and speed still change.

In the proving grounds, enter the pool from the steps near x=200, z=12. At waist
depth the controller floats, with a resting eye height 22 cm above water. Steer with
movement keys. Hold swim_down (Control or C) to dive and swim_up (Space) to rise.
Release underwater to hold depth, even after a save restore. Swim back onto the steps to walk out. The controller
samples water at the feet for motion and the interpolated eye for medium events.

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

Climbing v0 uses the existing forward and jump bindings held together while
standing and facing a marked wall. Release to drop. For a test fixture use a
static vertical box with userData starting with `climb_` and an unobstructed
top. The first solid within half a metre must be that face. Capsule movement
still owns clearance. No probe runs while walking normally or swimming.

With a player active, the debug menu teleports feet in metres. The controller keeps
aim and stance, clears momentum and buffered input, and places the view immediately.
Choose clear space at or above the terrain. The ground check does not test arbitrary
solid overlaps. In the test world try (205, -4, 0), then use the spawn button.

For streamed boot pass `new FirstPersonController({ prepareGround: world.prepareGround })`
from the composition root. The controller suspends motion and old focus while waiting.
A save load takes priority. Further debug requests during preparation are ignored.
If neither the destination nor the original ground loads, simulation stays suspended
until a successful retry or save load. The test world needs no callback.

Diving uses simulated eye depth. A full breath lasts 36 seconds near the surface,
down to about 21 seconds in deep water, doubled with the reserve. The low-air
warning covers an unassisted rise from the current depth and two seconds to
react, or the last quarter of the supply if that gives more warning.
Steer around overhead obstacles even during ascent. Surface air refills the reserve
in four seconds. After exhaustion, release the dive key and press again once
half full to start another dive. Reloading or
debug relocation starts a fresh breath. This temporary state is outside player v1.

Subscribe to `player:dive-changed` for phase changes and metre or tenth-reserve
bands. Keep fog transitions on `player:medium-changed` at the interpolated eye.

FirstPersonKit follows the interpolated camera in the playable basin only. Hold Q to
raise the scanner or F for the receiver. E reaches with the free hand. Look down for
the suit and boots. Gait follows actual travel and reduced motion suppresses sway.
The composition root injects A4's model factory. Camera-local gloves and tools use
the fixed 58° viewmodel camera in metres. The suit remains upright in the world.
The system detaches both roots before returning the model to its owner for disposal.

Swim and climb cycles follow actual camera travel. The free hand sweeps through
the stroke while the grip counters it. Raising equipment steadies the grip.
Reduced motion retains the functional poses without cycling.

The crouch and climb stances draw both wrists back, with the idle tool lowered.
The controller's confirmed stance owns the transition, including blocked stands.
Raising either instrument returns its readout to the usual working pose.

On ascent, a short upward probe checks for the underside of static cover.
The free hand braces and neutral steering follows the uphill component of
the surface normal. Any horizontal input takes control immediately.

To streamline a descent through deep shafts, hold sprint and swim down
together. At eye depth the descent speed approaches 4.4 m/s. Release the
dive binding to hover. Forced ascent always overrides the glide.

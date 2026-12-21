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

Register `new ScannerSystem()` alongside interactions. It runs directly after focus
selection and shares the existing occlusion and range checks. With mock content, use
`interactions.register(id, 'scan')` and `scanner.register(id, discoveryId('mock_symbol_a'))`
for a solid with matching userData. Call both cleanup functions on unload. A target
with a different primary verb can still be scanned and used independently.

Hold the scan binding (default Q) on one target for one second. Release, loss of
focus, pause or loading cancels progress. The primary interact binding cannot skip
the hold. Completion reports the newly recorded discovery or null if no new evidence
was recorded. Only active scan-trigger definitions are offered to DiscoveryService.

In the default basin register FocusSites after ScannerSystem. A location can supply
a non-solid aim target at its authored radius. The nearest site under the camera
ray is eligible unless solid scenery blocks it. Solid controls keep their normal
reach. Hold the bound scan key for a second or use the primary action to listen
and read. Proximity is checked at 5 Hz. First records request checkpoints and
repeat visits give feedback. The mechanism already saves its physical transition.
Only explicitly acoustic wildlife bindings can scan a listening record.

ScanFeedback reads ScannerSystem.progress after the scan update. The stationary
arc fills during a valid hold, stays full until release, and disappears on pause,
loss of focus or load. Its geometry is reused. It never directs the player to a site.

DiveFeedback confirms a fresh underwater journal record with a tick and six
bubbles in a single SVG group. Reduced motion keeps only the tick. The response clears on
surfacing, pause or restore. The existing medium event switches site responses
to A6's low water tone while the eye is submerged. The journal cue stays separate.

The paired vent streams indicate slack water within reach of the controls.
Holding position there restores air at surface speed without changing immersion.
Leaving restores normal current and depth cost. No previous action is required.

FieldGoals derives the current question from saved records at engine readiness,
checkpoint import and each new discovery or insight. The route HUD displays the
authored question from `goal:changed`. A partial survey keeps its ID and
counter while the question follows the first observation still missing,
including when another site was recorded out of order.

On success FocusSites also presents the authored observation through
`story:moment-experienced`. The journal record is the durable history.
The story reader displays it during play. Reading, listening or scanning again
replays the observation without another checkpoint. Loading never replays it.

SurveyGear restores passive field upgrades from three observations. The lamp
follows the camera underwater, the receiver's falloff distance changes from
24 to 60 metres, and reserve air doubles time at a given depth. These affect
reach and perception only. Restore and import rebuild the full kit.
The same panel displays depth and an air gauge during a dive. The controller
sends changes in metres, tenths of capacity and warning phases. The gauge
stays visible during recovery and clears on a full breath at the surface.

Crossing reads the saved physical bank at mount and on import. Its three
continuous static spans match the deck. The journal never controls access.
Water travel remains possible under and around the deck.

ReturnFlow stages one local response after a physical solution. Restore and
reduced motion show the settled state immediately. The rings now extend from
the lower opening to the surface. The current assists rising
divers inside the lit area. Horizontal steering, hovering and diving stay free.

SurveyGear reads the active story's equipment grants after discoveries and slot loads.
It supplies the controller and receiver, aims the dive lamp and emits equipment:changed
for the tools in view. A slot with fewer records removes the corresponding modules.

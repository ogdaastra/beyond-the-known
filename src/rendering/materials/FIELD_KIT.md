# First-person equipment

At composition time supply `() => makeFieldKit(render.assets, { bus, discovery })` to the pose owner.
The return value has root, hands, body, left, right, scanner, receiver, leftLeg,
rightLeg and dispose. The factory returns immediately. The rigid joints receive
shared geometry when one counted GLB lease resolves. Dispose after removing the
root. Never dispose borrowed geometry. Each visible part costs one draw.

Metres, +Y up, −Z forward. Both wrist pivots are at the centre of the palm.
The open left hand is already left-handed. Rotate it palm down. The right
hand and both instruments use one grip pivot. Display just one instrument.
Keep the rear face of the scanner forward of the palm. Its bright markings
must fit the narrower 58-degree foreground camera at rest. Check both the
main camera and the separate layer when changing the housing or tool pose.
The body follows eye position and yaw only. Swing the legs at their hip pivots.
The hips share one mesh. No facial mesh, physics, input binding or save data.

In the playable basin, `src/main.ts` passes the factory directly to
`FirstPersonKit`. This single system owns the pose and tool selection.
The factory only builds the joints, attaches the leased geometry and
releases resources. Keep the same joints through the asynchronous load
so the player's current pose and tool survive it.

After the first matching field record, one additional meshopt lease supplies
all three fittings. They share the instrument material. The lamp and reserve
cell ride the scanner and the copper winding rides the receiver. Visibility
is derived on record and restore from the same three records as gameplay.
No additional save keys or foreground lights are needed.

# First-person equipment

At composition time supply `() => makeFieldKit(render.assets)` to the pose owner.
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

The main-branch stand-in `fieldKitPose()` supplies the stationary fit and tool
selection while the moving rig is under review. When the motion system registers
first-person-kit, it consumes the factory and suppresses the stand-in automatically.

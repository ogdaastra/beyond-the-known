import type { Vec3, WaterMover } from '../../contracts';
import { conduit } from './plan';

/** Metres each second in the middle of the stream, and how far out it can still be felt. */
const PACE = 5.2;
const WIDE = 7;

/**
 * Once the stone at the end of the dock has gone, water runs out through the rock and on along the
 * bed of the bay.
 */
export const stream: WaterMover = ([x, y, z]: Vec3, out) => {
  const { way } = conduit;
  let best = WIDE;
  let found = false;
  for (let i = 1; i < way.length; i++) {
    const a = way[i - 1];
    const b = way[i];
    if (!a || !b) continue;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const long = Math.hypot(...d);
    const along = ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / long;
    if (along < -2 || along > long + 1) continue;
    const t = Math.min(1, Math.max(0, along / long));
    const p = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t] as const;
    const [ox, oy, oz] = [x - p[0], y - p[1], z - p[2]];
    const away = Math.hypot(ox, oy, oz);
    if (away >= best) continue;
    best = away;
    const pace = PACE * (1 - (away / WIDE) ** 2);
    // It also draws a swimmer in towards the middle, so that it is easy to stay in.
    const pull = (1.1 * away) / WIDE / Math.max(0.5, away);
    // Below the surface only. Nobody is dragged off the top of the sea.
    const under = Math.min(1, Math.max(0, (-0.8 - y) / 1.2));
    out[0] = ((d[0] / long) * pace - ox * pull) * under;
    out[1] = ((d[1] / long) * pace - oy * pull) * under;
    out[2] = ((d[2] / long) * pace - oz * pull) * under;
    found = under > 0;
  }
  return found;
};

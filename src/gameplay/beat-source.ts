import { discoveryId, type GameServices, type Vec3 } from '../contracts';

/** On the ridge, and out in the bay. */
const ridge: Vec3 = [-160, 12.1, -40];
const bay: Vec3 = [-46, -19, -88];

/** Tells where the strongest beat comes from for somebody at a place. */
export function beatSource(
  content: Pick<GameServices['content'], 'discovery'>,
): (eye: Vec3) => Vec3 {
  const place = (id: string): Vec3 | undefined => {
    const find = content.discovery(discoveryId(id));
    return find?.deprecated ? undefined : find?.location?.position;
  };
  const sources: { readonly at: Vec3; readonly gain: number }[] = [
    { at: ridge, gain: 1 },
    { at: place('basin_seabed_resonator') ?? bay, gain: 1 },
  ];
  const bar = place('city_steady_fundamental_bar');
  if (bar) sources.push({ at: bar, gain: 1 });
  const deep = place('ruins_deep_signal_clarity');
  if (deep) sources.push({ at: deep, gain: 2 });
  return ([x, y, z]) => {
    let best = ridge;
    let least = Infinity;
    for (const { at, gain } of sources) {
      const far = Math.hypot(at[0] - x, at[1] - y, at[2] - z) / gain;
      if (far >= least) continue;
      least = far;
      best = at;
    }
    return best;
  };
}

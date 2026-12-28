import type { SkyService, Vec3 } from '../contracts';

const ramp = (n: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Sunlit = Pick<SkyService, 'sun' | 'daylight' | 'cloud'>;

/** How much the sun stands in the air at all, whichever way anybody looks. */
const sunGlare = ({ sun, daylight, cloud }: Sunlit): number =>
  ramp(sun[1], 0.02, 0.16) * ramp(daylight, 0.25, 0.8) * (1 - ramp(cloud, 0.45, 0.85));

/** How much the sun dazzles somebody who looks that way, from 0 to 1, with nothing in between. */
export function glareOf(look: Vec3, sky: Sunlit): number {
  const { sun } = sky;
  const towards = look[0] * sun[0] + look[1] * sun[1] + look[2] * sun[2];
  return ramp(towards, 0.86, 0.99) * sunGlare(sky);
}

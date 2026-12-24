import { CALL_NOTES } from './audio/sounding-life-sounds';
import type { Vec3 } from './contracts';
import { DeepLife, type Deep, type DeepSenses, type Sea } from './wildlife';
import {
  BEAT,
  boiling,
  BRINE,
  chimneys,
  draught,
  eruptions,
  lakes,
  post,
  round,
  well,
  within,
} from './world/sounding';

/**
 * In front of the shelf, with its head level with whoever stands there. It cannot come closer than
 * this, because of the rock on either side.
 */
const stop: Vec3 = [-100, -500, -600];
/** Out of the straight hole as ever, and then low, along the shelf, before it goes on upwards. */
const aside: readonly Vec3[] = [[-143, -521, -611], [-124, -505, -603], stop, [-89, -484, -601]];

/** Its round, but for the first time that it goes by the shelf. */
function visit(): readonly Vec3[] {
  const from = round.findIndex(([x, , z]) => x !== well.x || z !== well.z);
  const on = round.findIndex(([, y], i) => i > from && y > post.at[1] + 30);
  return [...round.slice(0, from), ...aside, ...round.slice(on)];
}

export const deep: Deep = {
  beat: BEAT,
  notes: CALL_NOTES,
  inside: within,
  draught,
  vents: eruptions.map(({ chimney }, n) => {
    const [x, z, , high] = chimneys[chimney] ?? [0, 0, 0, 0];
    return { at: [x, BRINE + high, z], boiling: (seconds) => boiling(n, seconds) };
  }),
  lakes,
  brine: BRINE,
  round,
  visit: { way: visit(), stop },
  answer: 'puz_sounding_answer',
};

/** Puts the animals of the rooms under the trench where they live. Only main uses it. */
export const soundingLife = (senses: DeepSenses, sea: Sea) => new DeepLife(senses, sea, deep);

import type { Group } from 'three';
import type { GameServices, SeaGlow, Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { hallGlows } from '../deep/hall-light';
import { buildFallenLight, buildOoze, buildSeeds, buildWarmth } from './depths';
import { grain } from './film';
import { buildBrine, buildKilns } from './kilns';
import { BEAT, drawn, levels, outlet, well, within, type LevelId } from './plan';
import { buildSand } from './sand';
import { levelGroup } from './shapes';
import { buildSpars } from './spars';

type Services = CityServices & {
  render: Pick<GameServices['render'], 'setSeaGlows'>;
};

/** Where the waves of light in the second room start. */
const FROM: Vec3 = [well.x, -560, well.z];
/** East of here is no part of the third room. */
const PAST = -300;
/** Metres before the next level at which it is there already. */
const EARLY = 16;

/**
 * What the rooms under the trench are lit by and what moves in their water: crystal, falling sand,
 * embers over the chimneys, the skin of the brine. Nothing here can be touched or gathered.
 */
export function mountSoundingScene(services: Services) {
  const { render, world } = services;
  const map = grain();
  const spars = buildSpars(services);
  const sand = buildSand(world, map);
  const kilns = buildKilns(world, map);
  const brine = buildBrine(map);
  const warmth = buildWarmth(map);
  const shaft = buildFallenLight(map);
  const seeds = buildSeeds();
  const ooze = buildOoze(map);

  const groups: Readonly<Record<LevelId | 'warm', Group>> = {
    fall: levelGroup('sounding-fall', ...spars.meshes, ...sand.meshes),
    wood: levelGroup('sounding-wood', seeds.mesh),
    kilns: levelGroup('sounding-kilns', ...kilns.meshes, brine.mesh),
    still: levelGroup('sounding-still', shaft.mesh, ooze.mesh),
    warm: levelGroup('sounding-warm', warmth.mesh),
  };
  for (const group of Object.values(groups)) {
    group.visible = false;
    render.add(group, 'world');
  }

  const pulse: { from: Vec3; part: number } = { from: FROM, part: 0.35 };
  const none: readonly SeaGlow[] = [];
  /** How far the lights of the level that the eye is in have come up. */
  const share = { value: 1 };
  /** What lies at the foot of the straight hole, once in every beat. */
  const landed = {
    at: [well.x, well.foot - 40, well.z] as Vec3,
    colour: [0, 0, 0] as [number, number, number],
    reach: 26,
  };
  const deep: readonly SeaGlow[] = [landed];
  const glows: Readonly<Record<LevelId, readonly SeaGlow[]>> = {
    fall: spars.glows,
    wood: none,
    kilns: kilns.glows,
    still: deep,
  };
  const order = levels.map(({ id, foot }, n) => ({
    id,
    foot,
    before: levels[n - 1]?.foot ?? Infinity,
  }));
  let lit = false;
  return {
    update(dt: number, seconds: number, still: boolean, eye: Vec3) {
      const [x, y, z] = eye;
      const { under } = drawn(eye);
      const inside = within(eye);
      // Without movement the waves stand where they are.
      const part = (pulse.part = still ? 0.35 : (seconds / BEAT) % 1);
      let next = none;
      for (const { id, foot, before } of order) {
        // Two ways lead past the third room, and nothing of it shows in them.
        const past = x > PAST;
        const here = under && (inside || id === 'fall') && !(past && id === 'kilns');
        const top = past && id === 'still' ? levels[1].foot : before;
        // Each is there a little before it can be seen, and its lights come up on the way in.
        groups[id].visible = here && y < top + EARLY && y > foot - EARLY;
        if (!here || y >= top || y <= foot) continue;
        share.value = Math.min(1, (top - y) / EARLY, (y - foot) / EARLY);
        next = glows[id];
      }
      if (groups.fall.visible) {
        spars.update(part, share.value, still);
        sand.update(dt, seconds, still);
      }
      if (groups.wood.visible) seeds.update(dt, still);
      if (groups.kilns.visible) {
        kilns.update(dt, seconds, part, share.value, still);
        brine.update(dt, still);
      }
      groups.warm.visible = under && y > FROM[1] && Math.hypot(x - outlet.x, z - outlet.z) < 130;
      if (groups.warm.visible) warmth.update(dt, still);
      if (groups.still.visible) {
        ooze.update(dt, still);
        shaft.update(dt, still);
        const [first, second] = [part, (part + 0.52) % 1].map(
          (t) => Math.min(1, t / 0.07) * Math.exp(-7 * Math.max(0, t - 0.07)),
        ) as [number, number];
        landed.colour[0] = 0.02 + 0.09 * first + 0.32 * second;
        landed.colour[1] = 0.03 + 0.56 * first + 0.15 * second;
        landed.colour[2] = 0.03 + 0.32 * first + 0.67 * second;
      }
      // Over all of them are the halls under the slopes, and what grows there shines too.
      if (!next.length) next = hallGlows(eye);
      if (lit || under || next.length) render.setSeaGlows?.(next, pulse);
      lit = under || next.length > 0;
    },
    dispose() {
      render.setSeaGlows?.(none, pulse);
      for (const group of Object.values(groups)) render.remove(group);
      for (const part of [spars, sand, kilns, brine, warmth, shaft, seeds, ooze]) part.dispose();
      map.dispose();
    },
  };
}

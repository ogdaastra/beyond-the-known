import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../src/contracts';
import { FretLife } from '../../src/wildlife';
import { atHome, luck } from './window-stage';

const FRAME = 1 / 30;
const homes = [
  [[172, 0, 228], ['hab_room']],
  [
    [320, 0, -190],
    ['hab_room', 'hab_window'],
  ],
  [[100, 0, 540], ['hab_dome']],
  [[-12, 0, -404], ['hab_room']],
] as const satisfies readonly (readonly [Vec3, readonly string[]])[];

async function atGlass(at: Vec3, rooms: readonly string[], seed = 3) {
  const house = await atHome(at, 300, { rooms: [...rooms], seed: 5 });
  const { panes, state, sea, camera } = house;
  const here = house;
  const cues: string[] = [];
  const add = here.services.bus.emit.bind(here.services.bus);
  Object.assign(here.services.bus, {
    emit: (name, data) => {
      if (name === 'audio:cue') cues.push((data as { cue: string }).cue);
      add(name, data);
    },
  });
  // A pane with open water before it, as somebody would choose to look out of.
  const pane = panes.find(
    ({ at: p, out, high }) => !high && sea.walls.gap([p[0] + out[0], p[1], p[2] + out[1]], 1) > 0.5,
  );
  if (!pane) throw new Error('No window');
  const hand = {
    at: pane.at,
    out: [pane.out[0], 0, pane.out[1]] as Vec3,
    points: [0, 1, 0] as Vec3,
    which: -1 as const,
  };
  const now = { hand: null as typeof hand | null, stays: 0, taken: false };
  const life = new FretLife(
    {
      watch: () => () => undefined,
      outlook: () => (state.home ? { panes } : null),
      hand: () => now.hand,
      stay: (seconds) => (now.stays = seconds),
      taken: () => now.taken,
    },
    here.living,
    luck(seed),
  );
  life.init(here.services);
  const eye = () => {
    const { at: p, out } = hand;
    camera.position.set(p[0] - out[0] * 0.45, p[1] + 0.1, p[2] - out[2] * 0.45);
    here.look(p);
  };
  eye();
  const step = () => {
    here.step(FRAME, 0);
    life.update(FRAME);
  };
  const go = (seconds: number, until: () => boolean, each?: () => void) => {
    for (let t = 0; t < seconds; t += FRAME) {
      if (until()) return true;
      step();
      each?.();
    }
    return until();
  };
  return { ...here, pane, hand, now, life, cues, go, eye };
}

describe.each(homes)('A hand on a window at %j, %j', (at, rooms) => {
  it('is found by a small fish that lays a fin on it, and bolts', async () => {
    const { life, now, hand, panes, go, cues, sea } = await atGlass(at, rooms);
    now.hand = hand;
    expect(go(0.1, () => false)).toBe(false);
    expect(life.send(hand, panes)).toBe(true);
    const { fret } = life;
    if (!fret) throw new Error('Nobody came');
    const { rover } = fret;
    let [near, wall] = [Infinity, Infinity];
    const moods: string[] = [];
    const off = () =>
      rover.position.reduce((sum, v, k) => sum + (v - (hand.at[k] ?? 0)) * (hand.out[k] ?? 0), 0);
    const check = () => {
      if (moods.at(-1) !== fret.mood) moods.push(fret.mood);
      near = Math.min(near, off());
      if (off() > 1.2) wall = Math.min(wall, sea.walls.gap(rover.position));
    };
    expect(go(25, () => fret.mood === 'touching' && fret.press === 1, check)).toBe(true);
    // The fin is on the glass, beside the middle of the hand, and the fish is right behind it.
    expect(Math.hypot(...fret.meets.map((v, k) => v - (hand.at[k] ?? 0)))).toBeLessThan(0.1);
    expect(Math.hypot(...fret.meets.map((v, k) => v - (rover.position[k] ?? 0)))).toBeLessThan(0.3);
    expect(cues).toContain('glass_tap');
    expect(now.stays).toBeGreaterThan(0);
    // It takes fright all by itself, although nobody moved.
    expect(go(6, () => fret.mood === 'fleeing', check)).toBe(true);
    expect(go(1.2, () => fret.mood === 'glancing', check)).toBe(true);
    expect(off()).toBeGreaterThan(1.5);
    expect(go(20, () => !life.fret, check)).toBe(true);
    expect(near).toBeGreaterThan(0.145);
    expect(wall).toBeGreaterThan(0.05);
    expect(moods.indexOf('daring')).toBeLessThan(moods.lastIndexOf('waiting') + 2);
  });
});

it('goes the moment that the hand is taken away, or that somebody jumps', async () => {
  const [[at, rooms]] = homes;
  for (const upset of ['hand', 'jump'] as const) {
    const { life, now, hand, panes, go, camera } = await atGlass(at, rooms);
    now.hand = hand;
    expect(life.send(hand, panes)).toBe(true);
    const { fret } = life;
    expect(go(25, () => fret?.mood === 'touching')).toBe(true);
    if (upset === 'hand') now.hand = null;
    expect(
      go(
        0.4,
        () => fret?.mood === 'fleeing',
        () => {
          if (upset === 'jump') camera.position.x += 0.08;
        },
      ),
    ).toBe(true);
  }
});

it('comes to some hands and not to most, and to nobody in a storm or beside another visitor', async () => {
  const [[at, rooms]] = homes;
  const { life, now, hand, go, living } = await atGlass(at, rooms);
  const visits = (hands: number) => {
    let came = 0;
    for (let i = 0; i < hands; i++) {
      now.hand = hand;
      const one = go(4, () => !!life.fret);
      if (one) came++;
      now.hand = null;
      go(30, () => !life.fret);
      go(1, () => false);
    }
    return came;
  };
  now.taken = true;
  expect(visits(5)).toBe(0);
  now.taken = false;
  const { storm } = living.sea.around;
  Object.assign(living.sea.around, { storm: 0.9 });
  expect(visits(5)).toBe(0);
  Object.assign(living.sea.around, { storm });
  expect(visits(5)).toBe(1);
  // Straight after a visit there is none, however often they try.
  expect(life.rest).toBeGreaterThan(60);
  expect(visits(5)).toBe(0);
});

it('keeps to the side of the hand where there is glass to see it through', async () => {
  const [[at, rooms]] = homes;
  const { life, pane, hand, panes, go, eye } = await atGlass(at, rooms);
  const right: Vec3 = [-hand.out[2], 0, hand.out[0]];
  const across = (p: Vec3) => (p[0] - pane.at[0]) * right[0] + (p[2] - pane.at[2]) * right[2];
  for (const side of [-1, 1]) {
    const far = side * pane.half[0] * 0.75;
    const [x, y, z] = pane.at;
    hand.at = [x + right[0] * far, y, z + right[2] * far];
    eye();
    go(0.2, () => false);
    expect(life.send(hand, panes)).toBe(true);
    const { fret } = life;
    if (!fret) throw new Error('Nobody came');
    expect(Math.abs(across(fret.meets))).toBeLessThan(Math.abs(across(hand.at)));
  }
});

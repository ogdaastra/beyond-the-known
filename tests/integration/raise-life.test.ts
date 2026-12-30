import { expect, it } from 'vitest';
import { entityId, type Mount, type Vec3 } from '../../src/contracts';
import { Cradle } from '../../src/player/cradle';
import { BORN, OPENS } from '../../src/wildlife/birth';
import { TALL } from '../../src/wildlife/brood-egg';
import { PARTS } from '../../src/wildlife/piggyback';
import { RaiseLife, type Bowl, type RaiseSenses } from '../../src/wildlife/raise-life';
import { CARRIES, SHOULDER } from '../../src/wildlife/raising';
import { creatures, stage } from './sea-stage';

const DT = 1 / 30;
const [first] = creatures.find(({ habit }) => habit === 'carries_its_young')?.grounds ?? [];
if (!first) throw new Error('There are no eggs');
const [ex, ey, ez] = first.at;
const near: Vec3 = [ex + 1.2, ey + 1.2, ez + 1.2];

/** Somebody beside the place where the first egg lies, and everything that they have. */
async function nursery(eye: Vec3 = near) {
  const sea = await stage(eye, 700, 150);
  const { camera, services, living, heard } = sea;
  const state = {
    ...{ place: 'sea' as ReturnType<RaiseSenses['place']>, egg: false, food: false },
    holding: null as Mount | null,
    bowls: [] as Bowl[],
  };
  const said: string[] = [];
  const offers = new Map<string, { position: Vec3; words: () => string }>();
  const lap = new Cradle({
    ...{ camera: () => camera, elapsed: () => services.clock.elapsed },
    ...{ turn: () => undefined, still: () => false },
  });
  const life = new RaiseLife(
    {
      ...{ watch: () => () => undefined, still: () => false, lap },
      offer: (id, _verb, _find, { position }, words) => {
        offers.set(id, { position, words: () => words().text });
        return () => undefined;
      },
      ...{ place: () => state.place, bowls: () => state.bowls, holding: () => state.holding },
      pack: {
        ...{ egg: () => state.egg, room: () => !state.egg, food: () => state.food },
        give: () => (state.egg = true),
        take: () => !(state.egg = false),
        feed: () => !(state.food = false),
      },
      ...{ notify: (text) => void said.push(text), relabel: () => undefined },
    },
    living,
  );
  life.init(services);
  const look = (at: Vec3) => {
    camera.lookAt(...at);
    camera.updateMatrixWorld();
  };
  /** Until `each` has seen enough. */
  const run = (seconds: number, each?: (t: number) => unknown) => {
    for (let t = 0; t < seconds; t += DT) {
      if (each?.(t) === true) return;
      sea.step(DT);
      life.update(DT);
    }
  };
  /** Do whatever is offered there, if anything is. */
  const press = (id: string) => {
    const [x] = offers.get(id)?.position ?? [Infinity];
    if (!Number.isFinite(x)) return false;
    services.bus.emit('interaction:performed', { target: entityId(id), verb: 'use' });
    return true;
  };
  /** Let a night or two go by. */
  const sleep = (seconds: number) => {
    const sky = services.sky as unknown as { seconds: number };
    for (let left = seconds; left > 0; left -= 600) {
      sky.seconds += Math.min(600, left);
      life.update(DT);
    }
  };
  const home = (warm = true) => {
    const [x, y, z] = eye;
    const at: Vec3 = [x, y - 0.95, z - 0.8];
    state.bowls = [{ home: 1, piece: 2, at, floor: y - 1.6, warm }];
    state.place = 'home';
    camera.position.set(x, y, z);
    look([at[0], at[1] + TALL, at[2]]);
  };
  const swim = () => {
    state.place = 'sea';
    camera.position.set(ex, ey + 6, ez);
    look([ex + 5, ey + 6, ez]);
  };
  return { ...sea, life, state, said, offers, look, run, press, sleep, home, swim, lap, heard };
}

it('has an egg out there for whoever has none, and only until they have one', async () => {
  const { life, state, run, press, look, heard } = await nursery();
  look([ex, ey, ez]);
  run(4);
  expect(heard.map(({ name }) => name)).toContain('egg_beat');
  expect(press('raise_take')).toBe(true);
  run(1);
  expect(state.egg).toBe(true);
  expect(press('raise_take')).toBe(false);
  // They have lost it somewhere.
  state.egg = false;
  run(1);
  expect(press('raise_take')).toBe(true);
  expect(life.record.egg).toBeNull();
});

it('only gets on with it in a bowl that has power, and is given back when that is taken apart', async () => {
  const { life, state, run, sleep, home } = await nursery();
  state.egg = true;
  home(false);
  expect(life.label(1, 2, false)).toBe('Put the egg in');
  life.use(1, 2);
  expect(state.egg).toBe(false);
  sleep(1200);
  expect(life.record.egg?.ripe).toBe(0);
  home(true);
  run(1);
  sleep(1200);
  const { ripe = 0 } = life.record.egg ?? {};
  expect(ripe).toBeGreaterThan(0.3);
  state.bowls = [];
  run(3);
  expect(state.egg).toBe(true);
  home(true);
  life.use(1, 2);
  expect(life.record.egg?.ripe).toBeCloseTo(ripe);
});

async function hatched() {
  const all = await nursery();
  all.state.egg = true;
  all.home();
  all.life.use(1, 2);
  all.run(1);
  all.sleep(9000);
  expect(all.life.label(1, 2, true)).toBe('Pick it up');
  return all;
}

it('hatches in their hands, and is back in its bowl if they take those away too soon', async () => {
  const { life, run, lap, heard, said } = await hatched();
  life.use(1, 2);
  run(OPENS - 1);
  expect(life.held).toBe(true);
  expect(lap.amount).toBe(1);
  life.putBack();
  run(2);
  expect(life.record.young).toBeNull();
  expect(lap.amount).toBe(0);
  expect(life.label(1, 2, true)).toBe('Pick it up');
  life.use(1, 2);
  let jump = 0;
  let before: Vec3 | null = null;
  run(BORN + 3, () => {
    const at = life.own?.rover.position;
    if (at && before)
      jump = Math.max(jump, Math.hypot(...at.map((v, k) => v - (before?.[k] ?? 0))));
    before = at ? [at[0], at[1], at[2]] : null;
  });
  // It never blinks from one place to another while they look at it.
  expect(jump).toBeLessThan(0.09);
  expect(life.held).toBe(false);
  expect(life.record.egg).toBeNull();
  expect(life.own?.mood).toBe('perched');
  expect(said.at(-1)).toMatch(/laid it/);
  const names = new Set(heard.map(({ name }) => name));
  for (const name of ['egg_knock', 'egg_crack', 'egg_shards', 'piggy_chirp', 'piggy_purr'])
    expect(names, name).toContain(name);
}, 20_000);

it('sits on a shoulder, sleeps in its bowl, and only swims out where it is quiet', async () => {
  const { life, run, home, swim, camera, look } = await hatched();
  life.use(1, 2);
  run(BORN + 3);
  // Beside its bowl for a while, and it would rather lie down.
  run(9);
  expect(life.own?.mood).toBe('bed');
  expect(life.label(1, 2, true)).toBe('Pick it up');
  camera.position.x += 4.5;
  run(3);
  expect(life.own?.mood).toBe('perched');
  swim();
  run(9);
  expect(life.own?.carried).toBe(false);
  // It keeps by them, and is back before they are gone.
  run(2);
  run(5, () => {
    camera.position.x += 4 * DT;
    look([camera.position.x + 5, camera.position.y, camera.position.z]);
  });
  expect(life.own?.mood).toBe('perched');
  home();
  run(1);
  expect(life.own?.carried).toBe(true);
}, 20_000);

it('outgrows their shoulder in open water, and takes them on its back once it is large', async () => {
  const { life, run, swim, state, sleep, camera, look, said, offers, press } = await hatched();
  life.use(1, 2);
  run(BORN + 2);
  sleep(1600);
  expect(life.record.young?.grown).toBeGreaterThan(SHOULDER);
  run(1);
  // Not in the middle of a room.
  expect(life.own?.grown).toBeLessThan(SHOULDER);
  swim();
  run(14);
  expect(life.own?.small).toBe(false);
  expect(said.join()).toMatch(/no longer fits/);

  if (life.record.young) life.record.young.grown = CARRIES + 0.05;
  if (life.own) life.own.grown = CARRIES + 0.05;
  run(12);
  const { own } = life;
  if (!own) throw new Error('It is gone');
  expect(Math.hypot(...own.rover.position.map((v, k) => v - (camera.position.toArray()[k] ?? 0)))).toBeLessThan(12); // prettier-ignore

  // Something that it likes, held out to it.
  own.hungry = true;
  state.food = true;
  if (life.record.young) life.record.young.fed = null;
  let fed = false;
  run(40, () => {
    if (own.mood !== 'asks') return false;
    look(own.crown([0, 0, 0]));
    life.update(0);
    expect(offers.get('raise_feed')?.words()).toBe('Feed it');
    return (fed = press('raise_feed'));
  });
  expect(fed).toBe(true);
  expect(life.record.hungry).toBe(false);

  const [mount] = life.mounts;
  if (!mount) throw new Error('Nothing to hold on to');
  expect(mount.skin().getAttribute('position').count).toBeGreaterThan(1000);
  state.holding = mount;
  let [top, fastest, highest] = [0, 0, -Infinity];
  const eye: [number, number, number] = [0, 0, 0];
  run(26, (t) => {
    const up = t < 6 ? 0 : 0.75;
    mount.rein?.(camera.position.toArray(), [Math.sqrt(1 - up * up), up, 0], 1, 0, DT);
    mount.place(0, 0.7, 0, eye);
    camera.position.set(...eye);
    const speed = own.rover.speed;
    top = Math.max(top, t < 6 ? speed : 0);
    fastest = Math.max(fastest, speed);
    highest = Math.max(highest, own.rover.position[1]);
  });
  expect(top).toBeGreaterThan(7);
  // Nobody is torn off it at that.
  expect(fastest).toBeLessThan(13);
  expect(highest).toBeGreaterThan(0.4);
  state.holding = null;
  run(1);
  expect(own.mood).toBe('follows');
}, 30_000);

it('goes to its own kind if it is told that it may, and comes by later', async () => {
  const { life, run, swim, sleep, look, camera, offers, press, said, state } = await hatched();
  life.use(1, 2);
  run(BORN + 2);
  swim();
  if (life.record.young) life.record.young.grown = 1;
  run(8);
  if (life.own) life.own.grown = 1;
  run(8);
  sleep(4300);
  run(40, () => {
    look([camera.position.x + 5, camera.position.y, camera.position.z]);
  });
  expect(life.kin).not.toBeNull();
  expect(said.join()).toMatch(/Two large shapes/);
  const { own } = life;
  if (!own) throw new Error('It is gone');
  const brow = () => {
    look(own.crown([0, 0, 0]));
    life.update(0);
    return (
      Number.isFinite(offers.get('raise_pet')?.position[0]) && offers.get('raise_pet')?.words()
    );
  };
  let put = false;
  // A hand that is taken away again changes nothing.
  run(20, () => (put = brow() === 'Let it go' && press('raise_pet')));
  expect(put).toBe(true);
  expect(own.mood).toBe('parting');
  life.letGo();
  run(1);
  expect(life.own).toBe(own);
  run(20, () => brow() === 'Let it go' && press('raise_pet'));
  run(PARTS);
  expect(life.own).toBeNull();
  expect(life.record.young).toBeNull();
  expect(life.record.free).toHaveLength(1);
  let highest = -Infinity;
  run(90, () => {
    highest = Math.max(highest, life.leaver?.rover.position[1] ?? -Infinity);
  });
  // Once out of the water, for whoever looks after it.
  expect(highest).toBeGreaterThan(0.4);
  expect(life.leaver).toBeNull();
  expect(life.kin).toBeNull();

  // Four days later it swims up with a small one on its back, and takes them along if they like.
  sleep(4 * 1700);
  Object.assign(life, { visit: 0 });
  let rides = false;
  run(60, () => {
    rides ||= life.mounts.some(({ far }) => far < 4);
  });
  expect(life.guest).not.toBeNull();
  expect(rides).toBe(true);
  expect(life.record.free.every((one) => life.record.mother(one))).toBe(true);
  expect(state.egg).toBe(false);
}, 30_000);

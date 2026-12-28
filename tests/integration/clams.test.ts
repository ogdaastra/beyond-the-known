import { InstancedMesh, Matrix4, type Object3D, PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  CLAM,
  depositDefinitionSchema,
  itemDefinitionSchema,
  type EntityId,
  type GameServices,
  type InputAction,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { Deposits } from '../../src/expedition/deposits';
import { Expedition } from '../../src/expedition/expedition';
import { Fingertrap } from '../../src/player/fingertrap';
import type { Held } from '../../src/player/first-person-controller';
import { drawnTo } from '../../src/player/snared';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const every = {
  items: load(
    import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
  ).map((entry) => itemDefinitionSchema.parse(entry)),
  recipes: [],
  vehicles: [],
  salvage: [],
};
const sites = load(
  import.meta.glob<unknown[]>('../../content/deposits/*.json', { eager: true, import: 'default' }),
).map((entry) => depositDefinitionSchema.parse(entry));
const clam = sites.find(({ id }) => id === 'dep_tide_pearl');
const DT = 1 / 60;
const BED = -5;

/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});
beforeEach(() => {
  vi.stubGlobal('document', page);
});

/** One clam, or something else, on a flat bed, and somebody who swims in front of it. */
function play(kit?: unknown, { site = clam, still = false, held = false } = {}) {
  if (!site) throw new Error('Nothing there');
  const bundle = { ...every, deposits: [{ ...site, sites: [[0, 0, 1]] }] } as never;
  const bus = new TypedEventBus();
  const cues: string[] = [];
  bus.on('audio:cue', ({ cue }) => cues.push(cue));
  const clock = { elapsed: 0, frame: 0, paused: false, setPaused: () => undefined };
  const camera = new PerspectiveCamera();
  camera.position.set(0, BED + 1, 1.4);
  const down = new Set<InputAction>();
  const red: number[] = [];
  const shapes = new Set<Object3D>();
  const services = {
    ...{ bus, clock, content: { bundle } },
    audio: {
      play: (cue: string) => {
        cues.push(cue);
        return { stop: () => undefined };
      },
    },
    physics: { addCollider: () => ({}), removeCollider: () => undefined },
    input: {
      ...{ isDown: (action: InputAction) => down.has(action), bindings: () => page },
      amount: (action: InputAction) => Number(down.has(action)),
    },
    render: {
      ...{ camera, quality: { preset: 'low' } },
      add: (shape: Object3D) => shapes.add(shape),
      remove: (shape: Object3D) => shapes.delete(shape),
    },
    world: {
      ...{ heightAt: () => BED, groundAt: () => BED },
      sampleWater: ([, y]: number[]) => ({ submerged: (y ?? 0) < 0, depth: 5, surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const expedition = new Expedition(bundle, bus, () => clock.elapsed);
  const section = expedition.saveProvider();
  if (kit) section.restore(section.parse(kit));
  const offers = new Map<EntityId, () => { readonly text: string; readonly blocked?: boolean }>();
  const targets = {
    register: (id: EntityId, _verb: unknown, _site: unknown, label?: () => { text: string }) => {
      if (label) offers.set(id, label);
      return () => offers.delete(id);
    },
    relabel: () => undefined,
  };
  const deposits = new Deposits(targets, expedition, () => still);
  deposits.init(services);
  const shouts: number[] = [];
  const trap = new Fingertrap({
    ...{ deposits, movement: () => 'diving' as const, still: () => still, share: () => 1 },
    striker: () => ({ what: 'scanner' as const, tool: null }),
    knock: (harm) => {
      expedition.survival.knock(harm);
    },
    shout: () => shouts.push(clock.elapsed),
  });
  trap.init(services);
  let eye: Held = { eye: camera.position.toArray(), yaw: 0, pitch: -0.5, roll: 0 };
  const run = (seconds: number, keys: InputAction[] = [], until = () => false) => {
    for (const key of keys) down.add(key);
    let gone = 0;
    for (; gone < seconds && !until(); gone += DT) {
      clock.elapsed += DT;
      const [target] = offers.keys();
      bus.emit('interaction:focus-changed', { target: target ?? null } as never);
      trap.fixedUpdate(DT);
      const to = trap.drawn(eye);
      // Somebody who is held back by a rock gets nowhere.
      if (to) eye = held ? { ...to, eye: eye.eye } : to;
      camera.position.fromArray(eye.eye);
      trap.update(DT, 1);
      red.push(trap.red);
      deposits.update(DT);
    }
    down.clear();
    return gone;
  };
  const drawn = () => {
    for (const shape of shapes) {
      if (!(shape instanceof InstancedMesh) || !shape.count) continue;
      const mesh = shape as InstancedMesh;
      if (mesh.geometry.hasAttribute('pose1')) return mesh;
    }
    return null;
  };
  return {
    ...{ bus, cues, deposits, expedition, run, trap, red, shouts },
    eye: () => eye,
    move: (to: Held['eye']) => {
      eye = { ...eye, eye: to };
    },
    /** 0 for shut and 1 for wide open. */
    open: () => drawn()?.instanceColor?.getX(0) ?? NaN,
    size: () => {
      const pose = new Matrix4();
      drawn()?.getMatrixAt(0, pose);
      return new Vector3().setFromMatrixScale(pose);
    },
    words: () => [...offers.values()].map((label) => label().text),
    pearls: () => expedition.pack.count('itm_tide_pearl'),
    save: () => JSON.parse(JSON.stringify(section.capture())) as Record<string, unknown>,
  };
}

/** Wait until it has just opened, and take the pearl. */
function harvest(game: ReturnType<typeof play>) {
  game.run(12, [], () => game.open() < 0.01);
  game.run(12, [], () => game.open() > 0.99);
  game.run(3, ['interact'], () => game.pearls() > 0);
  expect(game.pearls()).toBe(1);
}

it('slams shut behind the hand that empties it, and lies there as large as before', () => {
  const game = play();
  harvest(game);
  game.cues.length = 0;
  game.run(0.2);
  expect(game.open()).toBeGreaterThan(0.95);
  expect(game.run(1, [], () => game.open() < 0.01)).toBeLessThan(0.4);
  expect(game.cues.filter((cue) => cue === 'shell_clap')).toHaveLength(1);
  for (let round = 0; round < 40; round++) {
    game.run(0.5);
    expect(game.open()).toBeLessThan(0.01);
  }
  expect(
    game
      .size()
      .toArray()
      .every((side) => Math.abs(side - 1) < 1e-5),
  ).toBe(true);
  expect(game.words()).toEqual(['Shut tight']);
  expect(game.cues).not.toContain('shell_part');
  expect(game.pearls()).toBe(1);
});

it('opens again once there is another pearl in it', () => {
  const game = play();
  harvest(game);
  game.run(5);
  const long = clam?.regrowSeconds ?? 0;
  for (const key of game.expedition.resting.keys()) game.expedition.resting.set(key, 20);
  expect(long).toBeGreaterThan(20);
  game.run(30, [], () => game.open() > 0.99);
  expect(game.open()).toBeGreaterThan(0.99);
  expect(game.words()).toEqual(['Harvest']);
  game.expedition.surveyed.add('dep_tide_pearl');
  expect(game.words()).toEqual(['Harvest Fingertrap clam']);
});

it('is found shut after a reload, without a sound', () => {
  const before = play();
  harvest(before);
  const game = play(before.save());
  game.bus.emit('save:loaded', { slot: 'main_slot_1' } as never);
  game.run(3);
  expect(game.open()).toBeLessThan(0.01);
  expect(game.words()).toEqual(['Shut tight']);
  expect(game.cues).toEqual([]);
});

it(
  'is heard at work with every tool, and a cutter burns through all that is hard',
  { timeout: 20_000 },
  () => {
    const save = play().save();
    for (const [tool, tier] of [
      ['itm_survey_pick', 1],
      ['itm_garnet_cutter', 3],
    ] as const)
      for (const site of sites) {
        if (site.toolTier > tier || site.needs || site.opens || site.rhythm) continue;
        const kit = { ...save, worn: { hand: tool } };
        const game = play(kit, { site });
        game.run(site.seconds / 2, ['interact']);
        const heard = game.cues.filter((cue) =>
          /^(gather|rock|harvest|cut|sand|salt|clay)_/.test(cue),
        );
        expect(heard, `${tool} on ${site.id}`).not.toHaveLength(0);
        // Hands, fists and boots need no flame either, whatever tool there is.
        const soft = heard.some((cue) =>
          /^(gather_plant|harvest_snip|sand_scoop|salt_smash|clay_stomp)$/.test(cue),
        );
        expect(heard.includes('cut_flame'), `${tool} on ${site.id}`).toBe(tier > 1 && !soft);
        game.deposits.dispose();
      }
  },
);

/** Come too late: it shuts on somebody who has only just begun. */
function late(game: ReturnType<typeof play>, until = () => false) {
  game.run(12, [], () => game.open() < 0.01);
  game.run(12, [], () => game.open() > 0.99);
  game.run(3.9);
  game.run(1.8, ['interact'], until);
}
const caught = (game: ReturnType<typeof play>) => game.trap.snare !== null;

it('only slams shut the first time that somebody comes too late', () => {
  const game = play();
  const { eye } = game.eye();
  late(game);
  expect(game.open()).toBeLessThan(0.01);
  expect(game.eye().eye).toEqual(eye);
  expect(game.expedition.survival.condition).toBe(1);
  expect(game.cues).not.toContain('trap_scream');
  expect(game.pearls()).toBe(0);
});

it('keeps the hand of whoever tries it again, until they have beaten it open', () => {
  const game = play();
  late(game);
  game.cues.length = 0;
  late(game, () => caught(game));
  expect(caught(game)).toBe(true);
  expect(game.open()).toBeGreaterThan(0.95);

  // The hand is on its way in, and then the shell is on it.
  game.run(1, [], () => game.cues.includes('trap_bite'));
  game.run(0.4);
  expect(game.shouts).toHaveLength(1);
  expect(Math.max(...game.red)).toBeGreaterThan(0.4);
  const clam = game.trap.snare?.clam;
  if (!clam) throw new Error('It let go');
  expect(game.open()).toBeGreaterThan(0.02);
  expect(game.open()).toBeLessThan(0.35);
  const { eye } = drawnTo(clam.pose, clam.size, CLAM.bitten(clam.size));
  for (const [i, at] of game.eye().eye.entries()) expect(at).toBeCloseTo(eye[i] ?? 0, 0);
  // They see all of it: it is in front of them, and they look down on it.
  const mouth = new Vector3().fromArray(CLAM.mouth(clam.open)).applyMatrix4(clam.pose);
  expect(mouth.distanceTo(new Vector3(...game.eye().eye))).toBeLessThan(0.75);
  expect(game.eye().pitch).toBeLessThan(-0.3);

  expect(game.trap.hold).toBe(1);
  game.run(8, [], () => !caught(game));
  // They beat on it like mad, and one throat does not keep up with that.
  const blows = game.cues.filter((cue) => cue === 'trap_blow').length;
  expect(blows).toBeGreaterThan(7);
  expect(game.cues.filter((cue) => cue === 'trap_grunt').length).toBeLessThan(blows / 2);
  const { condition } = game.expedition.survival;
  expect(condition).toBeGreaterThan(0.7);
  expect(condition).toBeLessThan(0.88);
  game.run(4);
  expect(game.trap.hold).toBe(0);
  expect(game.red.at(-1)).toBeLessThan(0.002);
  expect(game.pearls()).toBe(0);
});

it('stays shut for three minutes after that', () => {
  const game = play();
  late(game);
  late(game, () => caught(game));
  game.run(9, [], () => !caught(game));
  game.run(0.5);
  for (let gone = 0.5; gone < 175; gone += 5) {
    game.run(5);
    expect(game.open()).toBeLessThan(0.01);
  }
  expect(game.words()).toEqual(['Shut tight']);
  expect(game.run(20, [], () => game.open() > 0.99)).toBeLessThan(16);
  // It has forgotten them by then.
  game.cues.length = 0;
  late(game);
  expect(game.cues).not.toContain('trap_bite');
});

it('gives its pearl to somebody who is quick enough the second time', () => {
  const game = play();
  late(game);
  harvest(game);
  expect(game.cues).not.toContain('trap_bite');
});

it('does not hold on to anybody who cannot get to it', () => {
  const game = play(undefined, { held: true });
  late(game);
  late(game);
  expect(caught(game)).toBe(false);
  expect(game.cues).not.toContain('trap_bite');
  expect(game.expedition.survival.condition).toBe(1);
  game.run(1);
  expect(game.open()).toBeLessThan(0.01);
});

it('does not follow somebody who is put down somewhere else', () => {
  const game = play();
  late(game);
  late(game, () => caught(game));
  game.run(1);
  game.move([40, BED + 1, 0]);
  game.run(0.1);
  expect(caught(game)).toBe(false);
  expect(game.eye().eye).toEqual([40, BED + 1, 0]);
  game.run(1);
  expect(game.trap.hold).toBe(0);
});

it('hurts without moving the view for whoever wants no motion', () => {
  const game = play(undefined, { still: true });
  const { eye } = game.eye();
  late(game);
  late(game);
  expect(game.cues).toContain('trap_scream');
  expect(caught(game)).toBe(false);
  expect(game.eye().eye).toEqual(eye);
  expect(game.expedition.survival.condition).toBeLessThan(0.88);
  game.run(100);
  expect(game.open()).toBeLessThan(0.01);
});

it('lets go of them for another save, and when they run out of air', () => {
  const [one, other] = [play(), play()];
  for (const game of [one, other]) {
    late(game);
    late(game, () => caught(game));
    game.run(1);
    expect(caught(game)).toBe(true);
  }
  one.bus.emit('save:loaded', { slot: 'main_slot_1' } as never);
  one.run(0.1);
  expect([caught(one), one.trap.hold, one.trap.red]).toEqual([false, 0, 0]);
  other.bus.emit('player:dive-changed', { phase: 'ascending' } as never);
  other.run(1);
  expect([caught(other), other.trap.hold]).toEqual([false, 0]);
  expect(other.open()).toBeLessThan(0.01);
});

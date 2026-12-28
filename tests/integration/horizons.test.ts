import { PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  itemDefinitionSchema,
  recipeDefinitionSchema,
  vehicleDefinitionSchema,
  type ContentBundle,
  type EntityId,
  type GameServices,
  type InputAction,
  type PhysicsService,
  type Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { carried } from '../../src/expedition/bedrock';
import { Expedition } from '../../src/expedition/expedition';
import type { Berth, Vessel } from '../../src/expedition/fleet';
import { DECK, GANGWAY, LADDER_FOOT, POOLSIDE } from '../../src/expedition/horizon-plan';
import { Horizons } from '../../src/expedition/horizons';
import { Reserve } from '../../src/expedition/reserve';
import { Vehicles } from '../../src/expedition/vehicles';
import type { Ground } from '../../src/world/terrain/ground';
import { layLand, type StandingLand } from './standing-land';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const bundle: Pick<ContentBundle, 'items' | 'recipes' | 'vehicles'> = {
  items: load(
    import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
  ).map((entry) => itemDefinitionSchema.parse(entry)),
  recipes: load(
    import.meta.glob<unknown[]>('../../content/recipes/*.json', { eager: true, import: 'default' }),
  ).map((entry) => recipeDefinitionSchema.parse(entry)),
  vehicles: load(
    import.meta.glob<unknown[]>('../../content/vehicles/*.json', {
      eager: true,
      import: 'default',
    }),
  ).map((entry) => vehicleDefinitionSchema.parse(entry)),
};

const DT = 1 / 60;
/** Where she lies after she was launched, in the bay below the landing, with her bow to the gate. */
const BAY: Vec3 = [-30, 0, -60];
/** Open water outside the gate, with some twenty metres under her keel. */
const OUTSIDE: Vec3 = [-50, 0, -300];
/** Over the bed beyond it, with room to go deeper than a Manta can bear without a frame. */
const DEEP: Vec3 = [-20, -52, -440];
/** From there she has room to run for a long while. */
const WEST = Math.PI / 2;
/** The whole way round, for whoever faces her bow. */
const AFT = Math.PI;
/** How far aft of her middle whoever is on their feet aboard stands. */
const along = ({ aboard }: Vessel) => aboard?.feet[2] ?? NaN;

/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});

let land: StandingLand;
let ground: Ground;
let physics: PhysicsService;
beforeAll(async () => {
  land = await layLand((x, z) => Math.abs(x) <= 3 && Math.abs(z) <= 4);
  ground = land.ground;
}, 60_000);
beforeEach(() => {
  vi.stubGlobal('document', page);
  physics = land.fresh();
});

/** As much of the game as she has to do with, and a Manta, with somebody who holds keys down. */
function play(kit?: unknown, hand = false, levels = false) {
  const bus = new TypedEventBus();
  const notes: string[] = [];
  bus.on('ui:notification', ({ text }) => notes.push(text));
  const clock = { elapsed: 0, frame: 0, paused: false, setPaused: () => undefined };
  const camera = new PerspectiveCamera();
  camera.rotation.order = 'YXZ';
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  /** Each time that the keys began to fly something, or stopped. */
  const arranged: boolean[] = [];
  const services = {
    ...{ bus, clock, physics, survival: { rated: 28 } },
    content: { bundle },
    input: {
      isDown: (action: InputAction) => held.has(action),
      amount: (action: InputAction) => Number(held.has(action)),
      wasPressed: (action: InputAction) => pressed.has(action),
      bindings: () => page,
      arrange: (flying: boolean) => arranged.push(flying),
    },
    render: {
      ...{ camera, quality: { preset: 'low' } },
      ...{ add: () => undefined, remove: () => undefined },
    },
    world: {
      heightAt: (x: number, z: number, below?: number) => ground.heightAt(x, z, below),
      groundAt: (x: number, z: number, below?: number) => ground.groundAt(x, z, below),
      // As the world answers: there is no sea to ask about over dry land, however low the point.
      sampleWater: ([x, y, z]: Vec3) => {
        const dry = (ground.heightAt(x, z, y + 0.4) ?? 0) >= 0;
        const depth = dry ? 0 : Math.max(0, -y);
        return { submerged: depth > 0, depth, surfaceY: dry ? null : 0 };
      },
    },
  } as unknown as GameServices;
  const expedition = new Expedition(bundle, bus, () => clock.elapsed);
  const section = expedition.saveProvider();
  if (kit) section.restore(section.parse(kit));
  /** What can be used, aboard and from outside, by the words that offer it. */
  const offers = new Map<EntityId, () => { readonly text: string } | null>();
  const targets: ConstructorParameters<typeof Horizons>[1] = {
    register: (id, _verb, _site, label) => {
      if (label) offers.set(id, label);
      return () => offers.delete(id);
    },
    relabel: () => undefined,
  };
  const feet = new Vector3();
  const player = { setDown: (at: Vec3) => void feet.set(...at) };
  const mantas = new Vehicles(
    ...([page as HTMLElement, targets, expedition, player] as const),
    ...([undefined, undefined, undefined, undefined, undefined] as const),
    () => ({ hand, push: false, upended: false, levels }),
  );
  /** Which pages she has asked for. */
  const opened: string[] = [];
  const ships = new Horizons(page as HTMLElement, targets, expedition, {
    ...player,
    open: ({ name }) => void opened.push(name),
    grid: () => null,
    sleep: (warm) => void opened.push(warm() ? 'slept warm' : 'slept cold'),
    still: () => false,
    refit: () => void opened.push('plans'),
    furnish: () => void opened.push('furnish'),
    work: (_vessel, at) => void opened.push(at),
    journal: () => undefined,
    fly: (vessel) => {
      mantas.board(vessel);
    },
    taken: () => {
      mantas.changed();
    },
  });
  expedition.fleet.berths = () => [...ships.berths()];
  mantas.init(services);
  ships.init(services);
  bus.emit('save:loaded', { slot: 'main_slot_1' } as never);
  let [yaw, pitch] = [0, 0];
  const at = new Vector3();
  /** Holds some keys down for so many seconds, or until something has come true. */
  const run = (seconds: number, keys: InputAction[] = [], until = () => false) => {
    for (const key of keys) held.add(key);
    const forward = Number(held.has('move_forward')) - Number(held.has('move_back'));
    const stride = { forward, right: 0, jump: false, crouch: false };
    let left = seconds;
    for (; left > 0 && !until(); left -= DT) {
      clock.elapsed += DT;
      const seat = (ships.ride() ?? mantas.ride())?.step(DT, yaw, pitch, stride);
      if (seat) {
        camera.position.set(...seat.eye);
        [yaw, pitch] = [seat.yaw, seat.pitch];
      }
      camera.rotation.set(pitch, yaw, 0);
      if (seat?.mount) camera.quaternion.premultiply(seat.mount);
      camera.updateMatrixWorld();
      mantas.fixedUpdate();
      ships.fixedUpdate(DT);
      mantas.update(DT, 1);
      ships.update(DT, 1);
      pressed.clear();
    }
    held.clear();
    return seconds - left;
  };
  const press = (action: InputAction) => {
    pressed.add(action);
    run(DT);
  };
  const offered = (words: string) =>
    [...offers].find(([, label]) => label()?.text.startsWith(words))?.[0];
  const use = (words: string) => {
    const target = offered(words);
    if (!target) throw new Error(`Nothing offers: ${words}`);
    bus.emit('interaction:performed', { target, verb: 'use' });
  };
  const vessel = (id = 1): Vessel => {
    const found = expedition.fleet.vessels.find((other) => other.id === id);
    if (!found) throw new Error(`No vessel ${String(id)}`);
    return found;
  };
  /** Metres that she makes over the ground in one second. */
  const pace = () => {
    at.set(...vessel().position);
    run(1);
    return at.distanceTo(new Vector3(...vessel().position));
  };
  /** Steers by hand for a point, with nothing but the two keys for it. */
  const steerFor = (x: number, z: number, near: number, seconds: number) => {
    for (let left = seconds; left > 0; left -= 0.25) {
      const { position, heading } = vessel();
      if (Math.hypot(x - position[0], z - position[2]) < near) return true;
      const to = Math.atan2(position[0] - x, position[2] - z);
      const off = Math.atan2(Math.sin(to - heading), Math.cos(to - heading));
      run(0.25, off > 0.04 ? ['move_left'] : off < -0.04 ? ['move_right'] : []);
    }
    return false;
  };
  return {
    ...{
      arranged,
      camera,
      expedition,
      feet,
      mantas,
      notes,
      offered,
      opened,
      pace,
      press,
      run,
      ships,
    },
    ...{ steerFor, use, vessel },
    /** As the mouse does it: so far round from where they looked. */
    turn: (by: number) => {
      run(0.1);
      yaw += by;
    },
    look: (up: number) => {
      pitch = up;
    },
    save: () => JSON.parse(JSON.stringify(section.capture())) as Record<string, unknown>,
  };
}

/** A game with her in it as she was left, and whatever else lies about. */
function lying(extra: object, ...others: object[]) {
  const all = { heading: 0, hull: 1, piloted: false, cargo: [], bays: [] };
  const ship = { ...all, id: 1, vehicle: 'veh_horizon', position: BAY, charge: 1500, stage: 4 };
  const { fleet, ...rest } = play().save();
  expect(fleet).toEqual([]);
  return { ...rest, fleet: [{ ...ship, ...extra }, ...others.map((it) => ({ ...all, ...it }))] };
}

it('is boarded from the water, taken out of the bay, and sails on while somebody walks aft', () => {
  const game = play(lying({}));
  game.camera.position.set(BAY[0] + 6, -0.2, BAY[2] + 14);
  game.run(1);
  expect(game.ships.ride()).toBeNull();
  game.use('Climb aboard the Horizon');
  game.run(3);
  expect(game.ships.ride()).not.toBeNull();
  // On her deck, with the way below in the tower.
  expect(game.camera.position.y).toBeGreaterThan(DECK + 1);
  game.use('Go below');
  game.run(3);
  expect(game.camera.position.y).toBeLessThan(DECK);
  game.use('Take the wheel');
  game.run(1);
  expect(game.vessel().piloted).toBe(true);

  // Held down, the lever runs on from notch to notch.
  game.run(3, ['move_forward']);
  expect(game.vessel().lever).toBe(1);
  expect(game.steerFor(-32, -200, 12, 60)).toBe(true);
  expect(game.steerFor(-40, -270, 12, 40)).toBe(true);
  expect(game.steerFor(-120, -300, 30, 40)).toBe(true);
  expect(game.vessel().hull).toBe(1);

  // Whoever leaves the wheel leaves her on her course.
  game.press('interact');
  expect(game.vessel().course).not.toBeNull();
  game.turn(AFT);
  const [from, ship] = [along(game.vessel()), game.vessel().position[0]];
  game.run(3, ['move_forward']);
  const aboard = along(game.vessel());
  expect(aboard - from).toBeGreaterThan(3);
  expect(ship - game.vessel().position[0]).toBeGreaterThan(12);

  // The save is read again in the middle of all this.
  const again = play(game.save());
  again.run(0.2);
  expect(again.ships.ride()).not.toBeNull();
  expect(along(again.vessel())).toBeCloseTo(aboard, 0);
  again.run(12);
  expect(again.vessel().course).not.toBeNull();
  expect(again.pace()).toBeGreaterThan(4);
}, 120_000);

it('goes dark when the stop is pulled, and is brought back', () => {
  const game = play(lying({ position: OUTSIDE, heading: WEST, piloted: true }));
  game.run(1);
  game.run(3, ['move_forward']);
  game.run(8);
  expect(game.pace()).toBeGreaterThan(5);
  game.press('interact');
  game.run(0.5);
  game.use('Emergency stop');
  expect(game.vessel().stopped).toBe(true);
  expect(game.vessel().course).toBeNull();
  game.run(50);
  expect(game.pace()).toBeLessThan(1);
  // Nothing aboard has any power, and what needs it says so.
  expect(game.offered('No power for this')).toBeDefined();
  expect(game.offered('Cook something')).toBeUndefined();

  // The stop is remembered too.
  const again = play(game.save());
  again.run(1);
  expect(again.vessel().stopped).toBe(true);
  again.use('Bring everything back');
  again.run(6);
  expect(again.offered('Cook something')).toBeDefined();
  again.use('Take the wheel');
  again.run(1);
  again.run(3, ['move_forward']);
  again.run(16);
  expect(again.pace()).toBeGreaterThan(5);
}, 60_000);

it('takes water in through an open seam, and is sealed, pumped dry and mended', () => {
  const at: Vec3 = [OUTSIDE[0], -20, OUTSIDE[2]];
  const leaks = [0, 0.8, 0, 0, 0, 0];
  const aboard = { feet: LADDER_FOOT, yaw: 0 };
  const circuits = { drive: true, pumps: false, house: true, bay: true };
  const game = play(lying({ position: at, hull: 0.5, leaks, aboard, circuits }));
  game.run(20);
  const { bilge } = game.vessel();
  expect(bilge).toBeGreaterThan(0.02);
  expect(game.offered('An open seam')).toBeDefined();
  game.expedition.pack.add([{ item: 'itm_seal_paste', count: 3 }]);
  game.use('Seal the seam');
  expect(game.vessel().leaks.every((leak) => leak === 0)).toBe(true);
  expect(game.offered('Seal the seam')).toBeUndefined();
  game.use('Pumps');
  game.run(60, [], () => game.vessel().bilge === 0);
  expect(game.vessel().bilge).toBe(0);
  // The board takes what is left over, and holds her together again.
  game.use('Hull 50% · mend her with 1 Seal paste');
  expect(game.vessel().hull).toBeGreaterThan(0.5);
  expect(game.expedition.pack.count('itm_seal_paste')).toBe(1);
}, 60_000);

it('keeps a Manta in where the sea would crush it, and takes one in that is broken', () => {
  const [x, y, z] = DEEP;
  const manta = { id: 2, vehicle: 'veh_manta', charge: 60, position: [x, y - 2, z + 8.1] };
  const aboard = { feet: POOLSIDE, yaw: Math.PI };
  const game = play(lying({ position: DEEP, held: 2, aboard }, manta));
  game.run(1);
  expect(game.offered('Too deep for the Manta')).toBeDefined();
  game.use('Too deep for the Manta');
  game.run(1);
  expect(game.ships.ride()).not.toBeNull();
  expect(game.vessel().held).toBe(2);

  const lost = { ...manta, hull: 0, piloted: true, position: [x, y - 9, z + 8.1] };
  const other = play(lying({ position: DEEP }, lost));
  other.run(0.5);
  other.press('interact');
  other.run(12, [], () => other.ships.ride() !== null);
  expect(other.vessel().held).toBe(2);
  other.run(60);
  expect(other.vessel(2).hull).toBeGreaterThan(0.05);
}, 60_000);

it('lets a Manta be carried by the swell, and tells its pilot so once', () => {
  const [x, , z] = DEEP;
  const manta = { id: 2, vehicle: 'veh_manta', charge: 60, position: [x, -12, z], heading: WEST };
  const { fleet, ...rest } = play().save();
  expect(fleet).toEqual([]);
  const all = { hull: 1, cargo: [], bays: [], piloted: true };
  const game = play({ ...rest, fleet: [{ ...all, ...manta }] });
  game.turn(WEST);
  game.run(5.9, ['move_forward']);
  const speed = () => {
    const from = new Vector3(...game.vessel(2).position);
    game.run(0.5, ['move_forward']);
    return from.distanceTo(new Vector3(...game.vessel(2).position)) * 2;
  };
  game.run(5.5 - DT, ['move_forward']);
  const cruise = speed();
  game.run(1, ['move_forward']);
  expect(speed()).toBeGreaterThan(cruise * 1.7);
  game.run(12, ['move_forward']);
  expect(game.notes.filter((note) => note.includes('swell'))).toHaveLength(1);
  expect(game.vessel(2).hull).toBe(1);
}, 60_000);

/** A game with nothing in it but a Manta, wherever it was left. */
function alone(position: Vec3, heading: number, more: object = {}, hand = false, levels = false) {
  const { fleet, ...rest } = play().save();
  expect(fleet).toEqual([]);
  const manta = { id: 2, vehicle: 'veh_manta', charge: 60, hull: 1, cargo: [], bays: [] };
  const fleetOf = [{ ...manta, piloted: true, position, heading, ...more }];
  const game = play({ ...rest, fleet: fleetOf }, hand, levels);
  game.turn(heading);
  return game;
}
/** It floats, with water enough under it to go on. */
const floats = ([x, y, z]: Vec3) => y < 0.1 && (ground.heightAt(x, z, y + 0.4) ?? 0) < -1;

it.each([
  // This one used to end two metres up in the air, on the far side of the rocks.
  { from: [119, -1, -162], heading: Math.PI / 4 },
  { from: [30, -1, -60], heading: -WEST },
  { from: [-68, -1, -26], heading: (7 * Math.PI) / 4 },
  { from: [153, -1, 76], heading: WEST },
  { from: [153, -1, 229], heading: Math.PI / 4 },
] as const)(
  'runs a Manta aground at the shore, and slides it back: $from',
  ({ from, heading }) => {
    const game = alone(from, heading);
    game.look(0.9);
    for (let i = 0; i < 16; i++) {
      game.run(0.5, ['move_forward', 'sprint']);
      const [x, y, z] = game.vessel(2).position;
      // It may leap where the sea is open. It may never go up where there is land under it.
      if (y > 1) expect(ground.heightAt(x, z)).toBeLessThan(0);
    }
    game.run(8);
    expect(floats(game.vessel(2).position), String(game.vessel(2).position)).toBe(true);
  },
  30_000,
);

it('bursts out of the water where the sea is open, and always comes down again', () => {
  const game = alone([-90, -9, -165], 0);
  game.look(0.5);
  let [top, aloft] = [-9, 0];
  for (let i = 0; i < 60; i++) {
    game.run(0.1, ['move_forward', 'sprint']);
    const [, y] = game.vessel(2).position;
    top = Math.max(top, y);
    if (y > 0) aloft += 0.1;
    else if (aloft) break;
  }
  expect(top).toBeGreaterThan(2);
  expect(top).toBeLessThan(6);
  expect(aloft).toBeGreaterThan(1.2);
  expect(aloft).toBeLessThan(3.2);
  game.run(3);
  expect(floats(game.vessel(2).position)).toBe(true);
  expect(game.vessel(2).hull).toBe(1);
}, 30_000);

/** Which way is up for the pilot, and where they look. */
const upOf = ({ camera }: { camera: PerspectiveCamera }) =>
  new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
const aheadOf = ({ camera }: { camera: PerspectiveCamera }) =>
  camera.getWorldDirection(new Vector3());

it('flies a Manta by hand: the pilot rolls over with it, and steps out of it the right way up', () => {
  const game = alone([-50, -14, -300], 0, {}, true, true);
  game.run(3, ['throttle_up']);
  expect(game.arranged).toEqual([true]);
  const from = new Vector3(...game.vessel(2).position);
  // The throttle stays where it was left, and the nose where it points.
  game.run(2);
  expect(from.distanceTo(new Vector3(...game.vessel(2).position))).toBeGreaterThan(10);
  expect(game.run(4, ['roll_right'], () => upOf(game).y < -0.95)).toBeLessThan(2.5);
  game.run(3);
  expect(upOf(game).y).toBeGreaterThan(0.98);
  // They look the way that the hull goes, whatever way that is.
  const before = game.vessel(2).heading;
  game.run(1.4, ['yaw_left']);
  game.run(1.5);
  const { heading } = game.vessel(2);
  expect(heading - before).toBeGreaterThan(0.6);
  expect(aheadOf(game).x).toBeCloseTo(-Math.sin(heading), 1);
  // Looking round does not steer it, and their eyes come back by themselves.
  game.turn(0.8);
  game.run(0.5);
  expect(aheadOf(game).x).toBeLessThan(-Math.sin(heading) - 0.3);
  expect(game.vessel(2).heading).toBeCloseTo(heading, 1);
  game.run(4);
  expect(aheadOf(game).x).toBeCloseTo(-Math.sin(game.vessel(2).heading), 1);
  // Out through the hatch with it on its side.
  game.run(0.7, ['roll_left']);
  game.press('interact');
  game.run(2);
  expect(game.mantas.ride()).toBeNull();
  expect(game.arranged).toEqual([true, false]);
}, 30_000);

it('leaves a Manta on its back for as long as they like, and lets them out the right way up', () => {
  const game = alone([-50, -14, -300], 0, {}, true);
  game.run(3, ['throttle_up']);
  game.run(4, ['roll_right'], () => upOf(game).y < -0.95);
  game.run(6);
  expect(upOf(game).y).toBeLessThan(-0.7);
  // Up and down stay where they are.
  game.run(1.8, ['throttle_down']);
  game.run(DT);
  const [, y] = game.vessel(2).position;
  game.run(2, ['swim_up']);
  expect(game.vessel(2).position[1]).toBeGreaterThan(y + 2);
  expect(upOf(game).y).toBeLessThan(-0.7);
  game.press('interact');
  game.run(2);
  expect(game.mantas.ride()).toBeNull();
  expect(game.vessel(2)).toMatchObject({ piloted: false, hull: 1 });
}, 30_000);

it('tells the keys of a Manta to whoever has never flown one, and to nobody else', () => {
  const told = [0, 60].map((company) => {
    const life = { company, deep: 5, deepest: 9, own: 0.5 };
    const game = alone([-50, -14, -300], 0, { piloted: false, life }, true);
    const vessel = game.expedition.fleet.of('manta')[0];
    if (vessel) game.mantas.board(vessel);
    game.run(4);
    expect(game.vessel(2).piloted).toBe(true);
    return Number(Reflect.get(game.mantas, 'helpFor')) > 0;
  });
  expect(told).toEqual([true, false]);
}, 30_000);

it('runs aground with the throttle left open, and is back in the water before long', () => {
  const game = alone([30, -1, -60], -WEST, {}, true);
  game.run(1.6, ['throttle_up']);
  game.run(DT);
  game.run(0.2, ['throttle_up']);
  game.run(8);
  game.run(14, ['throttle_down']);
  game.run(6);
  expect(floats(game.vessel(2).position), String(game.vessel(2).position)).toBe(true);
}, 30_000);

it('rolls in the air when somebody asks for that, and lands on its belly', () => {
  const game = alone([-90, -9, -150], 0, {}, true, true);
  game.run(1.6, ['throttle_up']);
  game.run(DT);
  game.run(0.1, ['throttle_up']);
  game.run(0.5);
  game.run(0.45, ['pitch_up']);
  game.run(4, [], () => game.vessel(2).position[1] > 0.3);
  expect(game.vessel(2).position[1]).toBeGreaterThan(0.3);
  let least = 1;
  for (let i = 0; i < 16; i++) {
    game.run(0.1, ['roll_right']);
    least = Math.min(least, upOf(game).y);
  }
  expect(least).toBeLessThan(-0.8);
  game.run(3);
  expect(upOf(game).y).toBeGreaterThan(0.85);
  expect(floats(game.vessel(2).position)).toBe(true);
  expect(game.vessel(2).hull).toBe(1);
}, 30_000);

it('takes no harm from running a Manta into the rock at full speed, again and again', () => {
  const game = alone([30, -4, -60], -WEST, { hull: 0.4 });
  for (let i = 0; i < 6; i++) {
    game.run(4, ['move_forward', 'sprint']);
    game.run(2, ['move_back']);
  }
  expect(game.vessel(2)).toMatchObject({ hull: 0.4, leak: 0 });
}, 30_000);

it('gives back a Manta that lies inside the ground, wherever a save has put it', () => {
  const apart = (a: Vec3, b: Vec3) => new Vector3(...a).distanceTo(new Vector3(...b));
  for (const [x, z] of [
    [30, -60],
    [-60, -300],
    [-20, -440],
  ] as const)
    for (const under of [0.1, 0.6, 2, 9]) {
      physics = land.fresh();
      const at: Vec3 = [x, (ground.heightAt(x, z) ?? 0) - under, z];
      const game = alone(at, 0);
      game.run(1.2);
      const free = [...game.vessel(2).position] as const;
      const label = `${String(x)}, ${String(z)}, ${String(under)} under`;
      expect(free[1], label).toBeGreaterThan(ground.heightAt(free[0], free[2]) ?? 0);
      expect(apart(free, at), label).toBeLessThan(20);
      expect(game.notes.filter((note) => note.includes('stuck in the ground'))).toHaveLength(1);
      // And it can go on from there.
      game.run(2, ['move_forward', 'swim_up']);
      expect(apart(game.vessel(2).position, free), label).toBeGreaterThan(3);
    }
}, 30_000);

it('is not carried into the bed by the hollows of a storm, nor kept lower than it lay', () => {
  const [x, z] = [30, -60];
  const bed = ground.heightAt(x, z) ?? 0;
  for (const rise of [-1.8, 1.8]) {
    const at = carried(physics, [x, bed + 1.3, z], rise);
    if (rise < 0) expect(at).toBeGreaterThan(-0.3);
    else expect(at).toBeCloseTo(rise);
  }
  expect(carried(physics, [x, bed + 6, z], -1.8)).toBeCloseTo(-1.8);
});

it('gives a Manta back to the sea that an older game left on land, with or without its pilot', () => {
  const [x, z] = [-128, -60];
  const land = ground.heightAt(x, z) ?? 0;
  expect(land).toBeGreaterThan(5);
  for (const piloted of [true, false]) {
    const game = alone([x, land + 1, z], 0, { piloted });
    game.run(4);
    expect(floats(game.vessel(2).position), String(piloted)).toBe(true);
    expect(game.notes.filter((note) => note.includes('dry land'))).toHaveLength(1);
  }
}, 30_000);

it('goes on rising from where a save left her, round whoever is aboard', () => {
  const aboard = { feet: GANGWAY, yaw: 0 };
  const game = play(lying({ stage: 2, rising: 0.9, aboard }));
  game.run(1);
  expect(game.offered('Take the wheel')).toBeDefined();
  // There are rooms by now, but nobody has built the bay under them.
  expect(game.offered('Launch the Manta')).toBeUndefined();
  game.run(240, [], () => game.vessel().stage === 3);
  expect(game.vessel()).toMatchObject({ stage: 3, rising: 0 });
  expect(game.ships.ride()).not.toBeNull();
  expect(game.camera.position.y).toBeGreaterThan(DECK);
  game.run(1);
  expect(game.offered('Clamps')).toBeDefined();
}, 60_000);

it('is where a save left her, also on her way down a slope with her bow far under her stern', () => {
  for (const [position, heading, tilt] of [
    [[-20.6, -37.3, -278.8], 3.073, [0.404, -0.012]],
    [[93.5, -16.8, -246.4], -2.353, [0.23, 0.058]],
  ] as const) {
    physics = land.fresh();
    const game = play(lying({ position, heading, tilt, piloted: true }));
    game.run(0.5);
    const from = new Vector3(...position);
    expect(from.distanceTo(new Vector3(...game.vessel().position))).toBeLessThan(3);
  }
}, 30_000);

it('is somewhere to sleep as soon as she has walls, also while she holds a course', () => {
  const inside = { feet: LADDER_FOOT, yaw: 0 };
  expect(play(lying({ stage: 1 })).offered('Rest a while')).toBeUndefined();
  const game = play(lying({ position: OUTSIDE, heading: WEST, stage: 2, aboard: inside }));
  game.run(1);
  game.use('Rest a while');
  expect(game.opened).toEqual(['slept warm']);
  game.use('Take the wheel');
  game.run(1);
  game.run(3, ['move_forward']);
  game.press('interact');
  game.run(6);
  expect(game.pace()).toBeGreaterThan(1);
  game.use('Rest a while');
  expect(game.opened).toEqual(['slept warm', 'slept warm']);
}, 60_000);

it('can be sailed as a bare shell, from the wheel on her deck', () => {
  const game = play(lying({ stage: 1, piloted: true }));
  game.run(1);
  // Her floors are under water still, so that is where a save sits its pilot down as well.
  expect(game.camera.position.y).toBeGreaterThan(DECK + 1);
  game.run(3, ['move_forward']);
  game.run(12, ['swim_down']);
  expect(game.pace()).toBeGreaterThan(1);
  expect(game.vessel().position[1]).toBeGreaterThan(-1);
  // The lever catches at stop on its way back.
  game.run(6, ['move_back']);
  expect(game.vessel().lever).toBe(0);
  game.press('interact');
  game.run(1);

  // Whoever is on the way over her side takes hold of nothing any more.
  game.use('Climb over the side');
  game.use('Take the wheel out here');
  game.run(5);
  expect(game.ships.ride()).toBeNull();
  const [x, , z] = game.vessel().position;
  expect(Math.hypot(game.feet.x - x, game.feet.z - z)).toBeLessThan(24);
}, 60_000);

it('takes a Manta in from below, stays beside its pilot in a save, and lets it go again', () => {
  const [x, , z] = OUTSIDE;
  const manta = {
    id: 2,
    vehicle: 'veh_manta',
    charge: 60,
    piloted: true,
    position: [x, -9, z + 8.1],
  };
  const game = play(lying({ position: OUTSIDE }, manta));
  game.run(1);
  expect(game.mantas.ride()).not.toBeNull();
  game.press('interact');
  game.run(12, [], () => game.ships.ride() !== null);
  expect(game.vessel().held).toBe(2);
  expect(game.mantas.ride()).toBeNull();
  game.run(3);

  const again = play(game.save());
  again.run(1);
  expect(again.ships.ride()).not.toBeNull();
  expect(again.vessel(2).position[1]).toBeCloseTo(again.vessel(1).position[1] - 2, -1);
  again.use('Launch the Manta');
  expect(again.ships.ride()).toBeNull();
  again.run(3);
  again.run(5, ['swim_down']);
  expect(again.mantas.ride()).not.toBeNull();
  expect(again.vessel().held).toBeNull();
  expect(again.vessel(2).position[1]).toBeLessThan(-10);
}, 60_000);

const grownUp = {
  life: { company: 8 * 3600, deep: 20, deepest: 60, own: 0.4, scrapes: [] },
};

it('flies a Manta to the millimetre as before, whatever has settled in it', () => {
  const [plain, alive] = [{}, grownUp].map((more) => {
    physics = land.fresh();
    const game = alone([-50, -12, -300], 0, more);
    const way: number[] = [];
    const note = () => way.push(...game.vessel(2).position, ...game.camera.position.toArray());
    for (const keys of [['move_forward', 'sprint'], ['move_left'], ['move_back']] as const) {
      game.run(1.5, [...keys]);
      note();
    }
    game.look(0.6);
    game.run(4, ['move_forward', 'sprint']);
    note();
    return way;
  });
  expect(alive).toEqual(plain);
});

it('turns to somebody who swims beside it, without its wings in the rock, and takes their hand', () => {
  const game = alone([-50, -12, -300], 0, { ...grownUp, piloted: false });
  const vessel = game.vessel(2);
  game.camera.position.set(-42, -12, -300);
  game.run(25);
  expect(vessel.heading).toBeLessThan(-1);
  const [x, y, z] = vessel.position;
  const [right, back] = [Math.cos(vessel.heading), -Math.sin(vessel.heading)];
  game.camera.position.set(x + 1.3 * right, y + 1, z + 1.3 * back);
  game.look(-Math.PI / 2);
  game.run(0.1);
  expect(game.mantas.palm).toBeNull();
  game.use('Manta');
  expect(game.mantas.palm).not.toBeNull();
  expect(game.notes.filter((text) => text.includes('hull'))).toEqual([]);
  game.run(1.5);
  const palm = game.mantas.palm;
  if (!palm) throw new Error('No hand on it');
  // On its skin, and not in the water over it.
  expect(game.mantas.felt([palm[0], palm[1] + 0.5, palm[2]], [0, -1, 0], 1)?.distance).toBeCloseTo(
    0.5,
    1,
  );
  game.run(4);
  expect(game.mantas.palm).toBeNull();
});

it('lets its pilot out beside the dock it has just left, which takes it again from close by', () => {
  const at: Vec3 = [DEEP[0], -12, DEEP[2]];
  const dock: Berth = {
    key: 'dock',
    at,
    heading: 0,
    power: new Reserve(100, 0, () => 0),
    step: at,
  };
  /** Boarded through the hatch, and let go of. */
  const leaves = () => {
    physics = land.fresh();
    const game = alone(at, 0, { piloted: false });
    game.expedition.fleet.berths = () => [dock];
    game.vessel(2).berth = dock;
    game.mantas.useDock('dock');
    game.run(4);
    expect(game.vessel(2).berth).toBeNull();
    return game;
  };
  const gap = ({ vessel }: ReturnType<typeof play>) =>
    new Vector3(...vessel(2).position).distanceTo(new Vector3(...at));
  const asks = (game: ReturnType<typeof play>) => {
    game.press('interact');
    game.run(6);
    expect(game.vessel(2).piloted).toBe(false);
    return game.vessel(2).berth;
  };

  expect(asks(leaves())).toBeNull();

  const close = leaves();
  close.run(10, ['move_forward'], () => gap(close) < 3);
  expect(asks(close)).toBe(dock);

  // Once it has been well away, it is taken in from as far off as ever.
  const back = leaves();
  back.run(20, ['move_back'], () => gap(back) > 10);
  back.run(20, ['move_forward'], () => gap(back) < 7);
  expect(gap(back)).toBeGreaterThan(5);
  expect(asks(back)).toBe(dock);
}, 60_000);

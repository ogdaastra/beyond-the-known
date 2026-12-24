import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  depositDefinitionSchema,
  itemDefinitionSchema,
  recipeDefinitionSchema,
  salvageDefinitionSchema,
  vehicleDefinitionSchema,
  type ContentBundle,
  type EntityId,
  type GameServices,
  type InputAction,
  type PhysicsService,
  type Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { Atlases } from '../../src/expedition/atlases';
import type { Vessel } from '../../src/expedition/fleet';
import { Deposits } from '../../src/expedition/deposits';
import { Expedition } from '../../src/expedition/expedition';
import { createRapierPhysics } from '../../src/physics';
import { CHUNK_SIZE } from '../../src/world/chunk-grid';
import { readTile } from '../../src/world/terrain/decode';
import { Ground } from '../../src/world/terrain/ground';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const bundle: Pick<ContentBundle, 'items' | 'recipes' | 'vehicles' | 'deposits' | 'salvage'> = {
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
  deposits: load(
    import.meta.glob<unknown[]>('../../content/deposits/*.json', {
      eager: true,
      import: 'default',
    }),
  ).map((entry) => depositDefinitionSchema.parse(entry)),
  salvage: load(
    import.meta.glob<unknown[]>('../../content/salvage/*.json', { eager: true, import: 'default' }),
  ).map((entry) => salvageDefinitionSchema.parse(entry)),
};

/** Keel iron on the first terrace, and the seat of a suit that stands in front of it. */
const SEAM: Vec3 = [-32.9, -81, -288.8];
const DT = 1 / 60;

/** Nobody walks about in a suit. Its own keys are read by itself. */
const idle = { forward: 0, right: 0, jump: false, crouch: false };

/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});

const ground = new Ground();
const tiles: { at: Vec3; vertices: Float32Array; indices: Uint32Array }[] = [];
let physics: PhysicsService;
beforeAll(async () => {
  const from = join(import.meta.dirname, '../../public/streamed');
  for (const file of readdirSync(from)) {
    const name = /^land_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x = Number(name[2]) * (name[1] === 'w' ? -1 : 1);
    const z = Number(name[4]) * (name[3] === 'n' ? -1 : 1);
    if (Math.abs(x) > 1 || Math.abs(z) > 3) continue;
    const tile = await readTile(gunzipSync(readFileSync(join(from, file))), false);
    ground.add(x, z, tile);
    if (tile.solid)
      tiles.push({
        at: [x * CHUNK_SIZE, 0, z * CHUNK_SIZE],
        vertices: tile.positions,
        indices: tile.solid,
      });
  }
}, 60_000);
beforeEach(async () => {
  vi.stubGlobal('document', page);
  physics = await createRapierPhysics();
  for (const { at, vertices, indices } of tiles)
    physics.addCollider({
      group: 'terrain',
      position: at,
      shape: { kind: 'trimesh', vertices, indices },
    });
});

/** As much of the game as a suit has to do with, with somebody who holds keys down. */
function play(kit?: unknown) {
  const bus = new TypedEventBus();
  const notes: string[] = [];
  bus.on('ui:notification', ({ text }) => notes.push(text));
  const clock = { elapsed: 0, frame: 0, paused: false, setPaused: () => undefined };
  const camera = new PerspectiveCamera();
  camera.rotation.order = 'YXZ';
  const survival = { rated: 28 };
  const held = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const services = {
    ...{ bus, clock, physics, survival },
    content: { bundle },
    input: {
      isDown: (action: InputAction) => held.has(action),
      amount: (action: InputAction) => Number(held.has(action)),
      wasPressed: (action: InputAction) => pressed.has(action),
      bindings: () => page,
    },
    render: {
      ...{ camera, quality: { preset: 'low' } },
      ...{ add: () => undefined, remove: () => undefined },
    },
    world: {
      heightAt: (x: number, z: number, below?: number) => ground.heightAt(x, z, below),
      groundAt: (x: number, z: number, below?: number) => ground.groundAt(x, z, below),
      sampleWater: ([, y]: Vec3) => ({ submerged: y < 0, depth: Math.max(0, -y), surfaceY: 0 }),
    },
  } as unknown as GameServices;
  const expedition = new Expedition(bundle, bus, () => clock.elapsed);
  const section = expedition.saveProvider();
  if (kit) section.restore(section.parse(kit));
  const targets = { register: () => () => undefined, relabel: () => undefined };
  /** What can be used on a suit from outside, by the words that offer it. */
  const offers = new Map<EntityId, () => { readonly text: string }>();
  const deposits = new Deposits(targets, expedition);
  deposits.init(services);
  const feet = new Vector3();
  const suits = new Atlases(
    page as HTMLElement,
    {
      register: (id, _verb, _site, label) => {
        if (label) offers.set(id, label);
        return () => offers.delete(id);
      },
      relabel: () => undefined,
    },
    expedition,
    {
      setDown: (at) => feet.set(...at),
      open: () => undefined,
      grid: () => null,
      sleep: () => undefined,
      still: () => false,
    },
    [(eye, look, metres) => deposits.prize(eye, look, metres)],
  );
  suits.init(services);
  bus.emit('save:loaded', { slot: 'main_slot_1' } as never);
  let [yaw, pitch] = [0, 0];
  const look = (at: Vec3) => {
    const { x, y, z } = camera.position;
    yaw = Math.atan2(x - at[0], z - at[2]);
    pitch = Math.atan2(at[1] - y, Math.hypot(at[0] - x, at[2] - z));
  };
  /** Holds some keys down for so many seconds, or until something has come true. */
  const run = (seconds: number, keys: InputAction[] = [], until = () => false) => {
    for (const key of keys) held.add(key);
    let left = seconds;
    for (; left > 0 && !until(); left -= DT) {
      clock.elapsed += DT;
      const seat = suits.ride()?.step(DT, yaw, pitch, idle);
      if (seat) {
        camera.position.set(...seat.eye);
        [yaw, pitch] = [seat.yaw, seat.pitch];
      }
      camera.rotation.set(pitch, yaw, 0);
      camera.updateMatrixWorld();
      suits.fixedUpdate(DT);
      deposits.update(DT);
      suits.update(DT, 1);
      pressed.clear();
    }
    held.clear();
    return seconds - left;
  };
  const press = (action: InputAction) => {
    pressed.add(action);
    run(DT);
  };
  const use = (words: string) => {
    const [target] = [...offers].find(([, label]) => label().text === words) ?? [];
    if (!target) throw new Error(`Nothing offers: ${words}`);
    bus.emit('interaction:performed', { target, verb: 'use' });
  };
  const vessel = (): Vessel => {
    const [first] = expedition.fleet.vessels;
    if (!first) throw new Error('No suit');
    return first;
  };
  return {
    ...{ camera, expedition, feet, look, notes, press, run, suits, survival, use, vessel },
    save: () => JSON.parse(JSON.stringify(section.capture())) as Record<string, unknown>,
  };
}

/** A save with one suit in it. */
function parked(extra: object) {
  const suit = { id: 1, vehicle: 'veh_atlas', heading: 0, hull: 1, charge: 200, piloted: false };
  return { ...play().save(), fleet: [{ ...suit, cargo: [], bays: [], ...extra }] };
}
const inHold = (vessel: Vessel) => vessel.cargo.count('itm_keel_iron');

it('is boarded, cuts a great seam into its hold, lets nobody out too deep, and is saved', () => {
  const [x, , z] = SEAM;
  const bed = ground.heightAt(x, z + 6) ?? 0;
  const game = play(parked({ position: [x, bed + 0.1, z + 6] }));
  game.camera.position.set(x, bed + 1.6, z + 3);
  game.run(1);
  expect(game.suits.ride()).toBeNull();
  game.use('Climb into the Atlas');
  game.run(3);
  expect(game.vessel().piloted).toBe(true);

  // Its own arms do what no tool in the pack can.
  expect(game.expedition.canWork(3, 'cutting')).toBe(false);
  game.look([x, (ground.heightAt(x, z) ?? 0) + 0.8, z]);
  const pieces = 4;
  game.run(60, ['use_equipment'], () => inHold(game.vessel()) >= pieces);
  expect(inHold(game.vessel())).toBe(pieces);
  expect(game.expedition.pack.count('itm_keel_iron')).toBe(0);
  expect(game.vessel().hull).toBe(1);

  game.run(1);
  game.press('interact');
  expect(game.notes.at(-1)).toContain('can bear 28 metres');
  game.run(3);
  expect(game.vessel().piloted).toBe(true);

  // Whoever wears enough can go out, and stands in front of it on the terrace.
  game.survival.rated = 120;
  game.press('interact');
  game.run(6, [], () => game.suits.ride() === null);
  expect(game.suits.ride()).toBeNull();
  expect(game.feet.distanceTo(new Vector3(...game.vessel().position))).toBeLessThan(7);
  game.run(8);
  const left = game.vessel().position;
  game.run(2);
  expect(game.vessel().position).toEqual(left);

  const again = play(game.save());
  again.run(3);
  expect(again.suits.ride()).toBeNull();
  expect(inHold(again.vessel())).toBe(pieces);
  expect(new Vector3(...again.vessel().position).distanceTo(new Vector3(...left))).toBeLessThan(
    0.3,
  );
}, 120_000);

it('is saved in the middle of a walk with somebody in it, and walks on', () => {
  const game = play(parked({ position: [16, 8.1, 73.4], piloted: true }));
  game.run(2);
  const from = game.vessel().position[2];
  game.run(4, ['move_forward']);
  const [x, y, z] = game.vessel().position;
  expect(from - z).toBeGreaterThan(6);
  const again = play(game.save());
  again.run(1);
  expect(again.suits.ride()).not.toBeNull();
  const back = new Vector3(...again.vessel().position);
  expect(back.distanceTo(new Vector3(x, y, z))).toBeLessThan(0.6);
  again.run(3, ['move_forward']);
  expect(z - again.vessel().position[2]).toBeGreaterThan(4);
  expect(again.vessel().hull).toBe(1);
}, 60_000);

it('drops its ballast to come up from the deep, floats, and is found there again', () => {
  const [x, , z] = SEAM;
  const bed = ground.heightAt(x, z + 6) ?? 0;
  const game = play(parked({ position: [x, bed + 0.1, z + 6], piloted: true, charge: 0 }));
  game.run(1);
  // A flat cell takes nothing away from it.
  game.run(2.5, ['jump', 'swim_down']);
  game.run(60, [], () => game.vessel().position[1] > -3.4);
  game.run(4);
  const [, high] = game.vessel().position;
  expect(high).toBeGreaterThan(-3.4);
  expect(game.camera.position.y).toBeGreaterThan(0);
  const again = play(game.save());
  again.run(4);
  expect(again.vessel().position[1]).toBeCloseTo(high, 0);
}, 60_000);

it('takes water in again under a roof of rock, and stands on the bed once more', () => {
  const [x, , z] = SEAM;
  const bed = ground.heightAt(x, z + 6) ?? 0;
  physics.addCollider({
    group: 'static',
    position: [x, bed + 10, z + 6],
    shape: { kind: 'box', halfExtents: [9, 0.5, 9] },
  });
  const game = play(parked({ position: [x, bed + 0.1, z + 6], piloted: true, charge: 0 }));
  game.run(1);
  game.run(1.5, ['jump', 'swim_down']);
  // Whichever key comes up last, it has gone up by then.
  game.run(0.1, ['swim_down']);
  game.run(8);
  const [, high] = game.vessel().position;
  expect(high).toBeGreaterThan(bed + 2);
  expect(high).toBeLessThan(bed + 6);
  game.run(8, ['swim_down']);
  game.run(3);
  expect(game.vessel().position[1]).toBeLessThan(bed + 1);
}, 60_000);

it('is known to somebody who had emptied its wrecks before anything was drawn in them', () => {
  const plan = (bundle.vehicles ?? []).find(({ craft }) => craft === 'atlas');
  const opened = (bundle.salvage ?? []).flatMap(({ id, parts }) =>
    parts.filter(({ blueprint }) => blueprint === plan?.id).map(({ part }) => `${id}:${part}`),
  );
  const old = play().save();
  const knows = (keys: string[]) =>
    play({ ...old, opened: keys })
      .expedition.knownVehicles()
      .some(({ craft }) => craft === 'atlas');
  expect(knows(opened.slice(1))).toBe(false);
  expect(knows(opened)).toBe(true);
});

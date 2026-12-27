import { PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  itemDefinitionSchema,
  vehicleDefinitionSchema,
  type Call,
  type GameServices,
  type PhysicsService,
  type Vec3,
} from '../../src/contracts';
import { TypedEventBus } from '../../src/core';
import { Expedition } from '../../src/expedition/expedition';
import { inSight } from '../../src/expedition/homing';
import { Reserve } from '../../src/expedition/reserve';
import { WHOLE } from '../../src/expedition/stirring/life';
import { Vehicles } from '../../src/expedition/vehicles';
import type { Ground } from '../../src/world/terrain/ground';
import { layLand, type StandingLand } from './standing-land';

const load = (files: Record<string, unknown[]>) => Object.values(files).flat();
const bundle = {
  items: load(
    import.meta.glob<unknown[]>('../../content/items/*.json', { eager: true, import: 'default' }),
  ).map((entry) => itemDefinitionSchema.parse(entry)),
  recipes: [],
  vehicles: load(
    import.meta.glob<unknown[]>('../../content/vehicles/*.json', {
      eager: true,
      import: 'default',
    }),
  ).map((entry) => vehicleDefinitionSchema.parse(entry)),
};
/** Stands in for the page. Nothing here is looked at, so everything is allowed and does nothing. */
const page: unknown = new Proxy(() => undefined, {
  get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : page),
  set: () => true,
  apply: () => page,
  construct: () => page as object,
});

const DT = 1 / 60;
/** Open sea, with some twenty metres under it, and a place a long way from there. */
const SEA: Vec3 = [-50, -9, -300];
const AWAY: Vec3 = [70, -6, -450];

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

/** A diver in the sea who looks along `yaw`, and a Manta that has known them for so long. */
function dive(at: Vec3, yaw: number, { grown = 1, lies = AWAY, charge = 90, hull = 1 } = {}) {
  const bus = new TypedEventBus();
  const notes: string[] = [];
  bus.on('ui:notification', ({ text }) => notes.push(text));
  const clock = { elapsed: 0, frame: 0, paused: false, setPaused: () => undefined };
  const camera = new PerspectiveCamera(75, 16 / 9);
  camera.rotation.order = 'YXZ';
  camera.position.set(...at);
  camera.rotation.set(0, yaw, 0);
  camera.updateMatrixWorld();
  const heightAt = (x: number, z: number, below?: number) => ground.heightAt(x, z, below);
  const services = {
    ...{ bus, clock, physics, content: { bundle } },
    input: { isDown: () => false, amount: () => 0, wasPressed: () => false, bindings: () => page },
    render: {
      ...{ camera, quality: { preset: 'low' } },
      ...{ add: () => undefined, remove: () => undefined },
    },
    world: {
      heightAt,
      sampleWater: ([x, y, z]: Vec3) => {
        const dry = (ground.heightAt(x, z, y + 0.4) ?? 0) >= 0;
        const depth = dry ? 0 : Math.max(0, -y);
        return { submerged: depth > 0, depth, surfaceY: dry ? null : 0 };
      },
    },
  } as unknown as GameServices;
  const kit = new Expedition(bundle, bus, () => clock.elapsed);
  const section = kit.saveProvider();
  const life = { company: grown * WHOLE, deep: 12, deepest: 20, own: 0.4 };
  const manta = { id: 1, vehicle: 'veh_manta', position: lies, heading: 0, hull, charge, life };
  const save = JSON.parse(JSON.stringify(section.capture())) as object;
  section.restore(section.parse({ ...save, fleet: [{ ...manta, cargo: [], bays: [] }] }));
  let solid = 0;
  const targets = {
    register: () => {
      solid++;
      return () => {
        solid--;
      };
    },
    relabel: () => undefined,
  };
  const mantas = new Vehicles(page as HTMLElement, targets, kit, { setDown: () => undefined });
  mantas.init(services);
  const [vessel] = kit.fleet.vessels;
  if (!vessel) throw new Error('No Manta');
  const run = (seconds: number, each?: () => void) => {
    for (let left = seconds; left > 0; left -= DT) {
      clock.elapsed += DT;
      mantas.fixedUpdate();
      mantas.update(DT, 1);
      each?.();
    }
  };
  const whistle = (...calls: Call[]) => {
    for (const call of calls) {
      const position = camera.position.toArray();
      bus.emit('player:called', { call, position, open: true, under: true });
      run(1.3);
    }
  };
  const far = () => new Vector3(...vessel.position).distanceTo(camera.position);
  const seen = () => inSight({ physics, heightAt }, camera, vessel.position);
  return { camera, far, notes, run, seen, vessel, whistle, usable: () => solid > 0 };
}

it('comes to two short whistles from out of sight, and can be boarded there', () => {
  for (const yaw of [0, 2, 4]) {
    physics = land.fresh();
    const game = dive(SEA, yaw);
    game.whistle('twice');
    let last: Vec3 = [...game.vessel.position];
    let jumps = 0;
    game.run(40, () => {
      const now: Vec3 = [...game.vessel.position];
      if (Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]) > 1) {
        jumps++;
        expect(game.seen()).toBe(false);
        expect(game.far()).toBeGreaterThan(30);
      }
      last = now;
    });
    expect(jumps).toBe(1);
    expect(game.far()).toBeGreaterThan(3);
    expect(game.far()).toBeLessThan(8);
    expect(game.usable()).toBe(true);
    expect(game.notes).toEqual([]);
  }
});

it('swims all the way when somebody can see it', () => {
  const game = dive(SEA, 0, { lies: [-50, -8, -345] });
  expect(game.seen()).toBe(true);
  game.whistle('rising', 'rising');
  let last = game.vessel.position[2];
  game.run(25, () => {
    expect(Math.abs(game.vessel.position[2] - last)).toBeLessThan(0.4);
    last = game.vessel.position[2];
  });
  expect(game.far()).toBeLessThan(8);
});

it('goes after somebody who swims on', () => {
  const game = dive(SEA, 0);
  game.whistle('rising', 'rising');
  let least = Infinity;
  game.run(12, () => {
    game.camera.position.x += 2 * DT;
    game.camera.updateMatrixWorld();
    least = Math.min(least, game.far());
  });
  expect(least).toBeLessThan(6);
});

it('stays where it is for anything else', () => {
  const stays = (game: ReturnType<typeof dive>, ...calls: Call[]) => {
    game.whistle(...calls);
    game.run(4);
    expect(game.vessel.position).toEqual(AWAY);
    physics = land.fresh();
    return game.notes;
  };
  expect(stays(dive(SEA, 0), 'rising')).toEqual([]);
  expect(stays(dive(SEA, 0), 'falling', 'falling')).toEqual([]);
  // Nothing says what it might do some day.
  expect(stays(dive(SEA, 0), 'thrice')).toEqual([]);
  expect(stays(dive(SEA, 0, { grown: 0.3 }), 'rising', 'rising')).toEqual([]);
  expect(stays(dive(SEA, 0, { charge: 0 }), 'rising', 'rising')).toHaveLength(1);
});

it('is mended in a dock but not charged while the switch there is off', () => {
  const { run, vessel } = dive(SEA, 0, { charge: 20, hull: 0.8 });
  const power = new Reserve(100, 0, () => 0);
  power.charge = 100;
  let on = false;
  const [x, y, z] = AWAY;
  const at: Vec3 = [x, y, z];
  vessel.berth = { key: 'dock', at, heading: 0, power, step: at, charges: () => on };
  run(5);
  expect(vessel.power.charge).toBeCloseTo(20);
  expect(vessel.hull).toBeGreaterThan(0.8);
  on = true;
  run(5);
  expect(vessel.power.charge).toBeCloseTo(26, 0);
});

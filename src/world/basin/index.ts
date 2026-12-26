import { Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  audioCueId,
  type ColliderHandle,
  type PuzzleId,
  type Unsubscribe,
  type Vec3,
} from '../../contracts';
import { Mason, type CityServices } from '../city/mason';
import { BEAT } from '../city/pools';
import { hitbox } from '../../core/hitbox';
import { brooks } from './brooks';
import { buildCollar } from './collar';
import { buildFinds, caveFronds, cavePools, dishFronds } from './finds';
import { breathing, conduit, court, crack, drowned } from './plan';
import { fronds, plate, rims, water } from './pools';
import { old } from './stone';
import { stream } from './stream';

export { controls as controlsAt, conduit, openGround } from './plan';

/** Seconds that the stone at the end of the dock takes to sink out of the way. */
const SINKS = 5;

/** What answers the beat out loud: where, how far it can be heard, and how. */
const voices: readonly { at: Vec3; far: number; cue: string }[] = [
  { at: [court.at[0], court.at[1] + 0.5, court.at[2]], far: 110, cue: 'basin_beat' },
  { at: [breathing[0], breathing[1] + 1, breathing[2]], far: 34, cue: 'cave_breath' },
  { at: [crack[0], crack[1] + 0.4, crack[2]], far: 30, cue: 'crack_breath' },
];

/** The old stonework of the first region, the water that moves in it, and the way north. */
export function mountBasin(
  services: CityServices,
  /** One of the glassy stalks that grow round the pools. */
  stalk: BufferGeometry,
  { puzzle, solved }: { puzzle: PuzzleId; solved: () => boolean } = {
    puzzle: 'none' as PuzzleId,
    solved: () => false,
  },
) {
  const { bus, physics, render, world } = services;
  const cave = new Mason();
  rims(cave, cavePools);
  const parts = [
    buildCollar(services),
    buildFinds(services),
    cave.build('cave-pools', services),
    plate(services, [drowned.dish[0], drowned.dish[1] + 0.02, drowned.dish[2]], 3.2, 0.2),
  ];
  const fresh = brooks(services);
  // The dish has no shell of its own, and the stalks are too thin to point at.
  parts.push(
    hitbox(physics, 'basin_seabed_resonator', drowned.dish, [3.1, 0.12, 3.1]),
    ...[...caveFronds, ...dishFronds].map(([x, y, z, high]) =>
      hitbox(
        physics,
        'basin_tide_glass_fronds',
        [x, y + high * 0.55, z],
        [high * 0.5, high * 0.55, high * 0.5],
      ),
    ),
    // Set hard in the floor of the cave, all the way across it.
    hitbox(physics, 'basin_night_prints', [101.4, 0.75, -51.4], [1.9, 0.3, 3.2], 3),
  );
  const pools = water(services, cavePools);
  const stalks = [
    fronds(services, stalk, caveFronds),
    fronds(services, stalk, dishFronds),
  ] as const;

  // The slab that shuts the conduit.
  const { gate, half } = conduit;
  const box = new RoundedBoxGeometry(0.7, half * 2 + 0.5, half * 2 + 0.5, 2, 0.1);
  const stone = new MeshStandardMaterial({ color: old.mid, roughness: 0.8 });
  const slab = new Mesh(box, stone);
  slab.name = 'conduit-gate';
  slab.position.set(...gate);
  render.add(slab, 'world');
  let block: ColliderHandle | null = null;
  let sunk = 0;
  const settle = () => {
    const open = solved();
    if (!open && !block)
      block = physics.addCollider({
        group: 'static',
        position: gate,
        shape: { kind: 'box', halfExtents: [0.35, half + 0.2, half + 0.2] },
      });
    if (open && block) {
      physics.removeCollider(block);
      block = null;
    }
    slab.position.y = gate[1] - sunk * (half * 2 + 0.6);
    slab.visible = sunk < 1;
  };
  settle();
  const off: Unsubscribe[] = [
    bus.on('save:loaded', () => {
      sunk = solved() ? 1 : 0;
      settle();
    }),
    bus.on('puzzle:state-changed', (event) => {
      if (event.puzzle !== puzzle || event.state !== 'solved' || !block) return;
      bus.emit('passage:opened', { puzzle, position: gate });
      settle();
    }),
  ];
  const calm = world.addWaterMover?.((at, out) => !block && stream(at, out));
  if (calm) off.push(calm);
  const told = new Set<string>();
  let last = -1;

  return {
    /** Fresh water, to the ear and underfoot. */
    fresh,
    update(dt: number, seconds: number, still: boolean, eye: Vec3, daylight = 1): void {
      fresh.update(seconds, daylight);
      if (!block && sunk < 1) {
        sunk = still ? 1 : Math.min(1, sunk + dt / SINKS);
        settle();
      }
      const near = (at: Vec3, far: number) =>
        Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]) < far;
      const now = still ? 4.5 : seconds;
      if (near(breathing, 60)) {
        pools.paint(now);
        stalks[0].paint(now);
      }
      if (near(drowned.dish, 70)) stalks[1].paint(now);
      // One beat for all of it, as far as anybody can hear it.
      const count = Math.floor(seconds / BEAT);
      if (count === last || dt <= 0) return;
      last = count;
      for (const { at, far, cue } of voices)
        if (near(at, far)) {
          bus.emit('audio:cue', {
            cue: audioCueId(told.has(cue) ? cue + '_on' : cue),
            position: at,
          });
          told.add(cue);
        }
    },
    dispose() {
      for (const stop of off) stop();
      if (block) physics.removeCollider(block);
      render.remove(slab);
      box.dispose();
      stone.dispose();
      pools.dispose();
      fresh.dispose();
      for (const each of stalks) each.dispose();
      stalk.dispose();
      for (const release of parts.reverse()) release();
    },
  };
}

import { puzzleId, type ContentService, type PuzzleId, type Vec3 } from './contracts';
import type { InteractionSystem } from './gameplay';
import { cityDials } from './gameplay/city-dials';
import type { CityServices } from './world/city/mason';
import { mountExpanse, valveStands, gateStands } from './world/expanse';
import { crossing, damperStands, door, mountFracture, vaneStands } from './world/fracture';
import { anchor, bridge, mountHollow, release } from './world/hollow';
import { gate, pylonAt } from './world/expanse/plan';
import { swell } from './world/glow';

const HARMONISE = 'puz_hollow_calibration_bridge',
  UNBIND = 'puz_hollow_release_conduit';
const nth = ['first', 'second', 'third', 'fourth'];

/** Joins the old work in the last three regions to the hands of the explorer. Only main uses it. */
export function farControls(
  services: CityServices,
  content: Pick<ContentService, 'puzzle'>,
  /** Left out when nobody is there to turn anything. */
  interaction: InteractionSystem | undefined,
  /** One of the two last things has just been done. */
  ended: (puzzle: PuzzleId) => void,
) {
  const [deep, red, under] = [
    mountExpanse(services),
    mountFracture(services),
    mountHollow(services),
  ];
  const middle = pylonAt('middle');
  const dial = (setting: Parameters<typeof cityDials>[2]) =>
    interaction ? cityDials(content, interaction, setting) : null;

  const bells = dial({
    puzzle: 'puz_expanse_pressure_bell',
    goal: [3, 4],
    stands: valveStands,
    label: (value) => `${String(value)} of 4 full`,
    cue: 'expanse_valve',
    done: {
      text: 'The pylon hums from top to bottom. The water round it has begun to turn.',
      cue: 'expanse_pylon',
      heart: [middle.x, -132, middle.z],
    },
    show: (values, solved, now) => {
      deep.bells(values, solved, now);
    },
  });
  const rings = dial({
    puzzle: 'puz_expanse_abyssal_gate',
    goal: [2, 3, 4],
    stands: gateStands,
    cue: 'expanse_ring',
    done: {
      text: 'Three notes, one over the other. The door in the rock comes apart.',
      cue: 'expanse_gate',
      heart: [gate.at[0], gate.at[1] + gate.r, gate.at[2]],
    },
    show: (values, solved, now) => {
      deep.gate(values, solved, now);
    },
  });
  const vanes = dial({
    puzzle: 'puz_fracture_nodal_bridge',
    goal: [4, 5],
    range: [1, 5],
    stands: vaneStands,
    cue: 'fracture_vane',
    done: {
      text: 'The stones settle into a line, and stay there.',
      cue: 'fracture_stones',
      heart: crossing[2] ?? [-96, 7, 483],
    },
    show: (values, solved, now) => {
      red.vanes(values, solved, now);
    },
  });
  const dampers = dial({
    puzzle: 'puz_fracture_seam_descent',
    goal: [0, 0, 0, 0],
    range: [0, 1],
    start: 1,
    stands: damperStands,
    label: (value) => (value ? 'driven' : 'at rest'),
    cue: 'fracture_damper',
    // The way in is by the bottom of the sea. This is a way back up, for whoever has been there.
    held: () => (rings && !rings.solved ? 'Something far below still holds it' : null),
    done: {
      text: 'All of it is quiet. The door moves by itself.',
      cue: 'fracture_door',
      heart: door.at,
    },
    show: (values, solved, now) => {
      red.dampers(values, solved, now);
    },
  });

  // Each of the two holds the other still, once it has been worked.
  let last: ReturnType<typeof cityDials>[] = [];
  const settle = (now: boolean) => {
    const [held, freed] = last.map((each) => !!each?.solved);
    under.settle(held ? 'held' : freed ? 'freed' : 'waiting', now);
  };
  const instrument = (
    side: 0 | 1,
    puzzle: string,
    goal: readonly number[],
    { stands, latch }: typeof bridge,
    name: string,
    text: string,
  ) =>
    dial({
      puzzle,
      goal,
      stands: stands.map((stand, i) => ({ ...stand, name: `the ${nth[i] ?? ''} ${name}` })),
      latch: {
        ...latch,
        name: side ? 'the sluice' : 'the bridge latch',
        stiff: side ? 'The sluice will not move yet' : 'The latch will not move yet',
      },
      held: () => (last[1 - side]?.solved ? 'It has gone still' : null),
      cue: 'hollow_coupler',
      done: { text, cue: side ? 'hollow_freed' : 'hollow_held', heart: anchor.at },
      show: (values, solved, now) => {
        under.dials(side, values.slice(0, 4), (values[4] ?? 1) - 1, now);
        settle(now);
        if (solved && !now) ended(puzzleId(puzzle));
      },
    });
  last = [
    instrument(
      0,
      HARMONISE,
      [1, 2, 3, 4],
      bridge,
      'coupler',
      'The latch goes home. All of it is one note.',
    ),
    instrument(
      1,
      UNBIND,
      [4, 3, 2, 1],
      release,
      'counter-coupler',
      'The sluice opens. Very slowly, it lets go.',
    ),
  ];
  settle(true);

  return {
    dials: [bells, rings, vanes, dampers, ...last],
    under,
    /** Whether either of the last two has been worked, and which. */
    get outcome(): PuzzleId | null {
      const i = last.findIndex((each) => each?.solved);
      return i < 0 ? null : puzzleId(i ? UNBIND : HARMONISE);
    },
    update(dt: number, seconds: number, still: boolean, eye: Vec3, daylight?: number) {
      swell(seconds, still);
      deep.update(dt, seconds, still, eye);
      red.update(dt, seconds, still, eye, daylight);
      under.update(dt, seconds, still, eye);
    },
    dispose() {
      under.dispose();
      red.dispose();
      deep.dispose();
    },
  };
}

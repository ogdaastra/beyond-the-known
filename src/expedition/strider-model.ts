import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../contracts';
import { Forge, type Lamp } from './forge';
import { inParts } from './in-parts';
import { AXLES, TRACK } from './strider';
import { releaseDrill } from './strider-drill';
import { column, PANE, PANE_SIZE, pedal } from './strider-dash';
import {
  arm,
  barGlow,
  brakes,
  cells,
  door,
  film,
  glass,
  hull,
  lamps,
  lightBar,
  rack,
  snorkel,
  strut,
  wheel,
} from './strider-hull';
import {
  CEILING,
  COLUMN,
  DRAWER,
  FLOOR,
  HINGE,
  LANTERN,
  LEVER,
  pivots,
  ROCKER,
  type Triple,
} from './strider-plan';
import {
  cabin,
  doorGlass,
  doorInside,
  drawer,
  lantern,
  lanternGlow,
  lever,
  rocker,
} from './strider-room';

/**
 * The Strider, authored with its nose along +X and the axles at 0, and turned to face -Z at the
 * end. Its cabin is a real room inside the hull: what is outside the window is really there.
 */
export interface StriderParts {
  readonly hull: BufferGeometry;
  /** What can be seen of the hull from the room in it, while the door is shut. */
  readonly within: BufferGeometry;
  readonly glass: BufferGeometry;
  /** Lamps, at the front and behind. */
  readonly lamps: BufferGeometry;
  /** What lights up behind when it slows down. */
  readonly brakes: BufferGeometry;
  /** The room, with its own light baked in. */
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
  /** Hinged at its own origin, on the left as seen from behind. */
  readonly door: BufferGeometry;
  readonly doorInside: BufferGeometry;
  readonly doorGlass: BufferGeometry;
  /** One wheel, turning about its own X axis with its face to the right, and with deep treads. */
  readonly wheel: BufferGeometry;
  readonly treads: BufferGeometry;
  /** From its pivot on the frame, at the origin, back to a wheel. */
  readonly arm: BufferGeometry;
  /** A spring 1 m long, standing on the origin, as built and with a second coil in it. */
  readonly strut: BufferGeometry;
  readonly sprung: BufferGeometry;
  /** Either of the two columns that it is steered with, standing on its pivot. */
  readonly column: BufferGeometry;
  /** Under a sole that is at its origin. */
  readonly pedal: BufferGeometry;
  readonly lever: BufferGeometry;
  /** What moves under a hand: the drawer that is opened, and the light switch by the door. */
  readonly drawer: BufferGeometry;
  readonly rocker: BufferGeometry;
  /** Hangs from its own origin, and swings. */
  readonly lantern: BufferGeometry;
  readonly lanternGlow: BufferGeometry;
  /** Corners run left to right and bottom to top, for a drawn screen. */
  readonly screen: BufferGeometry;
  /** What modules add to the outside. */
  readonly rack: BufferGeometry;
  readonly snorkel: BufferGeometry;
  readonly bar: BufferGeometry;
  readonly barGlow: BufferGeometry;
  readonly film: BufferGeometry;
  readonly cells: BufferGeometry;
}

/** What lights the room: two lamps in the ceiling, one over the pillow, and day through the glass. */
const cabinLamps: readonly Lamp[] = [
  { at: [0.1, 2.5, 0], colour: 0xffc98a, power: 1.35, reach: 1.5 },
  { at: [-1.5, 2.5, 0], colour: 0xffc98a, power: 1.2, reach: 1.4 },
  { at: [-0.4, 1.0, 0], colour: 0xffd9a8, power: 0.4, reach: 1.5 },
  { at: [1.3, 1.65, 0], colour: 0x9fe6ea, power: 0.4, reach: 0.6 },
  { at: [1.75, 2.15, 0], colour: 0xdfe8ea, power: 1.0, reach: 1.1 },
  { at: [-1.7, 1.66, 1.08], colour: 0xffb45c, power: 1.2, reach: 0.35 },
];
const space = { min: [-2.4, FLOOR, -1.35], max: [2.5, CEILING, 1.35] } as const;
const bake = (f: Forge) => f.bakeRoom(cabinLamps, 0x7a7468, space);

/** Turn from the plan to the rover's frame, once everything about it is worked out. */
function face(geometry: BufferGeometry): BufferGeometry {
  geometry.rotateY(Math.PI / 2);
  geometry.computeBoundingSphere();
  return geometry;
}
/** Anything that moves in the room is lit where it stands, `at` on the plan, and then moved back. */
function lit(f: Forge, [x, y, z]: Triple): BufferGeometry {
  const stood = new Forge().graft(f, ([px, py, pz]) => [px + x, py + y, pz + z]);
  return face(bake(stood).translate(-x, -y, -z));
}
/** From the rover's own frame back to the plan. */
const planned = ([x, y, z]: Triple): Triple => [-z, y, x];

/** The pane that the console is drawn on, just in front of its housing. */
function screen(): BufferGeometry {
  const [wide, tall] = PANE_SIZE.map((length) => length / 2) as [number, number];
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      [-wide, -tall, 0.001, wide, -tall, 0.001, wide, tall, 0.001, -wide, tall, 0.001],
      3,
    ),
  );
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.applyMatrix4(PANE);
  geometry.computeVertexNormals();
  return geometry;
}

/** Where the eyes of whoever is in it can be. */
const EYES = [
  [-1.1, FLOOR, -1.75],
  [1.1, CEILING, 2.42],
] as const satisfies readonly [Vec3, Vec3];
/** A bolt is not missed from a few metres behind, nor a cup from further away. */
const LEAVES = [
  { size: 0.06, error: 0.002 },
  { size: 0.12, error: 0.0036 },
  { size: 0.2, error: 0.008 },
] as const;

function build(): StriderParts {
  const { room, lights } = cabin();
  const { f, within } = hull();
  const outside = face(f.buildSmooth(0, 0.62));
  return {
    hull: outside,
    within: inParts(outside, { corners: within, cuts: 2, from: EYES }),
    glass: face(glass()),
    lamps: face(lamps().build(0.0001)),
    brakes: face(brakes().build(0.0001)),
    cabin: inParts(face(bake(room)), { cuts: 3, leaves: LEAVES }),
    glow: face(lights.build(0.0001)),
    door: face(door().buildSmooth(0, 0.6)),
    doorInside: lit(doorInside(), planned(HINGE)),
    doorGlass: face(doorGlass().buildSmooth(0, 0.6)),
    wheel: face(wheel(0.035).buildSmooth(0, 0.6, 3)),
    treads: face(wheel(0.085, true).buildSmooth(0, 0.6, 3)),
    arm: face(arm().buildSmooth(0, 0.6, 3)),
    strut: strut().buildSmooth(0, 0.6, 3),
    sprung: strut(true).buildSmooth(0, 0.6, 3),
    column: lit(column(), COLUMN),
    pedal: lit(pedal(), [1.47, FLOOR + 0.1, 0.16]),
    lever: lit(lever(), planned(LEVER)),
    drawer: lit(drawer(), DRAWER),
    rocker: lit(rocker(), ROCKER),
    lantern: lit(lantern(), planned(LANTERN)),
    lanternGlow: face(lanternGlow().build(0.0001)),
    screen: face(screen()),
    rack: face(rack().buildSmooth(0, 0.6)),
    snorkel: face(snorkel().buildSmooth(0, 0.6)),
    bar: face(lightBar().buildSmooth(0, 0.6)),
    barGlow: face(barGlow().build(0.0001)),
    film: face(film().buildSmooth(0, 0.6)),
    cells: face(cells().buildSmooth(0, 0.6)),
  };
}

let made: StriderParts | null = null;
let shown: BufferGeometry | null = null;
/** Built on first use and shared by every Strider. */
export const striderParts = (): StriderParts => (made ??= build());

/** The hull with its door shut and its wheels down, in one piece, for the habitat builder. */
export function wholeStrider(): BufferGeometry {
  if (shown) return shown;
  const parts = striderParts();
  const list = [parts.hull, parts.lamps, parts.door.clone().translate(...HINGE)];
  for (const [i, at] of pivots.entries()) {
    const arm_ = parts.arm.clone();
    if (i < 2) arm_.rotateY(Math.PI);
    const wheel_ = parts.wheel.clone();
    if (at[0] < 0) wheel_.rotateY(Math.PI);
    list.push(
      arm_.translate(...at),
      wheel_.translate(Math.sign(at[0]) * TRACK, 0, AXLES[Math.floor(i / 2)] ?? 0),
    );
  }
  shown = mergeGeometries(list);
  for (const geometry of list.slice(2)) geometry.dispose();
  return shown;
}

export function releaseStrider(): void {
  if (made) for (const geometry of Object.values(made)) (geometry as BufferGeometry).dispose();
  shown?.dispose();
  made = shown = null;
  releaseDrill();
}

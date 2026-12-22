/**
 * The size, openings and sockets of every module, in metres. Nothing here knows about scenes,
 * saves or the ground. Directions are quarter turns: 0 is +X, 1 is -Z, 2 is -X, 3 is +Z.
 */
export type Socket = 'ground' | 'port' | 'bay' | 'yard';

export interface Port {
  readonly x: number;
  readonly z: number;
  readonly side: number;
}

export interface Bay {
  readonly x: number;
  readonly z: number;
  /** Radians. Fittings face +X at zero. */
  readonly angle: number;
}

export interface Rect {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface Shape {
  readonly socket: Socket;
  readonly foot: Rect;
  /** Highest point above the floor. */
  readonly top: number;
  /** Dry, walkable floor. */
  readonly inside?: Rect;
  /** Air above the floor, up to here. */
  readonly ceiling?: number;
  /** Corners are cut where |x| + |z| passes this. Beyond it is outside again. */
  readonly cut?: number;
  readonly ports: readonly Port[];
  readonly bays: readonly Bay[];
  /** Ground outside the footprint that has to stay open, such as the front of a door. */
  readonly apron?: Rect;
  /** Where the outer door of an airlock is, along +X. */
  readonly door?: { readonly inner: number; readonly outer: number };
  /** Open water that a docked vehicle fills. Its nose meets the +X end of the module. */
  readonly berth?: Rect;
}

export const FLOOR_CLEARANCE = 0.3;
export const CEILING = 2.64;
export const DOOR_HALF = 0.8;
export const DOOR_HEIGHT = 2.2;
/** Where the middle of a docked hull lies, in the frame of its dock. */
export const BERTH = { x: 4.02, y: 1.1 } as const;

const square = (half: number): Rect => ({ x0: -half, x1: half, z0: -half, z1: half });
const crossing = (reach: number): readonly Port[] => [
  { x: reach, z: 0, side: 0 },
  { x: 0, z: -reach, side: 1 },
  { x: -reach, z: 0, side: 2 },
  { x: 0, z: reach, side: 3 },
];
// One bay in each corner of a room, turned to face its middle.
const corners: readonly Bay[] = [0, 1, 2, 3].map((quarter) => {
  const angle = Math.PI / 4 + (quarter * Math.PI) / 2;
  return { x: Math.cos(angle) * 2.5, z: -Math.sin(angle) * 2.5, angle: angle + Math.PI };
});
const room: Shape = {
  socket: 'ground',
  foot: square(3),
  top: 3.3,
  inside: square(3),
  ceiling: CEILING,
  cut: 4.4,
  ports: crossing(3),
  bays: corners,
};
const fitting: Shape = {
  socket: 'bay',
  foot: { x0: -0.4, x1: 0.4, z0: -0.8, z1: 0.8 },
  top: 2.2,
  ports: [],
  bays: [],
};
const yard = (half: number, top: number): Shape => ({
  socket: 'yard',
  foot: square(half),
  top,
  ports: [],
  bays: [],
});

const shapes: Readonly<Record<string, Shape>> = {
  room,
  dome: { ...room, top: 3.6, ceiling: 3.2 },
  corridor: {
    socket: 'port',
    foot: { x0: -2, x1: 2, z0: -1.25, z1: 1.25 },
    top: 2.7,
    inside: { x0: -2, x1: 2, z0: -1, z1: 1 },
    ceiling: 2.42,
    ports: [
      { x: -2, z: 0, side: 2 },
      { x: 2, z: 0, side: 0 },
    ],
    bays: [],
  },
  junction: {
    socket: 'port',
    foot: square(1.5),
    top: 3,
    inside: square(1.5),
    ceiling: CEILING,
    cut: 2.36,
    ports: crossing(1.5),
    bays: [],
  },
  airlock: {
    socket: 'port',
    foot: { x0: -1.5, x1: 1.5, z0: -1.4, z1: 1.4 },
    top: 2.8,
    inside: { x0: -1.5, x1: 1.5, z0: -1, z1: 1 },
    ceiling: 2.42,
    ports: [{ x: -1.5, z: 0, side: 2 }],
    bays: [],
    apron: { x0: 1.5, x1: 3.6, z0: -1.1, z1: 1.1 },
    door: { inner: -1.41, outer: 1.41 },
  },
  dock: {
    socket: 'port',
    foot: { x0: -1.5, x1: 1.5, z0: -1.4, z1: 1.4 },
    top: 2.9,
    inside: { x0: -1.5, x1: 1.3, z0: -1, z1: 1 },
    ceiling: 2.42,
    ports: [{ x: -1.5, z: 0, side: 2 }],
    bays: [],
    berth: { x0: 1.6, x1: 7, z0: -2.6, z1: 2.6 },
  },
  window: {
    socket: 'port',
    foot: { x0: -1, x1: 1.2, z0: -1.7, z1: 1.7 },
    top: 2.9,
    inside: { x0: -1, x1: 0.9, z0: -1.45, z1: 1.45 },
    ceiling: 2.44,
    ports: [{ x: -1, z: 0, side: 2 }],
    bays: [],
  },
  solar: yard(1.3, 2.6),
  thermal: yard(0.9, 2.2),
  floodlight: yard(0.5, 3),
  fabricator: fitting,
  locker: fitting,
  bunk: fitting,
  planter: fitting,
  battery: fitting,
  cradle: fitting,
  tank: fitting,
  shelf: fitting,
};

export function shapeOf(name: string): Shape {
  const shape = shapes[name];
  if (!shape) throw new Error(`Unknown module shape: ${name}`);
  return shape;
}
export const shapeNames = Object.keys(shapes);

/** Quarter turns about +Y, exact, so that joined ports always coincide. */
export function turnPoint(x: number, z: number, quarter: number): readonly [number, number] {
  switch (((quarter % 4) + 4) % 4) {
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      return [x, z];
  }
}

/** Rotation by any angle, in the same sense as a quarter turn and as Three's Y axis. */
export function spin(x: number, z: number, angle: number): readonly [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [x * c + z * s, z * c - x * s];
}

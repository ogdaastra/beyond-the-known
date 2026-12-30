/**
 * The size, openings and sockets of every module, in metres. Nothing here knows about scenes,
 * saves or the ground. Directions are quarter turns: 0 is +X, 1 is -Z, 2 is -X, 3 is +Z.
 */
export type Socket = 'ground' | 'port' | 'bay' | 'yard' | 'floor' | 'wall';
/** Furniture and fittings stand inside a room, and have nothing to do with the ground. */
export const indoors = (socket: Socket): boolean =>
  socket === 'bay' || socket === 'floor' || socket === 'wall';

export interface Port {
  readonly x: number;
  /** Height of its sill. */
  readonly y: number;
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

export interface Climb {
  readonly from: number;
  readonly to: number;
  readonly rise: number;
}

export interface Shape {
  readonly socket: Socket;
  readonly foot: Rect;
  /** Highest point above the lowest floor. */
  readonly top: number;
  /** The floor climbs towards +X between two points, and is level on either side of them. */
  readonly climb?: Climb;
  /** One room over another, with a ladder between them. The upper floor is this high. */
  readonly storey?: number;
  /** Where the legs of whatever is built above it come to rest. Without one, they stop short. */
  readonly roof?: number | undefined;
  /** Dry, walkable floor. */
  readonly inside?: Rect;
  /** Air above the floor, up to here. */
  readonly ceiling?: number;
  /** Corners are cut where |x| + |z| passes this. Beyond it is outside again. */
  readonly cut?: number;
  readonly ports: readonly Port[];
  readonly bays: readonly Bay[];
  /** Where something can hang on a wall. It faces the room, over the same floor. */
  readonly walls?: readonly Bay[];
  /** Ground outside the footprint that has to stay open, such as the front of a door. */
  readonly apron?: Rect;
  /** Where the outer door of an airlock is, along +X. */
  readonly door?: {
    readonly inner: number;
    readonly outer: number;
    /** A chamber by itself. There is no inner door, because nothing lies beyond it. */
    readonly single?: boolean;
  };
  /** Open water that a docked vehicle fills. Its nose meets the +X end of the module. */
  readonly berth?: Rect;
  /** Metres from the edge of `inside` to the face of its walls. Left out, they are as thick as a room's. */
  readonly wall?: number;
  /** A seat or a shelf that small things can stand on, against slanting glass at its +X side. */
  readonly ledge?: Rect & { readonly y: number };
  /** It lies on the floor, so people and furniture can stand on it. */
  readonly flat?: boolean;
}

export const FLOOR_CLEARANCE = 0.3;
export const CEILING = 2.64;
export const DOOR_HALF = 0.8;
export const DOOR_HEIGHT = 2.2;
/** Where the middle of a docked hull lies, in the frame of its dock. */
export const BERTH = { x: 4.02, y: 1.1 } as const;

/** The gentle passage, the stairway and the ladder shaft each change level by a whole number. */
export const SLOPE = 1;
export const STAIRS = 2;
/** Enough for one room to stand clear of the roof of another. */
export const STOREY = 4;
/**
 * The light switch to the right of a door, from inside a room whose wall is `wall` metres from its
 * middle. Where the wall ends beside the door, it is on the frame.
 */
export const switchAt = (wall: number, on: 'wall' | 'frame'): readonly [number, number, number] =>
  on === 'wall' ? [wall - 0.015, 1.32, DOOR_HALF + 0.21] : [wall - 0.055, 1.32, DOOR_HALF + 0.047];
/** The hatch in the upper floor of a shaft. Its ladder stands along the +X edge. */
export const HATCH = { x0: -0.74, x1: 0.28, half: 0.58 } as const;
/** Colliders with a name like this can be climbed. */
export const LADDER = 'climb_habitat';

/** The chamber of an outpost pod, along X. Its door is where an airlock has one. */
export const POD = { x0: -2.7, x1: 1.5 } as const;

const square = (half: number): Rect => ({ x0: -half, x1: half, z0: -half, z1: half });
const crossing = (reach: number, y = 0): readonly Port[] => [
  { x: reach, y, z: 0, side: 0 },
  { x: 0, y, z: -reach, side: 1 },
  { x: -reach, y, z: 0, side: 2 },
  { x: 0, y, z: reach, side: 3 },
];
/** A passage that starts on one level and ends on another. Its low end comes first. */
const climbing = (reach: number, rise: number): Shape => ({
  socket: 'port',
  foot: { x0: -reach, x1: reach, z0: -1.25, z1: 1.25 },
  top: 2.7 + rise,
  climb: { from: 0.3 - reach, to: reach - 0.3, rise },
  inside: { x0: -reach, x1: reach, z0: -1, z1: 1 },
  ceiling: 2.42,
  ports: [
    { x: -reach, y: 0, z: 0, side: 2 },
    { x: reach, y: rise, z: 0, side: 0 },
  ],
  bays: [],
});
/** One chamber that floods and drains, in a hull as wide and as tall as this. */
const chamber = (half: number, top: number): Shape => ({
  socket: 'ground',
  foot: { ...POD, z0: -half, z1: half },
  top,
  inside: { ...POD, z0: -1, z1: 1 },
  ceiling: 2.42,
  ports: [],
  // One thing fits across the end of it.
  bays: [{ x: POD.x0 + 0.62, z: 0, angle: 0 }],
  apron: { x0: 1.5, x1: 3.6, z0: -1.1, z1: 1.1 },
  door: { inner: POD.x0, outer: 1.41, single: true },
});
// One bay in each corner of a room, turned to face its middle.
const corners: readonly Bay[] = [0, 1, 2, 3].map((quarter) => {
  const angle = Math.PI / 4 + (quarter * Math.PI) / 2;
  return { x: Math.cos(angle) * 2.5, z: -Math.sin(angle) * 2.5, angle: angle + Math.PI };
});
/** Metres from the middle of a room to the face of its flat walls, and along them past a door and its switch. */
const WALL = { out: 2.72, along: 1.3 } as const;
// One on either side of each door, or of where a door may come later.
const walls: readonly Bay[] = [0, 1, 2, 3].flatMap((quarter) => {
  const angle = (quarter * Math.PI) / 2;
  return [-1, 1].map((side) => {
    const [x, z] = spin(WALL.out, side * WALL.along, angle);
    return { x, z, angle: angle + Math.PI };
  });
});
const room: Shape = {
  socket: 'ground',
  foot: square(3),
  top: 3.3,
  inside: square(3),
  ceiling: CEILING,
  cut: 4.4,
  roof: 2.72,
  ports: crossing(3),
  bays: corners,
  walls,
};
const fitting: Shape = {
  socket: 'bay',
  foot: { x0: -0.4, x1: 0.4, z0: -0.8, z1: 0.8 },
  top: 2.2,
  ports: [],
  bays: [],
};
/** It hangs on a wall, with its back at x = 0. */
const mounted = (halfZ: number, top: number): Shape => ({
  socket: 'wall',
  foot: { x0: 0, x1: 0.14, z0: -halfZ, z1: halfZ },
  top,
  ports: [],
  bays: [],
});
const yard = (half: number, top: number): Shape => ({
  socket: 'yard',
  foot: square(half),
  top,
  ports: [],
  bays: [],
});

/** Furniture. It goes anywhere on the floor of a room, at any angle. */
const furniture = (halfX: number, halfZ: number, top: number, flat = false): Shape => ({
  socket: 'floor',
  foot: { x0: -halfX, x1: halfX, z0: -halfZ, z1: halfZ },
  top,
  ports: [],
  bays: [],
  ...(flat && { flat }),
});

const shapes: Readonly<Record<string, Shape>> = {
  room,
  dome: { ...room, top: 3.6, ceiling: 3.2, roof: undefined },
  corridor: {
    socket: 'port',
    foot: { x0: -2, x1: 2, z0: -1.25, z1: 1.25 },
    top: 2.7,
    inside: { x0: -2, x1: 2, z0: -1, z1: 1 },
    ceiling: 2.42,
    wall: 0.03,
    ports: [
      { x: -2, y: 0, z: 0, side: 2 },
      { x: 2, y: 0, z: 0, side: 0 },
    ],
    bays: [],
  },
  slope: climbing(2.25, SLOPE),
  stairs: climbing(2.5, STAIRS),
  shaft: {
    socket: 'port',
    foot: square(1.75),
    top: STOREY + 3,
    storey: STOREY,
    inside: square(1.75),
    ceiling: STOREY + CEILING,
    cut: 2.78,
    // Low and high openings take turns, so that one press swaps going up for going down.
    ports: crossing(1.75).flatMap((port) => [port, { ...port, y: STOREY }]),
    bays: [],
  },
  junction: {
    socket: 'port',
    foot: square(1.5),
    top: 3,
    inside: square(1.5),
    ceiling: CEILING,
    cut: 2.36,
    roof: 2.72,
    ports: crossing(1.5),
    bays: [],
  },
  airlock: {
    socket: 'port',
    foot: { x0: -1.5, x1: 1.5, z0: -1.4, z1: 1.4 },
    top: 2.8,
    inside: { x0: -1.5, x1: 1.5, z0: -1, z1: 1 },
    ceiling: 2.42,
    ports: [{ x: -1.5, y: 0, z: 0, side: 2 }],
    bays: [],
    apron: { x0: 1.5, x1: 3.6, z0: -1.1, z1: 1.1 },
    door: { inner: -1.41, outer: 1.41 },
  },
  pod: chamber(1.4, 2.9),
  bell: chamber(1.8, 3.7),
  dock: {
    socket: 'port',
    foot: { x0: -1.5, x1: 1.5, z0: -1.4, z1: 1.4 },
    top: 2.9,
    inside: { x0: -1.5, x1: 1.3, z0: -1, z1: 1 },
    ceiling: 2.42,
    wall: 0.03,
    ports: [{ x: -1.5, y: 0, z: 0, side: 2 }],
    bays: [],
    berth: { x0: 1.6, x1: 7, z0: -2.6, z1: 2.6 },
  },
  window: {
    socket: 'port',
    foot: { x0: -1, x1: 1.2, z0: -1.7, z1: 1.7 },
    top: 2.9,
    inside: { x0: -1, x1: 0.9, z0: -1.45, z1: 1.45 },
    ceiling: 2.44,
    wall: 0.03,
    ledge: { x0: 0.27, x1: 1.03, z0: -1.1, z1: 1.1, y: 0.42 },
    ports: [{ x: -1, y: 0, z: 0, side: 2 }],
    bays: [],
  },
  solar: yard(1.3, 2.6),
  thermal: yard(0.9, 2.2),
  floodlight: yard(0.5, 3),
  mast: yard(0.6, 5.9),
  turbine: yard(1, 3.4),
  daylight: yard(0.7, 2.5),
  chime: yard(0.45, 2.6),
  garden: fitting,
  galley: fitting,
  lab: fitting,
  vitrine: fitting,
  armchair: furniture(0.42, 0.44, 1),
  chart: furniture(0.4, 0.6, 0.9),
  holo: furniture(0.48, 0.48, 1.4),
  lamp: furniture(0.2, 0.2, 1.7),
  hearth: furniture(0.42, 0.42, 1.1),
  pot: furniture(0.22, 0.22, 1.2),
  nest: furniture(0.32, 0.32, 1.1),
  tape: furniture(0.24, 0.5, 0.7),
  rug: furniture(1, 0.62, 0.02, true),
  fabricator: fitting,
  locker: fitting,
  bunk: fitting,
  planter: fitting,
  battery: fitting,
  cradle: fitting,
  charger: mounted(0.22, 1.7),
  tank: fitting,
  shelf: fitting,
  plug: fitting,
};

export function shapeOf(name: string): Shape {
  const shape = shapes[name];
  if (!shape) throw new Error(`Unknown module shape: ${name}`);
  return shape;
}
export const shapeNames = Object.keys(shapes);

/** Height of the floor at a point along a module, above its lowest floor. */
export function floorAt({ climb }: Pick<Shape, 'climb'>, x: number): number {
  if (!climb) return 0;
  const { from, to, rise } = climb;
  return rise * Math.max(0, Math.min(1, (x - from) / (to - from)));
}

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

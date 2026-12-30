import { z } from 'zod';
import type { ItemAmount, ModuleDefinition, Vec3 } from '../contracts';
import { cellsSchema, type Cells } from './charger';
import type { Berth } from './fleet';
import {
  BERTH,
  DOOR_HEIGHT,
  FLOOR_CLEARANCE,
  floorAt,
  indoors,
  shapeOf,
  spin,
  turnPoint,
  type Bay,
  type Port,
  type Rect,
  type Shape,
} from './habitat-shapes';
import { passable, type Standing } from './habitat-ways';
import { Inventory, type StackSize, slotSchema } from './inventory';
import { Reserve } from './reserve';

/** Charge every habitat can hold before it has any cells of its own. */
const BASE_CELL = 30;
/** Share of a room's normal use that its air needs on its own. */
const RATION = 0.4;
/** Solar output falls to about a third at this depth. */
const SUN_DEPTH = 9;
export const PIECE_LIMIT = 48;
/** Metres from the edge of a room to the face of its walls. */
const WALL = 0.3;
/** Whoever looks no further off than this means the corner, and not the floor before it. */
const CORNER = 0.35;
/** Chairs, lamps and the rest, for a whole habitat. */
const FURNITURE_LIMIT = 40;
export const HOME_LIMIT = 8;
/** What stands further than this from every room is out by itself, on a long cable. */
export const YARD = 18;
/** The player is standing where it would go. */
export const TOO_CLOSE = 'Step back a little.';
/** The longest legs a first room can stand on. */
const LEGS = 12;
/** Rooms that join others lean on them, so their own legs may be longer. */
const BRACED = 16;
/** The most that the ground may fall away under a machine in the yard, which has short legs. */
const YARD_LEGS = 3.5;
/** How far a machine in the yard may sink into the high side of a slope. */
const SUNK = 0.3;
/** Whoever looks further up than this, as a gradient, raises a first room. */
const LEVEL = 0.12;
/** Metres that a floor over the sea is kept above it. */
const FREEBOARD = 0.5;
/** How far the underside of a room hangs below its floor. */
const KEEL = 0.3;
/** Room to walk about underneath a room on tall legs. */
const STOOP = 2.3;
/** The deepest that a short ramp drops from an outer door, and as far out as the space for it goes. */
const RAMP_DROP = 2.6;
const SHORT_RAMP = 4.3;
/** The longest that a ramp can be. */
const LONG_RAMP = 14;
/** Room under an upper floor for somebody to work, in metres. */
const HEADROOM = 2.2;
/** Of its lights, pumps and heating, what a home that sleeps still uses. */
const ASLEEP = 0.25;
/** The longest name a home can be given. */
export const TITLE = 24;
/** Clear water a docked hull needs, below and above the floor of its dock. */
const HULL = { low: -1, high: 3.4 } as const;

export interface Piece {
  readonly id: number;
  readonly module: string;
  /** Relative to the habitat. Fittings take theirs from the bay that holds them. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Quarter turns for rooms, radians for anything standing alone. */
  readonly turn: number;
  readonly host: number | null;
  readonly bay: number | null;
  /** Metres of sea above it when it was built. */
  readonly depth: number;
  /** What its owner has chosen: a colour, how far a plant has come, how many fish there are. */
  style?: number | undefined;
  /** The item in a display case. */
  shows?: string | undefined;
  /** The experiment that a laboratory is working on, or has finished and not told anybody about. */
  trial?: string | undefined;
  /** Batteries in a charger, bay by bay. Always replaced as a whole. */
  cells?: Cells | undefined;
  /** A dock that charges nothing, because somebody has switched that off. */
  uncharged?: boolean | undefined;
  /** The animal over a hologram table. Left out, it is whatever was scanned last. */
  figure?: string | undefined;
  /**
   * The planet's hour when it was put into the sea, by which anything grows on it. Below 0 is before
   * the player came, which is only ever a guess about an old save.
   */
  since?: number | undefined;
}

/** What has settled on a home, by the names of the plants, and how much there was of each. */
export type Settled = Readonly<Record<string, number>>;

const pieceSchema = z.object({
  id: z.number().int().min(1),
  module: z.string(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
  turn: z.number(),
  host: z.number().int().nullable(),
  bay: z.number().int().min(0).max(15).nullable(),
  depth: z.number().min(0),
  style: z.number().int().min(0).max(15).optional(),
  shows: z.string().optional(),
  trial: z.string().optional(),
  figure: z.string().optional(),
  cells: cellsSchema.optional(),
  uncharged: z.boolean().optional(),
  since: z.number().optional(),
});
export const homeSchema = z.object({
  id: z.number().int().min(1),
  origin: z.tuple([z.number(), z.number(), z.number()]),
  heading: z.number(),
  charge: z.number().min(0),
  // Room for a locker in every corner of the largest home there can be. One space over the limit,
  // and the whole game could no longer be saved.
  storage: z.array(slotSchema).max(2000),
  pieces: z.array(pieceSchema).max(200),
  /** What the player calls it. */
  title: z.string().max(TITLE).optional(),
  /** It turns itself down while nobody is near. */
  sleeps: z.boolean().optional(),
  /** What grew round it when it was first looked at. That is what grows on it. */
  settled: z.record(z.string(), z.number()).optional(),
  /** Its lights are turned down. */
  dim: z.boolean().optional(),
  /** Where it stood before it was sunk for the first time, and what was in its yard there. */
  stood: z
    .object({
      origin: z.tuple([z.number(), z.number(), z.number()]),
      heading: z.number(),
      yard: z
        .array(
          z.object({
            id: z.number().int(),
            x: z.number(),
            y: z.number(),
            z: z.number(),
            turn: z.number(),
          }),
        )
        .max(400),
    })
    .optional(),
});
export type Stood = NonNullable<HomeSave['stood']>;
export type HomeSave = z.infer<typeof homeSchema>;

/** One connected build: its own frame, power and storage. */
export class Home {
  pieces: readonly Piece[] = [];
  title = '';
  sleeps = false;
  /** Null until the sea bed round it is known. */
  settled: Settled | null = null;
  /** Its lights are turned down, at a switch by a door. */
  dim = false;
  /** Where it was built, once it has been sunk. */
  stood: Stood | null = null;
  /** Turned down for now. Only ever while nobody is near. */
  asleep = false;
  readonly storage: Inventory;
  readonly power: Reserve;
  /** Low on charge, and running nothing but its air. */
  rationed = false;

  constructor(
    readonly id: number,
    readonly origin: Vec3,
    readonly heading: number,
    stackSize: StackSize,
    now: () => number,
  ) {
    this.storage = new Inventory(0, stackSize);
    this.power = new Reserve(BASE_CELL, 0, now);
  }

  get name(): string {
    return this.title || (this.id > 1 ? `Home ${String(this.id)}` : 'Home');
  }

  toWorld(x: number, y: number, z: number): [number, number, number] {
    const [dx, dz] = spin(x, z, this.heading);
    return [this.origin[0] + dx, this.origin[1] + y, this.origin[2] + dz];
  }
  toLocal([x, y, z]: Vec3): [number, number, number] {
    const [dx, dz] = spin(x - this.origin[0], z - this.origin[2], -this.heading);
    return [dx, y - this.origin[1], dz];
  }
}

export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians, in the habitat's own frame. */
  readonly angle: number;
}

/** What the builder can find out about the place it is aimed at. */
export interface Ground {
  /** The highest ground there, or the highest that is not above `below`, as in a cave. */
  heightAt(x: number, z: number, below?: number): number | null;
  /** Metres of open sea above a point, or 0. */
  depthAt(position: Vec3): number;
  /**
   * Something solid, other than the ground, stands inside this turned box. With `clears`, plants and
   * loose stones do not count, because they make way for what is built.
   */
  blocked(centre: Vec3, half: Vec3, angle: number, clears?: boolean): boolean;
  /** Gathering sites of one kind. */
  sites(deposit: string): readonly (readonly [number, number])[];
}

/** Rock that starts this far over a floor or an eye is a roof, and not the ground there. */
export const OVER = 3.2;

/** Metres up and down from which nothing can be in the way of a room. */
const STOREYS = 40;

export interface KeepOut {
  readonly at: readonly [number, number];
  /** Its own level. Left out, it counts at any. */
  readonly y?: number;
  readonly radius: number;
  /** What is there, in words for the player. */
  readonly reason?: string;
  /** An upper floor may stand over it, as long as somebody can still get at it below. */
  readonly under?: boolean;
}

export interface Aim {
  readonly eye: Vec3;
  /** Unit vector. */
  readonly look: Vec3;
  readonly feet: Vec3;
  readonly reach: number;
  /** How many times the player has turned the piece. */
  readonly turns: number;
}

export interface Candidate {
  readonly module: ModuleDefinition;
  /** The habitat it joins. Null starts a new one at `origin`. */
  readonly home: Home | null;
  readonly origin: Vec3;
  readonly heading: number;
  readonly piece: Omit<Piece, 'id'>;
  readonly pose: Pose;
  /** Where it leads from here, when it changes level. */
  readonly way?: 'up' | 'down';
  /** It stands higher when the player looks up. */
  readonly lifts?: true;
  /** Why it cannot go here, in words for the player. */
  readonly problem: string | null;
}

/** A walkway from an outer door down to the ground, in metres. */
export interface Ramp {
  readonly run: number;
  readonly drop: number;
}

export interface OpenPort {
  readonly home: Home;
  readonly port: Port;
}

export const berthKey = (home: Home, piece: Pick<Piece, 'id'>): string =>
  `${String(home.id)}:${String(piece.id)}`;

const near = (a: number, b: number) => Math.abs(a - b) < 0.06;
const facing = (side: number) => (((side % 4) + 4) % 4) + 0;

/** Every habitat the player has built, and the rules for changing one. Holds no scene state. */
export class Habitats {
  private sunlight = 1;
  /** How much more any home stores than its cells are rated for. */
  private storing = 1;
  readonly homes: Home[] = [];
  /** Some of what was loaded is from before anybody wrote down when it was built. */
  private undated = false;
  readonly modules: ReadonlyMap<string, ModuleDefinition>;

  constructor(
    modules: readonly ModuleDefinition[],
    private readonly stackSize: StackSize,
    private readonly now: () => number,
    private readonly keepOuts: readonly KeepOut[] = [],
  ) {
    this.modules = new Map(modules.map((module) => [module.id, module]));
  }

  module(id: string): ModuleDefinition {
    const module = this.modules.get(id);
    if (!module) throw new Error(`Unknown module: ${id}`);
    return module;
  }
  shape(piece: Pick<Piece, 'module'>): Shape {
    return shapeOf(this.module(piece.module).shape);
  }

  pose(home: Pick<Home, 'pieces'>, piece: Omit<Piece, 'id'>): Pose {
    const host = piece.host === null ? undefined : home.pieces.find(({ id }) => id === piece.host);
    const { socket } = this.shape(piece);
    const free = !!host && this.free(piece);
    if (!host || free) {
      const loose = free || socket === 'yard' || socket === 'floor';
      const angle = loose ? piece.turn : (piece.turn * Math.PI) / 2;
      return { x: piece.x, y: piece.y, z: piece.z, angle };
    }
    const bay = this.corner(host, piece);
    if (!bay) throw new Error('Missing bay');
    const angle = (host.turn * Math.PI) / 2;
    const [x, z] = spin(bay.x, bay.z, angle);
    return { x: host.x + x, y: host.y, z: host.z + z, angle: angle + bay.angle };
  }

  /** A fitting that is in no corner stands wherever it was put. */
  private free(piece: Omit<Piece, 'id'>): boolean {
    const { socket } = this.shape(piece);
    return socket === 'floor' || (socket === 'bay' && piece.bay === null);
  }
  /** The corner or the stretch of wall of a room that something is fitted to, if it has that one. */
  private corner(host: Piece, piece: Omit<Piece, 'id'>): Bay | undefined {
    const { bays, walls = [] } = this.shape(host);
    return (this.shape(piece).socket === 'wall' ? walls : bays)[piece.bay ?? 0];
  }

  /** Rooms, corridors and airlocks: everything a person can stand in. */
  rooms(home: Home): Piece[] {
    return home.pieces.filter((piece) => this.shape(piece).inside);
  }

  /** Metres over the ground from a place in the frame of a home to the middle of its nearest room. */
  outlying(home: Home, x: number, z: number): number {
    return Math.min(...this.rooms(home).map((room) => Math.hypot(room.x - x, room.z - z)));
  }

  /**
   * What each thing that stands in the open is wired to. In the yard that is the nearest room. Out on
   * a long cable it may be another one out there, so that a whole row shares one line home.
   */
  wiring(home: Home, pieces: readonly Piece[] = home.pieces): Map<Piece, Piece> {
    const wired = new Map<Piece, Piece>();
    const rooms = pieces.filter((piece) => this.shape(piece).inside);
    const apart = (a: Piece, b: Piece) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const left = new Map<Piece, { to: Piece; metres: number }>();
    for (const piece of pieces) {
      if (this.shape(piece).socket !== 'yard') continue;
      const [to] = rooms.toSorted((a, b) => apart(piece, a) - apart(piece, b));
      if (!to) continue;
      if (this.outlying(home, piece.x, piece.z) <= YARD) wired.set(piece, to);
      else left.set(piece, { to, metres: apart(piece, to) });
    }
    while (left.size) {
      const [next] = [...left].sort(([, a], [, b]) => a.metres - b.metres);
      if (!next) break;
      const [piece, { to }] = next;
      left.delete(piece);
      wired.set(piece, to);
      for (const [other, way] of left) {
        const metres = apart(other, piece);
        if (metres < way.metres) left.set(other, { to: piece, metres });
      }
    }
    return wired;
  }

  ports(piece: Pick<Piece, 'module' | 'x' | 'y' | 'z' | 'turn'>): Port[] {
    return this.shape(piece).ports.map((port) => {
      const [x, z] = turnPoint(port.x, port.z, piece.turn);
      return {
        x: piece.x + x,
        y: piece.y + port.y,
        z: piece.z + z,
        side: facing(port.side + piece.turn),
      };
    });
  }

  /** The room on the other side of a port, if one is joined there. */
  beyond(home: Home, port: Port, except?: number): Piece | null {
    for (const piece of home.pieces) {
      if (piece.id === except) continue;
      for (const other of this.ports(piece))
        if (
          near(other.x, port.x) &&
          near(other.y, port.y) &&
          near(other.z, port.z) &&
          other.side === facing(port.side + 2)
        )
          return piece;
    }
    return null;
  }

  neighbours(home: Home, piece: Piece): Piece[] {
    return this.ports(piece)
      .map((port) => this.beyond(home, port, piece.id))
      .filter((other) => other !== null);
  }

  /** Every opening that leads nowhere yet, where another room could join. */
  openPorts(): OpenPort[] {
    return this.homes.flatMap((home) =>
      this.rooms(home).flatMap((piece) =>
        this.ports(piece)
          .filter((port) => !this.beyond(home, port, piece.id))
          .map((port) => ({ home, port })),
      ),
    );
  }

  /** The room, corridor or airlock around a point. */
  roomAt(position: Vec3): { readonly home: Home; readonly piece: Piece } | null {
    for (const home of this.homes) {
      const reach = Math.abs(position[0] - home.origin[0]) + Math.abs(position[2] - home.origin[2]);
      if (reach > 160 || Math.abs(position[1] - home.origin[1]) > 60) continue;
      const [x, y, z] = home.toLocal(position);
      for (const piece of home.pieces) {
        const shape = this.shape(piece);
        const { inside, ceiling = 0, cut = Infinity } = shape;
        if (!inside) continue;
        const [lx, lz] = turnPoint(x - piece.x, z - piece.z, -piece.turn);
        const up = y - piece.y - floorAt(shape, lx);
        if (up < -0.1 || up > ceiling) continue;
        if (Math.abs(lx) + Math.abs(lz) > cut) continue;
        if (lx >= inside.x0 && lx <= inside.x1 && lz >= inside.z0 && lz <= inside.z1)
          return { home, piece };
      }
    }
    return null;
  }

  // ----------------------------------------------------------------------------- Placing

  /** The best place for a module where the player is looking, whether or not it fits there. */
  propose(module: ModuleDefinition, aim: Aim, ground: Ground): Candidate {
    const shape = shapeOf(module.shape);
    if (shape.socket === 'wall') return this.inBay(module, aim, ground).candidate;
    if (shape.socket === 'bay') {
      const { candidate, off } = this.inBay(module, aim, ground);
      if (!candidate.problem && off < CORNER) return candidate;
      // Away from the corners it goes on the floor, where there is space for it.
      const free = this.onFloor(module, shape, aim, ground);
      return free.problem ? candidate : free;
    }
    if (shape.socket === 'yard') return this.inYard(module, shape, aim, ground);
    if (shape.socket === 'floor') return this.onFloor(module, shape, aim, ground);
    const joined = this.onPort(module, shape, aim, ground);
    if (joined) return joined;
    return this.onGround(module, shape, aim, ground);
  }

  /** How far off the line of sight a point is, or null when it is out of reach. */
  private score({ eye, look, reach }: Aim, [x, y, z]: Vec3, spread: number): number | null {
    const dx = x - eye[0];
    const dy = y - eye[1];
    const dz = z - eye[2];
    const distance = Math.hypot(dx, dy, dz);
    if (distance > reach + 3) return null;
    const along = (dx * look[0] + dy * look[1] + dz * look[2]) / Math.max(0.01, distance);
    const angle = Math.acos(Math.max(-1, Math.min(1, along)));
    return angle < spread ? angle + distance * 0.012 : null;
  }

  private onPort(
    module: ModuleDefinition,
    shape: Shape,
    aim: Aim,
    ground: Ground,
  ): Candidate | null {
    let best: OpenPort | null = null;
    let lowest = Infinity;
    for (const open of this.openPorts()) {
      const { home, port } = open;
      const score = this.score(aim, home.toWorld(port.x, port.y + 1.25, port.z), 0.5);
      if (score === null || score >= lowest) continue;
      lowest = score;
      best = open;
    }
    if (!best) return null;
    const joint = best;
    const join = (own: Port | undefined) =>
      own && this.joined(module, shape, joint, own, aim, ground);
    // Turning a piece brings its next opening round to this one.
    const index = aim.turns % shape.ports.length;
    if (!shape.ports.some(({ y }) => y > 0)) return join(shape.ports[index]) ?? null;
    // Low and high openings come in pairs. Where there is room below, going down comes first.
    const down = join(shape.ports[index | 1]);
    const up = join(shape.ports[index & ~1]);
    return (index % 2 === 0) === (down?.problem === null) ? (down ?? null) : (up ?? null);
  }

  /** A module with one of its own openings held against an open one. */
  private joined(
    module: ModuleDefinition,
    shape: Shape,
    { home, port }: OpenPort,
    own: Port,
    aim: Aim,
    ground: Ground,
  ): Candidate {
    const turn = facing(port.side + 2 - own.side);
    const [px, pz] = turnPoint(own.x, own.z, turn);
    const [x, y, z] = [port.x - px, port.y - own.y, port.z - pz];
    const candidate = {
      module,
      home,
      origin: home.origin,
      heading: home.heading,
      piece: {
        module: module.id,
        x,
        y,
        z,
        turn,
        host: null,
        bay: null,
        depth: ground.depthAt(home.toWorld(x, y, z)),
      },
      pose: { x, y, z, angle: (turn * Math.PI) / 2 },
      ...(shape.ports.some((other) => other.y !== own.y) && {
        way: own.y > 0 ? ('down' as const) : ('up' as const),
      }),
    };
    return {
      ...candidate,
      problem: this.full(home) ?? this.obstacle(candidate, shape, aim, ground),
    };
  }

  private onGround(module: ModuleDefinition, shape: Shape, aim: Aim, ground: Ground): Candidate {
    const [dx, dz] = level(aim.look);
    const size = Math.max(shape.foot.x1, shape.foot.z1);
    const distance = Math.max(size + 1.7, Math.min(aim.reach, reachOf(aim, ground)));
    const x = aim.eye[0] + dx * distance;
    const zz = aim.eye[2] + dz * distance;
    // An opening faces the player. Each turn after that is a twelfth of a circle.
    const heading = Math.atan2(-dz, dx) + (aim.turns * Math.PI) / 12;
    const foot = heights(x, zz, heading, shape.foot, hillside(aim, ground), aim.eye[1] + OVER);
    const floor = foot ? floorOver(x, zz, foot, shape, aim, distance, ground) : aim.feet[1];
    const origin: Vec3 = [x, floor, zz];
    const piece = {
      module: module.id,
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      host: null,
      bay: null,
      depth: ground.depthAt(origin),
    };
    const candidate = {
      module,
      home: null,
      origin,
      heading,
      piece,
      pose: { x: 0, y: 0, z: 0, angle: 0 },
    };
    const problem =
      shape.socket === 'port'
        ? 'Aim at an open side of a room.'
        : this.homes.length >= HOME_LIMIT
          ? `You can only have ${String(HOME_LIMIT)} homes. Take one apart first.`
          : this.obstacle(candidate, shape, aim, ground);
    return { ...candidate, lifts: true, problem };
  }

  private inYard(module: ModuleDefinition, shape: Shape, aim: Aim, ground: Ground): Candidate {
    const [dx, dz] = level(aim.look);
    const distance = Math.max(2.2, Math.min(aim.reach, reachOf(aim, ground)));
    const x = aim.eye[0] + dx * distance;
    const zz = aim.eye[2] + dz * distance;
    const angle = Math.atan2(-dz, dx) + (aim.turns * Math.PI) / 12;
    const hill = hillside(aim, ground);
    const foot = heights(x, zz, angle, shape.foot, hill, aim.eye[1] + OVER);
    // On a steep slope it keeps to the high side, and has legs on the low one.
    const y = Math.max(
      hill.heightAt(x, zz, aim.eye[1] + OVER) ?? aim.feet[1],
      (foot?.high ?? -Infinity) - SUNK,
    );
    let home: Home | null = null;
    let closest = module.cable;
    for (const other of this.homes) {
      const [lx, , lz] = other.toLocal([x, y, zz]);
      for (const piece of this.rooms(other)) {
        const gap = Math.hypot(lx - piece.x, lz - piece.z);
        if (gap >= closest) continue;
        closest = gap;
        home = other;
      }
    }
    const origin: Vec3 = home?.origin ?? [x, y, zz];
    const heading = home?.heading ?? 0;
    const local = home?.toLocal([x, y, zz]) ?? [0, 0, 0];
    const piece = {
      module: module.id,
      x: local[0],
      y: local[1],
      z: local[2],
      turn: angle - heading,
      host: null,
      bay: null,
      depth: ground.depthAt([x, y + 0.2, zz]),
    };
    const candidate = {
      module,
      home,
      origin,
      heading,
      piece,
      pose: { x: local[0], y: local[1], z: local[2], angle: angle - heading },
    };
    const source = module.beside;
    const problem = !home
      ? `Its cable reaches ${String(module.cable)} metres. Build closer to a home.`
      : foot && foot.high - foot.low > YARD_LEGS
        ? 'The ground is too steep here.'
        : source &&
            !ground
              .sites(source.deposit)
              .some(([sx, sz]) => Math.hypot(sx - x, sz - zz) <= source.metres)
          ? 'It needs a warm vent beside it.'
          : (this.full(home) ?? this.obstacle(candidate, shape, aim, ground));
    return { ...candidate, problem };
  }

  /** In a corner or on a wall, and how far off the line of sight that is. */
  private inBay(
    module: ModuleDefinition,
    aim: Aim,
    ground: Ground,
  ): { readonly candidate: Candidate; readonly off: number } {
    const hangs = shapeOf(module.shape).socket === 'wall';
    let best: { home: Home; host: Piece; bay: number } | null = null;
    let lowest = Infinity;
    for (const home of this.homes)
      for (const host of home.pieces)
        for (const [bay, spot] of (hangs
          ? (this.shape(host).walls ?? [])
          : this.shape(host).bays
        ).entries()) {
          const [x, zz] = spin(spot.x, spot.z, (host.turn * Math.PI) / 2);
          const score = this.score(
            aim,
            home.toWorld(host.x + x, host.y + (hangs ? 1.4 : 1), host.z + zz),
            0.6,
          );
          if (score === null || score >= lowest) continue;
          // Only from inside the same room. A wall in between would hide what was built.
          const stood = this.roomAt([aim.feet[0], aim.feet[1] + 0.2, aim.feet[2]]);
          if (stood?.piece.id !== host.id || stood.home !== home) continue;
          lowest = score;
          best = { home, host, bay };
        }
    if (!best) {
      const [dx, dz] = level(aim.look);
      const origin: Vec3 = [
        aim.eye[0] + dx * 2.6,
        (ground.heightAt(aim.eye[0] + dx * 2.6, aim.eye[2] + dz * 2.6, aim.eye[1] + OVER) ??
          aim.feet[1]) + 0.02,
        aim.eye[2] + dz * 2.6,
      ];
      const piece = {
        module: module.id,
        x: 0,
        y: 0,
        z: 0,
        turn: 0,
        host: null,
        bay: null,
        depth: 0,
      };
      const candidate = {
        module,
        home: null,
        origin,
        heading: Math.atan2(dz, -dx),
        piece,
        pose: { x: 0, y: 0, z: 0, angle: 0 },
        problem: hangs
          ? 'It goes on the wall of a room. Stand inside one.'
          : 'It goes on the floor of a room. Stand inside one.',
      };
      return { candidate, off: Infinity };
    }
    const { home, host, bay } = best;
    const piece = {
      module: module.id,
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      host: host.id,
      bay,
      depth: host.depth,
    };
    const taken = home.pieces.some(
      (other) =>
        other.host === host.id &&
        other.bay === bay &&
        (this.shape(other).socket === 'wall') === hangs,
    );
    const pose = this.pose(home, piece);
    const { foot } = shapeOf(module.shape);
    const box = boxOf(home, pose, foot, 0, 2);
    const crowded =
      !hangs &&
      home.pieces.some((other) => {
        const its = this.shape(other);
        if (other.host !== host.id || other.bay !== null || its.flat) return false;
        return overlaps(box, boxOf(home, this.pose(home, other), its.foot, 0, 2));
      });
    const [fx, , fz] = home.toLocal(aim.feet);
    const candidate = {
      module,
      home,
      origin: home.origin,
      heading: home.heading,
      piece,
      pose,
      problem: taken
        ? hangs
          ? 'Something hangs there already.'
          : 'That corner is taken.'
        : crowded
          ? 'Something already stands there.'
          : Math.hypot(fx - pose.x, fz - pose.z) < (hangs ? 0.5 : 1.05)
            ? TOO_CLOSE
            : this.full(home),
    };
    return { candidate, off: lowest };
  }

  /** Modules that make it larger. Furniture has a limit of its own. */
  private size(home: Home): number {
    return home.pieces.filter((piece) => this.shape(piece).socket !== 'floor').length;
  }
  private full(home: Home): string | null {
    return this.size(home) >= PIECE_LIMIT ? 'This home is as large as it can be.' : null;
  }

  /** On the floor of the room the player is in, where they look. */
  private onFloor(module: ModuleDefinition, shape: Shape, aim: Aim, ground: Ground): Candidate {
    const { eye, look, feet } = aim;
    const room = this.roomAt([feet[0], feet[1] + 0.2, feet[2]]);
    const { foot } = shape;
    const height = eye[1] - (room ? room.home.origin[1] + room.piece.y : feet[1]);
    const reach = look[1] < -0.05 ? (height / -look[1]) * Math.hypot(look[0], look[2]) : 9;
    const [dx, dz] = level(look);
    const distance = Math.max(0.3, Math.min(3.4, reach));
    const x = eye[0] + dx * distance;
    const zz = eye[2] + dz * distance;
    // It faces whoever puts it down.
    const facing = Math.atan2(dz, -dx) + (aim.turns * Math.PI) / 12;
    const nowhere = {
      module: module.id,
      x: 0,
      y: 0,
      z: 0,
      turn: 0,
      host: null,
      bay: null,
      depth: 0,
    };
    const within = room && this.shape(room.piece);
    if (!room || !within?.inside || within.door || within.climb || within.storey)
      return {
        module,
        home: null,
        origin: [x, (ground.heightAt(x, zz, feet[1] + OVER) ?? feet[1]) + 0.02, zz],
        heading: facing,
        piece: nowhere,
        pose: { x: 0, y: 0, z: 0, angle: 0 },
        problem: 'It goes on the floor of a room. Stand inside one.',
      };
    const { home, piece: host } = room;
    const [lx, , lz] = home.toLocal([x, 0, zz]);
    const pose = this.stood(host, foot, [lx, lz], facing - home.heading, aim.turns);
    const piece = {
      ...nowhere,
      x: pose.x,
      y: pose.y,
      z: pose.z,
      turn: pose.angle,
      host: host.id,
      depth: host.depth,
    };
    const candidate = { module, home, origin: home.origin, heading: home.heading, piece, pose };
    return { ...candidate, problem: this.unfit(home, host, pose, shape, feet) };
  }

  /** Where something ends up that is put down here: clear of the walls, or up on a window seat. */
  private stood(
    host: Piece,
    foot: Rect,
    [x, z]: readonly [number, number],
    facing: number,
    turns: number,
  ): Pose {
    const shape = this.shape(host);
    const { inside = foot, wall, ledge } = shape;
    const quarter = (host.turn * Math.PI) / 2;
    let [ax, az] = turnPoint(x - host.x, z - host.z, -host.turn);
    let angle = facing - quarter;
    if (wall !== undefined) {
      // Where it is narrow, it starts square to the walls, with its back to the nearest one.
      const back = ledge ? Math.PI : az > 0 ? Math.PI / 2 : -Math.PI / 2;
      angle = back + (turns * Math.PI) / 12;
    }
    const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
    const halfX = foot.x1 * c + foot.z1 * s;
    const halfZ = foot.x1 * s + foot.z1 * c;
    const put = (value: number, from: number, to: number) =>
      from > to ? value : Math.max(from, Math.min(to, value));
    let y = 0;
    if (ledge && ax > ledge.x0 - 0.1 && ledge.x1 - ledge.x0 >= halfX * 2) {
      ax = put(ax, ledge.x0 + halfX, ledge.x1 - halfX);
      const most = Math.min(ledge.z1, paneAt(ax + halfX)) - halfZ;
      az = put(az, -most, most);
      y = ledge.y;
    } else {
      const thick = (wall ?? WALL) + 0.01;
      ax = put(ax, inside.x0 + thick + halfX, (ledge?.x0 ?? inside.x1 - thick) - halfX);
      az = put(az, inside.z0 + thick + halfZ, inside.z1 - thick - halfZ);
    }
    const [px, pz] = turnPoint(ax, az, host.turn);
    return { x: host.x + px, y: host.y + y, z: host.z + pz, angle: angle + quarter };
  }

  /** Why furniture cannot stand here, or null. */
  private unfit(home: Home, host: Piece, pose: Pose, shape: Shape, feet: Vec3): string | null {
    const { foot, flat, socket } = shape;
    const { inside, cut = Infinity, wall = WALL, ledge } = this.shape(host);
    if (!inside) return 'It does not fit there.';
    const raised = pose.y > host.y;
    for (const x of [foot.x0, foot.x1])
      for (const z of [foot.z0, foot.z1]) {
        const [cx, cz] = spin(x, z, pose.angle);
        const [ax, az] = turnPoint(pose.x + cx - host.x, pose.z + cz - host.z, -host.turn);
        const out =
          raised && ledge
            ? ax < ledge.x0 - 0.01 || ax > ledge.x1 + 0.01 || Math.abs(az) > paneAt(ax) + 0.01
            : ax < inside.x0 + wall ||
              ax > (ledge?.x0 ?? inside.x1 - wall) + 0.001 ||
              az < inside.z0 + wall ||
              az > inside.z1 - wall ||
              Math.abs(ax) + Math.abs(az) > cut - 0.25;
        if (out) return 'It does not fit there.';
      }
    if (flat) {
      const crowded = home.pieces.some(
        (other) =>
          other.host === host.id &&
          this.shape(other).flat &&
          Math.hypot(other.x - pose.x, other.z - pose.z) < 0.5,
      );
      if (crowded) return 'One is enough here.';
    } else {
      const box = boxOf(home, pose, foot, 0, 2);
      for (const other of home.pieces) {
        if (other.host !== host.id) continue;
        const its = this.shape(other);
        if (its.flat) continue;
        if (overlaps(box, boxOf(home, this.pose(home, other), its.foot, 0, 2)))
          return 'Something already stands there.';
      }
      const [fx, , fz] = home.toLocal(feet);
      const [bx, bz] = spin(fx - pose.x, fz - pose.z, -pose.angle);
      if (Math.abs(bx) < foot.x1 + 0.42 && Math.abs(bz) < foot.z1 + 0.42) return TOO_CLOSE;
      if (!raised && this.shuts(home, host, pose, foot, feet))
        return 'Nobody could get past it there.';
    }
    if (socket !== 'floor') return this.full(home);
    return home.pieces.length - this.size(home) >= FURNITURE_LIMIT
      ? 'There is enough furniture here already.'
      : null;
  }

  /** Would this leave no way to walk between the doorways of a room, or from where somebody is? */
  private shuts(home: Home, host: Piece, pose: Pose, foot: Rect, feet: Vec3): boolean {
    const shape = this.shape(host);
    const local = (at: Pose, rect: Rect): Standing => {
      const [x, z] = turnPoint(at.x - host.x, at.z - host.z, -host.turn);
      return { x, z, angle: at.angle - (host.turn * Math.PI) / 2, foot: rect };
    };
    const there = home.pieces.flatMap((other) => {
      const its = this.shape(other);
      if (other.host !== host.id || its.flat || its.socket === 'wall') return [];
      const at = this.pose(home, other);
      return at.y > host.y ? [] : [local(at, its.foot)];
    });
    const doors = shape.ports.filter((_, i) => {
      const port = this.ports(host)[i];
      return port && this.beyond(home, port, host.id);
    });
    const [fx, , fz] = home.toLocal(feet);
    const from = turnPoint(fx - host.x, fz - host.z, -host.turn);
    // What was shut in before this came is no fault of it.
    return (
      passable(shape, there, doors, from) &&
      !passable(shape, [...there, local(pose, foot)], doors, from)
    );
  }

  private obstacle(
    { home, origin, heading, piece, pose }: Omit<Candidate, 'module' | 'problem'>,
    shape: Shape,
    { feet }: Pick<Aim, 'feet'>,
    ground: Ground,
    among: readonly Home[] = this.homes,
  ): string | null {
    const frame = home ?? new Home(0, origin, heading, this.stackSize, this.now);
    const [fx, , fz] = frame.toLocal(feet);
    const [bx, bz] = spin(fx - pose.x, fz - pose.z, -pose.angle);
    const { foot, apron, berth } = shape;
    const [, base] = frame.toWorld(0, pose.y, 0);
    const box = boxOf(frame, pose, foot, -KEEL, shape.top);
    if (
      feet[1] < base + shape.top &&
      feet[1] > base - STOOP &&
      bx > foot.x0 - 0.45 &&
      bx < foot.x1 + 0.45 &&
      bz > foot.z0 - 0.45 &&
      bz < foot.z1 + 0.45
    )
      return TOO_CLOSE;

    const step = apron && this.porch(frame, pose, apron, piece.depth, ground);
    const slip = berth && boxOf(frame, pose, berth, HULL.low, HULL.high);
    for (const other of among) {
      for (const built of other.pieces) {
        const its = this.shape(built);
        if (indoors(its.socket)) continue;
        const there = this.pose(other, built);
        const body = boxOf(other, there, its.foot, -KEEL, its.top);
        if (overlaps(box, body)) return 'Another module is in the way.';
        if (its.apron && overlaps(box, this.porch(other, there, its.apron, built.depth, ground)))
          return 'That would shut an airlock in.';
        if (step && overlaps(step, body)) return 'The outer door needs open space in front of it.';
        const taken = its.berth && boxOf(other, there, its.berth, HULL.low, HULL.high);
        if (taken && overlaps(box, taken)) return 'A vehicle needs that space to dock.';
        if (slip && (overlaps(slip, body) || (taken && overlaps(slip, taken))))
          return 'A dock needs open water in front of it.';
      }
    }
    for (const { at, y, radius, reason, under } of this.keepOuts) {
      // There is land under the land, and what stands there is in nobody's way up here.
      if (y !== undefined && Math.abs(y - base) > STOREYS) continue;
      const [lx, , lz] = frame.toLocal([at[0], 0, at[1]]);
      const [px, pz] = spin(lx - pose.x, lz - pose.z, -pose.angle);
      const gapX = Math.max(foot.x0 - px, 0, px - foot.x1);
      const gapZ = Math.max(foot.z0 - pz, 0, pz - foot.z1);
      if (Math.hypot(gapX, gapZ) >= radius) continue;
      if (under && base - (ground.heightAt(at[0], at[1], base + OVER) ?? base) > HEADROOM) continue;
      return reason ?? 'This place should stay as it is.';
    }

    const [cx, , cz] = frame.toWorld(pose.x, 0, pose.z);
    const land = heights(cx, cz, heading + pose.angle, foot, ground, base + OVER, shape);
    if (!land)
      return ground.heightAt(cx, cz) === null
        ? 'Go closer. The ground there is not mapped yet.'
        : 'The ground is in the way.';
    if (shape.inside) {
      if (land.high > base - 0.04)
        return home && !shape.climb && !shape.storey
          ? 'The ground is in the way. Stairs or a sloping passage can climb it.'
          : 'The ground is in the way.';
      if (base - land.low > (home ? BRACED : LEGS))
        return 'The ground drops away too far for its legs.';
      const top = ground.depthAt([cx, base + shape.top + 0.3, cz]);
      const floor = ground.depthAt([cx, base, cz]);
      // A room is dry because it is sealed or because it is above the sea. Never half of each.
      if (floor > 0 && top === 0) return 'Too close to the waterline.';
      if (home && floor > 0 !== this.wet(home)) return 'Too close to the waterline.';
      if (shape.door && floor === 0) {
        const ramp = this.ramp(frame, pose, ground);
        if (ramp === 'buried') return 'The ramp would run into the ground.';
        if (ramp === 'steep') return 'Too high above the ground for a ramp.';
      }
    }
    if (berth) {
      const bed = heights(cx, cz, heading + pose.angle, berth, ground, base + OVER);
      if (!bed) return 'Go closer. The ground there is not mapped yet.';
      if (bed.high > base + 0.2) return 'The sea bed is too high for a vehicle to dock there.';
      const at = this.held(frame, pose);
      if (!ground.depthAt([at[0], base + 2.5, at[2]]))
        return 'A dock needs deep water in front of it.';
      const room: Vec3 = [(berth.x1 - berth.x0) / 2, 0.9, (berth.z1 - berth.z0) / 2];
      if (ground.blocked([at[0], base + 1.3, at[2]], room, heading + pose.angle, true))
        return 'A dock needs open water in front of it.';
    }
    const half: Vec3 = [
      (foot.x1 - foot.x0) / 2 - 0.05,
      shape.top / 2 - 0.1,
      (foot.z1 - foot.z0) / 2 - 0.05,
    ];
    const [ox, oz] = spin((foot.x0 + foot.x1) / 2, (foot.z0 + foot.z1) / 2, pose.angle);
    const [mx, , mz] = frame.toWorld(pose.x + ox, 0, pose.z + oz);
    const middle: Vec3 = [mx, base + shape.top / 2 + 0.1, mz];
    if (ground.blocked(middle, half, heading + pose.angle, true))
      return 'Something solid is in the way.';
    const { depth } = this.module(piece.module);
    return piece.depth > depth ? 'The pressure here would crush it.' : null;
  }

  /** Why a whole habitat could not stand where a save puts it, or null when it can. */
  misfit(saved: HomeSave, ground: Ground, among?: readonly Home[]): string | null {
    for (const piece of saved.pieces) {
      const problem = this.unfitted(saved, piece, ground, among);
      if (problem) return problem;
    }
    return null;
  }
  /** The same for one piece of it. With `beside` it also has to keep clear of the rest of its home. */
  unfitted(
    { origin, heading, pieces }: Pick<HomeSave, 'origin' | 'heading' | 'pieces'>,
    piece: Piece,
    ground: Ground,
    among: readonly Home[] = this.homes,
    beside = false,
  ): string | null {
    const shape = this.shape(piece);
    if (indoors(shape.socket)) return null;
    const home = new Home(0, origin, heading, this.stackSize, this.now);
    home.pieces = pieces;
    const rest = new Home(0, origin, heading, this.stackSize, this.now);
    if (beside) rest.pieces = pieces.filter(({ id }) => id !== piece.id);
    return this.obstacle(
      { home, origin, heading, piece, pose: this.pose(home, piece) },
      shape,
      { feet: [origin[0], origin[1] + 1000, origin[2]] },
      ground,
      [...among, rest],
    );
  }

  /**
   * One home goes to another place, with everything in it and by the same number, in one step. What
   * is kept by that number or by a piece of it stays its own.
   */
  move(saved: HomeSave): Home | null {
    const at = this.homes.findIndex(({ id }) => id === saved.id);
    const home = this.raise(saved);
    if (at < 0 || !home) return null;
    this.homes[at] = home;
    return home;
  }

  /** The middle of a hull held by the dock that stands here. */
  private held(home: Home, pose: Pose): [number, number, number] {
    const [x, z] = spin(BERTH.x, 0, pose.angle);
    return home.toWorld(pose.x + x, pose.y + BERTH.y, pose.z + z);
  }

  /** Everywhere a vehicle can dock. */
  berths(): Berth[] {
    return this.homes.flatMap((home) =>
      home.pieces.flatMap((piece) => {
        if (!this.shape(piece).berth) return [];
        const pose = this.pose(home, piece);
        // The dock opens along its own +X. A hull faces the other way, nose to the hatch.
        const [ox, , oz] = home.toWorld(pose.x, 0, pose.z);
        const at = this.held(home, pose);
        const heading = Math.atan2(at[0] - ox, at[2] - oz);
        const [sx, sz] = spin(0.1, 0, pose.angle);
        return [
          {
            key: berthKey(home, piece),
            at,
            heading,
            power: home.power,
            charges: () => !piece.uncharged,
            step: home.toWorld(pose.x + sx, pose.y + 0.02, pose.z + sz),
          },
        ];
      }),
    );
  }
  /** Says why a dock cannot come down while something is in it. */
  docked: (berth: string) => boolean = () => false;

  /** How far a ramp has to run from an outer door to meet the ground at a walkable angle. */
  ramp(home: Home, pose: Pose, ground: Pick<Ground, 'heightAt'>): Ramp | 'buried' | 'steep' {
    const y = home.origin[1] + pose.y;
    for (let run = 1; run < LONG_RAMP; run += 0.3) {
      const heights = [-0.7, 0.7].map((across) => {
        const [x, z] = spin(1.5 + run, across, pose.angle);
        const [wx, , wz] = home.toWorld(pose.x + x, 0, pose.z + z);
        return ground.heightAt(wx, wz, y + OVER);
      });
      const [a = null, b = null] = heights;
      if (a === null || b === null) return 'steep';
      if (Math.max(a, b) > y - 0.02) return 'buried';
      const drop = y - Math.min(a, b);
      if (drop <= run * 0.6) return { run, drop };
    }
    return 'steep';
  }

  /** The space in front of an outer door, with all of its ramp when that is a long one. */
  private porch(home: Home, pose: Pose, apron: Rect, depth: number, ground: Ground): Box {
    if (depth) return boxOf(home, pose, apron, -KEEL, DOOR_HEIGHT);
    const ramp = this.ramp(home, pose, ground);
    if (typeof ramp === 'string' || ramp.run <= SHORT_RAMP)
      return boxOf(home, pose, apron, -RAMP_DROP, DOOR_HEIGHT);
    return boxOf(home, pose, { ...apron, x1: apron.x0 + ramp.run }, -ramp.drop, DOOR_HEIGHT);
  }

  /** Is this habitat held dry against the sea? */
  wet(home: Pick<Home, 'pieces'>): boolean {
    return home.pieces.some((piece) => piece.depth > 0 && this.shape(piece).inside);
  }

  /** Records a new module. The caller has already checked and paid for it. */
  add({ home, origin, heading, piece }: Candidate): { home: Home; piece: Piece } {
    let target = home;
    if (!target) {
      const id = Math.max(0, ...this.homes.map((other) => other.id)) + 1;
      target = new Home(id, origin, heading, this.stackSize, this.now);
      target.power.charge = BASE_CELL;
      this.homes.push(target);
    }
    const id = Math.max(0, ...target.pieces.map((other) => other.id)) + 1;
    const built: Piece = { ...piece, id };
    target.pieces = [...target.pieces, built];
    this.measure(target);
    return { home: target, piece: built };
  }

  /**
   * Writes down when everything was built that does not say so yet. What was just built, was built now.
   * A save from before this was kept only knows the order, so that is spread over all the time that
   * was played: the first home a while after the start, and the last not long ago.
   */
  date(hour: number, played: number): void {
    const { undated, homes } = this;
    this.undated = false;
    const order = undated ? homes.map(({ id }) => id).sort((a, b) => a - b) : [];
    for (const home of homes) {
      const from = 0.12 + (0.6 * order.indexOf(home.id)) / Math.max(1, order.length);
      const ids = home.pieces.map(({ id }) => id);
      const last = Math.max(1, ...ids);
      for (const piece of home.pieces)
        piece.since ??= undated
          ? // A home grows fast at first, and a room is added now and then after that.
            Math.floor(hour - played * (1 - from) * (1 - 0.5 * ((piece.id - 1) / last) ** 2))
          : Math.floor(hour);
    }
  }

  // ------------------------------------------------------------------------- Taking apart

  /** Why a module has to stay, or null when it can go. Rooms with people or things in do not. */
  hold(home: Home, piece: Piece, feet: Vec3): string | null {
    const shape = this.shape(piece);
    const module = this.module(piece.module);
    if (home.pieces.some(({ host }) => host === piece.id)) return 'Take out what is inside first.';
    if (piece.shows) return 'Take out what is on show first.';
    if (piece.cells?.some((cell) => cell !== null)) return 'Take the dry cells out first.';
    if (piece.trial) return 'See its experiment through first.';
    if (module.spaces && home.storage.used > home.storage.capacity - module.spaces)
      return 'Empty the lockers first.';
    if (shape.berth && this.docked(berthKey(home, piece)))
      return 'Move the vehicle out of it first.';
    if (!shape.inside) return null;
    const rest = home.pieces.filter(({ id }) => id !== piece.id);
    if (rest.length && !rest.some((other) => this.shape(other).inside))
      return 'Take down what is wired to it first.';
    const stood = this.roomAt([feet[0], feet[1] + 0.2, feet[2]]);
    if (stood?.home !== home) return null;
    if (stood.piece.id === piece.id) return 'You are standing in it.';
    // Whoever is inside has to be able to walk to a door afterwards.
    const without = new Set([piece.id]);
    const open = [stood.piece];
    for (let room = open.pop(); room; room = open.pop()) {
      if (without.has(room.id)) continue;
      if (this.shape(room).door) return null;
      without.add(room.id);
      open.push(...this.neighbours(home, room));
    }
    return 'That is your way out.';
  }

  remove(home: Home, piece: Piece): void {
    home.pieces = home.pieces.filter(({ id }) => id !== piece.id);
    this.measure(home);
    if (!home.pieces.length) this.homes.splice(this.homes.indexOf(home), 1);
  }

  // -------------------------------------------------------------------------------- Power

  /** Sunlight on open ground now, from 0 to 1. Solar leaves make that much of their best. */
  get light(): number {
    return this.sunlight;
  }
  /** The light moved on. What was made in the old light is kept. */
  shine(light: number): void {
    if (light === this.sunlight) return;
    this.sunlight = light;
    for (const home of this.homes)
      if (home.pieces.some((piece) => this.module(piece.module).sunlit)) this.measure(home);
  }

  /** The share of the sunlight over it that comes down to something that lives on it. */
  reached({ depth }: Pick<Piece, 'depth'>): number {
    return Math.exp(-depth / SUN_DEPTH);
  }

  output(piece: Piece): number {
    const { power, sunlit } = this.module(piece.module);
    return sunlit ? power * this.sunlight * this.reached(piece) : power;
  }

  /** Charge that one piece uses each second, as its home runs now. */
  load(home: Home, piece: Piece): number {
    const { power, group, grows } = this.module(piece.module);
    if (power >= 0) return 0;
    // On rations only the air in the rooms is kept going.
    if (home.rationed) return group === 'rooms' ? -power * RATION : 0;
    // Plants keep their lamps, whatever else is turned down for the night.
    return -power * (home.asleep && !grows ? ASLEEP : 1);
  }

  /** Charge made and used each second, for the instruments. */
  flow(home: Home): { readonly made: number; readonly used: number } {
    let made = 0;
    let used = 0;
    for (const piece of home.pieces) {
      made += Math.max(0, this.output(piece));
      used += this.load(home, piece);
    }
    return { made, used };
  }

  /** How good it is to be here. More than two of anything adds nothing. */
  comfort(home: Home): number {
    const kinds = new Map<string, number>();
    for (const { module } of home.pieces) kinds.set(module, (kinds.get(module) ?? 0) + 1);
    let sum = 0;
    for (const [id, count] of kinds) sum += (this.module(id).comfort ?? 0) * Math.min(2, count);
    return sum;
  }

  /** Turn a home down while nobody is near it, or up again. What it has made so far is kept. */
  settleDown(home: Home, asleep: boolean): void {
    if (home.asleep === asleep) return;
    home.asleep = asleep;
    this.measure(home);
  }

  /** Shut down everything but the air, or start it again. */
  ration(home: Home, on: boolean): void {
    if (home.rationed === on) return;
    home.rationed = on;
    this.measure(home);
  }

  /** Every cell there is, and every one still to come, holds this many times its rating. */
  improve(storing: number): void {
    if (storing === this.storing) return;
    this.storing = storing;
    for (const home of this.homes) this.measure(home);
  }

  /** What one piece can hold. */
  holds(piece: Piece): number {
    return this.module(piece.module).cell * this.storing;
  }

  private measure(home: Home): void {
    const modules = home.pieces.map((piece) => this.module(piece.module));
    const cells = modules.reduce((sum, { cell }) => sum + cell, BASE_CELL);
    const { made, used } = this.flow(home);
    home.power.configure(Math.round(cells * this.storing), made - used);
    home.storage.resize(modules.reduce((sum, { spaces }) => sum + spaces, 0));
  }

  // -------------------------------------------------------------------------------- Saves

  capture(): HomeSave[] {
    return this.homes.map((home) => this.save(home));
  }
  save(home: Home): HomeSave {
    const { id, origin, heading, power, storage, pieces, title, sleeps, dim, settled, stood } =
      home;
    return {
      id,
      origin: [...origin],
      heading,
      charge: power.charge,
      storage: storage.capture(),
      pieces: pieces.map((piece) => ({ ...piece })),
      ...(title && { title }),
      ...(sleeps && { sleeps }),
      ...(dim && { dim }),
      ...(settled && { settled }),
      ...(stood && { stood }),
    };
  }

  restore(saved: readonly HomeSave[]): void {
    this.homes.length = 0;
    this.undated = saved.some(({ pieces }) => pieces.some(({ since }) => since === undefined));
    for (const data of saved) {
      const home = this.raise(data);
      if (home) this.homes.push(home);
    }
  }
  private raise(data: HomeSave): Home | null {
    const home = new Home(data.id, data.origin, data.heading, this.stackSize, this.now);
    // A module that no longer exists is left out rather than stopping the whole save.
    const known = data.pieces.filter(({ module }) => this.modules.has(module));
    // So is whatever is fitted to a corner that its room does not have.
    home.pieces = known.filter((piece) => {
      const host = known.find(({ id }) => id === piece.host);
      return !host || this.free(piece) || !!this.corner(host, piece);
    });
    if (!home.pieces.length) return null;
    home.title = data.title ?? '';
    home.sleeps = data.sleeps ?? false;
    home.settled = data.settled ?? null;
    home.dim = data.dim ?? false;
    home.stood = data.stood ?? null;
    this.measure(home);
    home.storage.restore(data.storage);
    home.power.charge = data.charge;
    return home;
  }

  settle(): void {
    for (const home of this.homes) home.power.rebase();
  }

  cost(piece: Pick<Piece, 'module'>): readonly ItemAmount[] {
    return this.module(piece.module).ingredients;
  }
}

function level([x, , z]: Vec3): readonly [number, number] {
  const length = Math.hypot(x, z) || 1;
  return [x / length, z / length];
}

/**
 * The ground as somebody in the open sees it, where a hillside may rise far over their eyes. For
 * whoever has a roof over them, rock up there is still a roof.
 */
function hillside({ eye }: Aim, ground: Ground): Pick<Ground, 'heightAt'> {
  const [x, y, z] = eye;
  if (ground.heightAt(x, z) !== ground.heightAt(x, z, y + OVER)) return ground;
  return {
    heightAt(px, pz, below) {
      const near = ground.heightAt(px, pz, below);
      // Inside a hill there may be nothing at all, or only a cave far below.
      if (near !== null && near > y - LEGS - OVER) return near;
      const top = ground.heightAt(px, pz);
      return top !== null && top < y + LEGS ? top : near;
    },
  };
}

/** How high the floor of a first room goes: clear of the ground, and of the sea or else well under it. */
function floorOver(
  x: number,
  z: number,
  { low, high }: { readonly low: number; readonly high: number },
  { top }: Shape,
  aim: Aim,
  distance: number,
  ground: Ground,
): number {
  const { look } = aim;
  const least = high + FLOOR_CLEARANCE;
  const most = Math.max(least, low + LEGS - 0.05);
  let floor = least;
  const up = look[1] / Math.max(0.2, Math.hypot(look[0], look[2])) - LEVEL;
  // Looking up at a hillside is only looking at where it goes.
  if (up > 0 && meets(aim, ground) === null)
    floor = Math.min(most, least + Math.round(up * distance * 1.6 * 4) / 4);
  const depth = ground.depthAt([x, low + 0.05, z]);
  const surface = low + 0.05 + depth;
  if (depth && floor < surface + FREEBOARD && floor + top + 0.3 >= surface)
    return surface + FREEBOARD;
  return floor;
}

/** Half the width between the slanting panes of a window, this far out along it. */
const paneAt = (x: number): number => Math.min(1.42, 1.38 - 1.14 * (x - 0.4));

/** Metres along the ground to where the player is looking. */
function reachOf(aim: Aim, ground: Ground): number {
  return meets(aim, ground) ?? aim.reach * 0.75;
}
/** The same, or null when there is no ground there within reach. */
function meets({ eye, look, reach }: Aim, ground: Ground): number | null {
  const flat = Math.hypot(look[0], look[2]);
  for (let t = 0.5; t < reach + 4; t += 0.4) {
    const height = ground.heightAt(eye[0] + look[0] * t, eye[2] + look[2] * t, eye[1] + OVER);
    if (height !== null && eye[1] + look[1] * t <= height) return t * flat;
  }
  return null;
}

/**
 * The lowest and highest ground under a module. Where its floor climbs, both are measured as if
 * the floor were level and the ground sank away beneath it. `bed` is the lowest as it lies.
 */
export function heights(
  x: number,
  z: number,
  angle: number,
  foot: Rect,
  ground: Pick<Ground, 'heightAt'>,
  below: number,
  shape: Pick<Shape, 'climb'> = {},
) {
  let low = Infinity;
  let high = -Infinity;
  let bed = Infinity;
  for (let i = 0; i <= 6; i++)
    for (let j = 0; j <= 6; j++) {
      const along = foot.x0 + ((foot.x1 - foot.x0) * i) / 6;
      const [dx, dz] = spin(along, foot.z0 + ((foot.z1 - foot.z0) * j) / 6, angle);
      const y = ground.heightAt(x + dx, z + dz, below);
      if (y === null) return null;
      const under = y - floorAt(shape, along);
      low = Math.min(low, under);
      high = Math.max(high, under);
      bed = Math.min(bed, y);
    }
  return { low, high, bed };
}

interface Box {
  readonly x: number;
  readonly z: number;
  readonly y0: number;
  readonly y1: number;
  readonly halfX: number;
  readonly halfZ: number;
  readonly angle: number;
}

/** The space a module takes up, from `low` to `high` above its floor. */
function boxOf(home: Home, pose: Pose, rect: Rect, low: number, high: number): Box {
  const [dx, dz] = spin((rect.x0 + rect.x1) / 2, (rect.z0 + rect.z1) / 2, pose.angle);
  const [x, y, z] = home.toWorld(pose.x + dx, pose.y, pose.z + dz);
  return {
    x,
    z,
    y0: y + low,
    y1: y + high,
    // Joined modules share a face, which is not an overlap.
    halfX: (rect.x1 - rect.x0) / 2 - 0.06,
    halfZ: (rect.z1 - rect.z0) / 2 - 0.06,
    angle: home.heading + pose.angle,
  };
}

/** Separating axes for two turned boxes that stand upright. */
function overlaps(a: Box, b: Box): boolean {
  if (a.y0 >= b.y1 || b.y0 >= a.y1) return false;
  if (Math.hypot(a.x - b.x, a.z - b.z) > 12) return false;
  for (const angle of [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]) {
    const [ax, az] = spin(1, 0, angle);
    const extent = ({ halfX, halfZ, angle: own }: Box) => {
      const [ux, uz] = spin(1, 0, own);
      const [vx, vz] = spin(0, 1, own);
      return halfX * Math.abs(ux * ax + uz * az) + halfZ * Math.abs(vx * ax + vz * az);
    };
    if (Math.abs((b.x - a.x) * ax + (b.z - a.z) * az) >= extent(a) + extent(b)) return false;
  }
  return true;
}

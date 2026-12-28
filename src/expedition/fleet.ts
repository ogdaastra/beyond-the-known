import type { Color, Quaternion, Vector3 } from 'three';
import { z } from 'zod';
import type { ItemAmount, ItemDefinition, Vec3, VehicleDefinition } from '../contracts';
import { craftClass } from './crafts';
import { Growth, growthSchema } from './fouling/growth';
import { Inventory, type Slot, type StackSize, slotSchema } from './inventory';
import { Livery, liverySchema } from './livery/livery';
import { FLOAT, type Traits } from './manta';
import { Reserve } from './reserve';
import { Life, lifeSchema, type Remnant } from './stirring/life';

export const FLEET_LIMIT = 6;
/** Charge from the film on the wings each second, while it floats. */
const FILM = 0.08;
/** Half the hull's length, span and height, in metres. */
export const HULL = { long: 2.3, wide: 2.4, high: 0.75 } as const;
/** Water under the middle of the hull when it is launched. */
export const DRAUGHT = 1.3;
const AHEAD = 5.4;

type Writable<T> = { -readonly [K in keyof T]: T[K] };
export const vesselSchema = z.object({
  id: z.number().int().min(1),
  vehicle: z.string(),
  position: z.tuple([z.number(), z.number(), z.number()]),
  heading: z.number(),
  hull: z.number().min(0).max(1),
  charge: z.number().min(0),
  cargo: z.array(slotSchema).max(200),
  bays: z.array(slotSchema).max(20),
  /** The player was at the controls. */
  piloted: z.boolean().default(false),
  lights: z.boolean().default(true),
  /** How open its worst seam is, from 0 to 1. */
  leak: z.number().min(0).max(1).default(0),
  /** Pitch and roll, in radians, of something that stands as the ground lies. */
  tilt: z.tuple([z.number(), z.number()]).default([0, 0]),
  /** The player was on their feet in its cabin: here, in its own frame, and facing this way. */
  aboard: z
    .object({ feet: z.tuple([z.number(), z.number(), z.number()]), yaw: z.number() })
    .nullable()
    .default(null),
  /** The heading that it is keeping to by itself. */
  course: z.number().nullable().default(null),
  /** A smaller craft held in its cradle, and the charge in that. */
  cradle: z
    .object({ item: z.string(), charge: z.number().min(0) })
    .nullable()
    .default(null),
  /** The light in its cabin. */
  lit: z.boolean().default(true),
  /** Stages finished, of a vessel that is built in more than one, and how far the next has come. */
  stage: z.number().int().min(1).max(4).default(1),
  rising: z.number().min(0).max(1).default(0),
  /** The breakers as somebody left them, and the handle that drops them all. */
  circuits: z
    .object({ drive: z.boolean(), pumps: z.boolean(), house: z.boolean(), bay: z.boolean() })
    .default({ drive: true, pumps: true, house: true, bay: true }),
  stopped: z.boolean().default(false),
  /** Where its anchor lies on the bottom. */
  anchor: z.tuple([z.number(), z.number(), z.number()]).nullable().default(null),
  /** How open each of its seams is, and metres of water on its floors. */
  leaks: z.array(z.number().min(0).max(1)).max(12).default([]),
  bilge: z.number().min(0).max(3).default(0),
  /** What somebody has put up in it, by the place it stands in. */
  decor: z.array(z.string().nullable()).max(40).default([]),
  /** The vehicle in its bay, by number. */
  held: z.number().int().nullable().default(null),
  /** Its engines as they were left, from -1 to 1, and the depth it keeps along with its course. */
  lever: z.number().min(-1).max(1).default(0),
  keeps: z.number().min(0).default(0),
  /** What has settled in it by now. Left out, it is as it was built. */
  life: lifeSchema.optional(),
  /** Its paint and its name. Left out, it is as the yard sent it. */
  livery: liverySchema.optional(),
  /** What the sea has left on it. Left out, it is clean. */
  growth: growthSchema.optional(),
  /** What is stuck to its drill. At 1 that does not turn any more. */
  gunk: z.number().min(0).max(1).default(0),
});
export type VesselSave = z.infer<typeof vesselSchema>;

export interface VesselTraits extends Traits {
  readonly cell: number;
  readonly spaces: number;
  readonly lightMetres: number;
  /** 0 without a sounder. */
  readonly sonarMetres: number;
  /** Its pilot can scan from the seat. */
  readonly scans: boolean;
  /** How well wheels hold, and what the film on the roof makes of daylight. 1 is as built. */
  readonly grip: number;
  readonly film: number;
  /** How fast its arm goes through rock, and how hard its jets push. 1 is as built. */
  readonly cutting: number;
  readonly thrust: number;
}

/** What a hull can do with nothing fitted. */
const stock = (definition: VehicleDefinition): Writable<VesselTraits> => {
  const { depth, speed, drain, cell, spaces, lightMetres } = definition;
  return {
    depth,
    speed,
    drain,
    cell,
    spaces,
    lightMetres,
    noise: 1,
    wear: 1,
    sonarMetres: 0,
    scans: false,
    grip: 1,
    film: craftClass(definition.craft).film,
    cutting: 1,
    thrust: 1,
  };
};

/** Somewhere a vessel is held, with its nose to a hatch. */
export interface Berth {
  readonly key: string;
  readonly at: Vec3;
  /** The vessel's own heading while it is held, towards the hatch. */
  readonly heading: number;
  readonly power: Reserve;
  /** Whether it charges what it holds. Left out, it always does. */
  readonly charges?: () => boolean;
  /** Just inside the hatch, at floor level. */
  readonly step: Vec3;
  /** The way out into open water, for a berth that is not left astern. */
  readonly out?: Vec3;
  /**
   * For a berth aboard something that moves: how it lies, which way is out at this moment, and who
   * takes in the pilot of whatever it has caught. All of it is rewritten as it goes.
   */
  readonly afloat?: {
    /** The middle of what is held, as it is drawn this frame. */
    readonly seen: Vector3;
    readonly turn: Quaternion;
    /** The light of the lamps over it, on top of what there is outside. */
    readonly lamps: Color;
    /** It is being called in, has just been caught, or is let go. */
    hail(vessel: Vessel): void;
    caught(vessel: Vessel): void;
    /** Its pilot is out of the seat, and whoever this is looks after them from here. */
    welcome(vessel: Vessel): void;
  };
}

/** The same number from 0 to 1 for the same place. */
const lot = (n: number) => {
  const wide = Math.sin(n * 12.9898) * 43758.5453;
  return wide - Math.floor(wide);
};

/** One vehicle: where it is, what state it is in and what is aboard. */
export class Vessel {
  readonly position: [number, number, number];
  heading: number;
  /** 0 to 1. */
  hull = 1;
  /** How open its worst seam is. 0 is tight. */
  leak = 0;
  readonly power: Reserve;
  readonly cargo: Inventory;
  readonly bays: Inventory;
  traits: VesselTraits;
  piloted = false;
  lights = true;
  berth: Berth | null = null;
  /** Pitch and roll. Only what stands on the ground has any while nobody is aboard. */
  readonly tilt: [number, number] = [0, 0];
  aboard: { readonly feet: Vec3; readonly yaw: number } | null = null;
  course: number | null = null;
  cradle: { readonly item: string; readonly charge: number } | null = null;
  lit = true;
  /** For one that is built in stages, those that are finished, and how far the next has come. */
  stage = 1;
  rising = 0;
  readonly circuits = { drive: true, pumps: true, house: true, bay: true };
  stopped = false;
  anchor: Vec3 | null = null;
  readonly leaks: number[] = [];
  bilge = 0;
  readonly decor: (string | null)[] = [];
  /** The number of the vehicle in its bay. */
  held: number | null = null;
  lever = 0;
  /** Metres of water over its deck that it keeps along with its course. */
  keeps = 0;
  /** What is stuck to its drill, 0 to 1. */
  gunk = 0;
  /** What its claw holds on the way to the hold. There is always room kept for it. */
  claw: readonly ItemAmount[] = [];
  /** What is becoming of it. Only a hull that is out in the sea by itself has any. */
  readonly life: Life | null;
  /** Its paint and what it is called. Only that same hull takes any. */
  readonly livery: Livery | null;
  /** What grows on it, out there. */
  readonly growth: Growth | null;

  constructor(
    readonly id: number,
    readonly definition: VehicleDefinition,
    position: Vec3,
    heading: number,
    private readonly stackSize: StackSize,
    now: () => number,
  ) {
    this.position = [...position];
    this.heading = heading;
    this.power = new Reserve(definition.cell, 0, now);
    this.cargo = new Inventory(definition.spaces, stackSize);
    // One module to a bay, whatever pile it came from.
    this.bays = new Inventory(definition.bays, () => 1);
    this.traits = stock(definition);
    const [x, , z] = position;
    this.life = definition.craft === 'manta' ? new Life(lot(id + x * 0.71 + z * 1.37)) : null;
    this.livery = definition.craft === 'manta' ? new Livery() : null;
    this.growth = definition.craft === 'manta' ? new Growth() : null;
  }

  /** What somebody has called it, or else what it is. It goes after "the" in any sentence. */
  get name(): string {
    return this.livery?.title.replace(/^the (?=\S)/i, '') || this.definition.name;
  }
  get craft(): string {
    return this.definition.craft;
  }
  /** Its hold, under the name that every other place to keep things uses. */
  get storage(): Inventory {
    return this.cargo;
  }
  get charge(): number {
    return this.power.charge / this.power.capacity;
  }
  /** The hold as it will be with what is in the claw. Asking for it changes nothing. */
  get stowed(): Slot[] {
    const slots = this.cargo.capture();
    if (!this.claw.length) return slots;
    const hold = new Inventory(slots.length, this.stackSize);
    hold.restore(slots);
    hold.add(this.claw);
    return hold.capture();
  }
  /** The hull no longer holds. Only its tanks still work. */
  get broken(): boolean {
    return this.hull <= 0;
  }
}

/** Charge a second from the film on a rover's roof in full daylight, and by night or in the dark. */
const RAYS = 0.11;
const DIM = 0.08;
/** The sea takes the light away: the share of it that is left at a height below the surface. */
const left = (height: number) => (height < -2 ? Math.exp(0.09 * (height + 2)) : 1);
export const rays = ({ film }: Pick<VesselTraits, 'film'>, light: number, height = 0): number =>
  RAYS * film * Math.max(DIM, light) * left(height);
/** The least a rover keeps for itself before it charges what is in its cradle. */
export const SPARE = 0.15;

/** Where a new vehicle would go, and why it cannot. */
export interface Launch {
  readonly definition: VehicleDefinition;
  readonly at: Vec3;
  readonly heading: number;
  /** Pitch and roll, for something that stands on the ground. */
  readonly tilt?: readonly [pitch: number, roll: number];
  readonly problem: string | null;
}

/** What the slipway can find out about the water in front of the player. */
export interface Waters {
  heightAt(x: number, z: number, below?: number): number | null;
  /** Metres of open sea above a point, or 0. */
  depthAt(position: Vec3): number;
  /** Something solid, other than the ground, stands inside this turned box. */
  blocked(centre: Vec3, half: Vec3, angle: number): boolean;
}

/** The highest ground under a hull that lies here, or null while any of it is not mapped. */
export function bedUnder(
  x: number,
  z: number,
  heading: number,
  waters: Pick<Waters, 'heightAt'>,
  below?: number,
): number | null {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  let highest = -Infinity;
  for (const along of [-1, -0.5, 0, 0.5, 1])
    for (const side of [-1, 0, 1]) {
      const fore = along * HULL.long;
      const wide = side * HULL.wide;
      const bed = waters.heightAt(x - sin * fore + cos * wide, z - cos * fore - sin * wide, below);
      if (bed === null) return null;
      highest = Math.max(highest, bed);
    }
  return highest;
}

/** Every vehicle the player has built, and the rules for fitting them out. No scene state. */
export class Fleet {
  readonly vessels: Vessel[] = [];
  /** What got away from a hull that was lost, for as long as it has no other. */
  remnant: Remnant | null = null;
  /** Set by whoever knows where the docks are. */
  berths: () => readonly Berth[] = () => [];

  constructor(
    private readonly definitions: ReadonlyMap<string, VehicleDefinition>,
    private readonly items: ReadonlyMap<string, ItemDefinition>,
    private readonly stackSize: StackSize,
    private readonly now: () => number,
  ) {}

  get piloted(): Vessel | null {
    return this.vessels.find((vessel) => vessel.piloted) ?? null;
  }
  of(craft: string): Vessel[] {
    return this.vessels.filter((vessel) => vessel.craft === craft);
  }

  /** Straight ahead of the player, level, with its nose pointing the way they face. */
  propose(
    definition: VehicleDefinition,
    { eye, look }: { readonly eye: Vec3; readonly look: Vec3 },
    waters: Waters,
  ): Launch {
    const flat = Math.hypot(look[0], look[2]) || 1;
    const x = eye[0] + (look[0] / flat) * AHEAD;
    const z = eye[2] + (look[2] / flat) * AHEAD;
    const heading = Math.atan2(-look[0], -look[2]);
    // It floats when launched from the shore, and otherwise waits level with the diver.
    const depth = waters.depthAt([x, -FLOAT, z]);
    const wanted = Math.min(-FLOAT, eye[1] + Math.max(-0.5, Math.min(0.5, look[1])) * AHEAD);
    const bed = bedUnder(x, z, heading, waters, eye[1] + 3);
    const y = Math.max((bed ?? -Infinity) + DRAUGHT, wanted);
    const at: Vec3 = [x, y, z];
    const near = (other: Vessel) =>
      Math.hypot(other.position[0] - x, other.position[1] - y, other.position[2] - z);
    const problem =
      this.vessels.length >= FLEET_LIMIT
        ? 'Take one of your vehicles apart first.'
        : bed === null
          ? 'Go closer. The water there is not mapped yet.'
          : depth === 0 || y > -FLOAT + 0.02
            ? 'It needs deep water. Face the open sea.'
            : this.vessels.some((other) => near(other) < 5.4)
              ? 'Another vehicle is in the way.'
              : waters.blocked(at, [HULL.wide, HULL.high, HULL.long], heading)
                ? 'Something solid is in the way.'
                : null;
    return { definition, at, heading, problem };
  }

  launch({ definition, at, heading, tilt }: Launch): Vessel {
    const id = Math.max(0, ...this.vessels.map((vessel) => vessel.id)) + 1;
    const vessel = new Vessel(id, definition, at, heading, this.stackSize, this.now);
    if (tilt) vessel.tilt.splice(0, 2, ...tilt);
    this.vessels.push(vessel);
    this.settle(vessel);
    return vessel;
  }

  /** Why it has to stay whole, or null. */
  hold(vessel: Vessel): string | null {
    return vessel.piloted
      ? 'You are at its controls.'
      : vessel.aboard
        ? 'You are aboard it.'
        : vessel.stage > 1
          ? 'It has grown too large to take apart.'
          : vessel.held !== null
            ? 'Launch what is in its bay first.'
            : vessel.cradle
              ? 'Take what is in its cradle first.'
              : vessel.cargo.used
                ? 'Empty its hold first.'
                : vessel.bays.used
                  ? 'Take its modules out first.'
                  : null;
  }
  /** Whatever lived in a hull leaves it, and stays with whoever flew it. */
  lose({ life }: Vessel): void {
    const left = life?.flee();
    if (left && left.company >= (this.remnant?.company ?? 0)) this.remnant = left;
  }
  /** It goes over into the next one that they lay a hand on. Returns whether there was any. */
  settleIn({ life, broken }: Vessel): boolean {
    if (!life || broken || !this.remnant) return false;
    life.take(this.remnant);
    this.remnant = null;
    return true;
  }
  remove(vessel: Vessel): void {
    this.lose(vessel);
    this.vessels.splice(this.vessels.indexOf(vessel), 1);
  }

  // ----------------------------------------------------------------------------- Modules

  fits(vessel: Vessel, item: string): boolean {
    return this.items.get(item)?.fits?.vehicle === vessel.definition.craft;
  }

  /** Move a module from the pack to a bay. Returns why it cannot, or null when it is in. */
  fit(vessel: Vessel, pack: Inventory, index: number): string | null {
    const item = pack.at(index)?.item ?? '';
    if (!this.fits(vessel, item)) return 'That is not made for this vehicle.';
    if (vessel.bays.count(item)) return 'One of those is already fitted.';
    if (!vessel.bays.room(item)) return 'Every bay is in use.';
    pack.transfer(index, vessel.bays, 1);
    this.measure(vessel);
    return null;
  }

  /** Back to the pack. What it carried has to fit without it. */
  unfit(vessel: Vessel, pack: Inventory, index: number): string | null {
    const slot = vessel.bays.at(index);
    if (!slot) return 'That bay is empty.';
    if (!pack.room(slot.item)) return 'Clear some space in the pack first.';
    vessel.bays.takeFrom(index);
    if (!this.measure(vessel)) {
      vessel.bays.add([{ item: slot.item, count: 1 }]);
      this.measure(vessel);
      return 'The hold is too full to lose its extra spaces.';
    }
    pack.add([{ item: slot.item, count: 1 }]);
    return null;
  }

  /** Work out what the hull can do now. False, and no change, when its cargo no longer fits. */
  private measure(vessel: Vessel, regardless = false): boolean {
    const { definition } = vessel;
    const total = stock(definition);
    for (const slot of vessel.bays.contents()) {
      const effects = this.items.get(slot?.item ?? '')?.fits?.effects;
      if (!effects) continue;
      total.depth += effects.depthMetres ?? 0;
      total.speed *= effects.speed ?? 1;
      total.drain *= effects.drain ?? 1;
      total.noise *= effects.noise ?? 1;
      total.wear *= effects.wear ?? 1;
      total.cell += effects.cell ?? 0;
      total.spaces += effects.spaces ?? 0;
      total.lightMetres += effects.lightMetres ?? 0;
      total.grip *= effects.grip ?? 1;
      total.film *= effects.film ?? 1;
      total.cutting *= effects.cutting ?? 1;
      total.thrust *= effects.thrust ?? 1;
      total.sonarMetres = Math.max(total.sonarMetres, effects.sonarMetres ?? 0);
      total.scans ||= !!effects.scans;
    }
    if (!vessel.cargo.resize(total.spaces) && !regardless) return false;
    vessel.traits = total;
    this.settle(vessel);
    return true;
  }

  /** Call when a vessel comes to rest: which dock holds it, and what charges it there. */
  settle(vessel: Vessel): void {
    // Somebody else feeds the cell of anything with a cabin.
    if (craftClass(vessel.craft).cabin) {
      vessel.power.configure(vessel.traits.cell, 0);
      return;
    }
    const [x, y, z] = vessel.position;
    vessel.berth =
      this.berths().find(({ at }) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < 0.8) ?? null;
    const afloat = !vessel.berth && y > -FLOAT - 0.4;
    vessel.power.configure(vessel.traits.cell, afloat ? FILM : 0);
  }
  /** Time went by unseen, in this much daylight. Whatever stood in a dock is not counted here. */
  pass(seconds: number, light: number): void {
    for (const vessel of this.vessels) {
      if (!craftClass(vessel.craft).cabin) continue;
      vessel.power.charge += rays(vessel.traits, light, vessel.position[1]) * seconds;
      if (vessel.cradle && vessel.charge > SPARE) vessel.cradle = { ...vessel.cradle, charge: 1 };
    }
  }
  /** A dock was built or taken away. */
  moor(): void {
    for (const vessel of this.vessels) if (!vessel.piloted) this.settle(vessel);
  }
  /** Is this berth free for another vessel? */
  free(berth: Berth, except?: Vessel): boolean {
    return !this.vessels.some(
      (vessel) =>
        vessel !== except &&
        Math.hypot(
          vessel.position[0] - berth.at[0],
          vessel.position[1] - berth.at[1],
          vessel.position[2] - berth.at[2],
        ) < 4.4,
    );
  }

  // -------------------------------------------------------------------------------- Saves

  capture(): VesselSave[] {
    return this.vessels.map((vessel) => ({
      id: vessel.id,
      vehicle: vessel.definition.id,
      position: [...vessel.position],
      heading: vessel.heading,
      hull: vessel.hull,
      charge: vessel.power.charge,
      // A block that is still in the air when the game is saved is not lost with it.
      cargo: vessel.stowed,
      bays: vessel.bays.capture(),
      piloted: vessel.piloted,
      lights: vessel.lights,
      leak: vessel.leak,
      tilt: [...vessel.tilt],
      aboard: vessel.aboard && { feet: [...vessel.aboard.feet], yaw: vessel.aboard.yaw },
      course: vessel.course,
      cradle: vessel.cradle && { ...vessel.cradle },
      lit: vessel.lit,
      stage: vessel.stage,
      rising: vessel.rising,
      circuits: { ...vessel.circuits },
      stopped: vessel.stopped,
      anchor: vessel.anchor && [...vessel.anchor],
      leaks: [...vessel.leaks],
      bilge: vessel.bilge,
      decor: [...vessel.decor],
      held: vessel.held,
      lever: vessel.lever,
      keeps: vessel.keeps,
      gunk: vessel.gunk,
      ...((vessel.life?.company || vessel.life?.scrapes.length) && {
        life: vessel.life.capture(),
      }),
      ...(vessel.livery && !vessel.livery.plain && { livery: vessel.livery.capture() }),
      ...(vessel.growth?.age && { growth: vessel.growth.capture() }),
    }));
  }

  restore(saved: readonly VesselSave[], remnant: Remnant | null = null): void {
    this.vessels.length = 0;
    this.remnant = remnant;
    for (const data of saved) {
      const definition = this.definitions.get(data.vehicle);
      if (!definition) continue;
      const { id, position, heading } = data;
      const vessel = new Vessel(id, definition, position, heading, this.stackSize, this.now);
      vessel.bays.restore(data.bays, definition.bays);
      // A later version can give a hull fewer spaces. Nothing aboard is lost for it.
      vessel.cargo.restore(data.cargo, data.cargo.length);
      this.measure(vessel, true);
      vessel.hull = data.hull;
      vessel.power.charge = data.charge;
      vessel.piloted = data.piloted && !this.piloted;
      vessel.lights = data.lights;
      vessel.leak = data.leak;
      vessel.tilt.splice(0, 2, ...data.tilt);
      vessel.aboard = vessel.piloted ? null : data.aboard;
      vessel.course = data.course;
      vessel.cradle = data.cradle;
      vessel.lit = data.lit;
      const { stage, rising, stopped, anchor, bilge, held, lever, keeps, gunk } = data;
      Object.assign(vessel, { stage, rising, stopped, anchor, bilge, held, lever, keeps, gunk });
      Object.assign(vessel.circuits, data.circuits);
      vessel.leaks.push(...data.leaks);
      vessel.decor.push(...data.decor);
      if (data.life) vessel.life?.restore(data.life);
      if (data.livery) vessel.livery?.restore(data.livery);
      if (data.growth) vessel.growth?.restore(data.growth);
      this.vessels.push(vessel);
    }
  }

  rebase(): void {
    for (const { power } of this.vessels) power.rebase();
  }
}

import { z } from 'zod';
import {
  itemId,
  recipeId,
  vehicleId,
  type ContentBundle,
  type EquipmentSlot,
  type ExperimentDefinition,
  type FragmentPiece,
  type FragmentSiteDefinition,
  type GameEventMap,
  type GameServices,
  type ItemAmount,
  type ItemDefinition,
  type ItemEffects,
  type ModuleDefinition,
  type RecipeDefinition,
  type SalvageDefinition,
  type SalvagePart,
  type SaveSectionProvider,
  type ToolNeed,
  type VehicleDefinition,
} from '../contracts';
import { cellsSchema, emptyBays, feeds, isFull, percent, topUp, type Cells } from './charger';
import type { Darkroom } from './darkroom';
import { Fleet, vesselSchema } from './fleet';
import { Habitats, homeSchema, type KeepOut } from './habitats';
import { Inventory, slotSchema, type Slot, type Stack } from './inventory';
import type { KitPage } from './kit-parts';
import type { Plate } from './printer';
import { oldPlans } from './old-plans';
import { Reserve } from './reserve';
import { remnantSchema } from './stirring/life';
import { Survival } from './survival';

const NONE = 'No dry cell in your pack.';
const SPENT = 'Every dry cell in your pack is empty. Put them in a charger.';
const NO_SPACE = 'Your pack has no room for the dry cell.';
const NO_ROOM = 'Make room in your pack for the used dry cell first.';

const PACK_SLOTS = 16;
const LOCKER_SLOTS = 24;

const saveSchema = z.object({
  pack: z.array(slotSchema).max(200),
  locker: z.array(slotSchema).max(200),
  worn: z.record(z.string(), z.string()),
  handled: z.array(z.string()),
  learned: z.array(z.string()),
  surveyed: z.array(z.string()),
  /** Gathering site key to the playtime at which it can be worked again. */
  resting: z.record(z.string(), z.number()),
  charge: z.number().min(0),
  tracked: z.string().nullable(),
  /** Wreck fixtures already recovered, as `<wreck id>:<part>`. */
  opened: z.array(z.string()).default([]),
  /** Pieces already taken from sites that come away a piece at a time. */
  broken: z.record(z.string(), z.number().int().min(1)).default({}),
  /** Charge in the handheld drive, 0 to 1. */
  drive: z.number().min(0).max(1).default(1),
  /** Charge in the tool in the hand. Left out, it is full, as in saves from before it had any. */
  tool: z.number().min(0).max(1).optional(),
  /** Batteries in the charger of the craft, bay by bay. */
  charger: cellsSchema.optional(),
  habitats: z.array(homeSchema).max(40).default([]),
  fleet: z.array(vesselSchema).max(20).default([]),
  /** What got away from the last hull that was lost. */
  remnant: remnantSchema.optional(),
  /** The home the suit is pointing to, by its number. 0 is the survey craft. */
  guide: z.number().int().min(0).optional(),
  /** Materials studied in a laboratory, and how thoroughly. */
  studied: z.record(z.string(), z.number().int().min(1).max(2)).optional(),
  /** Experiments that a laboratory at home has finished. */
  tested: z.array(z.string()).max(200).optional(),
  /** Broken pieces scanned, as `<site id>:<piece>`. Saves without it are from before there were any. */
  scanned: z.array(z.string()).optional(),
  /** Pieces that count for a plan because of the data plates that were read back then. */
  credited: z.record(z.string(), z.number().int().min(1)).optional(),
});
export type ExpeditionSave = z.infer<typeof saveSchema>;

/** Somewhere to make things: its own storage is searched along with the pack. */
export interface Bench {
  readonly name: string;
  readonly storage: Inventory;
  readonly power: Reserve;
  /** A bench with recipes of its own. */
  readonly station?: RecipeDefinition['station'];
  /** What is done here, for the tab. `Make` when absent. */
  readonly verb?: string;
  /** Draws its own page in place of a list of recipes. */
  readonly page?: KitPage;
  /** What stands beside its name, in place of the charge that is left for making things. */
  readonly beside?: string;
  /** Where what is made is put down, at a bench that is no fabricator. */
  readonly serves?: Plate;
}

export interface Ingredient extends ItemAmount {
  readonly held: number;
}

export type CraftBlock = 'materials' | 'power' | 'room';

export interface RecipeState {
  readonly recipe: RecipeDefinition;
  readonly result: ItemDefinition;
  readonly ingredients: readonly Ingredient[];
  readonly blocked: CraftBlock | null;
}

/** Anything that has to be found out before it can be made: a recipe or a whole vehicle. */
export type Plan = Pick<
  RecipeDefinition | VehicleDefinition,
  'id' | 'unlock' | 'fragments' | 'ingredients' | 'deprecated'
>;

/** A tool for the hand, and where it is: a slot of the pack, or null for the hand itself. */
interface HandTool {
  readonly tool: ItemDefinition;
  readonly index: number | null;
  /** What is left in its battery, or null when it needs none. */
  readonly charge: number | null;
}

const partKey = (place: { readonly id: string }, part: string) => `${place.id}:${part}`;

type Bus = Pick<GameServices['bus'], 'emit'>;

const neutral = {
  packSlots: 0,
  airCapacity: 1,
  swimSpeed: 1,
  runSpeed: 1,
  gatherSpeed: 1,
  toolTier: 0,
  lampMetres: 0,
  driveSpeed: 0,
  driveSeconds: 0,
  cutSeconds: 0,
  driveHandling: 0,
  buildMetres: 0,
  insulation: 1,
  ratedMetres: 0,
  shielding: 0,
  quiet: 1,
  sampling: 0,
  containment: 0,
  glideSpeed: 0,
};
export type Loadout = Readonly<Record<keyof ItemEffects, number>>;

/** What the explorer carries, wears and knows how to make. Holds no scene or page state. */
export class Expedition {
  readonly items: ReadonlyMap<string, ItemDefinition>;
  readonly recipes: ReadonlyMap<string, RecipeDefinition>;
  readonly vehicles: ReadonlyMap<string, VehicleDefinition>;
  readonly experiments: ReadonlyMap<string, ExperimentDefinition>;
  /** The broken pieces that there are of each plan. */
  private readonly pieces = new Map<string, string[]>();
  readonly scanned = new Set<string>();
  private readonly credited = new Map<string, number>();
  readonly pack: Inventory;
  /** Told of whatever they throw out, by whoever lets it lie somewhere. */
  letGo: ((what: Stack) => void) | null = null;
  readonly craft: Bench;
  readonly worn = new Map<EquipmentSlot, string>();
  /** What they wear for their hands, but do not have in them now: it is on the belt. */
  private readonly away = new Set<'hand' | 'drive'>();
  /** In both hands in place of all that: the camera, or a print on its way to a wall. */
  private both: 'snapper' | 'print' | null = null;
  /** What was away already when they emptied their hands. */
  private before: readonly ('hand' | 'drive')[] = [];
  readonly handled = new Set<string>();
  readonly learned = new Set<string>();
  readonly surveyed = new Set<string>();
  readonly resting = new Map<string, number>();
  readonly opened = new Set<string>();
  /** Materials studied in a laboratory: 1 finds more of it, 2 lets its sites recover sooner. */
  readonly studied = new Map<string, number>();
  /** Experiments that came to an end. What each of them gave is part of the loadout. */
  readonly tested = new Set<string>();
  /** Gathering site key to how many pieces are gone. A finished site rests instead. */
  readonly broken = new Map<string, number>();
  /** Everything built, and the rules for building more. */
  readonly habitats: Habitats;
  /** Every vehicle built, and the rules for fitting them out. */
  readonly fleet: Fleet;
  /** How the explorer is bearing up, and the rules of the chosen mode. */
  readonly survival = new Survival(() => this.loadout);
  /** Charge in the battery of whatever is worn and runs on one, by where it is worn. */
  private readonly cells = new Map<EquipmentSlot, number>();
  /** Their hands have a battery out of its slot. This is where the next one goes, and its charge. */
  private fitting: { readonly slot: EquipmentSlot; readonly charge: number } | null = null;
  /** What is put into the charger of the craft, bay by bay. */
  charger: Cells = emptyBays;
  tracked: string | null = null;
  /** The home the suit is pointing to, by its number. 0 is the survey craft. */
  guide: number | null = null;
  loadout: Loadout = neutral;

  constructor(
    bundle: Pick<
      ContentBundle,
      'items' | 'recipes' | 'experiments' | 'fragments' | 'modules' | 'vehicles'
    >,
    private readonly bus: Bus,
    private readonly now: () => number,
    keepOuts: readonly KeepOut[] = [],
  ) {
    const usable = <T extends { id: string; deprecated?: boolean | undefined }>(
      list: readonly T[] = [],
    ) => new Map(list.map((entry) => [entry.id, entry]));
    this.items = usable(bundle.items);
    this.recipes = usable(bundle.recipes);
    this.vehicles = usable(bundle.vehicles);
    this.experiments = usable(bundle.experiments);
    for (const site of bundle.fragments ?? [])
      for (const { piece, blueprint } of site.pieces)
        if (blueprint)
          this.pieces.set(blueprint, [...(this.pieces.get(blueprint) ?? []), partKey(site, piece)]);
    this.pack = new Inventory(PACK_SLOTS, this.stackSize);
    this.craft = {
      name: 'Survey craft',
      storage: new Inventory(LOCKER_SLOTS, this.stackSize),
      power: new Reserve(40, 0.2, now),
    };
    this.habitats = new Habitats(bundle.modules ?? [], this.stackSize, now, keepOuts);
    this.fleet = new Fleet(this.vehicles, this.items, this.stackSize, now);
    this.fleet.berths = () => this.habitats.berths();
    this.habitats.docked = (key) => this.fleet.vessels.some(({ berth }) => berth?.key === key);
  }

  /** Charge in whichever handheld drive is fitted. */
  get drive(): number {
    return this.cells.get('drive') ?? 1;
  }
  set drive(charge: number) {
    this.cells.set('drive', charge);
  }

  /** Whether an item has a battery inside that can run down. */
  runsOnCell(item: string): boolean {
    const effects = this.items.get(item)?.equipment?.effects;
    return !!(effects?.driveSeconds ?? effects?.cutSeconds);
  }
  /** What is left in the battery of that slot, and in the one that is on its way in. */
  private cellIn(slot: EquipmentSlot): number {
    return this.fitting?.slot === slot ? this.fitting.charge : (this.cells.get(slot) ?? 1);
  }
  /** What is worn there, as it would lie in the pack. */
  wornAt(slot: EquipmentSlot): Stack | null {
    const item = this.worn.get(slot);
    return item ? this.withCell(slot, item) : null;
  }
  /** How full a battery is, or the one inside a thing. Null for whatever has none. */
  chargeOf({ item, charge = 1 }: Stack): number | null {
    return item === this.cellItem || this.runsOnCell(item) ? charge : null;
  }
  /** One item, along with what is left in the battery that is worn in that place. */
  private withCell(slot: EquipmentSlot, item: string): Stack {
    return {
      item,
      count: 1,
      ...(this.runsOnCell(item) && { charge: this.cellIn(slot) }),
    };
  }

  /** The battery that everything takes. */
  get cellItem(): string {
    for (const { id, use } of this.items.values()) if (use?.charge) return id;
    return '';
  }
  /** The fullest battery in the pack, or null. */
  bestCell(): { readonly index: number; readonly charge: number } | null {
    return this.pack.pickOne(this.cellItem, 'fullest');
  }
  /**
   * Take the battery out of something worn, put it into the pack as it is, and take up the fullest
   * one from there. Says why it cannot. `insert` ends the job.
   */
  eject(slot: EquipmentSlot): string | null {
    this.insert();
    const { pack, cellItem: item } = this;
    const worn = this.worn.get(slot);
    if (!worn || !this.runsOnCell(worn)) return 'Nothing there runs on a dry cell.';
    const spare = this.bestCell();
    const charge = this.cells.get(slot) ?? 1;
    const refusal = this.pointless(worn, charge);
    if (!spare || refusal) return refusal;
    const before = pack.capture();
    pack.takeFrom(spare.index, 1);
    if (!pack.add([{ item, count: 1, charge }])) {
      pack.restore(before, before.length);
      return NO_ROOM;
    }
    this.fitting = { slot, charge: spare.charge };
    this.cells.set(slot, 0);
    return null;
  }
  /** Why no battery in the pack would do something with this charge any good, or null. */
  pointless(item: string, charge: number): string | null {
    const spare = this.bestCell();
    if (!spare) return NONE;
    if (charge > 0.95) return `The ${this.name(item).toLowerCase()} is already charged.`;
    if (spare.charge < 0.01) return SPENT;
    return spare.charge > charge + 0.02
      ? null
      : 'None of your dry cells has more charge than that.';
  }
  /** The battery in the hand goes in. */
  insert(): void {
    if (!this.fitting) return;
    const { slot, charge } = this.fitting;
    this.cells.set(slot, charge);
    this.fitting = null;
    // Work that waited for it can be offered again.
    if (slot === 'hand') this.bus.emit('loadout:changed', { restored: false });
  }
  /** Give up to `most` of the fullest battery in the pack to something large, or say why not. */
  drain(most: number): number | string {
    const { pack, cellItem: item } = this;
    const spare = this.bestCell();
    if (!spare) return NONE;
    if (spare.charge < 0.01) return SPENT;
    const given = Math.min(spare.charge, most);
    const before = pack.capture();
    pack.takeFrom(spare.index, 1);
    if (!pack.add([{ item, count: 1, charge: spare.charge - given }])) {
      pack.restore(before, before.length);
      return NO_ROOM;
    }
    // Nothing came or went, but their hands had it.
    this.changed(item, 0, 'used');
    return given;
  }

  /** What a hand would do at a charger now, and how many batteries that moves. */
  private chores(cells: Cells) {
    const slots = this.pack.contents().filter((slot) => slot?.item === this.cellItem);
    const count = (wanted: (charge: number) => boolean) =>
      slots.reduce((sum, slot) => sum + (slot && wanted(slot.charge ?? 1) ? slot.count : 0), 0);
    const spent = count((charge) => !isFull(charge));
    const free = cells.filter((cell) => cell === null).length;
    const ready = cells.filter(isFull).length;
    if (spent && free) return { put: Math.min(spent, free), take: 0 };
    // With every bay taken, charged ones make room for the ones that are not.
    if (ready) return { put: Math.min(spent, ready), take: ready };
    return { put: 0, take: free < cells.length ? 1 : 0 };
  }
  /** What the button does at a charger, and how far it has got. */
  chargerLabel(
    cells: Cells,
    power: Reserve,
    rationed = false,
  ): { readonly text: string; readonly blocked?: boolean } {
    const { put, take } = this.chores(cells);
    const some = (n: number) => `${n > 1 ? `${String(n)} ` : ''}dry cell${n > 1 ? 's' : ''}`;
    const wait = rationed || !feeds(power) ? ' · waiting for power' : '';
    if (put && take)
      return { text: `Swap ${some(put)} for ${put > 1 ? 'charged ones' : 'a charged one'}` };
    if (put) return { text: `Charge ${some(put)}${wait}` };
    if (!take) return { text: 'Battery charger · bring a used dry cell', blocked: true };
    const best = Math.max(...cells.map((cell) => cell ?? 0));
    if (isFull(best)) return { text: `Take ${some(take)} · charged` };
    return { text: `Take dry cell · ${percent(best)}${wait}` };
  }
  /** Do that. Gives back what stands in the charger now, or says why nothing could be done. */
  tend(cells: Cells): { readonly cells: Cells; readonly gained: number } | string {
    const { pack, cellItem: item } = this;
    const { put, take } = this.chores(cells);
    if (!put && !take) return 'Bring a dry cell that has been used. It charges here.';
    const bays = [...cells];
    const before = pack.capture();
    const out: number[] = [];
    for (let i = 0; i < take; i++) {
      const best = bays.reduce<number>((top, cell, at) => {
        return cell !== null && cell > (bays[top] ?? -1) ? at : top;
      }, 0);
      out.push(bays[best] ?? 1);
      bays[best] = null;
    }
    for (let i = 0; i < put; i++) {
      const spent = pack.pickOne(item, 'emptiest');
      if (!spent) break;
      pack.takeFrom(spent.index, 1);
      bays[bays.indexOf(null)] = spent.charge;
    }
    if (!pack.add(out.map((charge) => ({ item, count: 1, charge })))) {
      pack.restore(before, before.length);
      this.bus.emit('inventory:full', { item: itemId(item) });
      return NO_SPACE;
    }
    if (put) this.changed(item, -put, 'charged');
    if (take) this.changed(item, take, 'charged');
    return { cells: bays, gained: take - put };
  }

  readonly stackSize = (item: string): number => this.items.get(item)?.stack ?? 1;

  /** Prints photos. They are made like items, but take up no room in the pack. */
  darkroom: Pick<Darkroom, 'item' | 'print' | 'room'> | null = null;
  name(item: string): string {
    return (this.items.get(item) ?? this.darkroom?.item(item))?.name ?? 'Unknown item';
  }

  /** What a site or a bed gives somebody who has studied the material. */
  haul(yields: readonly ItemAmount[]): readonly ItemAmount[] {
    if (!yields.some(({ item }) => this.studied.has(item))) return yields;
    return yields.map(({ item, count }) => ({
      item,
      count: count + (this.studied.has(item) ? 1 : 0),
    }));
  }
  /** Seconds until it can be worked again. */
  recovery(yields: readonly ItemAmount[], seconds: number): number {
    return yields.some(({ item }) => (this.studied.get(item) ?? 0) > 1) ? seconds / 2 : seconds;
  }

  /** Seconds that something at home takes to grow back. */
  ripening(yields: readonly ItemAmount[], seconds: number): number {
    return this.recovery(yields, seconds) / this.gain('growth');
  }
  /** What every finished experiment makes of one thing, together. */
  private gain(effect: keyof ExperimentDefinition['effects']): number {
    let factor = 1;
    for (const id of this.tested) factor *= this.experiments.get(id)?.effects[effect] ?? 1;
    return factor;
  }
  /** An experiment is over. What was learned goes into the suit, the homes or the bench at once. */
  conclude(id: string): void {
    this.tested.add(id);
    this.measure();
    this.bus.emit('loadout:changed', { restored: false });
    for (const recipe of this.experiments.get(id)?.teaches ?? []) this.learn(recipe);
  }

  /** Everything or nothing, so a site is never used up for a partial haul. */
  gather(yields: readonly ItemAmount[], into = this.pack): boolean {
    if (!into.add(yields)) {
      const first = yields[0];
      if (first) this.bus.emit('inventory:full', { item: itemId(first.item) });
      return false;
    }
    for (const { item, count } of yields) this.changed(item, count, 'gathered', into);
    return true;
  }

  private changed(
    item: string,
    delta: number,
    reason: GameEventMap['inventory:changed']['reason'],
    where = this.pack,
  ): void {
    this.bus.emit('inventory:changed', {
      item: itemId(item),
      delta,
      total: where.count(item),
      ...(where !== this.pack && { hold: true }),
      reason,
    });
    if (delta > 0) this.handle(item);
  }

  private handle(item: string): void {
    if (this.handled.has(item)) return;
    const known = this.plans();
    this.handled.add(item);
    this.bus.emit('item:handled', { item: itemId(item) });
    for (const id of this.plans()) if (!known.has(id)) this.announce(id);
  }
  private plans(): Set<string> {
    return new Set([...this.known(), ...this.knownVehicles()].map(({ id }) => id));
  }

  private plan(id: string): Plan | undefined {
    return this.recipes.get(id) ?? this.vehicles.get(id);
  }
  private announce(id: string): void {
    this.bus.emit('recipe:learned', { recipe: this.planId(id) });
  }
  private planId(id: string) {
    return this.vehicles.has(id) ? vehicleId(id) : recipeId(id);
  }

  /** Work out a whole blueprint. Returns false when it was already known. */
  learn(plan: string): boolean {
    if (this.learned.has(plan) || !this.plan(plan)) return false;
    const known = this.plans();
    this.learned.add(plan);
    this.announce(plan);
    // The modules for a vehicle only mean something once the vehicle does.
    for (const id of this.plans()) if (id !== plan && !known.has(id)) this.announce(id);
    return true;
  }

  /** Broken pieces scanned so far. Counted from the sites, so it can never drift from them. */
  fragments(plan: Plan): { readonly found: number; readonly needed: number } {
    const pieces = this.pieces.get(plan.id) ?? [];
    const scanned = pieces.filter((key) => this.scanned.has(key)).length;
    const needed = plan.fragments ?? 1;
    return { found: Math.min(needed, scanned + (this.credited.get(plan.id) ?? 0)), needed };
  }

  /** What a broken piece is of, for as long as a scan of it would tell something new. */
  unread(site: Pick<FragmentSiteDefinition, 'id'>, piece: FragmentPiece): string | null {
    const plan = this.plan(piece.blueprint ?? '');
    if (!plan || this.knows(plan) || this.scanned.has(partKey(site, piece.piece))) return null;
    return this.planName(plan.id);
  }
  /** Nothing is left of a piece that was scanned. */
  gone(site: Pick<FragmentSiteDefinition, 'id'>, piece: FragmentPiece): boolean {
    return this.scanned.has(partKey(site, piece.piece));
  }
  planName(id: string): string {
    return this.vehicles.get(id)?.name ?? this.name(this.recipes.get(id)?.result.item ?? '');
  }

  /** Scan a broken piece. Enough of them give away how the whole thing is made. */
  scan(site: Pick<FragmentSiteDefinition, 'id'>, piece: FragmentPiece): boolean {
    const name = this.unread(site, piece);
    const plan = this.plan(piece.blueprint ?? '');
    if (name === null || !plan) return false;
    this.scanned.add(partKey(site, piece.piece));
    const { found, needed } = this.fragments(plan);
    this.bus.emit('blueprint:recovered', { recipe: this.planId(plan.id), name, found, needed });
    if (found >= needed) this.learn(plan.id);
    return true;
  }

  /**
   * A save from when data plates taught plans, and handling the materials taught most equipment.
   * Everything that could be made then can still be made.
   */
  private remember(): void {
    for (const plan of [...this.vehicles.values(), ...this.recipes.values()]) {
      if (plan.unlock !== 'blueprint' || this.learned.has(plan.id)) continue;
      const old = oldPlans[plan.id];
      if (old) {
        const read = old.plates.filter((key) => this.opened.has(key)).length;
        if (read >= old.needed) this.learned.add(plan.id);
        else if (read) this.credited.set(plan.id, Math.min(read, (plan.fragments ?? 1) - 1));
      } else if (plan.ingredients.every(({ item }) => this.handled.has(item))) {
        // Nobody had been told of modules for a vehicle that they knew nothing about.
        const craft = this.items.get(this.recipes.get(plan.id)?.result.item ?? '')?.fits?.vehicle;
        if (!craft || this.knownVehicles().some((vehicle) => vehicle.craft === craft))
          this.learned.add(plan.id);
      }
    }
  }

  /** Take what one wreck fixture holds, all of it or none. `carried` is when it is already in hand. */
  recover(wreck: Pick<SalvageDefinition, 'id'>, part: SalvagePart, carried = false): boolean {
    const key = partKey(wreck, part.part);
    if (this.opened.has(key)) return false;
    if (!carried && part.yields.length && !this.gather(part.yields)) return false;
    this.opened.add(key);
    return true;
  }

  knows(plan: Plan): boolean {
    if (plan.unlock === 'start' || this.learned.has(plan.id)) return true;
    return (
      plan.unlock === 'materials' && plan.ingredients.every(({ item }) => this.handled.has(item))
    );
  }

  known(station?: RecipeDefinition['station']): RecipeDefinition[] {
    const crafts = new Set(this.knownVehicles().map(({ craft }) => craft));
    return [...this.recipes.values()].filter((recipe) => {
      const { fits, use } = this.items.get(recipe.result.item) ?? {};
      if (recipe.deprecated || recipe.station !== station || !this.knows(recipe)) return false;
      // Nobody has to look past food in a game without hunger.
      const plain = (use?.warmth ?? use?.mend) === undefined;
      if (plain && (use?.food ?? use?.water) !== undefined && !this.survival.rules.needs)
        return false;
      // Whoever pieced the plan together knows of it, with or without anything to fit it to.
      return !fits || crafts.has(fits.vehicle) || this.learned.has(recipe.id);
    });
  }
  knownVehicles(): VehicleDefinition[] {
    return [...this.vehicles.values()].filter((plan) => !plan.deprecated && this.knows(plan));
  }

  describe(recipe: RecipeDefinition, bench: Bench | null): RecipeState | null {
    const result =
      this.items.get(recipe.result.item) ?? this.darkroom?.item(recipe.result.item) ?? null;
    if (!result) return null;
    const ingredients = recipe.ingredients.map(({ item, count }) => ({
      item,
      count,
      held: this.pack.count(item) + (bench?.storage.count(item) ?? 0),
    }));
    const blocked = !ingredients.every(({ held, count }) => held >= count)
      ? 'materials'
      : bench && bench.power.charge + 1e-6 < recipe.power
        ? 'power'
        : bench && !this.make(recipe, bench, true)
          ? 'room'
          : null;
    return { recipe, result, ingredients, blocked };
  }

  /** Spend ingredients, charge and space as one step, or change nothing. */
  fabricate(recipe: RecipeDefinition, bench: Bench): boolean {
    if (!this.knows(recipe) || bench.power.charge + 1e-6 < recipe.power) return false;
    if (!this.make(recipe, bench, false)) return false;
    bench.power.draw(recipe.power);
    const { item, count } = recipe.result;
    if (this.darkroom?.item(item)) return this.darkroom.print(item);
    this.changed(item, count, 'crafted');
    this.bus.emit('item:crafted', {
      recipe: recipeId(recipe.id),
      item: itemId(item),
      count,
    });
    if (this.tracked === recipe.id) this.track(null);
    return true;
  }

  private make(recipe: RecipeDefinition, bench: Bench, trial: boolean): boolean {
    const { storage } = bench;
    const pack = this.pack.capture();
    const locker = storage.capture();
    const undo = () => {
      this.pack.restore(pack);
      storage.restore(locker);
    };
    // The locker's materials go first. What is on the player's back is for the field.
    for (const { item, count } of recipe.ingredients) {
      const stored = Math.min(count, storage.count(item));
      if (stored) storage.remove([{ item, count: stored }]);
      if (stored < count && !this.pack.remove([{ item, count: count - stored }])) {
        undo();
        return false;
      }
    }
    // What goes straight on needs no space anywhere.
    const { equipment } = this.items.get(recipe.result.item) ?? {};
    const worn = !!equipment && this.goesOn(recipe.result.item);
    const done =
      worn ||
      (this.darkroom?.item(recipe.result.item)
        ? this.darkroom.room
        : this.pack.add([recipe.result]) || storage.add([recipe.result]));
    if (!done || trial) undo();
    else if (worn) {
      this.worn.set(equipment.slot, recipe.result.item);
      this.cells.delete(equipment.slot);
      this.refit();
      this.bus.emit('loadout:changed', { restored: false });
    }
    return done;
  }

  /**
   * Whether something new is put on as soon as it is made: there is nothing where it is worn. A
   * habitat builder waits to be asked for, because tools are used with the same hand.
   */
  goesOn(item: string): boolean {
    const { equipment } = this.items.get(item) ?? {};
    return !!equipment && !this.worn.has(equipment.slot) && !equipment.effects.buildMetres;
  }

  wornIn(slot: EquipmentSlot): ItemDefinition | null {
    return this.items.get(this.worn.get(slot) ?? '') ?? null;
  }

  /** The fastest tool in the hand or the pack that a site of this tier accepts. */
  private toolFor(tier: number, need?: ToolNeed): HandTool | null {
    let best: HandTool | null = null;
    const speed = ({ tool }: HandTool) => tool.equipment?.effects.gatherSpeed ?? 1;
    for (const one of this.handTools(tier, need))
      if (one.charge !== 0 && (!best || speed(one) > speed(best))) best = one;
    return best;
  }
  /** Every tool in the hand and the pack that a site of this tier accepts, charged or not. */
  private *handTools(tier: number, need?: ToolNeed): Generator<HandTool> {
    if (need === 'cutting') return;
    const worn = this.worn.get('hand');
    const slots: readonly (readonly [Slot, number | null])[] = [
      [worn ? { item: worn, count: 1, charge: this.cells.get('hand') } : null, null],
      ...this.pack.contents().map((slot, index) => [slot, index] as const),
    ];
    for (const [slot, index] of slots) {
      const tool = this.items.get(slot?.item ?? '');
      const effects = tool?.equipment?.slot === 'hand' ? tool.equipment.effects : undefined;
      const reach = need ? effects?.[need] : effects?.toolTier;
      // A habitat builder is held in the hand as well, but it does not gather.
      if (!slot || !tool || !reach || (!need && reach < tier)) continue;
      yield { tool, index, charge: this.chargeOf(slot) };
    }
  }
  /** The tool that would do for this if its battery were not empty. Null when another does. */
  emptyFor(tier: number, need?: ToolNeed): ItemDefinition | null {
    if (this.canWork(tier, need)) return null;
    const [first] = this.handTools(tier, need);
    return first?.tool ?? null;
  }
  /** The tool with a battery that is in the hand, or else the emptiest one in the pack. */
  handCell(): (HandTool & { readonly charge: number }) | null {
    let least: (HandTool & { readonly charge: number }) | null = null;
    for (const { tool, index, charge } of this.handTools(1)) {
      if (charge === null) continue;
      if (index === null) return { tool, index, charge };
      if (!least || charge < least.charge) least = { tool, index, charge };
    }
    return least;
  }
  /** So long at a site of this tier with the tool in the hand. What hands do alone costs nothing. */
  wear(tier: number, seconds: number): void {
    const { cutSeconds } = this.loadout;
    if (!cutSeconds || tier < 1) return;
    const left = Math.max(0, (this.cells.get('hand') ?? 1) - seconds / cutSeconds);
    this.cells.set('hand', left);
    if (left === 0) this.bus.emit('loadout:changed', { restored: false });
  }
  /** How fast they gather. A tool without power is no help. */
  get pace(): number {
    const { gatherSpeed } = this.loadout;
    const cell = this.handCell();
    if (cell?.index !== null || cell.charge > 0) return gatherSpeed;
    return gatherSpeed / (cell.tool.equipment?.effects.gatherSpeed ?? 1);
  }

  canWork(tier: number, need?: ToolNeed): boolean {
    return (tier === 0 && !need) || this.toolFor(tier, need) !== null;
  }

  /** They have what it takes, whether or not there is charge in it now. */
  owns(tier: number, need?: ToolNeed): boolean {
    return this.canWork(tier, need) || this.emptyFor(tier, need) !== null;
  }

  /** Swap to the best carried tool for the job, as a player would without opening the pack. */
  takeUpTool(tier: number, need?: ToolNeed): boolean {
    const best = this.toolFor(tier, need);
    if (!best) return tier === 0 && !need;
    return best.index === null || this.equip(best.index);
  }

  /** Fit equipment from a pack slot. Whatever it replaces takes its place in the pack. */
  equip(index: number): boolean {
    this.insert();
    const held = this.pack.at(index);
    const item = held && this.items.get(held.item);
    if (!held || !item?.equipment) return false;
    const { slot } = item.equipment;
    const previous = this.worn.get(slot);
    const before = this.pack.capture();
    this.pack.takeFrom(index, 1);
    this.worn.set(slot, item.id);
    if (previous && !this.pack.add([this.withCell(slot, previous)]))
      return this.revert(before, slot, previous);
    if (!this.refit()) return this.revert(before, slot, previous);
    this.cells.set(slot, held.charge ?? 1);
    this.bus.emit('loadout:changed', { restored: false });
    return true;
  }

  /** The handheld drive that the player has, on their hands or in the pack. */
  driveAt(): string | null {
    return this.ownDrive()?.item ?? null;
  }
  /** That drive with the charge in it. `index` is where it lies in the pack, if it is not worn. */
  ownDrive(): { readonly item: string; readonly charge: number; readonly index?: number } | null {
    const worn = this.worn.get('drive');
    if (worn) return { item: worn, charge: this.cellIn('drive') };
    const slots = this.pack.contents();
    const index = slots.findIndex(
      (slot) => this.items.get(slot?.item ?? '')?.equipment?.slot === 'drive',
    );
    const slot = slots[index];
    return slot ? { item: slot.item, charge: slot.charge ?? 1, index } : null;
  }
  /** Give up that drive for another, or for none. False when the pack has no room for the change. */
  swapDrive(item: string | null, charge = 1): boolean {
    this.insert();
    const own = this.ownDrive();
    const before = this.pack.capture();
    if (own?.index !== undefined) this.pack.takeFrom(own.index, 1);
    const previous = this.worn.get('drive');
    if (item) this.worn.set('drive', item);
    else this.worn.delete('drive');
    if (!this.refit()) return this.revert(before, 'drive', previous);
    if (item) this.drive = charge;
    this.bus.emit('loadout:changed', { restored: false });
    return true;
  }

  unequip(slot: EquipmentSlot): boolean {
    this.insert();
    const item = this.worn.get(slot);
    if (!item) return false;
    const before = this.pack.capture();
    this.worn.delete(slot);
    // Try the smaller pack first: a frame must fit inside what is left without it.
    if (!this.refit() || !this.pack.add([this.withCell(slot, item)]))
      return this.revert(before, slot, item);
    this.bus.emit('loadout:changed', { restored: false });
    return true;
  }

  private revert(pack: readonly Slot[], slot: EquipmentSlot, item: string | undefined): false {
    if (item) this.worn.set(slot, item);
    else this.worn.delete(slot);
    this.measure();
    this.pack.restore(pack, pack.length);
    return false;
  }

  private measure(): void {
    const total = { ...neutral };
    for (const id of this.worn.values()) {
      const effects = this.items.get(id)?.equipment?.effects;
      if (!effects) continue;
      total.packSlots += effects.packSlots ?? 0;
      total.airCapacity *= effects.airCapacity ?? 1;
      total.swimSpeed *= effects.swimSpeed ?? 1;
      total.runSpeed *= effects.runSpeed ?? 1;
      total.gatherSpeed *= effects.gatherSpeed ?? 1;
      total.toolTier = Math.max(total.toolTier, effects.toolTier ?? 0);
      total.lampMetres = Math.max(total.lampMetres, effects.lampMetres ?? 0);
      total.driveSpeed = Math.max(total.driveSpeed, effects.driveSpeed ?? 0);
      total.driveSeconds = Math.max(total.driveSeconds, effects.driveSeconds ?? 0);
      total.cutSeconds = Math.max(total.cutSeconds, effects.cutSeconds ?? 0);
      total.driveHandling = Math.max(total.driveHandling, effects.driveHandling ?? 0);
      total.buildMetres = Math.max(total.buildMetres, effects.buildMetres ?? 0);
      total.insulation *= effects.insulation ?? 1;
      total.ratedMetres += effects.ratedMetres ?? 0;
      total.shielding = Math.max(total.shielding, effects.shielding ?? 0);
      total.quiet *= effects.quiet ?? 1;
      total.sampling = Math.max(total.sampling, effects.sampling ?? 0);
      total.containment = Math.max(total.containment, effects.containment ?? 0);
      total.glideSpeed = Math.max(total.glideSpeed, effects.glideSpeed ?? 0);
    }
    for (const effect of [
      'airCapacity',
      'swimSpeed',
      'gatherSpeed',
      'insulation',
      'lampMetres',
      'driveSeconds',
      'quiet',
    ] as const)
      total[effect] *= this.gain(effect);
    this.loadout = total;
    this.habitats.improve(this.gain('cells'));
  }

  private refit(): boolean {
    this.measure();
    return this.pack.resize(PACK_SLOTS + this.loadout.packSlots);
  }

  /** Spend one supply. The caller applies the effect only when this succeeds. */
  consume(item: string): boolean {
    if (!this.items.get(item)?.use || !this.pack.remove([{ item, count: 1 }])) return false;
    this.changed(item, -1, 'used');
    return true;
  }

  discard(index: number): void {
    const dropped = this.pack.takeFrom(index);
    if (!dropped) return;
    this.changed(dropped.item, -dropped.count, 'discarded');
    this.letGo?.(dropped);
  }

  /** Something that lay about, with as many of it as there is room for. Says how many that were. */
  pickUp(item: string, count: number, charge?: number): number {
    const taken = this.pack.addUpTo(item, count, charge);
    if (taken) this.changed(item, taken, 'gathered');
    else this.bus.emit('inventory:full', { item: itemId(item) });
    return taken;
  }

  stow(index: number, bench: Bench, count?: number): number {
    const slot = this.pack.at(index);
    const moved = this.pack.transfer(index, bench.storage, count);
    if (slot && moved) this.changed(slot.item, -moved, 'moved');
    return moved;
  }

  retrieve(index: number, bench: Bench, count?: number): number {
    const slot = bench.storage.at(index);
    const moved = bench.storage.transfer(index, this.pack, count);
    if (slot && moved) this.changed(slot.item, moved, 'moved');
    return moved;
  }

  track(recipe: string | null): void {
    this.tracked = recipe;
    this.bus.emit('loadout:changed', { restored: false });
  }

  /** Something they built stands somewhere, or pulls them along. */
  get settled(): boolean {
    return (
      this.fleet.vessels.length > 0 ||
      this.habitats.homes.length > 0 ||
      [...this.handled].some((id) => this.items.get(id)?.equipment?.slot === 'drive')
    );
  }

  /** Call once the playtime clock matches the loaded save. */
  settle(): void {
    this.craft.power.rebase();
    this.habitats.settle();
    this.fleet.rebase();
  }

  /** What they have in their hand, or would have if it were not at work on something else. */
  get handheld(): ItemDefinition | null {
    return this.away.has('hand') ? null : this.wornIn('hand');
  }
  /** Metres that the habitat builder in the hand reaches. 0 with anything else in it. */
  get buildReach(): number {
    return this.away.has('hand') || this.both ? 0 : this.loadout.buildMetres;
  }

  get inBoth(): 'snapper' | 'print' | null {
    return this.both;
  }
  /** Take something in both hands, or put it away. What they had before comes back then. */
  holdBoth(what: 'snapper' | 'print' | null): void {
    if (what === this.both) return;
    this.both = what;
    this.bus.emit('loadout:changed', { restored: false });
  }

  /** Take the habitat builder in hand, out of the pack if it is in there. */
  takeUpBuilder(): boolean {
    if (!this.loadout.buildMetres && !this.equip(this.builderAt())) return false;
    this.holdBoth(null);
    this.takeUp('hand');
    return true;
  }
  /** It goes into the pack, or on the belt when that is full. */
  putAwayBuilder(): void {
    if (!this.unequip('hand')) this.putAway('hand');
  }
  get hasBuilder(): boolean {
    return !!this.loadout.buildMetres || this.builderAt() >= 0;
  }

  /** Whether the handheld drive is what they hold in the water. The habitat builder needs both hands. */
  get driveInHand(): boolean {
    return !!this.loadout.driveSpeed && !this.away.has('drive') && !this.buildReach && !this.both;
  }
  /** They want nothing in their hands. A tool only comes out for as long as they use it. */
  get bareHanded(): boolean {
    return this.away.has('hand') && this.away.has('drive');
  }
  /** Put away whatever is in their hands, or take the same things up again. */
  toggleHands(): void {
    if (this.both) {
      this.holdBoth(null);
      if (this.bareHanded) return;
    }
    const kept = this.bareHanded ? this.before : (['hand', 'drive'] as const);
    if (!this.bareHanded) this.before = [...this.away];
    this.away.clear();
    for (const slot of kept) this.away.add(slot);
    this.bus.emit('loadout:changed', { restored: false });
  }
  private putAway(slot: 'hand' | 'drive'): void {
    this.away.add(slot);
    this.bus.emit('loadout:changed', { restored: false });
  }
  private takeUp(slot: EquipmentSlot): void {
    if (slot !== 'hand' && slot !== 'drive') return;
    // Nothing else stays away either, once they want something in their hands again.
    if (this.bareHanded) this.away.clear();
    if (!this.away.delete(slot)) return;
    this.bus.emit('loadout:changed', { restored: false });
  }
  /** Fit something because they chose it, and so it is what they want to see in their hands. */
  choose(index: number): boolean {
    const slot = this.items.get(this.pack.at(index)?.item ?? '')?.equipment?.slot;
    if (!slot || !this.equip(index)) return false;
    // There is no room in two hands for a drive and the habitat builder.
    if (slot === 'drive' && this.loadout.buildMetres) this.putAwayBuilder();
    if (slot === 'drive' || slot === 'hand') this.holdBoth(null);
    this.takeUp(slot);
    return true;
  }
  private builderAt(): number {
    const reach = (item = '') => this.items.get(item)?.equipment?.effects.buildMetres ?? 0;
    return this.pack.contents().findIndex((slot) => reach(slot?.item) > 0);
  }

  knowsModule(module: ModuleDefinition): boolean {
    return (
      !module.deprecated &&
      (module.unlock === 'start' || module.ingredients.every(({ item }) => this.handled.has(item)))
    );
  }

  /** What a job needs, counting anything stored in the habitat it belongs to. */
  tally(needs: readonly ItemAmount[], stores: readonly Inventory[] = []): Ingredient[] {
    return needs.map(({ item, count }) => ({
      item,
      count,
      held: [this.pack, ...stores].reduce((sum, store) => sum + store.count(item), 0),
    }));
  }

  /** Take materials from the pack, then from storage: all of them or none. */
  spend(needs: readonly ItemAmount[], stores: readonly Inventory[] = []): boolean {
    if (!this.tally(needs, stores).every(({ held, count }) => held >= count)) return false;
    for (const { item, count } of needs) {
      let left = count;
      for (const store of [this.pack, ...stores]) {
        const part = Math.min(left, store.count(item));
        if (part) store.remove([{ item, count: part }]);
        left -= part;
      }
      this.changed(item, -count, 'used');
    }
    return true;
  }

  /** Everything a dismantled module was made of, back in the pack, or nothing. */
  reclaim(parts: readonly ItemAmount[]): boolean {
    // What was in its batteries has gone into the thing itself, so they come back empty.
    const { cellItem } = this;
    const back = parts.map((part) => (part.item === cellItem ? { ...part, charge: 0 } : part));
    if (!this.pack.add(back)) return false;
    for (const { item, count } of parts) this.changed(item, count, 'moved');
    return true;
  }

  /** Time for every charger there is, wherever the player may be. */
  charge(seconds: number): void {
    this.charger = topUp(this.charger, this.craft.power, seconds);
    for (const home of this.habitats.homes) {
      if (home.rationed) continue;
      for (const piece of home.pieces)
        if (piece.cells) piece.cells = topUp(piece.cells, home.power, seconds);
    }
  }

  /**
   * Rest. Gathering sites, crops and charge all have this long to recover. `light` is the mean
   * sunlight over that time.
   */
  pass(seconds: number, light = this.habitats.light): void {
    for (const [key, until] of this.resting) this.resting.set(key, until - seconds);
    const now = this.habitats.light;
    this.habitats.shine(light);
    for (const { power } of [this.craft, ...this.habitats.homes, ...this.fleet.vessels])
      power.charge = Math.max(0, power.charge + power.perSecond * seconds);
    this.fleet.pass(seconds, light);
    this.habitats.shine(now);
    this.charge(seconds);
    for (const { power } of [this.craft, ...this.habitats.homes]) power.calm();
    this.drive = 1;
  }

  reset(): void {
    this.pack.restore([], 0);
    this.pack.resize(PACK_SLOTS);
    this.craft.storage.restore([], 0);
    this.craft.storage.resize(LOCKER_SLOTS);
    this.craft.power.charge = this.craft.power.capacity;
    this.worn.clear();
    this.away.clear();
    this.handled.clear();
    this.learned.clear();
    this.surveyed.clear();
    this.resting.clear();
    this.opened.clear();
    this.scanned.clear();
    this.credited.clear();
    this.broken.clear();
    this.cells.clear();
    this.fitting = null;
    this.charger = emptyBays;
    this.habitats.restore([]);
    this.fleet.restore([]);
    this.tracked = null;
    this.guide = null;
    this.studied.clear();
    this.tested.clear();
    this.measure();
  }

  saveProvider(): SaveSectionProvider<ExpeditionSave> {
    return {
      key: 'expedition',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        pack: this.pack.capture(),
        locker: this.craft.storage.capture(),
        worn: Object.fromEntries(this.worn),
        handled: [...this.handled],
        learned: [...this.learned],
        surveyed: [...this.surveyed],
        resting: Object.fromEntries([...this.resting].filter(([, until]) => until > this.now())),
        charge: this.craft.power.charge,
        tracked: this.tracked,
        opened: [...this.opened],
        broken: Object.fromEntries(this.broken),
        drive: this.cellIn('drive'),
        ...(this.runsOnCell(this.worn.get('hand') ?? '') &&
          this.cellIn('hand') < 1 && { tool: this.cellIn('hand') }),
        ...(this.charger.some((cell) => cell !== null) && { charger: [...this.charger] }),
        habitats: this.habitats.capture(),
        fleet: this.fleet.capture(),
        ...(this.fleet.remnant && { remnant: { ...this.fleet.remnant } }),
        ...(this.guide !== null && { guide: this.guide }),
        ...(this.studied.size > 0 && { studied: Object.fromEntries(this.studied) }),
        ...(this.tested.size > 0 && { tested: [...this.tested] }),
        scanned: [...this.scanned],
        ...(this.credited.size > 0 && { credited: Object.fromEntries(this.credited) }),
      }),
      restore: (data) => {
        this.reset();
        for (const [slot, item] of Object.entries(data.worn)) {
          const fitted = this.items.get(item)?.equipment;
          if (fitted?.slot === slot) this.worn.set(fitted.slot, item);
        }
        for (const id of data.tested ?? []) if (this.experiments.has(id)) this.tested.add(id);
        this.measure();
        // Keep every saved slot, even if a later version gives the pack fewer of them.
        this.pack.restore(data.pack, PACK_SLOTS + this.loadout.packSlots);
        this.craft.storage.restore(data.locker, LOCKER_SLOTS);
        for (const id of data.handled) this.handled.add(id);
        for (const id of data.learned) this.learned.add(id);
        for (const id of this.tested)
          for (const recipe of this.experiments.get(id)?.teaches ?? []) this.learned.add(recipe);
        for (const id of data.surveyed) this.surveyed.add(id);
        for (const [key, until] of Object.entries(data.resting)) this.resting.set(key, until);
        for (const key of data.opened) this.opened.add(key);
        for (const [key, pieces] of Object.entries(data.broken)) this.broken.set(key, pieces);
        this.drive = data.drive;
        this.cells.set('hand', data.tool ?? 1);
        this.charger = data.charger ?? emptyBays;
        this.habitats.restore(data.habitats);
        this.fleet.restore(data.fleet, data.remnant);
        this.craft.power.charge = data.charge;
        this.guide = data.guide ?? null;
        for (const [item, depth] of Object.entries(data.studied ?? {}))
          this.studied.set(item, depth);
        this.tracked = data.tracked && this.recipes.has(data.tracked) ? data.tracked : null;
        for (const key of data.scanned ?? []) this.scanned.add(key);
        for (const [plan, count] of Object.entries(data.credited ?? {}))
          this.credited.set(plan, count);
        if (!data.scanned) this.remember();
      },
      reset: () => {
        this.reset();
      },
    };
  }
}

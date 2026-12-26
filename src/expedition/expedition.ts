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
import { Fleet, vesselSchema } from './fleet';
import { Habitats, homeSchema, type KeepOut } from './habitats';
import { Inventory, type Slot } from './inventory';
import type { KitPage } from './kit-parts';
import type { Plate } from './printer';
import { oldPlans } from './old-plans';
import { Reserve } from './reserve';
import { Survival } from './survival';

const PACK_SLOTS = 16;
const LOCKER_SLOTS = 24;

const slotSchema = z
  .object({ item: z.string(), count: z.number().int().min(1).max(999) })
  .nullable();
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
  habitats: z.array(homeSchema).max(40).default([]),
  fleet: z.array(vesselSchema).max(20).default([]),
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
  readonly craft: Bench;
  readonly worn = new Map<EquipmentSlot, string>();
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
  /** Charge in whichever handheld drive is fitted. */
  drive = 1;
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

  readonly stackSize = (item: string): number => this.items.get(item)?.stack ?? 1;

  name(item: string): string {
    return this.items.get(item)?.name ?? 'Unknown item';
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
    reason: 'gathered' | 'crafted' | 'used' | 'moved' | 'discarded',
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
    const result = this.items.get(recipe.result.item);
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
    const done = worn || this.pack.add([recipe.result]) || storage.add([recipe.result]);
    if (!done || trial) undo();
    else if (worn) {
      this.worn.set(equipment.slot, recipe.result.item);
      this.refit();
      this.bus.emit('loadout:changed', { restored: false });
    }
    return done;
  }

  /**
   * Whether something new is put on as soon as it is made: there is nothing where it is worn. A
   * habitat builder waits to be asked for, because it opens its list as soon as it is in the hand.
   */
  goesOn(item: string): boolean {
    const { equipment } = this.items.get(item) ?? {};
    return !!equipment && !this.worn.has(equipment.slot) && !equipment.effects.buildMetres;
  }

  wornIn(slot: EquipmentSlot): ItemDefinition | null {
    return this.items.get(this.worn.get(slot) ?? '') ?? null;
  }

  /** The fastest tool in the hand or the pack that a site of this tier accepts. */
  toolFor(tier: number, need?: ToolNeed): ItemDefinition | null {
    if (need === 'cutting') return null;
    let best: ItemDefinition | null = null;
    const speed = (item: ItemDefinition | null) => item?.equipment?.effects.gatherSpeed ?? 1;
    for (const item of [
      this.wornIn('hand')?.id,
      ...this.pack.contents().map((slot) => slot?.item),
    ]) {
      const tool = this.items.get(item ?? '');
      const effects = tool?.equipment?.slot === 'hand' ? tool.equipment.effects : undefined;
      const reach = need ? effects?.[need] : effects?.toolTier;
      // A habitat builder is held in the hand as well, but it does not gather.
      if (!tool || !reach || (!need && reach < tier)) continue;
      if (!best || speed(tool) > speed(best)) best = tool;
    }
    return best;
  }

  canWork(tier: number, need?: ToolNeed): boolean {
    return (tier === 0 && !need) || this.toolFor(tier, need) !== null;
  }

  /** Swap to the best carried tool for the job, as a player would without opening the pack. */
  takeUpTool(tier: number, need?: ToolNeed): boolean {
    const tool = this.toolFor(tier, need);
    if (!tool) return tier === 0 && !need;
    if (tool.id === this.worn.get('hand')) return true;
    return this.equip(this.pack.contents().findIndex((slot) => slot?.item === tool.id));
  }

  /** Fit equipment from a pack slot. Whatever it replaces takes its place in the pack. */
  equip(index: number): boolean {
    const held = this.pack.at(index);
    const item = held && this.items.get(held.item);
    if (!item?.equipment) return false;
    const { slot } = item.equipment;
    const previous = this.worn.get(slot);
    const before = this.pack.capture();
    this.pack.takeFrom(index, 1);
    this.worn.set(slot, item.id);
    if (previous && !this.pack.add([{ item: previous, count: 1 }]))
      return this.revert(before, slot, previous);
    if (!this.refit()) return this.revert(before, slot, previous);
    this.bus.emit('loadout:changed', { restored: false });
    return true;
  }

  /** The handheld drive that the player has, on their hands or in the pack. */
  driveAt(): string | null {
    const spare = this.pack
      .contents()
      .find((slot) => this.items.get(slot?.item ?? '')?.equipment?.slot === 'drive');
    return this.worn.get('drive') ?? spare?.item ?? null;
  }
  /** Give up that drive for another, or for none. False when the pack has no room for the change. */
  swapDrive(item: string | null): boolean {
    const own = this.driveAt();
    const before = this.pack.capture();
    if (own && this.worn.get('drive') !== own) this.pack.remove([{ item: own, count: 1 }]);
    const previous = this.worn.get('drive');
    if (item) this.worn.set('drive', item);
    else this.worn.delete('drive');
    if (!this.refit()) return this.revert(before, 'drive', previous);
    this.bus.emit('loadout:changed', { restored: false });
    return true;
  }

  unequip(slot: EquipmentSlot): boolean {
    const item = this.worn.get(slot);
    if (!item) return false;
    const before = this.pack.capture();
    this.worn.delete(slot);
    // Try the smaller pack first: a frame must fit inside what is left without it.
    if (!this.refit() || !this.pack.add([{ item, count: 1 }]))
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
    if (dropped) this.changed(dropped.item, -dropped.count, 'discarded');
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

  /** Metres that the habitat builder in the hand reaches. 0 with anything else in it. */
  get buildReach(): number {
    return this.loadout.buildMetres;
  }

  /** Take the habitat builder in hand, out of the pack if it is in there. */
  takeUpBuilder(): boolean {
    if (this.buildReach) return true;
    const reach = (item = '') => this.items.get(item)?.equipment?.effects.buildMetres ?? 0;
    return this.equip(this.pack.contents().findIndex((slot) => reach(slot?.item) > 0));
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
    if (!this.pack.add(parts)) return false;
    for (const { item, count } of parts) this.changed(item, count, 'moved');
    return true;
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
    this.drive = 1;
  }

  reset(): void {
    this.pack.restore([], 0);
    this.pack.resize(PACK_SLOTS);
    this.craft.storage.restore([], 0);
    this.craft.storage.resize(LOCKER_SLOTS);
    this.craft.power.charge = this.craft.power.capacity;
    this.worn.clear();
    this.handled.clear();
    this.learned.clear();
    this.surveyed.clear();
    this.resting.clear();
    this.opened.clear();
    this.scanned.clear();
    this.credited.clear();
    this.broken.clear();
    this.drive = 1;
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
        drive: this.drive,
        habitats: this.habitats.capture(),
        fleet: this.fleet.capture(),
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
        this.habitats.restore(data.habitats);
        this.fleet.restore(data.fleet);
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

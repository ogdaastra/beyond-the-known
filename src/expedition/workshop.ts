import {
  audioCueId,
  type GameServices,
  type ItemDefinition,
  type RecipeDefinition,
} from '../contracts';
import { keyName } from '../core';
import type { Bench, Expedition, Ingredient, RecipeState } from './expedition';
import { icon } from './icons';
import { partsHeld, reasons } from './kit-menu';
import type { Plate, Prints } from './printer';
import type { Darkroom } from './darkroom';
import { DRAWER, shelve, type Goods } from './recipe-shelves';
import { isSign } from './shelf-signs';
import type { Shelf, Tile } from './shelves';

/** How often a running machine is heard, in seconds, and how long before the end no more. */
const [HUM, LAST] = [0.9, 0.6];
/** Before the name of a recipe that is only known in part. The others go by what they make. */
const PART = 'part-';

/** What a bench is at work on. */
export interface Job {
  readonly recipe: RecipeDefinition;
  readonly bench: Bench;
  /** It goes on with nobody there. */
  readonly alone: boolean;
  ran: number;
  hums: number;
}
/** Everything there is to say about one thing on a shelf. */
export interface Plan {
  readonly key: string;
  readonly item: ItemDefinition;
  /** The way to make it that is chosen, and all of them. */
  readonly recipe: RecipeDefinition;
  readonly ways: readonly RecipeDefinition[];
  readonly state: RecipeState;
  /** How many broken pieces of it have been scanned, where that is not enough yet. */
  readonly pieces: { readonly found: number; readonly needed: number } | null;
}
/** Whichever menu is open over the work. */
export interface Front {
  say(text: string): void;
  /** Something that it shows is different now. */
  changed(): void;
  made(item: string): void;
}

/** What can be made, and the making of it, for whatever menu shows it. */
export class Workshop {
  /** 0 to 1 while a machine runs. */
  working = 0;
  job: Job | null = null;
  front: Front | null = null;
  private services: GameServices | null = null;
  /** What can be made here, by what it is, and the way that was chosen where there are several. */
  private readonly goods = new Map<string, Goods>();
  private readonly chosen = new Map<string, string>();

  constructor(
    private readonly kit: Expedition,
    /** Shows what is made while it is. */
    private readonly prints?: Prints,
    /** What is on the film of the camera. */
    private readonly darkroom?: Darkroom,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  play(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  say(text: string, cue?: string): void {
    this.front?.say(text);
    if (cue) this.play(cue);
  }

  /** What can be made at a bench, sorted into drawers. */
  shelves(bench: Bench | null): Shelf[] {
    const { kit } = this;
    const station = bench?.station;
    const known = kit.known(station);
    this.goods.clear();
    const tile = (goods: Goods): Tile => {
      const { item } = goods;
      this.goods.set(item.id, goods);
      const recipe = this.way(goods, bench);
      const state = recipe && kit.describe(recipe, bench);
      const ready = state?.blocked === null;
      const tracked = goods.ways.some(({ id }) => id === kit.tracked);
      return {
        key: item.id,
        name: item.name,
        picture: icon(item.icon, item.tint),
        note: [
          ready
            ? 'ready'
            : state?.blocked === 'materials'
              ? partsHeld(state.ingredients)
              : 'waiting',
          tracked && 'tracked',
        ]
          .filter(Boolean)
          .join(', '),
        ready,
        held: kit.pack.count(item.id) + (bench?.storage.count(item.id) ?? 0),
        working: this.job?.recipe.result.item === item.id,
      };
    };
    const shelves: Shelf[] = shelve(known, kit.items, [...kit.vehicles.values()], isSign).map(
      ({ goods, ...shelf }) => ({ ...shelf, tiles: goods.map(tile) }),
    );
    // A blueprint with some pieces scanned is worth seeing before it can be made.
    const all = [...kit.recipes.values()].filter(
      (recipe) => recipe.station === station && !recipe.deprecated,
    );
    const partial = all.filter((recipe) => !kit.knows(recipe) && kit.fragments(recipe).found > 0);
    if (partial.length)
      shelves.push({
        key: 'fragments',
        name: 'Found in pieces',
        sign: 'fragments',
        tiles: partial.flatMap((recipe) => {
          const item = kit.items.get(recipe.result.item);
          const { found, needed } = kit.fragments(recipe);
          return item
            ? [
                {
                  key: PART + recipe.id,
                  name: item.name,
                  picture: icon(item.icon, item.tint),
                  note: `${String(found)} of ${String(needed)} pieces`,
                  partly: true,
                },
              ]
            : [];
        }),
      });
    if (!station) shelves.push(...this.film(bench));
    const [first, ...rest] = shelves;
    return first && all.length > known.length + partial.length
      ? [
          {
            ...first,
            hint: 'For more recipes, pick up new materials, scan broken equipment under water and do experiments at home.',
          },
          ...rest,
        ]
      : shelves;
  }

  /** What was photographed and is not printed yet. */
  private film(bench: Bench | null): Shelf[] {
    const { darkroom, kit, job } = this;
    const waiting = darkroom?.waiting.slice(0, DRAWER) ?? [];
    if (!darkroom || !waiting.length) return [];
    return [
      {
        key: 'photos',
        name: 'Photos',
        sign: 'photos',
        tiles: waiting.map((key) => {
          const recipe = darkroom.recipe(key);
          const ready = !!recipe && kit.describe(recipe, bench)?.blocked === null;
          return {
            key,
            name: kit.name(key),
            picture: darkroom.pictureOf(key) ?? icon('nodule', '#efe3c2'),
            note: ready ? 'ready' : 'waiting',
            ready,
            working: job?.recipe.result.item === key,
          };
        }),
      },
    ];
  }
  /** What stands for a thing: its sign, or the photo itself. */
  picture({ id, icon: name, tint }: ItemDefinition): Element {
    return this.darkroom?.pictureOf(id) ?? icon(name, tint);
  }
  /** Whether finds can be told apart by whether they are for this. A photo is wanted only now. */
  tracks({ id }: RecipeDefinition): boolean {
    return this.kit.recipes.has(id);
  }

  /** What to begin on: the tracked job, or else the first that can start. */
  start(shelves: readonly Shelf[]): string | null {
    const { kit } = this;
    const tracked = kit.recipes.get(kit.tracked ?? '')?.result.item;
    if (tracked !== undefined && this.goods.has(tracked)) return tracked;
    return shelves.flatMap(({ tiles }) => tiles).find(({ ready }) => ready)?.key ?? null;
  }

  /** The way that they chose to make it, or else the one that can start now. */
  private way({ item, ways }: Goods, bench: Bench | null): RecipeDefinition | undefined {
    const { kit } = this;
    return (
      ways.find(({ id }) => id === this.chosen.get(item.id)) ??
      ways.find(({ id }) => id === kit.tracked) ??
      ways.find((recipe) => kit.describe(recipe, bench)?.blocked === null) ??
      ways[0]
    );
  }

  /** Make it this way from now on. */
  choose({ result, id }: RecipeDefinition): void {
    this.chosen.set(result.item, id);
    this.front?.changed();
  }

  /** What there is to say about something on a shelf. */
  plan(key: string | null, bench: Bench | null): Plan | null {
    const { kit } = this;
    const goods = this.goods.get(key ?? '');
    const recipe = goods
      ? this.way(goods, bench)
      : (kit.recipes.get(key?.startsWith(PART) ? key.slice(PART.length) : '') ??
        this.darkroom?.recipe(key ?? ''));
    const state = recipe && kit.describe(recipe, bench);
    if (key === null || !recipe || !state) return null;
    return {
      key,
      item: state.result,
      recipe,
      ways: goods?.ways ?? [recipe],
      state,
      pieces: kit.knows(recipe) ? null : kit.fragments(recipe),
    };
  }

  /** What one way of making it takes, by name. */
  from({ ingredients }: RecipeDefinition): string {
    return ingredients.map(({ item }) => this.kit.name(item).toLowerCase()).join(' and ');
  }

  track({ id }: RecipeDefinition): void {
    const { kit } = this;
    kit.track(kit.tracked === id ? null : id);
    this.say(
      kit.tracked ? 'Tracked. Each find will show what is still needed.' : 'No longer tracked.',
      'kit_move',
    );
    this.front?.changed();
  }

  /** Whether the machine went to work on it. Nothing is taken before it is done. */
  make(recipe: RecipeDefinition, bench: Bench, plate: Plate | null, alone: boolean): boolean {
    const { kit, job } = this;
    if (job) {
      this.say(`Still making ${kit.name(job.recipe.result.item).toLowerCase()}.`, 'denied');
      return false;
    }
    const state = kit.describe(recipe, bench);
    if (!state || state.blocked) {
      this.say(state?.blocked ? this.why(state.blocked, state.ingredients) : '', 'denied');
      return false;
    }
    this.working = 0.001;
    this.job = { recipe, bench, alone, ran: 0, hums: 1 };
    this.prints?.begin(recipe.result.item, plate, recipe.seconds);
    this.play('fabricate_run');
    this.say(`Making ${kit.name(recipe.result.item).toLowerCase()}.`);
    this.front?.changed();
    return true;
  }

  /** What keeps it from being made, with what is missing by name. */
  why(blocked: keyof typeof reasons, ingredients: readonly Ingredient[]): string {
    if (blocked !== 'materials') return reasons[blocked];
    const short = ingredients
      .filter(({ held, count }) => held < count)
      .map(
        ({ item, held, count }) => `${String(count - held)} ${this.kit.name(item).toLowerCase()}`,
      );
    const last = short.pop() ?? '';
    return `Missing ${short.length ? `${short.join(', ')} and ` : ''}${last}.`;
  }

  /** The machine goes on with what it was given, also when nobody looks at it any more. */
  run(dt: number): void {
    const { job } = this;
    if (!job) return;
    const { recipe } = job;
    job.ran += dt;
    if (job.ran > job.hums * HUM && recipe.seconds - job.ran > LAST) {
      job.hums++;
      this.play('fabricate_run');
    }
    this.working = Math.max(0.001, Math.min(1, job.ran / recipe.seconds));
    this.prints?.reach(this.working);
    if (this.working === 1) this.finish(recipe, job.bench);
  }

  private finish(recipe: RecipeDefinition, bench: Bench): void {
    const { kit, services } = this;
    if (!services) return;
    // Nothing was held back while the machine ran, so a cancelled job costs nothing.
    const worn = kit.goesOn(recipe.result.item);
    const done = kit.fabricate(recipe, bench);
    this.prints?.end(done);
    this.drop();
    const made = kit.items.get(recipe.result.item);
    const build = keyName(services.input, 'build');
    const next =
      made?.equipment?.effects.buildMetres && build
        ? ` Press ${build} anywhere to take it out.`
        : '';
    this.say(
      done
        ? `${kit.name(recipe.result.item)} made${worn ? ' and put on' : ''}.${next}`
        : "That didn't work. Nothing was used.",
      done ? 'fabricate_done' : 'denied',
    );
    if (done) services.bus.emit('save:requested', { reason: 'checkpoint' });
    this.front?.changed();
    if (done) this.front?.made(recipe.result.item);
  }

  /** Whether what is being made here, or was just now, can still be seen on its plate. */
  shows(plate: Plate): boolean {
    return this.prints?.shows(plate) ?? false;
  }

  /** They do not want to watch. Whatever it is at is done at once, and handed over. */
  rush(): void {
    const { job } = this;
    if (job) {
      job.ran = job.recipe.seconds;
      this.run(0);
    }
    this.prints?.hand();
  }

  /** Stopped by hand. */
  stop(): void {
    if (!this.job) return;
    this.drop();
    this.say('Stopped. Nothing was used.');
    this.front?.changed();
  }

  drop(): void {
    this.prints?.end(false);
    this.working = 0;
    this.job = null;
  }
}

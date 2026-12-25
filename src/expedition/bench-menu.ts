import {
  audioCueId,
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type RecipeDefinition,
  type Unsubscribe,
} from '../contracts';
import { keyName, shut } from '../core';
import { el } from './el';
import type { Bench, Expedition } from './expedition';
import { hologram } from './hologram';
import { icon } from './icons';
import { itemWords } from './item-words';
import { needsList, partsHeld, reasons, type KitTab } from './kit-menu';
import { button, settle, type PageHost } from './kit-parts';
import { shelve, type Goods } from './recipe-shelves';
import { isSign } from './shelf-signs';
import { Shelves, type Shelf, type Tile } from './shelves';
import { StandingSheet } from './standing-sheet';
import type { Canvas, Site, WallProjector } from './wall-projector';
import './bench-menu.css';

/** Opens a bench at its own work, or its storage beside the pack. */
export type OpenBench = (bench: Bench, page: KitTab | 'make', site?: Site) => void;

/** A machine that the player can stand before, and what it works with. */
export interface Maker {
  readonly bench: Bench;
  readonly site: Site;
}
/** Seconds that it still holds its signs up once nobody looks at it. */
const LINGER = 1.5;

/** Before the name of a recipe that is only known in part. The others go by what they make. */
const PART = 'part-';

/**
 * Everything that is made or worked on at a bench, on a sheet of light of its own. A fabricator
 * throws it on the air beside itself, where it stays. Any other bench leaves it to the bracelet.
 * The game goes on behind it.
 */
export class BenchMenu implements GameSystem {
  readonly id = 'bench-menu';
  readonly order = SYSTEM_ORDER.ui;
  /** 0 to 1 while the machine runs, for the one in the world. */
  working = 0;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly listeners = new AbortController();
  private readonly dialog = el('dialog', 'kit-menu bench-menu');
  private readonly sheet = new StandingSheet(this.dialog, () => {
    this.glitch.turn();
  });
  private readonly glitch = hologram(this.dialog, 'bench-tear');
  private readonly heading = el('h2');
  private readonly charge = el('span', 'kit-charge');
  private readonly body = el('div', 'kit-body');
  private readonly status = el('p', 'kit-status');
  private readonly button = button;
  private bench: Bench | null = null;
  private readonly shelves = new Shelves();
  /** What can be made here, by what it is, and the way that was chosen where there are several. */
  private readonly goods = new Map<string, Goods>();
  private readonly ways = new Map<string, string>();
  /** What it is at work on. */
  private job: RecipeDefinition | null = null;
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** Clears the sheet that was closed last, if it is still going from view. */
  private tidy = () => {};
  /** What to do once this is shut. */
  private after: (() => void) | null = null;
  private frame = 0;
  /** What the player stands before, and which of its signs they look at. */
  private before: (Maker & { readonly target: EntityId }) | null = null;
  private sign: string | null = null;
  private signs: readonly Shelf[] = [];
  private linger = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly projector: WallProjector,
    /** The machine that has this name in the world, if it is one. */
    private readonly makers: (target: EntityId) => Maker | null = () => null,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { dialog, heading, status, body } = this;
    heading.id = 'bench-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    status.setAttribute('role', 'status');
    body.dataset['tab'] = 'make';
    const close = button('Close', () => {
      this.close();
    });
    close.className = 'kit-close';
    dialog.prepend(
      el('div', 'holo-glass'),
      el('header', '', el('div', 'kit-head', heading, this.charge), close),
      body,
      el('footer', '', status),
    );
    dialog.oncancel = (event) => {
      if (event.target !== dialog) return;
      event.preventDefault();
      this.close();
    };
    dialog.onkeydown = (event) => {
      this.key(event);
    };
    this.root.append(dialog);
    // Straight on the machine or on one of its signs. Whoever gave that button a use of its own
    // keeps it for that.
    document.addEventListener(
      'mousedown',
      ({ button: which }) => {
        const { before, facing } = this;
        const { input } = services;
        if (which !== 0 || !before || !facing || !input.pointerLocked) return;
        if (Object.values(input.bindings()).some((codes) => codes.includes('Mouse0'))) return;
        this.open(before.bench, before.site);
      },
      { signal: this.listeners.signal },
    );
    const shut = () => {
      this.close();
    };
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.close();
        this.offer();
      }),
      services.bus.on('interaction:focus-changed', ({ target }) => {
        this.face(target);
      }),
      services.bus.on('survival:collapsed', shut),
    );
  }

  /** They look at this now. A machine among them brings its projector out. */
  private face(target: EntityId | null): void {
    const maker = target === null ? null : this.makers(target);
    if (maker && target !== null) {
      this.before = { ...maker, target };
      this.linger = LINGER;
      this.offer();
    } else this.sign = null;
    this.facing = !!maker;
  }
  private facing = false;
  private covered = false;

  /** Its groups, each as a sign, before the whole of it is wanted. */
  private offer(): void {
    const { before, dialog, projector } = this;
    if (!before || dialog.open) return;
    this.signs = this.shelvesOf(before.bench);
    projector.wait(
      before.site,
      this.signs.map(({ name, sign, tiles }) => ({
        name,
        sign,
        ready: tiles.some(({ ready }) => ready),
      })),
    );
  }

  private leave(): void {
    this.before = this.sign = null;
    this.projector.rest();
  }

  /** The machine whose signs the player looks at, which hang in the air beside it. */
  readonly touched = (): EntityId | null => {
    const { before, dialog, projector, signs } = this;
    const at = before && !dialog.open ? projector.touched() : null;
    this.sign = signs[at ?? -1]?.key ?? null;
    projector.point(at);
    this.root.toggleAttribute('data-sign', at !== null);
    return at === null ? null : (before?.target ?? null);
  };

  private key(event: KeyboardEvent): void {
    const { target, key, code } = event;
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;
    if (this.services?.input.bindings().inventory.includes(code) && !event.repeat) {
      event.preventDefault();
      this.close();
      return;
    }
    // Whoever sets off walks away from it. The arrow keys go about on the sheet.
    const walks = (['move_forward', 'move_back', 'move_left', 'move_right'] as const).some((way) =>
      this.services?.input.bindings()[way].includes(code),
    );
    if (walks && !key.startsWith('Arrow') && !event.repeat && this.onWall) {
      event.preventDefault();
      this.close();
      return;
    }
    const step = { ArrowUp: -1, ArrowDown: 1 }[key];
    const list = target instanceof HTMLElement && target.closest('.kit-list');
    if (!step || !list) return;
    const rows = [...list.querySelectorAll('button')];
    const next = rows[rows.indexOf(target as HTMLButtonElement) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  /** `site` is the machine that holds the sheet up. Without one the bracelet does. */
  open(bench: Bench, site?: Site): void {
    const { services, dialog, projector } = this;
    if (!services || services.clock.paused) return;
    if (dialog.open || this.root.querySelector('dialog[open]')) return;
    this.tidy();
    // On the group that they pointed at, if they did.
    if (site && this.sign !== null) this.shelves.goTo(this.sign);
    this.sign = null;
    this.bench = bench;
    this.relock = services.input.pointerLocked;
    this.sheet.lay();
    // The modal must exist before the pointer is released, or the pause menu takes over.
    dialog.showModal();
    this.sheet.wait();
    dialog.toggleAttribute('data-wall', !!site);
    if (site) {
      projector.show(site, this.wall);
      dialog.dataset['hand'] = projector.hand;
    }
    if (document.pointerLockElement) {
      // Closing before the browser reports this would look like lost focus.
      this.releasing = true;
      this.leaving = false;
      const free = () => {
        this.releasing = false;
        if (this.leaving) this.close();
      };
      document.addEventListener('pointerlockchange', free, { once: true });
      document.exitPointerLock();
    }
    this.play('kit_open');
    this.status.textContent = '';
    this.heading.textContent = site ? 'Fabricator' : bench.name;
    this.draw();
    this.body.scrollTop = 0;
    (
      this.body.querySelector<HTMLElement>(
        ':is(.kit-tile, .kit-list button)[aria-pressed="true"]',
      ) ?? this.body.querySelector<HTMLElement>('button')
    )?.focus();
    this.glitch.start();
  }

  close(): void {
    const { services, dialog } = this;
    if (!services || !dialog.open) return;
    if (this.releasing) {
      this.leaving = true;
      return;
    }
    this.leaving = false;
    this.cancel();
    this.glitch.stop();
    this.projector.hide();
    this.play('kit_close');
    // What is on it goes with it.
    this.tidy = shut(dialog, () => {
      this.body.replaceChildren();
    });
    this.bench = null;
    // It has other things ready now.
    this.offer();
    if (this.relock) services.input.requestPointerLock();
    const { after } = this;
    this.after = null;
    after?.();
  }

  private readonly wall: Canvas = {
    place: (sheet, density) => {
      if (this.sheet.small) this.sheet.lay();
      else this.sheet.place(sheet, density);
    },
  };

  /** What the bracelet holds up. Null while there is nothing, or a machine does it. */
  get picture() {
    return this.dialog.open && !this.projector.lit ? this.sheet : null;
  }

  /** The player's eyes are at the sheet of a machine, and their hands are not in the way. */
  get onWall(): boolean {
    return this.projector.lit;
  }

  private play(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  private say(text: string, cue?: string): void {
    this.status.textContent = text;
    if (cue) this.play(cue);
  }

  /** Rebuild the page and leave the keyboard, and what was scrolled to, where they were. */
  private draw(): void {
    const { body, bench } = this;
    if (!bench) return;
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement ? focused.dataset['key'] : undefined;
    const rolls = () => body.querySelector('.kit-tiles, .kit-main');
    const top = rolls()?.scrollTop ?? 0;
    body.replaceChildren(...this.makePage());
    settle(body);
    const main = rolls();
    if (main) main.scrollTop = top;
    const { charge, capacity } = bench.power;
    this.charge.textContent = `Charge ${String(Math.floor(charge))} / ${String(capacity)}`;
    if (!key) return;
    const same = body.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    (same ?? body.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
  }

  /** What a page drawn by somebody else may do here. */
  private lend(): PageHost | null {
    const camera = this.services?.render.camera;
    if (!camera) return null;
    const { x, y, z } = camera.position;
    return {
      eye: [x, y, z],
      yaw: camera.rotation.y,
      redraw: () => {
        this.draw();
      },
      say: (text, cue) => {
        this.say(text, cue);
      },
      leave: (action) => {
        this.after = action;
        this.close();
      },
    };
  }

  /** What can be made at a bench, sorted into drawers. */
  private shelvesOf(bench: Bench | null): Shelf[] {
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
        working: this.job?.result.item === item.id,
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
    const [first, ...rest] = shelves;
    return first && all.length > known.length + partial.length
      ? [
          {
            ...first,
            hint: 'Handling new materials, scanning broken equipment under water, and experiments at home add recipes.',
          },
          ...rest,
        ]
      : shelves;
  }

  /** The way that they chose to make it, or else the one that can start now. */
  private way({ item, ways }: Goods, bench: Bench | null): RecipeDefinition | undefined {
    const { kit } = this;
    return (
      ways.find(({ id }) => id === this.ways.get(item.id)) ??
      ways.find(({ id }) => id === kit.tracked) ??
      ways.find((recipe) => kit.describe(recipe, bench)?.blocked === null) ??
      ways[0]
    );
  }

  private makePage(): Node[] {
    const { kit, bench, shelves } = this;
    const own = bench?.page && this.lend();
    if (own) return bench.page.nodes(own);
    const all = this.shelvesOf(bench);
    // Open on something useful: the last choice, then the tracked job, then one that can start.
    const tracked = kit.recipes.get(kit.tracked ?? '')?.result.item;
    const start =
      tracked !== undefined && this.goods.has(tracked)
        ? tracked
        : all.flatMap(({ tiles }) => tiles).find(({ ready }) => ready)?.key;
    return shelves.nodes(all, start ?? null, {
      detail: (key) => this.recipeDetail(key),
      act: (key) => {
        this.act(key);
      },
      moved: () => {
        this.play('kit_move');
      },
    });
  }

  /** The obvious thing to do with whatever lies in a drawer is to make it. */
  private act(key: string): void {
    const goods = this.goods.get(key);
    const recipe = goods && this.way(goods, this.bench);
    if (!recipe) this.say('More of its broken pieces have to be scanned first.', 'denied');
    else if (this.job?.id === recipe.id) this.stop();
    else this.make(recipe);
  }

  private recipeDetail(key: string | null): HTMLElement {
    const { kit, bench, job } = this;
    const panel = el('aside', 'kit-detail');
    const goods = this.goods.get(key ?? '');
    const recipe = goods
      ? this.way(goods, bench)
      : kit.recipes.get(key?.startsWith(PART) ? key.slice(PART.length) : '');
    const state = recipe && kit.describe(recipe, bench);
    if (!recipe || !state) return panel;
    const { count } = recipe.result;
    panel.append(...itemWords(kit, state.result));
    if (!kit.knows(recipe)) {
      const { found, needed } = kit.fragments(recipe);
      panel.append(
        el(
          'p',
          'kit-hint',
          `${String(found)} of ${String(needed)} broken pieces scanned. There are more under water.`,
        ),
      );
      return panel;
    }
    panel.append(
      this.waysTo(goods, recipe),
      needsList(kit, state.ingredients),
      el(
        'p',
        'kit-source',
        `Uses ${String(recipe.power)} charge${count > 1 ? ` · makes ${String(count)}` : ''}`,
      ),
    );
    const actions = el('div', 'kit-actions');
    const mine = job?.id === recipe.id;
    if (bench) {
      const make = this.button(
        mine ? 'Cancel' : 'Make',
        () => {
          if (mine) this.stop();
          else this.make(recipe);
        },
        'make',
      );
      // Leave the reason reachable by keyboard instead of a dead control.
      make.setAttribute('aria-disabled', String(!mine && (state.blocked !== null || !!job)));
      make.toggleAttribute('data-working', mine);
      actions.append(make);
    }
    actions.append(
      this.button(
        kit.tracked === recipe.id ? 'Stop tracking' : 'Track',
        () => {
          kit.track(kit.tracked === recipe.id ? null : recipe.id);
          this.say(
            kit.tracked ? 'Tracked. Each find will show what is still needed.' : '',
            'kit_move',
          );
          this.draw();
        },
        'track',
      ),
    );
    panel.append(actions);
    if (state.blocked && !mine) panel.append(el('p', 'kit-blocked', reasons[state.blocked]));
    return panel;
  }

  /** What else it can be made from, for whoever has more of that. */
  private waysTo(goods: Goods | undefined, chosen: RecipeDefinition): HTMLElement | '' {
    const { kit } = this;
    if (!goods || goods.ways.length < 2) return '';
    const from = (recipe: RecipeDefinition) =>
      recipe.ingredients.map(({ item }) => kit.name(item).toLowerCase()).join(' and ');
    const ways = el(
      'div',
      'kit-ways',
      ...goods.ways.map((recipe) => {
        const control = this.button(
          '',
          () => {
            this.ways.set(goods.item.id, recipe.id);
            this.draw();
          },
          `way-${recipe.id}`,
        );
        control.setAttribute('aria-pressed', String(recipe === chosen));
        control.setAttribute('aria-label', `From ${from(recipe)}`);
        control.title = `From ${from(recipe)}`;
        control.append(
          ...recipe.ingredients.map(({ item }) => {
            const { icon: picture = '', tint = '#8899aa' } = kit.items.get(item) ?? {};
            return icon(picture, tint);
          }),
        );
        return control;
      }),
    );
    ways.setAttribute('role', 'group');
    ways.setAttribute('aria-label', 'Ways to make it');
    return ways;
  }

  private make(recipe: RecipeDefinition): void {
    const { bench, kit, services, job } = this;
    if (!bench || !services) return;
    if (job) {
      this.say(`Still making ${kit.name(job.result.item)}.`, 'denied');
      return;
    }
    const blocked = kit.describe(recipe, bench)?.blocked;
    if (blocked) {
      this.say(reasons[blocked], 'denied');
      return;
    }
    const started = performance.now();
    this.working = 0.001;
    this.job = recipe;
    this.play('fabricate_run');
    this.say(`Making ${kit.name(recipe.result.item)}.`);
    this.draw();
    let hums = 1;
    const tick = (now: number) => {
      if (now - started > hums * 900 && recipe.seconds - (now - started) / 1000 > 0.6) {
        hums++;
        this.play('fabricate_run');
      }
      this.working = Math.max(0.001, Math.min(1, (now - started) / (recipe.seconds * 1000)));
      this.body.style.setProperty('--done', this.working.toFixed(3));
      if (this.working < 1) {
        this.frame = requestAnimationFrame(tick);
        return;
      }
      this.cancel();
      // Nothing was held back while the machine ran, so a cancelled job costs nothing.
      const worn = kit.goesOn(recipe.result.item);
      const done = kit.fabricate(recipe, bench);
      const made = kit.items.get(recipe.result.item);
      const build = keyName(services.input, 'build');
      const next =
        made?.equipment?.effects.buildMetres && build
          ? ` Press ${build} anywhere to build with it.`
          : '';
      this.say(
        done
          ? `${kit.name(recipe.result.item)} made${worn ? ' and put on' : ''}.${next}`
          : 'The job could not finish.',
        done ? 'fabricate_done' : 'denied',
      );
      if (done) services.bus.emit('save:requested', { reason: 'checkpoint' });
      this.draw();
      if (done) this.shelves.flash(recipe.result.item);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private stop(): void {
    this.cancel();
    this.say('Stopped. Nothing was used.');
    this.draw();
  }

  private cancel(): void {
    cancelAnimationFrame(this.frame);
    this.working = 0;
    this.job = null;
    this.body.style.removeProperty('--done');
  }

  update(dt: number): void {
    if (this.before && !this.dialog.open) {
      if (!this.facing) this.linger -= dt;
      // It would shine through whatever the bracelet holds up before it.
      const covered = !!this.root.querySelector('dialog[open]');
      if (this.linger <= 0) this.leave();
      else if (covered) this.projector.rest();
      else if (this.covered) this.offer();
      this.covered = covered;
    }
    // The machine takes a moment to bring its projector out, and then says where the sheet is.
    if (this.dialog.open && !this.projector.lit) this.sheet.settle();
  }

  dispose(): void {
    this.cancel();
    this.glitch.stop();
    for (const off of this.off.splice(0)) off();
    this.listeners.abort();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

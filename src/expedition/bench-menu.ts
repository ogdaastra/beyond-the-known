import {
  audioCueId,
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type RecipeDefinition,
  type Unsubscribe,
} from '../contracts';
import { keyName, MENU, shut } from '../core';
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
import type { Plate, Prints } from './printer';
import type { Canvas, Site, WallProjector } from './wall-projector';
import './bench-menu.css';

/** Opens a bench at its own work, or its storage beside the pack. */
export type OpenBench = (bench: Bench, page: KitTab | 'make', site?: Site) => void;

/** A machine that the player can stand before, and what it works with. */
export interface Maker {
  readonly bench: Bench;
  readonly site: Site;
}
/** Metres from a machine at which it greets somebody, lets them go, and forgets that it was shut. */
const [NEAR, FAR, GONE] = [2.2, 2.9, 2.5];
/** Seconds that they look at it before it does. Whoever only walks past sees nothing of it. */
const DWELL = 0.18;
/** Radians from the way they look to it at which it goes, and the seconds that this takes. */
const [ASIDE, LINGER] = [0.95, 0.3];
/** Seconds in which a click was meant for whatever they did before it came up. */
const FRESH = 0.4;
/** Seconds between looks at whether the machine still stands, and has not been flooded. */
const CHECK = 0.5;
/** Both hands are on something else. */
const BUSY = ['use_equipment', 'scan', 'glance'] as const;
/** Pixels that the pointer goes over the drawer before that comes back from beside the plate. */
const STIR = 40;
/** How often a running machine is heard, in seconds, and how long before the end no more. */
const [HUM, LAST] = [0.9, 0.6];

/** Before the name of a recipe that is only known in part. The others go by what they make. */
const PART = 'part-';

/**
 * Everything that is made or worked on at a bench, on a sheet of light of its own. A fabricator
 * holds it out by itself to whoever walks up to it, and takes it back once they walk away. It hangs
 * beside them (`data-beside`): the mouse is a pointer, and all else is theirs as before. Any other
 * bench leaves it to the bracelet, and is a menu like others. The game goes on behind both.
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
  /** Where what is made here is laid down. */
  private plate: Plate | null = null;
  private readonly shelves = new Shelves();
  /** What can be made here, by what it is, and the way that was chosen where there are several. */
  private readonly goods = new Map<string, Goods>();
  private readonly ways = new Map<string, string>();
  /** What it is at work on, for how long already, and whether that goes on with nobody there. */
  private job: {
    readonly recipe: RecipeDefinition;
    readonly bench: Bench;
    readonly alone: boolean;
    ran: number;
    hums: number;
  } | null = null;
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** Clears the sheet that was closed last, if it is still going from view. */
  private tidy = () => {};
  /** What to do once this is shut. */
  private after: (() => void) | null = null;
  /** The machine that holds the sheet out now. */
  private host: Site | null = null;
  /** What they look at, and the machine that is, or was last. */
  private target: EntityId | null = null;
  private before: (Maker & { readonly target: EntityId }) | null = null;
  /** Shut by hand. It stays shut until they have been away. */
  private dismissed = false;
  /** Seconds that they have looked at it, or away from it, and since it came up or was checked. */
  private looked = 0;
  private age = 0;
  private checked = 0;
  /** They took hold of it from further off than it would have greeted them. */
  private far = FAR;
  /** How far the pointer went over the drawer while that is out of the way. Then it is wanted. */
  private stirred = 0;
  /** Something that it shows has changed. */
  private stale = false;
  /** The mouse is to turn the view again, as soon as the browser allows that. */
  private wants = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly projector: WallProjector,
    /** The machine that has this name in the world, if it is one. */
    private readonly makers: (target: EntityId) => Maker | null = () => null,
    /** Whether a machine opens by itself. Else it waits to be used. */
    private readonly greets: () => boolean = () => true,
    /** Shows what is made while it is. */
    private readonly prints?: Prints,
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
    this.listen(services);
  }

  private listen({ bus, input }: GameServices): void {
    const { dialog, root } = this;
    const { signal } = this.listeners;
    const early = { signal, capture: true };
    // The keys stay with the game when something on it is clicked, or the next jump would press it.
    dialog.addEventListener(
      'mousedown',
      (event) => {
        if (this.host) event.preventDefault();
      },
      { signal },
    );
    // The drawer hangs before the plate, so it gives way to what is being made there.
    dialog.addEventListener(
      'pointermove',
      ({ target, movementX, movementY }) => {
        if (target instanceof Element && target.closest('.kit-shelves'))
          this.stirred += Math.hypot(movementX, movementY);
      },
      { signal },
    );
    dialog.addEventListener(
      'focusin',
      ({ target }) => {
        if (target instanceof Element && target.closest('.kit-shelves')) this.stirred = STIR;
      },
      { signal },
    );
    for (const kind of ['click', 'dblclick'])
      dialog.addEventListener(
        kind,
        (event) => {
          if (!dialog.hasAttribute('data-fresh')) return;
          event.preventDefault();
          event.stopPropagation();
        },
        early,
      );
    // Space jumps, also for somebody who has gone about on it with the keys. Enter presses.
    dialog.addEventListener(
      'keyup',
      (event) => {
        if (this.host && event.code === 'Space') event.preventDefault();
      },
      { signal },
    );
    // No browser tells a dialog like this one about Escape.
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.code !== 'Escape' || !this.host || root.querySelector(MENU)) return;
        event.preventDefault();
        event.stopPropagation();
        this.close();
      },
      early,
    );
    document.addEventListener(
      'pointerlockchange',
      () => {
        if (input.pointerLocked) {
          // It was asked for before the sheet came up, or before they let go of the controller.
          if (this.host && input.device === 'keys') this.free();
          else this.wants = false;
        } else this.hold();
      },
      { signal },
    );
    // Some browsers only give it to somebody who has just pressed something.
    document.addEventListener(
      'keydown',
      () => {
        this.hold();
      },
      { signal },
    );
    window.addEventListener(
      'blur',
      () => {
        this.wants = false;
      },
      { signal },
    );
    const gone = () => {
      this.drop();
      this.dismissed = false;
      this.close();
    };
    this.off.push(
      bus.on('save:loaded', gone),
      bus.on('survival:collapsed', gone),
      bus.on('interaction:focus-changed', ({ target }) => {
        this.face(target);
      }),
      bus.on('inventory:changed', () => {
        this.stale = true;
      }),
      bus.on('input:device-changed', ({ device }) => {
        if (!this.host) return;
        if (device === 'keys') this.free();
        else this.settleOn();
      }),
    );
  }

  /** The mouse is a pointer from here on. */
  private free(): void {
    if (!document.pointerLockElement) return;
    this.relock = true;
    document.exitPointerLock();
  }

  /** The mouse turns the view again. */
  private hold(): void {
    const { services, wants, root, dialog } = this;
    if (!wants || !services || services.input.pointerLocked) return;
    if (dialog.open || services.clock.paused || root.querySelector(MENU)) this.wants = false;
    else services.input.requestPointerLock();
  }

  /** They look at this now. */
  private face(target: EntityId | null): void {
    this.target = target;
    const maker = target === null ? null : this.makers(target);
    if (maker && target !== null) {
      if (this.before?.target !== target) {
        this.dismissed = false;
        this.looked = 0;
      }
      this.before = { ...maker, target };
    }
    this.mark();
  }

  /** Whether they look at the machine itself or at something else that can be used. */
  private mark(): void {
    const { host, before, target, dialog, root } = this;
    const own = target === before?.target;
    dialog.toggleAttribute('data-other', !!host && target !== null && !own);
    root.toggleAttribute('data-served', !!host && own);
  }

  /** Greets whoever stands before a machine, and lets them go again. */
  private attend(dt: number): void {
    const { services, before, projector, host, dialog, root } = this;
    if (!services || !before) return;
    const blocked = services.clock.paused || !!root.querySelector(MENU);
    if (!host && (dialog.open || blocked)) {
      this.looked = 0;
      return;
    }
    const far = projector.distance(before.site);
    if (far > GONE) this.dismissed = false;
    const at = this.target === before.target;
    if (!host) {
      const { input } = services;
      const free = !this.dismissed && this.greets() && !this.sheet.small;
      const meant = at && far < NEAR && !BUSY.some((action) => input.isDown(action));
      this.looked = free && meant ? this.looked + dt : 0;
      if (this.looked < DWELL) return;
      const maker = this.makers(before.target);
      if (maker) this.rise(maker, false);
      else this.before = null;
      return;
    }
    this.age += dt;
    if (this.age > FRESH) dialog.removeAttribute('data-fresh');
    this.checked += dt;
    const stands = this.checked < CHECK || !!this.makers(before.target);
    if (this.checked >= CHECK) this.checked = 0;
    const sees = at || projector.away(host) < ASIDE;
    this.looked = sees ? 0 : this.looked + dt;
    if (blocked || !stands || this.sheet.small || far > this.far || this.looked > LINGER)
      this.fold();
  }

  private key(event: KeyboardEvent): void {
    const { target, key, code } = event;
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;
    if (!this.host && this.services?.input.bindings().inventory.includes(code) && !event.repeat) {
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

  /** `site` is the machine that holds the sheet out. Without one the bracelet does. */
  open(bench: Bench, site?: Site): void {
    const { services, dialog, root, projector } = this;
    if (!services || services.clock.paused || root.querySelector(MENU)) return;
    if (site && !this.sheet.small) {
      // It is up already, and they may want the keys on it.
      if (this.host) this.settleOn();
      else this.rise({ bench, site }, true);
      return;
    }
    const relock = this.host ? this.relock : services.input.pointerLocked;
    if (this.host) this.fold();
    if (dialog.open) return;
    projector.hide(true);
    this.tidy();
    this.wants = false;
    this.bench = bench;
    this.plate = site?.plate ?? bench.serves ?? null;
    this.relock = relock;
    this.sheet.lay();
    // The modal must exist before the pointer is released, or the pause menu takes over.
    dialog.showModal();
    this.sheet.wait();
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
    this.begin(site ? 'Fabricator' : bench.name);
    this.settleOn();
  }

  private begin(name: string): void {
    this.play('kit_open');
    this.status.textContent = '';
    this.heading.textContent = name;
    this.draw();
    this.body.scrollTop = 0;
    this.glitch.start();
  }

  /** The keys and the buttons of a controller go about on it from here. */
  private settleOn(): void {
    const { body } = this;
    const chosen = ':is(.kit-tile, .kit-list button)[aria-pressed="true"]';
    (body.querySelector<HTMLElement>(chosen) ?? body.querySelector<HTMLElement>('button'))?.focus();
  }

  /** A machine holds its sheet out. `asked` is by somebody who used it. */
  private rise({ bench, site }: Maker, asked: boolean): void {
    const { services, dialog, projector } = this;
    if (!services) return;
    const { input } = services;
    this.tidy();
    this.bench = bench;
    this.host = site;
    this.plate = site.plate;
    this.dismissed = false;
    this.looked = this.age = this.checked = 0;
    this.far = Math.max(FAR, projector.distance(site) + 0.5);
    this.relock = input.pointerLocked || this.wants;
    this.wants = false;
    this.sheet.lay();
    // Not as a menu, which would take the keys and everything behind it. It has to be there before
    // the pointer is free, or the pause menu takes over.
    for (const name of ['data-beside', 'data-walk', 'data-wall', 'data-fresh'])
      dialog.setAttribute(name, '');
    dialog.open = true;
    this.sheet.wait();
    projector.show(site, this.wall);
    dialog.dataset['hand'] = projector.hand;
    if (input.device === 'keys') this.free();
    this.begin('Fabricator');
    if (asked || input.device === 'pad') this.settleOn();
    this.mark();
  }

  /** The machine takes its sheet back, and the mouse turns the view again. */
  private fold(): void {
    const { services, dialog, projector, body } = this;
    if (!services || !this.host) return;
    this.host = null;
    this.looked = 0;
    this.glitch.stop();
    projector.hide();
    this.play('kit_close');
    this.tidy = shut(dialog, () => {
      body.replaceChildren();
      for (const name of ['data-beside', 'data-walk', 'data-wall', 'data-astray'])
        dialog.removeAttribute(name);
    });
    dialog.removeAttribute('data-fresh');
    this.bench = null;
    this.mark();
    this.wants = this.relock;
    this.hold();
  }

  /** Put away by hand. */
  close(): void {
    const { services, dialog } = this;
    if (!services || !dialog.open) return;
    const { after } = this;
    if (this.host) {
      this.dismissed = true;
      this.fold();
    } else {
      if (this.releasing) {
        this.leaving = true;
        return;
      }
      this.leaving = false;
      if (!this.job?.alone) this.drop();
      this.glitch.stop();
      this.play('kit_close');
      // What is on it goes with it.
      this.tidy = shut(dialog, () => {
        this.body.replaceChildren();
      });
      this.bench = null;
      if (this.relock) services.input.requestPointerLock();
    }
    this.after = null;
    after?.();
  }

  private readonly wall: Canvas = {
    place: (sheet, density) => {
      this.dialog.toggleAttribute('data-astray', !sheet && !!this.host);
      if (sheet) this.sheet.place(sheet, density);
    },
  };

  /** What the bracelet holds up. Null while there is nothing, or a machine does it. */
  get picture() {
    return this.dialog.open && !this.host ? this.sheet : null;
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
    this.stale = false;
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
    const { stirred } = this;
    (same ?? body.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
    this.stirred = stirred;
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
    else if (this.job?.recipe.id === recipe.id) this.stop();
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
    const mine = job?.recipe.id === recipe.id;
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
      this.say(`Still making ${kit.name(job.recipe.result.item)}.`, 'denied');
      return;
    }
    const blocked = kit.describe(recipe, bench)?.blocked;
    if (blocked) {
      this.say(reasons[blocked], 'denied');
      return;
    }
    this.working = 0.001;
    this.job = { recipe, bench, alone: !!this.host, ran: 0, hums: 1 };
    this.prints?.begin(recipe.result.item, this.plate, recipe.seconds);
    this.stirred = 0;
    this.play('fabricate_run');
    this.say(`Making ${kit.name(recipe.result.item)}.`);
    this.draw();
  }

  /** The machine goes on with what it was given, also when nobody looks at it any more. */
  private run(dt: number): void {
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
    this.body.style.setProperty('--done', this.working.toFixed(3));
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
    if (done && this.bench) this.shelves.flash(recipe.result.item);
  }

  private stop(): void {
    this.drop();
    this.say('Stopped. Nothing was used.');
    this.draw();
  }

  private drop(): void {
    this.prints?.end(false);
    this.working = 0;
    this.job = null;
    this.body.style.removeProperty('--done');
  }

  update(dt: number): void {
    if (!this.services?.clock.paused) this.run(dt);
    this.attend(dt);
    if (this.host && this.stale) this.draw();
    const aside = !!this.host && !!this.prints?.showing && this.stirred < STIR;
    this.dialog.toggleAttribute('data-aside', aside);
    // From outside a vehicle there is no arm to hold it, and nobody says where it is.
    if (this.dialog.open && !this.host) this.sheet.settle();
  }

  dispose(): void {
    this.drop();
    this.glitch.stop();
    for (const off of this.off.splice(0)) off();
    this.listeners.abort();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

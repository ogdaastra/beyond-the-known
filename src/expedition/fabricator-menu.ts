import {
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type RecipeDefinition,
  type Unsubscribe,
  type Vec2,
} from '../contracts';
import { keyName, mayMove, MENU, reach, shut } from '../core';
import type { Maker, Makers } from './bench-menu';
import { el } from './el';
import type { Bench, Expedition } from './expedition';
import { hologram } from './hologram';
import { icon } from './icons';
import { describeEffects, describeModule } from './item-words';
import { reasons } from './kit-menu';
import { button } from './kit-parts';
import { shelfSign } from './shelf-signs';
import type { Shelf, Tile } from './shelves';
import { StandingSheet } from './standing-sheet';
import type { Site, WallProjector } from './wall-projector';
import type { Plan, Workshop } from './workshop';
import './fabricator-menu.css';

/** Metres from a machine at which it greets somebody, lets them go, and forgets that it was shut. */
const [NEAR, FAR, GONE] = [1.9, 2.7, 2.3];
/** Seconds that they look at it before it does. Whoever only walks past sees nothing of it. */
const DWELL = 0.15;
/** Radians from the way they look to the hologram at which it goes, and the seconds that takes. */
const [ASIDE, LINGER] = [0.7, 0.35];
/** Seconds in which a click was meant for whatever they did before it came up. */
const FRESH = 0.35;
/** Seconds between looks at whether the machine still stands, and has not been flooded. */
const CHECK = 0.5;
/** Seconds of looking at something else after which one that was shut by hand opens again. */
const ELSEWHERE = 1;
/** Seconds on a thing before the page about it opens. Whoever sweeps over it is on their way. */
const MEANT = 0.05;
/** Seconds after a press in which another on the same thing is only an unsteady finger. */
const AGAIN = 0.45;
/** The same for whoever makes one after the other, and presses quickly on purpose. */
const QUICK = 0.12;
/** Seconds after a press in which somebody who did not want to watch is not shown more of the same. */
const HURRY = 3;
/** Milliseconds that something stays pressed after a button of a controller was. */
const PRESSED = 130;
/** Seconds in which the view turns by itself to have all of the hologram in it. */
const PULL = 1.4;
/** Both hands are on something else. */
const BUSY = ['use_equipment', 'scan', 'glance'] as const;
const OUT = 'cubic-bezier(0.2, 0.85, 0.3, 1)';

const ways: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/**
 * The menu of a fabricator, which is a hologram in the machine itself. It comes on for whoever
 * walks up, stands still in its frame, and goes off once they leave. Nothing else stops for it
 * (`data-beside`). Whatever is in the middle of the view is what a controller is on, and a mouse is
 * an ordinary pointer until they leave.
 *
 * On the left are the groups. One that is pressed opens sideways into the things in it, and shuts
 * again when it is pressed once more. A press on a thing makes it. What cannot be made yet is
 * tracked instead, and what can be made in several ways opens into those.
 *
 * While something is made, all of this rolls up into a line at the top of the machine, because the
 * thing itself stands right behind it. It comes down again once that has been handed over. A press
 * anywhere on it is enough of that: the thing is done at once. From there on it stays down, and
 * each further press makes one more of it, until they pause or make something else.
 */
export class FabricatorMenu implements GameSystem {
  readonly id = 'fabricator-menu';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly listeners = new AbortController();
  private readonly dialog = el('dialog', 'fabricator-menu');
  private readonly sheet = new StandingSheet(this.dialog);
  private readonly glow = hologram(this.dialog, 'fabricator-tear');
  private readonly rail = el('nav', 'fab-rail');
  private readonly drawer = el('div', 'fab-drawer');
  private readonly pane = el('aside', 'fab-pane');
  private readonly status = el('p', 'fab-status');
  private readonly charge = el('p', 'fab-charge');
  /** What a press does while they watch, and the way out of a job that they did not mean. */
  private readonly skip = el('p', 'fab-skip');
  private readonly halt = button('Stop', () => {
    this.works.stop();
  });
  private bench: Bench | null = null;
  private shelves: readonly Shelf[] = [];
  /** The group that is open, and the one that was last, for the next time. */
  private open_: string | null = null;
  private last: string | null = null;
  /** What the page is about, and what they are on that it should be about. */
  private told: string | null = null;
  private wish: string | null = null;
  private wished = 0;
  /** Its ways to be made lie open, and the page stays with it until one is pressed. */
  private choosing = false;
  /** What the pointer, the middle of the view or the keyboard is on. */
  private lit: HTMLElement | null = null;
  /** The middle of the view, or the pointer, is on the hologram. */
  private on = false;
  /** Where the pointer is. Null while the keys go about on it, or nobody has moved it. */
  private pointer: Vec2 | null = null;
  /** What was pressed last, the seconds since, and for how many another press does not count. */
  private pressed: { readonly key: string; readonly rest: number; since: number } | null = null;
  /** There is something to watch on the plate, and it is out of the way for that. */
  private away = false;
  /** Seconds for which they are still in a hurry, and what they make one after the other. */
  private hurry = 0;
  private made: RecipeDefinition | null = null;
  /** What was made while it was out of the way. */
  private fresh: string | null = null;
  private relock = false;
  /** Clears the sheet that went last, if it is still going from view. */
  private tidy = () => {};
  /** The machine that shows it now. */
  private host: Site | null = null;
  /** What they look at, and the machine that is, or was last. */
  private target: EntityId | null = null;
  private before: (Maker & { readonly target: EntityId }) | null = null;
  /** Shut by hand. It stays shut until they have been away, or have looked elsewhere for a while. */
  private dismissed = false;
  private aside = 0;
  /** Seconds that they have looked at it, or away from it, and since it came up or was checked. */
  private looked = 0;
  private age = 0;
  private checked = 0;
  /** Something that it shows has changed. */
  private stale = false;
  /** The mouse is to turn the view again, as soon as the browser allows that. */
  private wants = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly works: Workshop,
    private readonly projector: WallProjector,
    private readonly makers: Makers = () => null,
    /** Opens an ordinary menu instead, in a window that has no room for a hologram. */
    private readonly flat: (maker: Maker) => void = () => undefined,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { dialog, rail, drawer, pane, status, charge, skip, halt } = this;
    dialog.setAttribute('aria-label', 'Bodger');
    rail.setAttribute('aria-label', 'Groups');
    drawer.id = 'fabricator-drawer';
    drawer.setAttribute('role', 'group');
    status.setAttribute('role', 'status');
    halt.className = 'fab-stop';
    halt.hidden = true;
    dialog.prepend(rail, drawer, pane, el('footer', 'fab-foot', status, skip, halt, charge));
    const aim = el('div', 'fab-aim');
    aim.setAttribute('aria-hidden', 'true');
    this.root.append(dialog, aim);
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
        event.preventDefault();
      },
      { signal },
    );
    dialog.addEventListener(
      'click',
      (event) => {
        const early = this.age <= FRESH;
        const watching = this.away && !this.halt.contains(event.target as Node);
        if (!early && !watching) return;
        event.preventDefault();
        event.stopPropagation();
        if (!early) this.enough();
      },
      early,
    );
    dialog.addEventListener(
      'keydown',
      (event) => {
        this.key(event);
      },
      { signal },
    );
    // Space jumps, also for somebody who has gone about on it with the keys. Enter presses.
    dialog.addEventListener(
      'keyup',
      (event) => {
        if (event.code === 'Space') event.preventDefault();
      },
      { signal },
    );
    dialog.addEventListener(
      'focusin',
      ({ target }) => {
        this.pointer = null;
        this.light(target instanceof HTMLElement ? target.closest('button') : null);
      },
      { signal },
    );
    document.addEventListener(
      'mousemove',
      ({ clientX, clientY }) => {
        // A finger is gone from where it was, and only presses.
        const free = !document.pointerLockElement && input.device !== 'touch';
        this.pointer = free ? [clientX, clientY] : null;
      },
      { signal },
    );
    // A click beside it is for the world, which takes the mouse with it.
    document.addEventListener(
      'mousedown',
      ({ target }) => {
        if (this.host && this.age > FRESH && target instanceof HTMLCanvasElement) this.close();
      },
      early,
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
          // It was asked for before this came up, or before they let go of the controller.
          if (this.host && input.device === 'keys') this.free();
          else this.wants = false;
        } else this.hold();
      },
      { signal },
    );
    // Enter goes onto it, for whoever plays without a mouse. The arrow keys go about on it then.
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Enter' || !this.host || root.querySelector(MENU)) return;
        if (input.device !== 'keys' || dialog.contains(document.activeElement)) return;
        event.preventDefault();
        this.rail
          .querySelector<HTMLElement>('[aria-expanded="true"], button')
          ?.focus({ focusVisible: true });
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
      this.works.drop();
      this.dismissed = false;
      this.fold();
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
        this.pointer = null;
        if (device === 'keys') this.free();
        else {
          if (dialog.contains(document.activeElement))
            (document.activeElement as HTMLElement).blur();
          input.requestPointerLock();
        }
        this.tell(this.told);
      }),
    );
  }

  /* ------------------------------------------------------------------- Coming and going */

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
  }

  /** Greets whoever stands before a machine, and lets them go again. */
  private attend(dt: number): void {
    const { services, before, projector, host, root } = this;
    if (!services || !before) return;
    const blocked = services.clock.paused || !!root.querySelector(MENU);
    if (!host && blocked) {
      this.looked = 0;
      return;
    }
    const far = projector.distance(before.site);
    const at = this.target === before.target;
    this.aside = at ? 0 : this.aside + dt;
    if (far > GONE || this.aside > ELSEWHERE) this.dismissed = false;
    if (!host) {
      const { input } = services;
      const meant = at && far < NEAR && !BUSY.some((action) => input.isDown(action));
      this.looked = !this.dismissed && meant ? this.looked + dt : 0;
      if (this.looked < DWELL) return;
      const maker = this.makers(before.target);
      if (!maker) this.before = null;
      else if (this.sheet.small) {
        this.dismissed = true;
        this.looked = 0;
        this.flat(maker);
      } else this.rise(maker);
      return;
    }
    this.age += dt;
    this.checked += dt;
    const stands = this.checked < CHECK || !!this.makers(before.target);
    if (this.checked >= CHECK) this.checked = 0;
    this.looked = projector.away(host) < ASIDE ? 0 : this.looked + dt;
    if (blocked || !stands || this.sheet.small || far > FAR || this.looked > LINGER) this.fold();
  }

  private rise({ bench, site }: Maker): void {
    const { services, dialog, projector, works, glow } = this;
    if (!services) return;
    const { input } = services;
    this.tidy();
    this.bench = bench;
    this.host = site;
    this.dismissed = this.choosing = this.on = false;
    this.looked = this.age = this.checked = 0;
    this.pointer = this.pressed = this.wish = this.fresh = null;
    this.hurry = 0;
    this.relock = input.pointerLocked || this.wants;
    this.wants = false;
    // Not as a menu, which would take the keys and everything behind it. It has to be there before
    // the pointer is free, or the pause menu takes over.
    for (const name of ['data-beside', 'data-walk']) dialog.setAttribute(name, '');
    dialog.open = true;
    this.sheet.wait();
    projector.show(site, (sheet, density) => {
      dialog.toggleAttribute('data-astray', !sheet);
      if (sheet) this.sheet.place(sheet, density);
    });
    if (input.device === 'keys') this.free();
    works.front = {
      say: (text) => {
        this.say(text);
      },
      changed: () => {
        this.stale = true;
      },
      made: (item) => {
        if (this.away) this.fresh = item;
        else this.flash(item);
      },
    };
    works.play('kit_open');
    // Something may still be on the plate from before.
    const [there, last] = [works.shows(site.plate), this.made?.result.item];
    if (works.job) this.say(`Making ${this.kit.name(works.job.recipe.result.item).toLowerCase()}.`);
    else this.say(there && last ? `${this.kit.name(last)} made.` : '');
    if (!works.job) dialog.style.setProperty('--done', '1');
    this.shelves = works.shelves(bench);
    const start = works.start(this.shelves);
    const kept = this.shelves.find(({ key }) => key === this.last) ?? this.holding(start);
    this.open_ = (kept ?? this.shelves[0])?.key ?? null;
    this.told = this.first(start);
    this.draw();
    this.part(there);
    glow.start();
  }

  /** It goes off, and the mouse turns the view again. */
  private fold(): void {
    const { dialog, projector, works, drawer, rail, pane } = this;
    if (!this.host) return;
    this.host = null;
    this.looked = 0;
    works.front = null;
    this.light(null);
    this.on = this.away = false;
    this.root.removeAttribute('data-aimed');
    this.glow.stop();
    projector.hide();
    works.play('kit_close');
    this.tidy = shut(dialog, () => {
      for (const part of [drawer, rail, pane]) part.replaceChildren();
      for (const name of ['data-beside', 'data-walk', 'data-astray', 'data-away'])
        dialog.removeAttribute(name);
      this.sheet.lay();
    });
    this.bench = null;
    this.wants = this.relock;
    this.hold();
  }

  /** Put away by hand. It comes back once they have been away, or have looked elsewhere. */
  close(): void {
    if (!this.host) return;
    this.dismissed = true;
    this.aside = 0;
    this.fold();
  }

  /** How much somebody is at it, from 0 to 1. It takes a moment to change. */
  near = 0;
  /** Whether a machine shows its hologram now. */
  get up(): boolean {
    return !!this.host;
  }

  /**
   * How the view turns by itself for somebody who points at things, until all of the
   * hologram is in it: to the right and down, from -1 to 1.
   */
  readonly pull = (): Vec2 =>
    this.host && this.age < PULL && this.services && this.services.input.device !== 'pad'
      ? this.projector.over()
      : [0, 0];

  /** Out of the way of what is on the plate, or back. */
  private part(away: boolean): void {
    const { dialog, projector, services, fresh, skip } = this;
    this.away = projector.dim = away;
    dialog.toggleAttribute('data-away', away);
    if (away) {
      skip.textContent = services ? `${this.pressing(services)} · Skip` : '';
      return;
    }
    this.fresh = null;
    if (fresh !== null) this.flash(fresh);
  }

  /** They have seen enough. It is done now, and more of the same is not shown to them. */
  private enough(): void {
    const { pressed, works, told } = this;
    if (pressed && pressed.since < pressed.rest) return;
    this.pressed = { key: told ?? '', rest: AGAIN, since: 0 };
    this.hurry = HURRY;
    works.rush();
    this.part(false);
  }

  /* --------------------------------------------------------------------- Going about on it */

  /** A button of a controller. True if it was for this. All others do what they always do. */
  press(code: string, again: boolean): boolean {
    const { services, lit, on } = this;
    if (!services || !this.host || !on || this.age < FRESH) return false;
    if (!services.input.bindings().use_equipment.includes(code)) return false;
    if (again) return true;
    if (this.away && lit !== this.halt) this.enough();
    else if (lit) this.push(lit);
    return true;
  }

  private push(lit: HTMLElement): void {
    lit.dispatchEvent(new Event('pad:press', { bubbles: true }));
    lit.setAttribute('data-pressed', '');
    window.setTimeout(() => {
      lit.removeAttribute('data-pressed');
    }, PRESSED);
    lit.click();
  }

  private key(event: KeyboardEvent): void {
    const way = ways[event.key];
    const { target } = event;
    if (!way || !(target instanceof HTMLElement)) return;
    event.preventDefault();
    event.stopPropagation();
    if (this.away) return;
    const from = target.getBoundingClientRect();
    let [best, least]: [HTMLElement | null, number] = [null, Infinity];
    for (const each of this.dialog.querySelectorAll('button')) {
      const far = each === target ? null : reach(from, each.getBoundingClientRect(), way);
      if (far !== null && far < least) [best, least] = [each, far];
    }
    best?.focus({ focusVisible: true });
  }

  /** What lies under the pointer, or in the middle of the view for a controller. */
  private aim(): void {
    const { services, dialog, pointer, root } = this;
    if (!services) return;
    const pad = services.input.device === 'pad';
    const at = pad ? ([innerWidth / 2, innerHeight / 2] as const) : pointer;
    if (!at) {
      root.removeAttribute('data-aimed');
      if (!dialog.contains(document.activeElement)) this.light(null);
      return;
    }
    const under = document.elementFromPoint(...at);
    this.on = !!under && dialog.contains(under);
    // The line at the top is one long way out of a job for a stick, which is slow to aim.
    const out = pad && this.away && this.works.job && under?.closest('.fab-foot');
    this.light(this.on ? (under?.closest('button') ?? (out ? this.halt : null)) : null);
    // Nothing has to be hit while they watch, except for the way out.
    root.toggleAttribute('data-aimed', pad && (!this.away || !!this.lit));
  }

  private light(on: HTMLElement | null): void {
    if (on === this.lit) return;
    this.lit?.removeAttribute('data-lit');
    on?.setAttribute('data-lit', '');
    this.lit = on;
    this.wish = on?.matches('.fab-tile') ? (on.dataset['key'] ?? null) : null;
    this.wished = 0;
    this.next();
  }

  /* ------------------------------------------------------------------------- What is on it */

  private say(text: string): void {
    this.status.textContent = text;
  }

  private holding(key: string | null): Shelf | undefined {
    return this.shelves.find(({ tiles }) => tiles.some((tile) => tile.key === key));
  }
  private get shelf(): Shelf | undefined {
    return this.shelves.find(({ key }) => key === this.open_);
  }
  /** What the page is about before they have been on anything in a group. */
  private first(start: string | null = null): string | null {
    const tiles = this.shelf?.tiles ?? [];
    const one =
      tiles.find(({ working }) => working) ??
      tiles.find(({ key }) => key === start) ??
      tiles.find(({ ready }) => ready) ??
      tiles[0];
    return one?.key ?? null;
  }

  /** Everything as it is now. What is there already stays, so nobody loses what they are on. */
  private draw(): void {
    const { bench, works, rail, drawer } = this;
    this.stale = false;
    if (!bench) return;
    this.shelves = works.shelves(bench);
    if (this.open_ !== null && !this.shelf) this.open_ = this.shelves[0]?.key ?? null;
    const same = (box: Element, keys: readonly string[]) =>
      [...box.querySelectorAll('button')].map(({ dataset }) => dataset['key']).join() ===
      keys.join();
    const groups = this.shelves;
    if (
      !same(
        rail,
        groups.map(({ key }) => key),
      )
    )
      rail.replaceChildren(...groups.map((shelf) => this.group(shelf)));
    rail.toggleAttribute('data-full', groups.length > 7);
    for (const [i, shelf] of groups.entries()) {
      const control = rail.children[i];
      const ready = shelf.tiles.filter((tile) => tile.ready).length;
      control?.setAttribute('aria-expanded', String(shelf.key === this.open_));
      control?.toggleAttribute('data-ready', ready > 0);
      control?.setAttribute(
        'aria-label',
        ready ? `${shelf.name}, ${String(ready)} ready` : shelf.name,
      );
    }
    const { shelf } = this;
    const tray = drawer.querySelector('.fab-tray:not([data-going])');
    if (!shelf) tray?.remove();
    else if (
      !tray ||
      !same(
        tray,
        shelf.tiles.map(({ key }) => key),
      )
    ) {
      tray?.remove();
      drawer.append(this.tray(shelf));
    } else
      for (const [i, tile] of shelf.tiles.entries()) {
        const control = tray.querySelectorAll('button')[i];
        if (control) this.state(control, tile);
      }
    drawer.setAttribute('aria-label', shelf?.name ?? '');
    drawer.toggleAttribute('data-shut', !shelf);
    this.tell(this.told);
    const { charge, capacity } = bench.power;
    this.charge.textContent = `Charge ${String(Math.floor(charge))} of ${String(capacity)}`;
  }

  private group({ key, name, sign }: Shelf): HTMLButtonElement {
    const control = button(
      '',
      () => {
        this.turn(key);
      },
      key,
    );
    control.className = 'fab-group';
    control.setAttribute('aria-controls', this.drawer.id);
    control.append(shelfSign(sign), el('span', '', name));
    return control;
  }

  /** A group opens sideways, and whatever was open goes back in behind the groups. */
  private turn(key: string): void {
    const { drawer, works, pane } = this;
    const old = drawer.querySelector<HTMLElement>('.fab-tray:not([data-going])');
    this.open_ = key === this.open_ ? null : key;
    this.last = this.open_ ?? this.last;
    this.choosing = false;
    this.pressed = null;
    works.play('kit_move');
    if (!works.job) this.say('');
    const moves = mayMove(drawer);
    if (old && moves) {
      old.setAttribute('data-going', '');
      old.setAttribute('inert', '');
      const going = old.animate(
        { translate: ['0', '-104%'] },
        { duration: 130, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)', fill: 'forwards' },
      );
      going.onfinish = going.oncancel = () => {
        old.remove();
      };
    } else old?.remove();
    this.told = this.first();
    this.draw();
    if (!moves) return;
    const come = (what: Element | null, from: string, delay: number) =>
      what?.animate(
        { translate: [from, '0'] },
        { duration: 240, delay, easing: OUT, fill: 'backwards' },
      );
    const wait = old ? 90 : 0;
    if (this.open_ === null) return;
    come(drawer.querySelector('.fab-tray:not([data-going])'), '-104%', wait);
    if (!old) come(pane.firstElementChild, '-104%', 90);
  }

  private tray({ tiles, hint }: Shelf): HTMLElement {
    const tray = el(
      'div',
      'fab-tray',
      el(
        'div',
        'fab-tiles',
        ...tiles.map((tile) => {
          const control = button(
            '',
            () => {
              this.take(tile.key);
            },
            tile.key,
          );
          control.className = 'fab-tile';
          control.append(tile.picture, el('span', '', tile.name), el('b'));
          this.state(control, tile);
          return control;
        }),
      ),
      hint && tiles.length <= 6 ? el('p', 'fab-hint', hint) : '',
    );
    tray.toggleAttribute('data-full', tiles.length > 9);
    return tray;
  }

  private state(control: HTMLElement, { key, name, note, ready, partly, held, working }: Tile) {
    control.setAttribute('aria-label', `${name}, ${note}`);
    control.toggleAttribute('data-ready', !!ready);
    control.toggleAttribute('data-partly', !!partly);
    control.toggleAttribute('data-working', !!working);
    control.toggleAttribute('data-tracked', note.includes('tracked'));
    control.toggleAttribute('data-told', key === this.told);
    const count = control.querySelector('b');
    if (count) count.textContent = held ? String(held) : '';
  }

  /** It is there now, and says so where it lies. */
  private flash(item: string): void {
    this.draw();
    const tile = this.drawer.querySelector(`[data-key="${CSS.escape(item)}"]`);
    tile?.setAttribute('data-made', '');
    window.setTimeout(() => {
      tile?.removeAttribute('data-made');
    }, 1100);
  }

  /* ------------------------------------------------------------------------- Making things */

  /** They pressed a thing. */
  private take(key: string): void {
    const { works, bench, pressed, choosing } = this;
    if (!bench) return;
    // A finger cannot point first. So one tap tells what it takes, and the next one makes it.
    if (this.services?.input.device === 'touch' && this.told !== key) {
      this.choosing = false;
      works.play('kit_move');
      this.tell(key);
      return;
    }
    if (pressed?.key === key && pressed.since < pressed.rest) return;
    this.pressed = { key, rest: this.hurry > 0 ? QUICK : AGAIN, since: 0 };
    const opened = choosing && this.told === key;
    this.choosing = false;
    this.told = key;
    const plan = works.plan(key, bench);
    if (!plan) return;
    const { recipe } = plan;
    // One more of the same, made the same way. If there is not enough for it, it says so.
    const more = this.hurry > 0 && this.made?.result.item === key ? this.made : null;
    if (plan.pieces) works.say('More of its broken pieces have to be scanned first.', 'denied');
    else if (more) this.make(more);
    else if (this.elsewhere) this.make(recipe);
    else {
      const ready = plan.ways.filter((way) => this.kit.describe(way, bench)?.blocked === null);
      const [only] = ready;
      if (only && ready.length === 1) this.make(only);
      else if (plan.ways.length > 1) {
        // There is something to choose. Pressed once more, it shuts.
        this.choosing = !opened;
        works.play('kit_move');
        if (!opened) works.say(only ? 'Press one of the ways to make it.' : 'Nothing for it yet.');
      } else this.lack(plan);
    }
    this.draw();
  }

  private make(recipe: RecipeDefinition): void {
    const { works, bench, host } = this;
    if (!bench || !host) return;
    // They have only seen enough of that one thing. Anything else is shown to them.
    const hurry = this.hurry > 0 && this.made?.result.item === recipe.result.item;
    if (works.job && !this.elsewhere) works.rush();
    if (!works.make(recipe, bench, host.plate, true)) return;
    this.made = recipe;
    this.hurry = hurry ? HURRY : 0;
    if (!hurry) this.part(works.shows(host.plate));
  }

  /** It is at work, but on something that lies on the plate of another machine. */
  private get elsewhere(): boolean {
    const { works, host } = this;
    return !!works.job && !!host && !works.shows(host.plate);
  }

  /** It cannot be made now. What it needs is told about with every find, if that is what is short. */
  private lack({ recipe, state }: Pick<Plan, 'recipe' | 'state'>): void {
    const { works } = this;
    if (state.blocked === 'materials' && !works.tracks(recipe))
      works.say(works.why(state.blocked, state.ingredients), 'denied');
    else if (state.blocked === 'materials') works.track(recipe);
    else if (state.blocked) works.say(reasons[state.blocked], 'denied');
  }

  /** One of several ways to make a thing. */
  private pick(recipe: RecipeDefinition): void {
    const { works, bench, kit } = this;
    const state = kit.describe(recipe, bench);
    if (!state) return;
    works.choose(recipe);
    if (state.blocked) this.lack({ recipe, state });
    else this.make(recipe);
    this.choosing = false;
    this.draw();
  }

  /* ---------------------------------------------------------------------- What it is about */

  private tell(key: string | null): void {
    const { works, bench, pane, drawer } = this;
    this.told = key;
    for (const tile of drawer.querySelectorAll<HTMLElement>('.fab-tile'))
      tile.toggleAttribute('data-told', tile.dataset['key'] === key);
    const plan = this.open_ === null ? null : works.plan(key, bench);
    const other = pane.dataset['about'] !== (plan?.key ?? '');
    pane.dataset['about'] = plan?.key ?? '';
    const page = plan && this.page(plan);
    pane.replaceChildren(...(page ? [page] : []));
    this.next();
    // Something that takes a lot has no room left for a description.
    const about = pane.querySelector('.fab-about');
    if (about) page?.toggleAttribute('data-tight', about.scrollHeight > about.clientHeight);
    if (page && other && mayMove(pane))
      about?.animate(
        { opacity: [0.3, 1], translate: ['0.35em 0', '0'] },
        { duration: 140, easing: OUT },
      );
  }

  private page(plan: Plan): HTMLElement {
    const { kit, works, bench } = this;
    const { item, recipe, state, pieces, key } = plan;
    const { equipment, fits } = item;
    const held = kit.pack.count(item.id) + (bench?.storage.count(item.id) ?? 0);
    const does = equipment
      ? describeEffects(equipment.effects)
      : fits
        ? describeModule(fits.effects)
        : [];
    const mine = works.job?.recipe.result.item === key;
    const { count } = recipe.result;
    const several = plan.ways.length > 1 && !mine;
    const there = [count > 1 && `makes ${String(count)}`, held > 0 && `you have ${String(held)}`]
      .filter(Boolean)
      .join(' · ');
    const about = el(
      'div',
      'fab-about',
      el(
        'div',
        'fab-title',
        works.picture(item),
        el('h3', '', item.name),
        el('p', '', there.charAt(0).toUpperCase() + there.slice(1)),
      ),
      pieces
        ? el(
            'p',
            'fab-need',
            `${String(pieces.found)} of ${String(pieces.needed)} broken pieces scanned. There are more under water.`,
          )
        : several
          ? el(
              'div',
              'fab-ways',
              ...plan.ways.flatMap((way, i) => [i ? el('p', '', 'or') : '', this.way(way, plan)]),
            )
          : this.needs(recipe),
      does.length ? el('ul', 'fab-does', ...does.map((line) => el('li', '', line))) : '',
      el('p', 'fab-words', item.description),
    );
    const uses = pieces ? '' : `${String(recipe.power)} charge`;
    const page = el(
      'div',
      'fab-page',
      about,
      el('p', 'fab-next', el('span'), el('small', '', uses)),
    );
    page.toggleAttribute('data-ready', state.blocked === null && !pieces);
    page.toggleAttribute('data-working', mine);
    page.toggleAttribute('data-choosing', this.choosing);
    return page;
  }

  /** The line at the foot of the page. It is lit while a press would make something. */
  private next(): void {
    const { works, bench, pane, told } = this;
    const line = pane.querySelector('.fab-next > span');
    const plan = this.open_ === null ? null : works.plan(told, bench);
    if (!line || !plan) return;
    const [text, makes = false] = this.stands(plan);
    line.textContent = text;
    line.parentElement?.toggleAttribute('data-can', makes);
  }

  /** What a press does for whoever is on this thing, or how it stands with it for anybody else. */
  private stands({ state, recipe, ways, pieces, key }: Plan): readonly [string, boolean?] {
    const { works, kit, services, bench, lit } = this;
    if (pieces || !services) return [''];
    const { device } = services.input;
    const press = this.pressing(services);
    const on = device === 'touch' || (!!lit?.matches('.fab-tile') && lit.dataset['key'] === key);
    const says = (does: string, stands: string) => (on ? `${press} · ${does}` : stands);
    if (works.job && !this.elsewhere && works.job.recipe.result.item === key) {
      const enough = state.blocked === null;
      return [enough ? says('One more', 'Making it') : 'Making it', enough && on];
    }
    if (works.job && this.elsewhere)
      return [`Busy with ${kit.name(works.job.recipe.result.item).toLowerCase()}`];
    if (this.choosing)
      return lit?.matches('.fab-way') ? [`${press} · Make`, true] : ['Choose a way to make it'];
    const ready = ways.filter((way) => kit.describe(way, bench)?.blocked === null).length;
    if (ready === 1) return [says('Make', 'Ready to make'), on];
    if (ways.length > 1)
      return [says('Choose how', ready ? 'Ready to make' : 'Not enough yet'), on && ready > 0];
    if (state.blocked !== 'materials') return [state.blocked ? reasons[state.blocked] : ''];
    if (!works.tracks(recipe)) return ['Not enough yet'];
    return [
      kit.tracked === recipe.id
        ? says('Stop tracking', 'Tracked')
        : says('Track it', 'Not enough yet'),
    ];
  }

  /** What a press is called on whatever they play with. */
  private pressing({ input }: GameServices): string {
    const words = { pad: keyName(input, 'use_equipment'), touch: 'Tap', keys: '' };
    return words[input.device] || 'Click';
  }

  private way(recipe: RecipeDefinition, { recipe: chosen }: Plan): HTMLElement {
    const { works } = this;
    const needs = this.needs(recipe);
    if (!this.choosing) {
      needs.toggleAttribute('data-chosen', recipe === chosen);
      return needs;
    }
    const control = button(
      '',
      () => {
        this.pick(recipe);
      },
      `way-${recipe.id}`,
    );
    control.className = 'fab-way';
    control.setAttribute('aria-label', `From ${works.from(recipe)}`);
    control.append(needs);
    return control;
  }

  /** What it takes, with what there is of it. */
  private needs(recipe: RecipeDefinition): HTMLElement {
    const { kit, bench } = this;
    const list = kit.describe(recipe, bench)?.ingredients ?? [];
    return el(
      'ul',
      'fab-needs',
      ...list.map(({ item, count, held }) => {
        const { icon: picture = '', tint = '#8899aa' } = kit.items.get(item) ?? {};
        const row = el(
          'li',
          '',
          icon(picture, tint),
          el('span', '', kit.name(item)),
          el('b', '', `${String(held)} / ${String(count)}`),
        );
        row.toggleAttribute('data-met', held >= count);
        return row;
      }),
    );
  }

  update(dt: number): void {
    const { works, dialog } = this;
    if (!this.services?.clock.paused) works.run(dt);
    this.attend(dt);
    this.near += (Number(this.up) - this.near) * (1 - Math.exp(-8 * dt));
    if (Math.abs(Number(this.up) - this.near) < 0.004) this.near = Number(this.up);
    if (!this.host) return;
    if (this.stale) this.draw();
    if (this.pressed) this.pressed.since += dt;
    if (!works.job) this.hurry = Math.max(0, this.hurry - dt);
    if (this.away && !works.shows(this.host.plate)) this.part(false);
    this.halt.hidden = !works.job;
    this.aim();
    // Whatever they rest on is what the page is about.
    if (this.wish !== null && this.wish !== this.told && !this.choosing) {
      this.wished += dt;
      if (this.wished > MEANT) this.tell(this.wish);
    }
    if (works.job) dialog.style.setProperty('--done', works.working.toFixed(3));
  }

  dispose(): void {
    this.works.drop();
    this.glow.stop();
    for (const off of this.off.splice(0)) off();
    this.listeners.abort();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

import {
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type RecipeDefinition,
  type Unsubscribe,
} from '../contracts';
import { keyName, MENU, padKeys, shut } from '../core';
import { el } from './el';
import type { Bench, Expedition } from './expedition';
import { hologram } from './hologram';
import { icon } from './icons';
import { itemWords } from './item-words';
import { needsList, reasons, type KitTab } from './kit-menu';
import { button, settle, type PageHost } from './kit-parts';
import type { Plate } from './printer';
import { Shelves } from './shelves';
import { StandingSheet } from './standing-sheet';
import type { Site } from './wall-projector';
import type { Plan, Workshop } from './workshop';
import './bench-menu.css';

/** Opens a bench at its own work, or its storage beside the pack. */
export type OpenBench = (bench: Bench, page: KitTab | 'make') => void;

/** A machine that the player can stand before, and what it works with. */
export interface Maker {
  readonly bench: Bench;
  readonly site: Site;
}
/** The machine that has this name in the world, if it is one. */
export type Makers = (target: EntityId) => Maker | null;

/**
 * Everything that is made or worked on at a bench, on the sheet of light over the bracelet. It is a
 * menu like others, and the game goes on behind it. A fabricator has a hologram of its own
 * (`FabricatorMenu`), and only comes here in a window that has no room for that.
 */
export class BenchMenu implements GameSystem {
  readonly id = 'bench-menu';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly dialog = el('dialog', 'kit-menu bench-menu');
  private readonly sheet = new StandingSheet(this.dialog, () => {
    this.glitch.turn();
  });
  private readonly glitch = hologram(this.dialog, 'bench-tear');
  private readonly heading = el('h2');
  private readonly charge = el('span', 'kit-charge');
  private readonly body = el('div', 'kit-body');
  private readonly status = el('p', 'kit-status');
  private bench: Bench | null = null;
  /** Where what is made here is laid down, and whether a machine does it, which needs nobody there. */
  private plate: Plate | null = null;
  private alone = false;
  private readonly shelves = new Shelves();
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** Clears the sheet that was closed last, if it is still going from view. */
  private tidy = () => {};
  /** What to do once this is shut. */
  private after: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly works: Workshop,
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
      el('footer', '', status, padKeys(['B', 'Close'])),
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
    const gone = () => {
      this.works.drop();
      this.close();
    };
    this.off.push(
      services.bus.on('save:loaded', gone),
      services.bus.on('survival:collapsed', gone),
    );
  }

  private key(event: KeyboardEvent): void {
    const { target, key, code } = event;
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;
    if (this.services?.input.bindings().inventory.includes(code) && !event.repeat) {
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

  /** `site` is the machine that they stand at, which has no room for its own hologram. */
  open(bench: Bench, site?: Site): void {
    const { services, dialog, root } = this;
    if (!services || services.clock.paused || root.querySelector(MENU) || dialog.open) return;
    this.tidy();
    this.bench = bench;
    this.plate = site?.plate ?? bench.serves ?? null;
    this.alone = !!site;
    this.relock = services.input.pointerLocked;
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
    const { works } = this;
    works.front = {
      say: (text) => {
        this.status.textContent = text;
      },
      changed: () => {
        this.draw();
      },
      made: (item) => {
        this.shelves.flash(item);
      },
    };
    works.play('kit_open');
    this.status.textContent = '';
    this.heading.textContent = site ? 'Bodger' : bench.name;
    this.draw();
    this.body.scrollTop = 0;
    this.glitch.start();
    const chosen = ':is(.kit-tile, .kit-list button)[aria-pressed="true"]';
    const { body } = this;
    (body.querySelector<HTMLElement>(chosen) ?? body.querySelector<HTMLElement>('button'))?.focus();
  }

  close(): void {
    const { services, dialog, works } = this;
    if (!services || !dialog.open) return;
    if (this.releasing) {
      this.leaving = true;
      return;
    }
    const { after } = this;
    this.leaving = false;
    if (!works.job?.alone) works.drop();
    works.front = null;
    this.glitch.stop();
    works.play('kit_close');
    // What is on it goes with it.
    this.tidy = shut(dialog, () => {
      this.body.replaceChildren();
    });
    this.bench = null;
    if (this.relock) services.input.requestPointerLock();
    this.after = null;
    after?.();
  }

  /** What the bracelet holds up, if there is anything. */
  get picture() {
    return this.dialog.open ? this.sheet : null;
  }

  /** Rebuild the page and leave the keyboard, and what was scrolled to, where they were. */
  private draw(): void {
    const { body, bench } = this;
    if (!bench) return;
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement ? focused.dataset['key'] : undefined;
    const rolls = () => body.querySelector('.kit-tiles, .kit-main');
    const top = rolls()?.scrollTop ?? 0;
    body.replaceChildren(...this.makePage(bench));
    settle(body);
    const main = rolls();
    if (main) main.scrollTop = top;
    const { charge, capacity } = bench.power;
    this.charge.textContent =
      bench.beside ?? `Charge ${String(Math.floor(charge))} / ${String(capacity)}`;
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
      press: (action) => {
        const { input } = this.services ?? {};
        return (input && keyName(input, action)) || 'the key for it';
      },
      redraw: () => {
        this.draw();
      },
      say: (text, cue) => {
        this.works.say(text, cue);
      },
      leave: (action) => {
        this.after = action;
        this.close();
      },
    };
  }

  private makePage(bench: Bench): Node[] {
    const { shelves, works } = this;
    const own = bench.page && this.lend();
    if (own) return bench.page.nodes(own);
    const all = works.shelves(bench);
    return shelves.nodes(all, works.start(all), {
      detail: (key) => this.detail(works.plan(key, bench)),
      act: (key) => {
        const plan = works.plan(key, bench);
        if (!plan || plan.pieces)
          works.say('More of its broken pieces have to be scanned first.', 'denied');
        else this.make(plan.recipe);
      },
      moved: () => {
        works.play('kit_move');
      },
    });
  }

  /** Make it, or stop making it. */
  private make(recipe: RecipeDefinition): void {
    const { works, bench } = this;
    if (works.job?.recipe.id === recipe.id) works.stop();
    else if (bench) works.make(recipe, bench, this.plate, this.alone);
  }

  private detail(plan: Plan | null): HTMLElement {
    const { kit, works, bench } = this;
    const panel = el('aside', 'kit-detail');
    if (!plan) return panel;
    const { recipe, state, item, pieces } = plan;
    panel.append(...itemWords(kit, item));
    panel.querySelector('.item-icon')?.replaceWith(works.picture(item));
    if (pieces) {
      const { found, needed } = pieces;
      panel.append(
        el(
          'p',
          'kit-hint',
          `${String(found)} of ${String(needed)} broken pieces scanned. There are more under water.`,
        ),
      );
      return panel;
    }
    const { count } = recipe.result;
    panel.append(
      this.waysTo(plan),
      needsList(kit, state.ingredients),
      el(
        'p',
        'kit-source',
        `Uses ${String(recipe.power)} charge${count > 1 ? ` · makes ${String(count)}` : ''}`,
      ),
    );
    const actions = el('div', 'kit-actions');
    const mine = works.job?.recipe.id === recipe.id;
    if (bench) {
      const make = button(
        mine ? 'Cancel' : 'Make',
        () => {
          this.make(recipe);
        },
        'make',
      );
      // Leave the reason reachable by keyboard instead of a dead control.
      make.setAttribute('aria-disabled', String(!mine && (state.blocked !== null || !!works.job)));
      make.toggleAttribute('data-working', mine);
      actions.append(make);
    }
    if (works.tracks(recipe))
      actions.append(
        button(
          kit.tracked === recipe.id ? 'Stop tracking' : 'Track',
          () => {
            works.track(recipe);
          },
          'track',
        ),
      );
    panel.append(actions);
    if (state.blocked && !mine) panel.append(el('p', 'kit-blocked', reasons[state.blocked]));
    return panel;
  }

  /** What else it can be made from, for whoever has more of that. */
  private waysTo({ ways, recipe }: Plan): HTMLElement | '' {
    const { kit, works } = this;
    if (ways.length < 2) return '';
    const all = el(
      'div',
      'kit-ways',
      ...ways.map((way) => {
        const control = button(
          '',
          () => {
            works.choose(way);
          },
          `way-${way.id}`,
        );
        control.setAttribute('aria-pressed', String(way === recipe));
        control.setAttribute('aria-label', `From ${works.from(way)}`);
        control.title = `From ${works.from(way)}`;
        control.append(
          ...way.ingredients.map(({ item }) => {
            const { icon: picture = '', tint = '#8899aa' } = kit.items.get(item) ?? {};
            return icon(picture, tint);
          }),
        );
        return control;
      }),
    );
    all.setAttribute('role', 'group');
    all.setAttribute('aria-label', 'Ways to make it');
    return all;
  }

  update(): void {
    const { works, dialog, body } = this;
    if (!dialog.open) return;
    if (works.job) body.style.setProperty('--done', works.working.toFixed(3));
    else body.style.removeProperty('--done');
    this.bench?.page?.tick?.();
    // From outside a vehicle there is no arm to hold it, and nobody says where it is.
    this.sheet.settle();
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.glitch.stop();
    this.dialog.remove();
    this.services = null;
  }
}

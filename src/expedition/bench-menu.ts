import {
  audioCueId,
  SYSTEM_ORDER,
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
import { StandingSheet } from './standing-sheet';
import type { Canvas, Site, WallProjector } from './wall-projector';
import './bench-menu.css';

/** Opens a bench at its own work, or its storage beside the pack. */
export type OpenBench = (bench: Bench, page: KitTab | 'make', site?: Site) => void;

const groups = [
  ['equipment', 'Equipment'],
  ['vehicles', 'Vehicle modules'],
  ['supplies', 'Supplies'],
  ['components', 'Components'],
  ['reworking', 'Reworking'],
] as const;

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
  private recipe: string | null = null;
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** Clears the sheet that was closed last, if it is still going from view. */
  private tidy = () => {};
  /** What to do once this is shut. */
  private after: (() => void) | null = null;
  private frame = 0;
  private bar: HTMLElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly projector: WallProjector,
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
    const shut = () => {
      this.close();
    };
    this.off.push(
      services.bus.on('save:loaded', shut),
      services.bus.on('survival:collapsed', shut),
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

  /** `site` is the machine that holds the sheet up. Without one the bracelet does. */
  open(bench: Bench, site?: Site): void {
    const { services, dialog, projector } = this;
    if (!services || services.clock.paused) return;
    if (dialog.open || this.root.querySelector('dialog[open]')) return;
    this.tidy();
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
      this.body.querySelector<HTMLElement>('.kit-list [aria-pressed="true"]') ??
      this.body.querySelector<HTMLElement>('button')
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
    const top = body.querySelector('.kit-main')?.scrollTop ?? 0;
    body.replaceChildren(...this.makePage());
    settle(body);
    const main = body.querySelector('.kit-main');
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

  private makePage(): Node[] {
    const { kit, bench } = this;
    const own = bench?.page && this.lend();
    if (own) return bench.page.nodes(own);
    const station = bench?.station;
    const known = kit.known(station);
    // A blueprint with some pieces scanned is worth seeing before it can be made.
    const partial = [...kit.recipes.values()].filter(
      (recipe) =>
        recipe.station === station && !kit.knows(recipe) && kit.fragments(recipe).found > 0,
    );
    // Open on something useful: the last choice, then the tracked job, then one that can start.
    const first =
      [...known, ...partial].find(({ id }) => id === this.recipe) ??
      known.find(({ id }) => id === kit.tracked) ??
      known.find((recipe) => kit.describe(recipe, bench)?.blocked === null) ??
      known[0];
    this.recipe = first?.id ?? null;
    const list = el('div', 'kit-list');
    for (const [group, title] of groups) {
      const rows = known.filter((recipe) => recipe.group === group);
      if (!rows.length) continue;
      list.append(el('h3', '', title));
      for (const recipe of rows) {
        const state = kit.describe(recipe, bench);
        if (!state) continue;
        const row = this.button(
          '',
          () => {
            if (this.working) this.cancel();
            this.recipe = recipe.id;
            this.draw();
          },
          recipe.id,
        );
        row.setAttribute('aria-pressed', String(this.recipe === recipe.id));
        const ready = state.blocked === null;
        row.append(
          icon(state.result.icon, state.result.tint),
          el(
            'span',
            '',
            group === 'reworking'
              ? `${state.result.name} from ${kit.name(recipe.ingredients[0]?.item ?? '').toLowerCase()}`
              : state.result.name,
          ),
          el(
            'small',
            '',
            ready
              ? 'Ready'
              : state.blocked === 'materials'
                ? partsHeld(state.ingredients)
                : 'Waiting',
            kit.tracked === recipe.id ? ' · tracked' : '',
          ),
        );
        row.toggleAttribute('data-ready', ready);
        list.append(row);
      }
    }
    if (partial.length) list.append(el('h3', '', 'Blueprint fragments'));
    for (const recipe of partial) {
      const result = kit.items.get(recipe.result.item);
      if (!result) continue;
      const { found, needed } = kit.fragments(recipe);
      const row = this.button(
        '',
        () => {
          if (this.working) this.cancel();
          this.recipe = recipe.id;
          this.draw();
        },
        recipe.id,
      );
      row.setAttribute('aria-pressed', String(this.recipe === recipe.id));
      row.append(
        icon(result.icon, result.tint),
        el('span', '', result.name),
        el('small', '', `${String(found)} of ${String(needed)} pieces`),
      );
      list.append(row);
    }
    const all = [...kit.recipes.values()].filter((recipe) => recipe.station === station);
    if (all.length > known.length + partial.length)
      list.append(
        el(
          'p',
          'kit-hint',
          'Handling new materials, scanning broken equipment under water, and experiments at home add recipes.',
        ),
      );
    return [el('div', 'kit-main', list), this.recipeDetail()];
  }

  private recipeDetail(): HTMLElement {
    const { kit, bench } = this;
    const panel = el('aside', 'kit-detail');
    const recipe = kit.recipes.get(this.recipe ?? '');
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
      needsList(kit, state.ingredients),
      el(
        'p',
        'kit-source',
        `Uses ${String(recipe.power)} charge${count > 1 ? ` · makes ${String(count)}` : ''}`,
      ),
    );
    const actions = el('div', 'kit-actions');
    if (bench) {
      const make = this.button(
        this.working ? 'Cancel' : 'Make',
        () => {
          if (this.working) {
            this.cancel();
            this.say('Stopped. Nothing was used.');
            this.draw();
          } else this.make(recipe);
        },
        'make',
      );
      // Leave the reason reachable by keyboard instead of a dead control.
      make.setAttribute('aria-disabled', String(state.blocked !== null && !this.working));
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
    if (state.blocked) panel.append(el('p', 'kit-blocked', reasons[state.blocked]));
    this.bar = el('i');
    const track = el('div', 'kit-progress', this.bar);
    track.hidden = !this.working;
    panel.append(track);
    return panel;
  }

  private make(recipe: RecipeDefinition): void {
    const { bench, kit, services } = this;
    if (!bench || !services) return;
    const blocked = kit.describe(recipe, bench)?.blocked;
    if (blocked) {
      this.say(reasons[blocked], 'denied');
      return;
    }
    const started = performance.now();
    this.working = 0.001;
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
      if (this.bar) this.bar.style.transform = `scaleX(${String(this.working)})`;
      if (this.working < 1) {
        this.frame = requestAnimationFrame(tick);
        return;
      }
      this.working = 0;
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
    };
    this.frame = requestAnimationFrame(tick);
  }

  private cancel(): void {
    cancelAnimationFrame(this.frame);
    this.working = 0;
  }

  update(): void {
    // The machine takes a moment to bring its projector out, and then says where the sheet is.
    if (this.dialog.open && !this.projector.lit) this.sheet.settle();
  }

  dispose(): void {
    this.cancel();
    this.glitch.stop();
    for (const off of this.off.splice(0)) off();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

import { mayMove, reach } from '../core';
import { el } from './el';
import { button, settle } from './kit-parts';
import { shelfSign, type ShelfSign } from './shelf-signs';
import './shelves.css';

/** One thing in a drawer. */
export interface Tile {
  readonly key: string;
  readonly name: string;
  readonly picture: Element;
  /** How it stands with it, for whoever has the page read out. */
  readonly note: string;
  /** It can be done now. */
  readonly ready?: boolean;
  /** How many of it there are already. */
  readonly held?: number;
  /** Not known well enough to be made. */
  readonly partly?: boolean;
  /** The bench is at work on it. */
  readonly working?: boolean;
}

export interface Shelf {
  readonly key: string;
  readonly name: string;
  readonly sign: ShelfSign;
  readonly tiles: readonly Tile[];
  /** A line under the things in it. */
  readonly hint?: string;
}

export interface ShelfUse {
  /** What there is to say about a thing, or about nothing in particular. */
  detail(key: string | null): HTMLElement;
  /** Something has been chosen. It is called before `detail`. */
  chosen?(key: string): void;
  /**
   * The obvious thing to do with one: a click on what was clicked before does it, and one press of a
   * controller or of Enter. Without it they only choose.
   */
  act?(key: string): void;
  /** The first click does it as well, where it is easily put right again. */
  readonly quick?: boolean;
  /** Another drawer has come out. */
  moved?(): void;
}

let count = 0;

/**
 * Groups of things as a rail of signs, one over the other. The one that is open has its drawer
 * out beside it, with all that is in it in view at once, so nobody has to scroll down a list.
 * Whatever the pointer is on is told about. Whatever has the focus is chosen.
 */
export class Shelves {
  /** What was chosen last. */
  picked: string | null = null;
  private open: string | null = null;
  /** What was chosen in each drawer, for when somebody comes back to it. */
  private readonly last = new Map<string, string>();
  private readonly id = `shelf-${String(++count)}`;
  private shelves: readonly Shelf[] = [];
  private use: ShelfUse | null = null;
  private told: string | null = null;
  /** What was clicked last, and whether that did something with it. */
  private clicked: string | null = null;
  private acted = false;
  private root: HTMLElement | null = null;
  private rail = el('div');
  private drawer = el('div');

  /** Open this drawer the next time that the page is drawn. */
  goTo(shelf: string): void {
    if (this.open === shelf) return;
    this.open = shelf;
    this.picked = this.last.get(shelf) ?? null;
  }

  /** The whole page. `start` is what to begin on while nothing has been chosen. */
  nodes(shelves: readonly Shelf[], start: string | null, use: ShelfUse): Node[] {
    this.shelves = shelves;
    this.use = use;
    // It was put away since then.
    if (!this.root?.isConnected) this.clicked = null;
    const holds = (key: string | null) =>
      shelves.find(({ tiles }) => tiles.some((tile) => tile.key === key));
    const asked = shelves.find(({ key }) => key === this.open);
    const at = holds(this.picked) ?? asked ?? holds(start) ?? shelves[0];
    this.open = at?.key ?? null;
    if (at && holds(this.picked) !== at) this.picked = this.first(at, start);
    this.rail = el('div', 'kit-rail');
    this.rail.setAttribute('role', 'tablist');
    this.rail.setAttribute('aria-orientation', 'vertical');
    this.rail.setAttribute('aria-label', 'Groups');
    this.rail.hidden = shelves.length < 2;
    this.rail.style.setProperty('--count', String(shelves.length));
    this.rail.append(...shelves.map((shelf) => this.tab(shelf)));
    this.drawer = el('div', 'kit-drawer');
    this.drawer.id = this.id;
    this.drawer.setAttribute('role', 'tabpanel');
    this.drawer.onpointerleave = () => {
      this.tell(this.picked);
    };
    const root = (this.root = el('div', 'kit-shelves', this.rail, this.drawer));
    root.onkeydown = (event) => {
      this.key(event);
    };
    this.fill();
    this.told = this.picked;
    if (this.picked) use.chosen?.(this.picked);
    return [root, use.detail(this.picked)];
  }

  /** Where the keyboard starts on this page. */
  get start(): HTMLElement | null {
    return this.tileOf(this.picked) ?? this.rail.querySelector('[aria-selected="true"]');
  }

  /** It is there now, and says so where it lies. */
  flash(key: string): void {
    const tile = this.tileOf(key);
    if (!tile) return;
    tile.setAttribute('data-made', '');
    window.setTimeout(() => {
      tile.removeAttribute('data-made');
    }, 1100);
  }

  private first({ key, tiles }: Shelf, start: string | null): string | null {
    const kept = this.last.get(key);
    const one =
      tiles.find((tile) => tile.key === kept) ??
      tiles.find((tile) => tile.key === start) ??
      tiles.find(({ ready }) => ready) ??
      tiles[0];
    return one?.key ?? null;
  }

  private tab({ key, name, sign, tiles }: Shelf): HTMLButtonElement {
    const ready = tiles.filter((tile) => tile.ready).length;
    const control = button(
      '',
      () => {
        this.pull(key);
      },
      `${this.id}-${key}`,
    );
    const open = key === this.open;
    control.setAttribute('role', 'tab');
    control.setAttribute('aria-selected', String(open));
    control.setAttribute('aria-controls', this.id);
    control.setAttribute('aria-label', ready ? `${name}, ${String(ready)} ready` : name);
    control.tabIndex = open ? 0 : -1;
    control.toggleAttribute('data-ready', ready > 0);
    control.dataset['shelf'] = key;
    control.append(shelfSign(sign), el('span', '', name));
    return control;
  }

  /** Pull another drawer out. The one that was open goes back in behind the rail. */
  private pull(key: string): void {
    const { rail, shelves, use } = this;
    const [was, at] = [this.open, key].map((one) => shelves.findIndex((s) => s.key === one));
    const shelf = shelves[at ?? -1];
    if (!shelf || was === at) return;
    this.open = key;
    this.clicked = null;
    this.picked = this.first(shelf, null);
    for (const tab of rail.querySelectorAll<HTMLElement>('[role="tab"]')) {
      const open = tab.dataset['shelf'] === key;
      tab.setAttribute('aria-selected', String(open));
      tab.tabIndex = open ? 0 : -1;
    }
    this.fill();
    this.told = null;
    if (this.picked) use?.chosen?.(this.picked);
    this.tell(this.picked);
    use?.moved?.();
    if (!mayMove(this.drawer)) return;
    this.drawer.firstElementChild?.animate(
      { translate: ['-104% 0', '0 0'], opacity: [0.2, 1] },
      { duration: 260, easing: 'cubic-bezier(0.2, 0.85, 0.3, 1)' },
    );
  }

  private fill(): void {
    const shelf = this.shelves.find(({ key }) => key === this.open);
    if (!shelf) return;
    const { name, tiles, hint } = shelf;
    this.drawer.setAttribute('aria-label', name);
    this.drawer.replaceChildren(
      el(
        'div',
        'kit-tray',
        el('h3', '', name),
        el(
          'div',
          'kit-tiles',
          ...tiles.map((tile) => this.tile(tile)),
          hint && el('p', 'kit-hint', hint),
        ),
      ),
    );
  }

  private tile({ key, name, picture, note, ready, held, partly, working }: Tile) {
    const control = button('', () => undefined, key);
    control.className = 'kit-tile';
    control.setAttribute('aria-pressed', String(key === this.picked));
    control.setAttribute('aria-label', note ? `${name}, ${note}` : name);
    control.toggleAttribute('data-ready', !!ready);
    control.toggleAttribute('data-partly', !!partly);
    control.toggleAttribute('data-working', !!working);
    control.append(picture, el('span', '', name));
    if (held) control.append(el('b', '', String(held)));
    control.onpointerenter = () => {
      this.tell(key);
    };
    control.onfocus = () => {
      this.choose(key);
    };
    control.onclick = ({ detail }) => {
      this.press(key, detail);
    };
    if (this.use?.act) {
      control.dataset['swift'] = this.use.quick ? 'itself' : '';
      control.ondblclick = ({ detail }) => {
        // A controller says only this. A mouse has said it with two clicks already.
        if (detail) return;
        this.choose(key);
        this.use?.act?.(key);
      };
    }
    return control;
  }

  /** The first click chooses it, and one more does what there is to do with it. */
  private press(key: string, times: number): void {
    // Two quick clicks on what was chosen before are only one wish.
    if (times > 1 && this.acted) return;
    this.acted = !!this.use?.quick || this.clicked === key;
    this.clicked = key;
    this.choose(key);
    if (this.acted) this.use?.act?.(key);
  }

  private tileOf(key: string | null): HTMLElement | null {
    return key === null ? null : this.drawer.querySelector(`[data-key="${CSS.escape(key)}"]`);
  }

  private choose(key: string): void {
    if (this.open) this.last.set(this.open, key);
    if (key !== this.picked) {
      this.picked = key;
      for (const tile of this.drawer.querySelectorAll<HTMLElement>('.kit-tile'))
        tile.setAttribute('aria-pressed', String(tile.dataset['key'] === key));
      this.use?.chosen?.(key);
    }
    this.tell(key);
  }

  /** Say what this is, without drawing anything again under whoever is going over it. */
  private tell(key: string | null): void {
    const page = this.root?.parentElement;
    const panel = page?.querySelector('.kit-detail');
    if (!page || !panel || !this.use || key === this.told) return;
    this.told = key;
    panel.replaceWith(this.use.detail(key));
    settle(page);
  }

  private key(event: KeyboardEvent): void {
    const { target } = event;
    if (!(target instanceof HTMLElement)) return;
    const way = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const
    )[event.key];
    if (event.key === 'Enter' && target.matches('.kit-tile') && this.use?.act && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      this.use.act(target.dataset['key'] ?? '');
      return;
    }
    if (!way) return;
    event.preventDefault();
    event.stopPropagation();
    if (target.matches('[role="tab"]')) {
      if (!way[1]) {
        if (way[0] > 0) this.start?.focus();
        return;
      }
      // The shoulder buttons of a controller say it to the tab wherever they are on the page, and
      // then they stay among the things.
      const inside = this.drawer.contains(document.activeElement);
      const at = this.shelves.findIndex(({ key }) => key === this.open);
      const next = this.shelves[at + way[1]];
      if (!next) return;
      this.pull(next.key);
      if (inside) this.start?.focus();
      else this.rail.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
      return;
    }
    const from = target.getBoundingClientRect();
    const near = [...this.drawer.querySelectorAll<HTMLElement>('.kit-tile')]
      .filter((tile) => tile !== target)
      .map((tile) => ({ tile, far: reach(from, tile.getBoundingClientRect(), way) }))
      .filter((one): one is { tile: HTMLElement; far: number } => one.far !== null)
      .sort((a, b) => a.far - b.far)[0];
    if (near && (!way[0] || Math.abs(near.tile.offsetTop - target.offsetTop) < 4))
      near.tile.focus();
    else if (way[0] < 0) this.rail.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
    else if (way[0] > 0)
      this.root?.parentElement
        ?.querySelector<HTMLElement>('.kit-actions button:not([aria-disabled="true"])')
        ?.focus();
  }
}

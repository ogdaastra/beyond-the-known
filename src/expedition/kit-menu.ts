import {
  audioCueId,
  SYSTEM_ORDER,
  type EquipmentSlot,
  type GameEventMap,
  type GameServices,
  type GameSystem,
  type InputAction,
  type ItemDefinition,
  type Unsubscribe,
  type VehicleDefinition,
} from '../contracts';
import { BESIDE, keyName, lying, MENU, padKeys, reach, shut } from '../core';
import { craftClass } from './crafts';
import { el } from './el';
import { percent } from './charger';
import type { Bench, CraftBlock, Expedition, Ingredient } from './expedition';
import { whereabouts } from './field-bags';
import { Vessel } from './fleet';
import { hologram } from './hologram';
import { icon } from './icons';
import { itemWords, slotNames } from './item-words';
import type { Slot } from './inventory';
import { button, settle, type KitPage, type PageHost } from './kit-parts';
import { FindingsPage } from './findings-page';
import { MaterialGuide } from './material-guide';
import { MaterialsPage } from './materials-page';
import { StandingSheet } from './standing-sheet';
import { tabIcon } from './tab-icons';
import { vitals, type Vital } from './vitals';
import './kit-menu.css';

type Page = 'pack' | 'materials' | 'findings' | 'photos' | 'build';
/** What it can be opened on. The list of homes is one of the findings. */
export type KitTab = Page | 'homes';
type Place = 'pack' | 'locker' | 'worn' | 'bay';
interface Choice {
  readonly place: Place;
  readonly index: number;
}

const slots: readonly EquipmentSlot[] = ['hand', 'head', 'body', 'back', 'belt', 'feet', 'drive'];
const order = [
  'equipment',
  'supply',
  'component',
  'salvage',
  'rare',
  'extreme',
  'crystal',
  'mineral',
  'organic',
  'keepsake',
];
export const reasons: Record<CraftBlock, string> = {
  materials: 'Materials missing',
  power: 'Not enough charge. It refills while you explore.',
  room: 'No room in the pack or the locker.',
};

/** What a vehicle can do, whether it stands in the water or is only a plan. */
export function describeVehicle(
  what: Pick<VehicleDefinition, 'craft' | 'depth' | 'speed' | 'cell' | 'drain' | 'spaces' | 'bays'>,
): string[] {
  const { craft, depth, speed, cell, drain, spaces, bays } = what;
  const reach = Math.round((cell / drain) * (speed / 100)) / 10;
  return [
    craftClass(craft).depth(depth),
    `${speed.toFixed(1)} metres a second, for about ${reach.toFixed(1)} kilometres`,
    `${String(spaces)} spaces in its hold, ${String(bays)} bays for modules`,
  ];
}

/** How far somebody has come with what a job needs, for the end of its row in a list. */
export function partsHeld(list: readonly Ingredient[]): string {
  const met = list.filter(({ held, count }) => held >= count).length;
  return `${String(met)} of ${String(list.length)} ${list.length === 1 ? 'part' : 'parts'}`;
}

/**
 * What a job needs, one row for each thing, with what is held of it and what is short. With
 * `discreet`, nothing is said about what nobody has come across yet.
 */
export function needsList(
  kit: Expedition,
  list: readonly Ingredient[],
  discreet = false,
): HTMLElement {
  const fitted = new Set(kit.worn.values());
  return el(
    'ul',
    'kit-needs',
    ...list.map(({ item, count: needed, held }) => {
      if (discreet && !kit.handled.has(item))
        return el(
          'li',
          '',
          icon('microscope', '#7f8d96'),
          el('span', '', 'Something you have not found yet'),
        );
      const definition = kit.items.get(item);
      const met = held >= needed;
      const row = el(
        'li',
        '',
        icon(definition?.icon ?? '', definition?.tint ?? '#8899aa'),
        el('span', '', kit.name(item)),
        el('b', '', `${String(held)} / ${String(needed)}`),
        el(
          'small',
          '',
          met
            ? 'have'
            : fitted.has(item)
              ? 'fitted, take it off first'
              : `${String(needed - held)} missing`,
        ),
      );
      row.toggleAttribute('data-met', met);
      return row;
    }),
  );
}

/** More than this many spaces with something new in them say nothing any more. */
const SOME = 4;
/** Seconds between two readings of the levels while the game goes on behind them. */
const READ = 0.25;

const tabNames: Record<Page, string> = {
  pack: 'Pack',
  materials: 'Materials',
  findings: 'Findings',
  photos: 'Photos',
  build: 'Build',
};
/** What the slider has on it when nothing else was asked for. */
const OWN: readonly Page[] = ['pack', 'materials', 'findings'];

/**
 * What the explorer carries, and what they know: the sheet of light that the bracelet holds over
 * itself. A slider along its top goes from one page to the next, and so do the left and right arrow
 * keys. The game goes on behind it. The game's own menu is another thing altogether, in src/ui.
 */
export class KitMenu implements GameSystem {
  readonly id = 'kit-menu';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  readonly dialog = el('dialog', 'kit-menu');
  private readonly glitch = hologram(this.dialog);
  private readonly vitals = vitals();
  private vessel: GameEventMap['vehicle:instruments'] = null;
  private breath = 1;
  private gasping = false;
  private readonly body = el('div', 'kit-body');
  private readonly status = el('p', 'kit-status');
  /** What a controller does here. */
  private keys: HTMLElement = padKeys();
  private readonly heading = el('h2');
  private readonly charge = el('span', 'kit-charge');
  private readonly tabs = new Map<Page, HTMLButtonElement>();
  private tab: Page = 'pack';
  private bench: Bench | null = null;
  private picked: Choice | null = null;
  private discarding = false;
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** Clears the sheet that was closed last, if it is still going from view. */
  private tidy = () => {};
  private readonly strip = el('div', 'kit-tabs');
  private readonly slider = el('div', 'kit-slider');
  /** The pages on the slider now. */
  private pages: readonly Page[] = OWN;
  private materials: MaterialsPage | null = null;
  private findings: FindingsPage | null = null;
  private readonly sheet = new StandingSheet(this.dialog, () => {
    this.glitch.turn();
  });
  private read = 0;
  /** What to do once the kit is shut and the game is going again. */
  private after: (() => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly useItem: (item: ItemDefinition) => string | null = () => null,
    /** What the habitat builder can put up. It has the sheet to itself. */
    private readonly building?: KitPage,
    private readonly homes?: KitPage,
    /** The expedition under way: its page, drawn again by `redraw` when a choice is made. */
    private readonly plan?: (redraw: () => void) => Node[],
    /** What the player sits in. Its hold opens beside the pack. */
    private readonly beside: () => Bench | null | undefined = () => null,
  ) {}
  get isOpen(): boolean {
    return this.dialog.open;
  }

  init(services: GameServices): void {
    this.services = services;
    const { dialog, heading, kit, homes, plan } = this;
    this.materials = new MaterialsPage(
      kit,
      new MaterialGuide(kit, services.content.bundle),
      (item) => itemWords(kit, item),
    );
    if (services.findings)
      this.findings = new FindingsPage(services.findings, {
        ...(homes && { homes }),
        ...(plan && {
          expedition: {
            nodes: (host: PageHost) =>
              plan(() => {
                host.redraw();
              }),
          },
        }),
      });
    heading.id = 'kit-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    const { strip, slider } = this;
    strip.setAttribute('role', 'tablist');
    strip.setAttribute('aria-label', 'Jotter');
    strip.setAttribute('aria-orientation', 'horizontal');
    for (const tab of Object.keys(tabNames) as Page[]) {
      const control = this.button('', () => {
        this.show(tab);
      });
      control.append(tabIcon(tab), el('span', '', tabNames[tab]));
      control.setAttribute('role', 'tab');
      control.id = `kit-tab-${tab}`;
      this.tabs.set(tab, control);
    }
    // The tabs say all of this to a reader of the page.
    const arrow = (step: -1 | 1) => {
      const control = this.button('', () => {
        this.slide(step);
      });
      control.className = 'kit-step';
      control.tabIndex = -1;
      control.setAttribute('aria-hidden', 'true');
      control.append(el('kbd', '', step < 0 ? '\u2190' : '\u2192'));
      return control;
    };
    slider.append(arrow(-1), strip, arrow(1));
    const close = this.button('Close', () => {
      this.close();
    });
    close.className = 'kit-close';
    this.body.setAttribute('role', 'tabpanel');
    this.status.setAttribute('role', 'status');
    dialog.prepend(
      el('div', 'holo-glass'),
      el('header', '', el('div', 'kit-head', heading, this.charge), slider, close),
      this.body,
      el('footer', '', this.vitals.root, this.status, this.keys),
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
    this.off.push(
      services.bus.on('save:loaded', () => {
        if (!dialog.open) return;
        // Whatever stood beside the pack may not be there any more.
        if (this.bench) this.close();
        else this.draw();
      }),
      services.bus.on('player:dive-changed', ({ breath, phase }) => {
        this.breath = breath;
        this.gasping = phase === 'low' || phase === 'ascending';
      }),
      services.bus.on('vehicle:instruments', (now) => {
        this.vessel = now;
      }),
      // What they eat or put on in front of the open pack is only gone from it once they have.
      services.bus.on('inventory:changed', ({ reason }) => {
        if (reason === 'used' && dialog.open) this.draw();
      }),
      // The game goes on, and so it can take them away from what they were looking at.
      services.bus.on('survival:collapsed', () => {
        this.close();
      }),
      services.bus.on('vehicle:changed', ({ change }) => {
        if (change === 'left' && this.hold) this.close();
      }),
    );
  }

  private readonly button = button;

  private key(event: KeyboardEvent): void {
    // Letters typed into a name are only letters.
    const { target } = event;
    if (target instanceof HTMLSelectElement) return;
    if (target instanceof HTMLInputElement && target.type === 'text') {
      if (event.key === 'Enter') target.blur();
      return;
    }
    const { inventory = [], build = [], journal = [] } = this.services?.input.bindings() ?? {};
    const { code } = event;
    const called: Page | null = build.includes(code)
      ? 'build'
      : journal.includes(code) && code !== 'Tab'
        ? 'findings'
        : inventory.includes(code)
          ? 'pack'
          : null;
    if (called && !event.repeat) {
      event.preventDefault();
      // The key of the page that is open puts it away, and so does the one for all of it.
      if (called === this.tab || (called === 'pack' && this.tab !== 'build')) this.close();
      else if (called === 'build') {
        // It comes out into the hand, which the menu is in the way of.
        const refusal = this.takeOut();
        if (refusal) this.say(refusal, 'denied');
        else this.close();
      } else {
        if (called === 'findings') this.findings?.catchUp();
        this.turn(this.own, called);
      }
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 0, ArrowDown: 0 }[event.key];
    if (step === undefined || (target instanceof HTMLInputElement && target.type === 'range'))
      return;
    if (step) {
      event.preventDefault();
      if (!this.sideways(target, step)) this.slide(step);
      return;
    }
    const down = event.key === 'ArrowDown';
    const from = document.activeElement;
    if (!(from instanceof HTMLElement)) return;
    const next = lying(this.dialog, () => this.above(from, down));
    if (!next) return;
    event.preventDefault();
    next.focus();
  }

  /** What is over something on the page, or under it. */
  private above(from: HTMLElement, down: boolean): HTMLElement | undefined {
    const buttons = (within: Element) => [...within.querySelectorAll('button')];
    const list = from.closest('.kit-grid, .kit-list');
    // From the slider the way down is into the page.
    if (!list) return down && from.closest('.kit-tabs') ? buttons(this.body)[0] : undefined;
    // Move by whole rows, whatever number of columns fits this window.
    const box = from.getBoundingClientRect();
    const sign = down ? 1 : -1;
    const far = (cell: HTMLElement) => {
      const { top, left } = cell.getBoundingClientRect();
      return Math.abs(top - box.top) * 20 + Math.abs(left - box.left);
    };
    const next = [...this.body.querySelectorAll('.kit-grid, .kit-list')]
      .filter((each) => each.closest('.kit-main') === list.closest('.kit-main'))
      .flatMap(buttons)
      .filter((cell) => (cell.getBoundingClientRect().top - box.top) * sign > 4)
      .sort((a, b) => far(a) - far(b))[0];
    return next ?? (down ? undefined : this.tabs.get(this.tab));
  }

  /** Beside an open locker the arrows go from space to space, or there is no way across to it. */
  private sideways(target: EventTarget | null, step: number): boolean {
    if (!this.bench?.storage.capacity || !(target instanceof HTMLElement)) return false;
    if (!target.matches('.kit-cell')) return false;
    const next = lying(this.dialog, () => {
      const from = target.getBoundingClientRect();
      return [...this.body.querySelectorAll<HTMLElement>('.kit-cell')]
        .map((cell) => ({ cell, far: reach(from, cell.getBoundingClientRect(), [step, 0]) }))
        .filter((one): one is { cell: HTMLElement; far: number } => one.far !== null)
        .sort((a, b) => a.far - b.far)[0];
    });
    next?.cell.focus();
    return true;
  }

  /** Go along the slider. It has an end on either side. */
  private slide(step: number): void {
    const next = this.pages[this.pages.indexOf(this.tab) + step];
    if (!next) return;
    this.play('kit_move');
    this.show(next);
    this.tabs.get(next)?.focus();
  }

  /** Other pages take the place of the ones on the sheet. */
  private turn(pages: readonly Page[], tab: Page): void {
    this.arrange(pages);
    this.show(tab);
    this.settleOn(tab);
  }
  /**
   * The keyboard starts on the slider, or in the page where there is only one. A controller turns
   * pages from anywhere, so beside an open locker it starts on what A will move across.
   */
  private settleOn(tab: Page): void {
    const { body, slider, tabs } = this;
    if (tab === 'pack' && this.bench?.storage.capacity && this.services?.input.device === 'pad') {
      const chosen = body.querySelector<HTMLElement>('.kit-cell[aria-pressed="true"]');
      (chosen ?? body.querySelector<HTMLElement>('.kit-cell'))?.focus();
      return;
    }
    const on = slider.hidden
      ? (body.querySelector<HTMLElement>('.kit-tile[aria-pressed="true"]') ??
        body.querySelector('button'))
      : tabs.get(tab);
    on?.focus();
  }
  private arrange(pages: readonly Page[]): void {
    this.pages = pages;
    this.slider.hidden = pages.length < 2;
    this.strip.replaceChildren(el('i'), ...pages.flatMap((page) => this.tabs.get(page) ?? []));
    this.strip.style.setProperty('--count', String(pages.length));
  }

  /** Everything that was photographed. It has no page before there is something on it. */
  photos: (KitPage & { readonly any: boolean }) | null = null;
  private get own(): readonly Page[] {
    return this.photos?.any ? [...OWN, 'photos'] : OWN;
  }

  /** Something has hold of their hands, and nothing opens now. */
  busy: () => boolean = () => false;
  /** Opens the tins that are kept in the hold of a craft. */
  paint: (vessel: Vessel, relock: boolean) => void = () => {};
  /** Takes the habitat builder in hand, or says why not. main.ts says how. */
  takeOut: () => string | null = () => null;

  /** What can be built. Only somebody who holds the habitat builder asks for it. */
  openBuilding(): void {
    if (this.building && !this.busy()) this.begin(null, 'build', { walk: true });
  }

  /** Open it at a machine. They stay where that is in reach. */
  open(bench: Bench | null, tab: KitTab): void {
    if (this.services?.clock.paused) return;
    if (tab === 'homes') this.findings?.goTo('homes');
    this.begin(bench, tab === 'homes' ? 'findings' : tab, { walk: false });
  }

  /** Open it on what has been found, for a place in the world that is for reading. */
  showFindings(): void {
    if (!this.services?.clock.paused) this.begin(null, 'findings', { walk: true });
  }

  private begin(bench: Bench | null, tab: Page, { walk }: { walk: boolean }): void {
    const { services, dialog } = this;
    if (!services || dialog.open || this.root.querySelector(MENU)) return;
    this.tidy();
    this.lay.clear();
    this.findings?.opened();
    this.bench = bench;
    const first = this.kit.pack.contents().findIndex(Boolean);
    this.picked = this.hold || first < 0 ? null : { place: 'pack', index: first };
    this.discarding = false;
    this.relock = services.input.pointerLocked || !!this.root.querySelector(BESIDE);
    this.sheet.lay();
    dialog.toggleAttribute('data-walk', walk && !services.clock.paused);
    dialog.setAttribute('aria-labelledby', this.heading.id);
    // The modal must exist before the pointer is released, or the pause menu takes over.
    dialog.showModal();
    this.sheet.wait();
    this.arrange(tab === 'build' ? ['build'] : this.own);
    if (document.pointerLockElement) {
      // The browser reports this a moment later. Closing before then would look like lost
      // focus, and the pause menu would come up.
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
    this.show(tab);
    this.settleOn(tab);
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
    this.glitch.stop();
    this.play('kit_close');
    // What is on it goes with it.
    this.tidy = shut(dialog, () => {
      this.body.replaceChildren();
    });
    dialog.removeAttribute('data-walk');
    this.bench = null;
    if (this.relock) services.input.requestPointerLock();
    const { after } = this;
    this.after = null;
    after?.();
  }

  /** What the bracelet holds up. Null while there is nothing. */
  get picture() {
    return this.dialog.open ? this.sheet : null;
  }

  private play(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  private show(tab: Page): void {
    const { pages } = this;
    const [was, at] = [pages.indexOf(this.tab), pages.indexOf(tab)];
    if (tab !== this.tab) {
      this.glitch.turn();
      this.status.textContent = '';
      // It comes in from the side that it lies on.
      this.body.dataset['from'] = was < 0 ? '' : at > was ? 'right' : 'left';
    }
    if (tab === 'findings') this.services?.bus.emit('journal:opened', {});
    this.tab = tab;
    this.strip.style.setProperty('--at', String(at));
    for (const [name, control] of this.tabs) {
      const selected = name === tab;
      control.setAttribute('aria-selected', String(selected));
      control.tabIndex = selected ? 0 : -1;
    }
    this.heading.textContent = this.bench?.name ?? (tab === 'build' ? 'Brickie' : 'Jotter');
    this.body.setAttribute('aria-labelledby', `kit-tab-${tab}`);
    this.body.dataset['tab'] = tab;
    this.rollTo([0, 0]);
    this.draw();
  }

  /** How far down the page is, and the list on it, which rolls by itself where there is room. */
  private rolled(): [page: number, list: number] {
    const { body } = this;
    return [body.scrollTop, body.querySelector('.kit-main')?.scrollTop ?? 0];
  }
  private rollTo([page, list]: [page: number, list: number]): void {
    const { body } = this;
    body.scrollTop = page;
    const main = body.querySelector('.kit-main');
    if (main) main.scrollTop = list;
  }

  /** Rebuild the open page and leave the keyboard, and what is in view, where they were. */
  private draw(): void {
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement ? focused.dataset['key'] : undefined;
    const at = this.rolled();
    this.body.replaceChildren(...(this.tab === 'pack' ? this.packPage() : this.lent()));
    this.greet();
    settle(this.body);
    this.rollTo(at);
    this.vitals.show(this.levels());
    const keys = this.legend();
    this.keys.replaceWith(keys);
    this.keys = keys;
    const power = this.bench?.power;
    this.charge.hidden = !power;
    if (power)
      this.charge.textContent = `Charge ${String(Math.floor(power.charge))} / ${String(power.capacity)}`;
    if (!key) return;
    const same = this.body.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    (same ?? this.body.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
  }

  private legend(): HTMLElement {
    const close = ['B', 'Close'] as const;
    if (this.tab === 'build') return padKeys(close);
    if (this.tab === 'pack' && this.bench?.storage.capacity)
      return padKeys(['A', 'Move across'], ['X', 'More'], close);
    return padKeys(['A', 'Choose'], close);
  }
  /** What to press for something, in words that go into a sentence. */
  private press(action: InputAction): string {
    const { input } = this.services ?? {};
    return (input && keyName(input, action)) || 'the key for it';
  }

  /** What lay in each space when the page was last drawn. */
  private lay = new Map<string, Slot>();
  /** Light up the spaces that something has just come to lie in. */
  private greet(): void {
    const { lay: before } = this;
    this.lay = new Map();
    const came: HTMLElement[] = [];
    for (const cell of this.body.querySelectorAll<HTMLElement>('.kit-cell')) {
      const { key = '' } = cell.dataset;
      const [place, at] = key.split('-');
      const slot = this.lies(place as Place, Number(at));
      const was = before.get(key);
      this.lay.set(key, slot && { ...slot });
      if (slot && was !== undefined && (was?.item !== slot.item || was.count < slot.count))
        came.push(cell);
    }
    // After a sort everything is somewhere else.
    if (came.length > SOME) return;
    for (const cell of came) cell.setAttribute('data-came', '');
  }
  private lies(place: Place, index: number): Slot {
    if (place === 'worn') {
      return this.kit.wornAt(slots[index] ?? 'hand');
    }
    if (place === 'bay') return this.hold?.bays.at(index) ?? null;
    return (place === 'locker' ? this.bench?.storage : this.kit.pack)?.at(index) ?? null;
  }

  // --------------------------------------------------------------------------------- Pack

  private cell(place: Place, index: number, slot: Slot, empty: string): HTMLButtonElement {
    const item = slot && this.kit.items.get(slot.item);
    const control = this.button(
      '',
      () => {
        this.picked = { place, index };
        this.discarding = false;
        this.draw();
      },
      `${place}-${String(index)}`,
    );
    control.className = 'kit-cell';
    const chosen = this.picked?.place === place && this.picked.index === index;
    control.setAttribute('aria-pressed', String(chosen));
    if (!slot) {
      control.dataset['empty'] = '';
      control.setAttribute('aria-label', empty);
      if (place === 'worn') control.append(el('small', '', slotNames[slots[index] ?? 'hand']));
      return control;
    }
    control.append(icon(item?.icon ?? '', item?.tint ?? '#8899aa'));
    if (slot.count > 1) control.append(el('b', '', String(slot.count)));
    const name = this.kit.name(slot.item);
    const charge = this.kit.chargeOf(slot);
    const words = [name];
    if (slot.count > 1) words.push(String(slot.count));
    if (charge !== null) {
      const level = el('i', 'cell-charge');
      level.style.setProperty('--charge', String(charge));
      control.append(level);
      words.push(`${percent(charge)} charged`);
    }
    control.title = name;
    control.setAttribute('aria-label', words.join(', '));
    control.ondblclick = () => {
      this.swift(place, index);
    };
    control.addEventListener('click', (event) => {
      if (event.shiftKey) this.swift(place, index);
    });
    if (this.crosses(place)) {
      // A controller moves it at one press. So what it is has to be told before that.
      control.dataset['swift'] = '';
      control.onfocus = () => {
        if (this.services?.input.device === 'pad') this.point(control, { place, index });
      };
    }
    return control;
  }

  /** What lies there goes to the other side of an open locker or hold. */
  private crosses(place: Place): boolean {
    return (place === 'pack' || place === 'locker') && !!this.bench?.storage.capacity;
  }

  /** Choose something without drawing the page again under whoever is going over it. */
  private point(control: HTMLElement, { place, index }: Choice): void {
    const { picked, body } = this;
    if (picked?.place === place && picked.index === index) return;
    this.picked = { place, index };
    this.discarding = false;
    for (const other of body.querySelectorAll('.kit-cell'))
      other.setAttribute('aria-pressed', String(other === control));
    body.querySelector('.kit-detail')?.replaceWith(this.itemDetail());
    settle(body);
  }

  /** The obvious thing to do with a slot: move it across, fit it, or take it off. */
  private swift(place: Place, index: number): void {
    const { kit, bench } = this;
    this.picked = { place, index };
    if (place === 'worn') this.unfit(index);
    else if (place === 'bay') this.remove(index);
    else if (place === 'locker' && bench) this.moved(kit.retrieve(index, bench), 'pack');
    else if (bench?.storage.capacity) this.moved(kit.stow(index, bench), 'locker');
    else if (kit.items.get(kit.pack.at(index)?.item ?? '')?.equipment) this.fit(index);
  }

  private moved(count: number, to: string): void {
    this.say(count ? '' : `No room in the ${to}.`, count ? 'kit_move' : 'denied');
    this.draw();
  }

  private say(text: string, cue?: string): void {
    this.status.textContent = text;
    if (cue) this.play(cue);
  }

  private get hold(): Vessel | null {
    return this.bench instanceof Vessel ? this.bench : null;
  }

  private install(index: number): void {
    const { kit, hold: vessel } = this;
    if (!vessel) return;
    const name = kit.name(kit.pack.at(index)?.item ?? '');
    const refusal = kit.fleet.fit(vessel, kit.pack, index);
    this.say(refusal ?? `${name} fitted to the ${vessel.name}.`, refusal ? 'denied' : 'kit_fit');
    if (!refusal) this.picked = null;
    this.draw();
  }
  private remove(index: number): void {
    const { kit, hold: vessel } = this;
    if (!vessel) return;
    const name = kit.name(vessel.bays.at(index)?.item ?? '');
    const refusal = kit.fleet.unfit(vessel, kit.pack, index);
    this.say(refusal ?? `${name} taken out.`, refusal ? 'denied' : 'kit_fit');
    if (!refusal) this.picked = null;
    this.draw();
  }

  private fit(index: number): void {
    const name = this.kit.name(this.kit.pack.at(index)?.item ?? '');
    const done = this.kit.choose(index);
    this.say(
      done ? `${name} fitted.` : 'Clear some space in the pack first.',
      done ? 'kit_fit' : 'denied',
    );
    if (done) this.picked = null;
    this.draw();
  }

  private unfit(index: number): void {
    const slot = slots[index];
    const item = slot && this.kit.wornIn(slot);
    if (!slot || !item) return;
    const done = this.kit.unequip(slot);
    this.say(
      done ? `${item.name} taken off.` : 'Clear some space in the pack first.',
      done ? 'kit_fit' : 'denied',
    );
    if (done) this.picked = null;
    this.draw();
  }

  private grid(place: 'pack' | 'locker', list: readonly Slot[]): HTMLElement {
    return el(
      'div',
      'kit-grid',
      ...list.map((slot, i) => this.cell(place, i, slot, 'Empty space')),
    );
  }

  private readonly rank = (item: string): number => {
    const { category } = this.kit.items.get(item) ?? {};
    return order.indexOf(category ?? '');
  };

  private packPage(): Node[] {
    const { kit, bench } = this;
    const { pack } = kit;
    const worn = el(
      'div',
      'kit-grid kit-worn',
      ...slots.map((slot, i) => {
        const item = kit.wornIn(slot);
        return this.cell(
          'worn',
          i,
          item && { item: item.id, count: 1 },
          `${slotNames[slot]}, nothing fitted`,
        );
      }),
    );
    const bar = (title: string, count: string, ...controls: (Node | undefined | null)[]) =>
      el('div', 'kit-bar', el('h3', '', title, el('span', '', count)), ...controls);
    const sort = this.button(
      'Sort',
      () => {
        pack.sort(this.rank);
        this.picked = null;
        this.draw();
      },
      'sort-pack',
    );
    const part = (name: string, ...nodes: Node[]) => {
      const box = el('section', 'kit-part', ...nodes);
      box.dataset['part'] = name;
      return box;
    };
    const left = el(
      'div',
      'kit-main',
      ...this.leftBehind(),
      part('worn', bar('Worn', this.bearing()), worn),
      part(
        'pack',
        bar('Pack', `${String(pack.used)} of ${String(pack.capacity)}`, sort),
        this.grid('pack', pack.contents()),
      ),
    );
    // A locker or a hold lies beside the pack, so that both are in view at once.
    left.toggleAttribute('data-pair', !!bench?.storage.capacity);
    const { hold: vessel } = this;
    if (vessel)
      left.append(
        part(
          'bays',
          bar(
            'Modules',
            `${String(vessel.bays.used)} of ${String(vessel.bays.capacity)} bays`,
            vessel.livery &&
              this.button(
                'Paint and name',
                () => {
                  // The pointer goes on to the tins, and back to the game from there.
                  const { relock } = this;
                  this.relock = false;
                  this.after = () => {
                    this.paint(vessel, relock);
                  };
                  this.close();
                },
                'paint',
              ),
          ),
          el(
            'div',
            'kit-grid',
            ...vessel.bays.contents().map((slot, i) => this.cell('bay', i, slot, 'Empty bay')),
          ),
        ),
      );
    // A habitat with no lockers yet has a fabricator and nowhere to put things.
    if (bench?.storage.capacity) {
      const { storage } = bench;
      left.append(
        part(
          'store',
          bar(
            vessel ? 'Hold' : 'Locker',
            `${String(storage.used)} of ${String(storage.capacity)}`,
            this.button(
              'Store materials',
              () => {
                let count = 0;
                for (const [i, slot] of pack.capture().entries()) {
                  const item = slot && kit.items.get(slot.item);
                  if (item && item.category !== 'equipment' && item.category !== 'supply')
                    count += kit.stow(i, bench);
                }
                this.moved(count, 'locker');
              },
              'store',
            ),
            this.button(
              'Sort',
              () => {
                storage.sort(this.rank);
                this.picked = null;
                this.draw();
              },
              'sort-locker',
            ),
          ),
          this.grid('locker', storage.contents()),
        ),
      );
    }
    return [left, this.itemDetail()];
  }

  /** How the explorer is, and aboard something how that is as well. */
  private levels(): Vital[] {
    const { breath, gasping, vessel: craft } = this;
    const { condition, warmth, food, water, rules, strain } = this.kit.survival;
    const list: Vital[] = [
      { name: 'Oxygen', level: breath, low: gasping || strain === 'air' },
      { name: 'Health', level: condition, low: !!strain || condition <= 0.4 },
      { name: 'Warmth', level: warmth, low: warmth <= 0.35 },
    ];
    if (rules.needs)
      list.push(
        { name: 'Food', level: food, low: food <= 0.2 },
        { name: 'Water', level: water, low: water <= 0.2 },
      );
    if (craft)
      list.push(
        {
          name: craft.body ?? (craft.speed === undefined ? 'Hull' : 'Frame'),
          level: craft.hull,
          low: craft.hull < 0.3,
        },
        { name: 'Charge', level: craft.charge, low: craft.charge < 0.2 },
      );
    return list;
  }

  /** What the suit can take, and how long a good rest still helps. */
  private bearing(): string {
    const { rated, rested } = this.kit.survival;
    const depth = `good to ${String(Math.round(rated))} m`;
    return rested > 0 ? `${depth} · well rested for ${String(Math.ceil(rested / 60))} min` : depth;
  }

  /** The way back to materials dropped in a fall. */
  private leftBehind(): Node[] {
    const { bags } = this.kit.survival;
    const eye = this.services?.render.camera;
    if (!bags.length || !eye) return [];
    const { x, y, z } = eye.position;
    const ways = bags.map(({ position }) => whereabouts([x, y, z], eye.rotation.y, position));
    return [
      el(
        'p',
        'kit-hint',
        `${bags.length > 1 ? 'Your field bags are' : 'Your field bag is'} ${ways.join('; ')}.`,
      ),
    ];
  }

  private itemDetail(): HTMLElement {
    const { kit, bench, picked } = this;
    const panel = el('aside', 'kit-detail');
    const slot = picked && this.lies(picked.place, picked.index);
    const item = slot && kit.items.get(slot.item);
    if (!picked || !item) {
      if (this.hold) panel.append(...this.condition(this.hold));
      panel.append(
        el(
          'p',
          'kit-hint',
          kit.pack.used || kit.worn.size
            ? this.services?.input.device === 'pad'
              ? 'Choose something to see what it does.'
              : 'Choose something to see what it does. Double-click moves it or fits it.'
            : `Your pack is empty. Look for pale drifts of sand, stacks of flakeiron and tanglehorns near the landing, and hold ${this.press('interact')} to gather.`,
        ),
      );
      return panel;
    }
    const { index, place } = picked;
    const where = { pack: 'in the pack', locker: 'stored', worn: 'fitted', bay: 'fitted' }[place];
    panel.append(...itemWords(this.kit, item));
    const charge = kit.chargeOf(slot);
    panel.firstElementChild?.append(
      el(
        'small',
        '',
        `${String(slot.count)} ${where}${charge === null ? '' : `, ${percent(charge)} charged`}`,
      ),
    );
    const actions = el('div', 'kit-actions');
    if (place === 'worn')
      actions.append(
        this.button(
          'Take off',
          () => {
            this.unfit(index);
          },
          'act',
        ),
      );
    else if (place === 'bay')
      actions.append(
        this.button(
          'Take out',
          () => {
            this.remove(index);
          },
          'act',
        ),
      );
    else {
      if (this.hold && item.fits && place === 'pack')
        actions.append(
          this.button(
            `Fit to the ${this.hold.name}`,
            () => {
              this.install(index);
            },
            'install',
          ),
        );
      if (item.equipment && place === 'pack')
        actions.append(
          this.button(
            'Fit',
            () => {
              this.fit(index);
            },
            'act',
          ),
        );
      if (bench?.storage.capacity)
        actions.append(
          this.button(
            place === 'pack' ? 'Store' : 'Take',
            () => {
              this.swift(place, index);
            },
            'move',
          ),
        );
      if (item.use && place === 'pack')
        actions.append(
          this.button(
            'Use',
            () => {
              const refusal = this.useItem(item);
              // It is in their hands now, which this is in the way of.
              if (!refusal && item.use?.camera) {
                this.close();
                return;
              }
              this.say(refusal ?? `${item.name} used.`, refusal ? 'denied' : undefined);
              this.draw();
            },
            'use',
          ),
        );
      const store = place === 'pack' ? kit.pack : bench?.storage;
      if (slot.count > 1)
        actions.append(
          this.button(
            'Split',
            () => {
              if (!store?.split(index)) this.say('No empty space to split into.', 'denied');
              this.draw();
            },
            'split',
          ),
        );
      if (place === 'pack')
        actions.append(
          this.button(
            this.discarding ? `Discard ${String(slot.count)}?` : 'Discard',
            () => {
              if (this.discarding) {
                kit.discard(index);
                this.picked = null;
              }
              this.discarding = !this.discarding;
              this.draw();
            },
            'discard',
          ),
        );
    }
    panel.append(actions);
    return panel;
  }

  /** How one vehicle stands: what it can do as it is fitted now. */
  private condition({ name, definition, traits, hull, charge }: Vessel): Node[] {
    const share = (value: number) => `${String(Math.ceil(value * 100))}%`;
    return [
      el('div', 'kit-title', icon(definition.icon, definition.tint), el('h3', '', name)),
      el(
        'div',
        'kit-effects',
        el(
          'ul',
          '',
          ...[
            `${craftClass(definition.craft).body} ${share(hull)}, cell ${share(charge)}`,
            ...describeVehicle({ ...definition, ...traits }),
          ].map((line) => el('li', '', line)),
        ),
      ),
    ];
  }

  // -------------------------------------------------------------------------------- Pages

  /** A page drawn by somebody else. */
  private lent(): Node[] {
    const { tab, building } = this;
    const host = this.lend();
    const pages = { materials: this.materials, findings: this.findings, photos: this.photos };
    const page = tab === 'pack' || tab === 'build' ? building : pages[tab];
    return (host && page?.nodes(host)) ?? [];
  }

  /** What a page drawn by somebody else may do here. */
  private lend(): PageHost | null {
    const camera = this.services?.render.camera;
    if (!camera) return null;
    const { x, y, z } = camera.position;
    return {
      eye: [x, y, z],
      press: (action) => this.press(action),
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

  update(dt = 0): void {
    const { services, dialog } = this;
    if (!services) return;
    if (dialog.open) {
      // From outside a vehicle there is no arm to hold it.
      this.sheet.settle();
      this.read += dt;
      if (services.clock.paused || this.read < READ) return;
      this.read = 0;
      this.vitals.show(this.levels());
      return;
    }
    if (services.clock.paused || this.busy()) return;
    const own = { walk: true };
    const { input } = services;
    const notice = this.noticed();
    // A controller has no button for the jotter itself, so the pack's does this while a pill stands.
    const asked =
      input.wasPressed('journal') || (input.device === 'pad' && input.wasPressed('inventory'));
    if (notice && asked) this.follow(notice);
    else if (input.wasPressed('inventory')) this.begin(this.beside() ?? null, 'pack', own);
    else if (input.wasPressed('journal')) {
      this.findings?.catchUp();
      this.begin(this.beside() ?? null, 'findings', own);
    }
  }

  /** The newest pill in view that says where in the jotter to read on. */
  private noticed(): DOMStringMap | undefined {
    const pills = this.root.querySelectorAll<HTMLElement>(
      '.hud-notification[data-page]:not([data-leaving])',
    );
    return pills[pills.length - 1]?.dataset;
  }
  private follow({ page, entry }: DOMStringMap): void {
    const tab = page === 'materials' ? 'materials' : 'findings';
    if (tab === 'materials') this.materials?.goTo(entry);
    else if (entry) this.findings?.goTo('all', entry);
    else this.findings?.catchUp();
    this.begin(this.beside() ?? null, tab, { walk: true });
  }

  dispose(): void {
    this.glitch.stop();
    for (const off of this.off.splice(0)) off();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

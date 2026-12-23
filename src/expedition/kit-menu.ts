import {
  audioCueId,
  SYSTEM_ORDER,
  type EquipmentSlot,
  type GameServices,
  type GameSystem,
  type ItemDefinition,
  type ItemEffects,
  type ModuleDefinition,
  type RecipeDefinition,
  type Unsubscribe,
  type VehicleDefinition,
  type VehicleEffects,
} from '../contracts';
import type { Bench, CraftBlock, Expedition, Ingredient } from './expedition';
import { whereabouts } from './field-bags';
import { Vessel } from './fleet';
import { icon } from './icons';
import type { Inventory, Slot } from './inventory';
import { button, el, type KitPage, type PageHost } from './kit-parts';
import './kit-menu.css';

export type KitTab = 'pack' | 'make' | 'build' | 'homes' | 'guide';
type Place = 'pack' | 'locker' | 'worn' | 'bay';
interface Choice {
  readonly place: Place;
  readonly index: number;
}

const slots: readonly EquipmentSlot[] = ['hand', 'head', 'body', 'back', 'belt', 'feet', 'drive'];
const slotNames: Record<EquipmentSlot, string> = {
  hand: 'Hand',
  head: 'Head',
  body: 'Suit',
  back: 'Back',
  belt: 'Belt',
  feet: 'Feet',
  drive: 'Drive',
};
const order = ['equipment', 'supply', 'component', 'salvage', 'crystal', 'mineral', 'organic'];
const groups = [
  ['equipment', 'Equipment'],
  ['vehicles', 'Vehicle modules'],
  ['supplies', 'Supplies'],
  ['components', 'Components'],
  ['reworking', 'Reworking'],
] as const;
const kinds = [
  ['rooms', 'Rooms'],
  ['power', 'Power'],
  ['fittings', 'Fittings'],
  ['outside', 'Outside'],
] as const;
/** What the Build page needs from the assembler. */
export interface BuildDesk {
  readonly active: boolean;
  start(module: string): void;
  /** Choose a place in the water for a new vehicle. */
  launch(vehicle: string): void;
  takeApart(): void;
  /** Storage that building may draw from as well as the pack. */
  stores(): readonly Inventory[];
}
const reasons: Record<CraftBlock, string> = {
  materials: 'Materials missing',
  power: 'Not enough charge. It refills while you explore.',
  room: 'No room in the pack or the locker.',
};

const NO_TOOL = 'Building needs an assembler. A fabricator can make one.';

/** What a vehicle can do, whether it stands in the water or on a data plate. */
export function describeVehicle(
  what: Pick<VehicleDefinition, 'depth' | 'speed' | 'cell' | 'drain' | 'spaces' | 'bays'>,
): string[] {
  const { depth, speed, cell, drain, spaces, bays } = what;
  const reach = Math.round((cell / drain) * (speed / 100)) / 10;
  return [
    `Rated for ${String(Math.round(depth))} metres of water`,
    `${speed.toFixed(1)} metres a second, for about ${reach.toFixed(1)} kilometres`,
    `${String(spaces)} spaces in its hold, ${String(bays)} bays for modules`,
  ];
}

/** One line per measurable change, in the words the player will feel it in. */
export function describeEffects(effects: ItemEffects): string[] {
  const percent = (value: number) => `${String(Math.round((value - 1) * 100))}%`;
  const lines: string[] = [];
  if (effects.toolTier) lines.push('Breaks hard stone and crystal');
  if (effects.toolTier && effects.toolTier > 1) lines.push('Cuts open sealed bays');
  if (effects.buildMetres)
    lines.push(`Builds habitats up to ${String(effects.buildMetres)} metres away`);
  if (effects.gatherSpeed) lines.push(`Gathers ${percent(effects.gatherSpeed)} faster`);
  if (effects.packSlots) lines.push(`${String(effects.packSlots)} more pack spaces`);
  if (effects.airCapacity) lines.push(`Air lasts ${percent(effects.airCapacity)} longer`);
  if (effects.swimSpeed) lines.push(`Swims ${percent(effects.swimSpeed)} faster`);
  if (effects.runSpeed) lines.push(`Runs ${percent(effects.runSpeed)} faster`);
  if (effects.lampMetres) lines.push(`Lights ${String(effects.lampMetres)} metres ahead`);
  if (effects.driveSpeed)
    lines.push(`Pulls you along at ${String(effects.driveSpeed)} metres a second`);
  if (effects.driveSeconds) lines.push(`Runs ${String(effects.driveSeconds)} seconds on a charge`);
  if (effects.driveHandling && effects.driveHandling > 1)
    lines.push(`Turns and brakes ${percent(effects.driveHandling)} harder`);
  if (effects.insulation && effects.insulation > 1)
    lines.push(`Keeps you warm ${percent(effects.insulation)} longer`);
  if (effects.ratedMetres) lines.push(`Safe ${String(effects.ratedMetres)} metres deeper`);
  if (effects.shielding)
    lines.push(`Turns aside ${String(Math.round(effects.shielding * 100))}% of heat and pressure`);
  if (effects.quiet && effects.quiet < 1)
    lines.push(`Animals notice you ${String(Math.round((1 - effects.quiet) * 100))}% less`);
  return lines;
}

/** What a module gives a vehicle, and what it costs it. */
export function describeModule(effects: VehicleEffects): string[] {
  const by = (value: number) => `${String(Math.abs(Math.round((value - 1) * 100)))}%`;
  const lines: string[] = [];
  const { speed, drain, noise, wear } = effects;
  if (effects.depthMetres) lines.push(`Safe ${String(effects.depthMetres)} metres deeper`);
  if (effects.spaces) lines.push(`${String(effects.spaces)} more spaces in the hold`);
  if (effects.cell) lines.push(`Holds ${String(effects.cell)} more charge`);
  if (effects.lightMetres) lines.push(`Lights reach ${String(effects.lightMetres)} metres further`);
  if (effects.sonarMetres)
    lines.push(`Draws the sea bed within ${String(effects.sonarMetres)} metres, over and over`);
  if (speed) lines.push(`${by(speed)} ${speed > 1 ? 'faster' : 'slower'}`);
  if (drain) lines.push(`Motors use ${by(drain)} ${drain > 1 ? 'more' : 'less'} charge`);
  if (noise) lines.push(`${by(noise)} ${noise > 1 ? 'louder' : 'quieter'}`);
  if (wear) lines.push(`Takes ${by(wear)} ${wear > 1 ? 'more' : 'less'} damage`);
  return lines;
}

/** The pack, the fabricator and the field guide in one native modal. */
export class KitMenu implements GameSystem {
  readonly id = 'kit-menu';
  readonly order = SYSTEM_ORDER.ui;
  /** 0 to 1 while the fabricator runs, for the machine in the world. */
  working = 0;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly dialog = el('dialog', 'kit-menu');
  private readonly body = el('div', 'kit-body');
  private readonly status = el('p', 'kit-status');
  private readonly heading = el('h2');
  private readonly charge = el('span', 'kit-charge');
  private readonly tabs = new Map<KitTab, HTMLButtonElement>();
  private tab: KitTab = 'pack';
  private bench: Bench | null = null;
  private picked: Choice | null = null;
  private recipe: string | null = null;
  /** A habitat module or a vehicle. */
  private module: string | null = null;
  private discarding = false;
  private relock = false;
  private releasing = false;
  private leaving = false;
  /** What to do once the kit is shut and the game is going again. */
  private after: (() => void) | null = null;
  private frame = 0;
  private bar: HTMLElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly useItem: (item: ItemDefinition) => string | null = () => null,
    private readonly desk?: BuildDesk,
    private readonly homes?: KitPage,
  ) {}

  get isOpen(): boolean {
    return this.dialog.open;
  }

  init(services: GameServices): void {
    this.services = services;
    const { dialog, heading } = this;
    heading.id = 'kit-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    const strip = el('div', 'kit-tabs');
    strip.setAttribute('role', 'tablist');
    for (const [tab, text] of [
      ['pack', 'Pack'],
      ['make', 'Make'],
      ...(this.desk ? ([['build', 'Build']] as const) : []),
      ...(this.homes ? ([['homes', 'Homes']] as const) : []),
      ['guide', 'Field guide'],
    ] as const) {
      const control = this.button(text, () => {
        this.show(tab);
      });
      control.setAttribute('role', 'tab');
      control.id = `kit-tab-${tab}`;
      this.tabs.set(tab, control);
      strip.append(control);
    }
    const close = this.button('Close', () => {
      this.close();
    });
    close.className = 'kit-close';
    this.body.setAttribute('role', 'tabpanel');
    this.status.setAttribute('role', 'status');
    dialog.append(el('header', '', heading, this.charge, strip, close), this.body, this.status);
    dialog.oncancel = (event) => {
      event.preventDefault();
      this.close();
    };
    dialog.onkeydown = (event) => {
      this.key(event);
    };
    this.root.append(dialog);
    this.off.push(
      services.bus.on('save:loaded', () => {
        if (dialog.open) this.close();
      }),
    );
  }

  private readonly button = button;

  private key(event: KeyboardEvent): void {
    // Letters typed into a name are only letters.
    if (event.target instanceof HTMLInputElement) {
      if (event.key === 'Enter') event.target.blur();
      return;
    }
    const { inventory = [], build = [] } = this.services?.input.bindings() ?? {};
    const planning = build.includes(event.code);
    if ((planning || inventory.includes(event.code)) && !event.repeat) {
      event.preventDefault();
      if (planning && this.tab !== 'build' && this.desk) this.show('build');
      else this.close();
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 0, ArrowDown: 0 }[event.key];
    const from = document.activeElement;
    if (step === undefined || !(from instanceof HTMLElement)) return;
    const strip = from.closest('.kit-tabs, .kit-grid, .kit-list');
    if (!strip) return;
    const cells = [...strip.querySelectorAll('button')];
    const at = cells.indexOf(from as HTMLButtonElement);
    let next = cells[at + step];
    if (step === 0) {
      // Move by whole rows, whatever number of columns fits this window.
      const box = from.getBoundingClientRect();
      const sign = event.key === 'ArrowDown' ? 1 : -1;
      next = cells
        .filter((cell) => (cell.getBoundingClientRect().top - box.top) * sign > 4)
        .sort((a, b) => {
          const far = (cell: HTMLElement) => {
            const { top, left } = cell.getBoundingClientRect();
            return Math.abs(top - box.top) * 20 + Math.abs(left - box.left);
          };
          return far(a) - far(b);
        })[0];
    }
    if (!next) return;
    event.preventDefault();
    next.focus();
    if (strip.classList.contains('kit-tabs')) next.click();
  }

  open(bench: Bench | null, tab: KitTab): void {
    const { services, dialog } = this;
    if (!services || dialog.open || services.clock.paused) return;
    if (this.root.querySelector('dialog[open]')) return;
    this.bench = bench;
    this.picked = null;
    this.discarding = false;
    this.relock = services.input.pointerLocked;
    services.clock.setPaused(true);
    services.bus.emit('engine:paused', { paused: true });
    // The modal must exist before the pointer is released, or the pause menu takes over.
    dialog.showModal();
    if (document.pointerLockElement) {
      // The browser reports this a moment later. Closing before then would look like lost
      // focus, and the pause menu would come up.
      this.releasing = true;
      this.leaving = false;
      const released = () => {
        this.releasing = false;
        if (this.leaving) this.close();
      };
      document.addEventListener('pointerlockchange', released, { once: true });
      document.exitPointerLock();
    }
    this.play('kit_open');
    this.status.textContent = '';
    this.show(tab);
    this.tabs.get(tab)?.focus();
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
    dialog.close();
    this.body.replaceChildren();
    this.bench = null;
    services.clock.setPaused(false);
    services.bus.emit('engine:paused', { paused: false });
    if (this.relock) services.input.requestPointerLock();
    const { after } = this;
    this.after = null;
    after?.();
  }

  private play(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  private show(tab: KitTab): void {
    if (tab !== this.tab) this.cancel();
    this.tab = tab;
    for (const [name, control] of this.tabs) {
      const selected = name === tab;
      control.setAttribute('aria-selected', String(selected));
      control.tabIndex = selected ? 0 : -1;
    }
    this.heading.textContent = this.bench?.name ?? 'Field kit';
    const make = this.tabs.get('make');
    if (make) make.textContent = this.bench?.verb ?? 'Make';
    this.body.setAttribute('aria-labelledby', `kit-tab-${tab}`);
    this.body.dataset['tab'] = tab;
    this.body.scrollTop = 0;
    this.draw();
  }

  /** Rebuild the open page and leave the keyboard where it was. */
  private draw(): void {
    const focused = document.activeElement;
    const key = focused instanceof HTMLElement ? focused.dataset['key'] : undefined;
    const top = this.body.scrollTop;
    this.body.replaceChildren(
      ...(this.tab === 'pack'
        ? this.packPage()
        : this.tab === 'make'
          ? this.makePage()
          : this.tab === 'build'
            ? this.buildPage()
            : this.tab === 'homes'
              ? this.homesPage()
              : this.guidePage()),
    );
    this.body.scrollTop = top;
    const power = this.bench?.power;
    this.charge.hidden = !power;
    if (power)
      this.charge.textContent = `Charge ${String(Math.floor(power.charge))} / ${String(power.capacity)}`;
    if (!key) return;
    const same = this.body.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    (same ?? this.body.querySelector<HTMLElement>('button:not(:disabled)'))?.focus();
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
    control.title = name;
    control.setAttribute('aria-label', slot.count > 1 ? `${name}, ${String(slot.count)}` : name);
    control.ondblclick = () => {
      this.swift(place, index);
    };
    control.addEventListener('click', (event) => {
      if (event.shiftKey) this.swift(place, index);
    });
    return control;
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

  private get vessel(): Vessel | null {
    return this.bench instanceof Vessel ? this.bench : null;
  }
  /** Something that can make things. A vehicle's hold only carries them. */
  private get maker(): Bench | null {
    return this.vessel ? null : this.bench;
  }

  private install(index: number): void {
    const { kit, vessel } = this;
    if (!vessel) return;
    const name = kit.name(kit.pack.at(index)?.item ?? '');
    const refusal = kit.fleet.fit(vessel, kit.pack, index);
    this.say(refusal ?? `${name} fitted to the ${vessel.name}.`, refusal ? 'denied' : 'kit_fit');
    if (!refusal) this.picked = null;
    this.draw();
  }
  private remove(index: number): void {
    const { kit, vessel } = this;
    if (!vessel) return;
    const name = kit.name(vessel.bays.at(index)?.item ?? '');
    const refusal = kit.fleet.unfit(vessel, kit.pack, index);
    this.say(refusal ?? `${name} taken out.`, refusal ? 'denied' : 'kit_fit');
    if (!refusal) this.picked = null;
    this.draw();
  }

  private fit(index: number): void {
    const name = this.kit.name(this.kit.pack.at(index)?.item ?? '');
    const done = this.kit.equip(index);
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
    const bar = (title: string, count: string, ...controls: Node[]) =>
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
    const left = el(
      'div',
      'kit-main',
      bar('Worn', this.bearing()),
      worn,
      ...this.leftBehind(),
      bar('Pack', `${String(pack.used)} of ${String(pack.capacity)}`, sort),
      this.grid('pack', pack.contents()),
    );
    const { vessel } = this;
    if (vessel)
      left.append(
        bar('Modules', `${String(vessel.bays.used)} of ${String(vessel.bays.capacity)} bays`),
        el(
          'div',
          'kit-grid',
          ...vessel.bays.contents().map((slot, i) => this.cell('bay', i, slot, 'Empty bay')),
        ),
      );
    // A habitat with no lockers yet has a fabricator and nowhere to put things.
    if (bench?.storage.capacity) {
      const { storage } = bench;
      left.append(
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
      );
    }
    return [left, this.itemDetail()];
  }

  /** How the explorer is, and what the suit can take. */
  private bearing(): string {
    const { survival } = this.kit;
    const { condition, warmth, food, water, rated, rules } = survival;
    const levels: readonly (readonly [string, number])[] = [
      ['Body', condition],
      ['warmth', warmth],
      ...(rules.needs
        ? ([
            ['food', food],
            ['water', water],
          ] as const)
        : []),
    ];
    return [
      ...levels.map(([name, level]) => `${name} ${String(Math.ceil(level * 100))}%`),
      `good to ${String(Math.round(rated))} m`,
      ...(survival.rested > 0
        ? [`well rested for ${String(Math.ceil(survival.rested / 60))} min`]
        : []),
    ].join(' · ');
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
    const slot =
      picked?.place === 'worn'
        ? { item: kit.worn.get(slots[picked.index] ?? 'hand') ?? '', count: 1 }
        : picked?.place === 'bay'
          ? (this.vessel?.bays.at(picked.index) ?? null)
          : (picked?.place === 'locker' ? bench?.storage : kit.pack)?.at(picked?.index ?? -1);
    const item = slot && kit.items.get(slot.item);
    if (!picked || !item) {
      if (this.vessel) panel.append(...this.condition(this.vessel));
      panel.append(
        el(
          'p',
          'kit-hint',
          kit.pack.used || kit.worn.size
            ? 'Choose something to see what it does. Double-click moves it or fits it.'
            : 'Your pack is empty. Look for pale drifts, stacked slate and horn plants near the landing, and hold the interact key to gather.',
        ),
      );
      return panel;
    }
    panel.append(...this.describe(item));
    const actions = el('div', 'kit-actions');
    const { index, place } = picked;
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
      if (this.vessel && item.fits && place === 'pack')
        actions.append(
          this.button(
            `Fit to the ${this.vessel.name}`,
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
            `Hull ${share(hull)}, cell ${share(charge)}`,
            ...describeVehicle({ ...definition, ...traits }),
          ].map((line) => el('li', '', line)),
        ),
      ),
    ];
  }

  private describe(item: ItemDefinition): Node[] {
    const { kit } = this;
    const nodes: Node[] = [
      el('div', 'kit-title', icon(item.icon, item.tint), el('h3', '', item.name)),
      el('p', '', item.description),
    ];
    if (item.source) nodes.push(el('p', 'kit-source', item.source));
    const list = (title: string, lines: string[]) =>
      el(
        'div',
        'kit-effects',
        el('h4', '', title),
        el('ul', '', ...lines.map((line) => el('li', '', line))),
      );
    if (item.fits) {
      const { vehicle, effects } = item.fits;
      const craft = [...kit.vehicles.values()].find((entry) => entry.craft === vehicle);
      nodes.push(list(`Fits a bay · ${craft?.name ?? 'vehicle'}`, describeModule(effects)));
    }
    if (!item.equipment) return nodes;
    const { slot, effects } = item.equipment;
    nodes.push(list(`When fitted · ${slotNames[slot]}`, describeEffects(effects)));
    const worn = kit.wornIn(slot);
    if (worn?.equipment && worn.id !== item.id)
      nodes.push(list(`Replaces ${worn.name}`, describeEffects(worn.equipment.effects)));
    return nodes;
  }

  // --------------------------------------------------------------------------------- Make

  private makePage(): Node[] {
    const { kit, maker: bench } = this;
    const own = bench?.page && this.lend();
    if (own) return bench.page.nodes(own);
    const station = bench?.station;
    const known = kit.known(station);
    // A blueprint with some plates found is worth seeing before it can be made.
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
            ready ? 'Ready' : state.blocked === 'materials' ? 'Missing parts' : 'Waiting',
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
        el('small', '', `${String(found)} of ${String(needed)} plates`),
      );
      list.append(row);
    }
    const all = [...kit.recipes.values()].filter((recipe) => recipe.station === station);
    if (all.length > known.length + partial.length)
      list.append(
        el('p', 'kit-hint', 'Handling new materials, and studying data plates, adds recipes.'),
      );
    return [el('div', 'kit-main', list), this.recipeDetail()];
  }

  private needs(list: readonly Ingredient[]): HTMLElement {
    const { kit } = this;
    const fitted = new Set(kit.worn.values());
    return el(
      'ul',
      'kit-needs',
      ...list.map(({ item, count: needed, held }) => {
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

  private recipeDetail(): HTMLElement {
    const { kit, maker: bench } = this;
    const panel = el('aside', 'kit-detail');
    const recipe = kit.recipes.get(this.recipe ?? '');
    const state = recipe && kit.describe(recipe, bench);
    if (!recipe || !state) return panel;
    const { count } = recipe.result;
    panel.append(...this.describe(state.result));
    if (!kit.knows(recipe)) {
      const { found, needed } = kit.fragments(recipe);
      panel.append(
        el(
          'p',
          'kit-hint',
          `${String(found)} of ${String(needed)} data plates read. Other equipment sleds carry the rest.`,
        ),
      );
      return panel;
    }
    panel.append(
      this.needs(state.ingredients),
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
    if (!bench)
      panel.append(
        el(
          'p',
          'kit-hint',
          'Making things needs a fabricator, such as the one aboard the survey craft.',
        ),
      );
    else if (state.blocked) panel.append(el('p', 'kit-blocked', reasons[state.blocked]));
    this.bar = el('i');
    const track = el('div', 'kit-progress', this.bar);
    track.hidden = !this.working;
    panel.append(track);
    return panel;
  }

  private make(recipe: RecipeDefinition): void {
    const { maker: bench, kit, services } = this;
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
      const done = kit.fabricate(recipe, bench);
      const made = kit.items.get(recipe.result.item);
      const [build] = services.input.bindings().build;
      const next =
        made?.equipment?.effects.buildMetres && build
          ? ` Press ${build.replace(/^Key/, '')} anywhere to build with it.`
          : '';
      this.say(
        done ? `${kit.name(recipe.result.item)} made.${next}` : 'The job could not finish.',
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

  // -------------------------------------------------------------------------------- Homes

  private homesPage(): Node[] {
    const host = this.lend();
    return (host && this.homes?.nodes(host)) ?? [];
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

  // -------------------------------------------------------------------------------- Build

  private buildPage(): Node[] {
    const { kit, desk } = this;
    if (!desk) return [];
    const stores = desk.stores();
    const all = [...kit.habitats.modules.values()].filter(({ deprecated }) => !deprecated);
    const known = all.filter((module) => kit.knowsModule(module));
    const ready = ({ ingredients }: Pick<ModuleDefinition | VehicleDefinition, 'ingredients'>) =>
      kit.tally(ingredients, stores).every(({ held, count }) => held >= count);
    const vehicles = kit.knownVehicles();
    const partial = [...kit.vehicles.values()].filter(
      (vehicle) => !kit.knows(vehicle) && kit.fragments(vehicle).found > 0,
    );
    const first =
      [...known, ...vehicles, ...partial].find(({ id }) => id === this.module) ??
      // Before there is a home, everything starts with a room.
      (kit.habitats.homes.length ? known.find(ready) : undefined) ??
      known[0];
    this.module = first?.id ?? null;
    const list = el('div', 'kit-list');
    const row = (entry: ModuleDefinition | VehicleDefinition, note?: string) => {
      const control = this.button(
        '',
        () => {
          this.module = entry.id;
          this.draw();
        },
        entry.id,
      );
      control.setAttribute('aria-pressed', String(this.module === entry.id));
      const able = !note && ready(entry);
      control.append(
        icon(entry.icon, entry.tint),
        el('span', '', entry.name),
        el('small', '', note ?? (able ? 'Ready' : 'Missing parts')),
      );
      control.toggleAttribute('data-ready', able);
      list.append(control);
    };
    if (vehicles.length || partial.length) list.append(el('h3', '', 'Vehicles'));
    for (const vehicle of vehicles) row(vehicle);
    for (const vehicle of partial) {
      const { found, needed } = kit.fragments(vehicle);
      row(vehicle, `${String(found)} of ${String(needed)} plates`);
    }
    for (const [group, title] of kinds) {
      const rows = known.filter((module) => module.group === group);
      if (rows.length) list.append(el('h3', '', title));
      for (const module of rows) row(module);
    }
    if (all.length > known.length)
      list.append(
        el(
          'p',
          'kit-hint',
          `${String(all.length - known.length)} more to learn, by handling new materials.`,
        ),
      );
    return [el('div', 'kit-main', list), this.moduleDetail(desk, stores)];
  }

  private moduleDetail(desk: BuildDesk, stores: readonly Inventory[]): HTMLElement {
    const { kit } = this;
    const panel = el('aside', 'kit-detail');
    const vehicle = kit.vehicles.get(this.module ?? '');
    if (vehicle) return this.vehicleDetail(desk, vehicle, stores);
    const module = kit.habitats.modules.get(this.module ?? '');
    if (!module) return panel;
    const rate = Math.round(module.power * 600) / 10;
    const facts = [
      module.power > 0 && `Makes up to ${String(rate)} charge a minute`,
      module.power < 0 && `Uses ${String(-rate)} charge a minute`,
      module.cell > 0 && `Holds ${String(module.cell)} charge`,
      module.spaces > 0 && `${String(module.spaces)} spaces for storage`,
      module.comfort !== undefined && `Comfort ${String(module.comfort)}`,
    ].filter((line) => line !== false);
    const needs = kit.tally(module.ingredients, stores);
    const met = needs.every(({ held, count }) => held >= count);
    const refusal = !kit.buildReach ? NO_TOOL : met ? null : reasons.materials;
    panel.append(
      ...this.about(module, facts),
      this.needs(needs),
      this.actions(desk, 'Place', refusal, () => {
        desk.start(module.id);
      }),
    );
    if (refusal) panel.append(el('p', 'kit-blocked', refusal));
    return panel;
  }

  private about(
    { icon: picture, tint, name, description }: ModuleDefinition | VehicleDefinition,
    facts: readonly string[],
  ): Node[] {
    return [
      el('div', 'kit-title', icon(picture, tint), el('h3', '', name)),
      el('p', '', description),
      ...(facts.length
        ? [el('div', 'kit-effects', el('ul', '', ...facts.map((line) => el('li', '', line))))]
        : []),
    ];
  }

  private vehicleDetail(
    desk: BuildDesk,
    vehicle: VehicleDefinition,
    stores: readonly Inventory[],
  ): HTMLElement {
    const { kit } = this;
    const panel = el('aside', 'kit-detail', ...this.about(vehicle, describeVehicle(vehicle)));
    if (!kit.knows(vehicle)) {
      const { found, needed } = kit.fragments(vehicle);
      panel.append(
        el(
          'p',
          'kit-hint',
          `${String(found)} of ${String(needed)} data plates read. Other equipment sleds carry the rest.`,
        ),
      );
      return panel;
    }
    const needs = kit.tally(vehicle.ingredients, stores);
    const met = needs.every(({ held, count }) => held >= count);
    const refusal = !kit.buildReach ? NO_TOOL : met ? null : reasons.materials;
    panel.append(
      this.needs(needs),
      this.actions(desk, 'Launch', refusal, () => {
        desk.launch(vehicle.id);
      }),
      el(
        'p',
        refusal ? 'kit-blocked' : 'kit-hint',
        refusal ?? 'It is put together in open water, from the shore or while swimming.',
      ),
    );
    return panel;
  }

  private actions(
    desk: BuildDesk,
    verb: string,
    refusal: string | null,
    run: () => void,
  ): HTMLElement {
    const { kit } = this;
    const actions = el('div', 'kit-actions');
    const place = this.button(
      verb,
      () => {
        if (refusal) {
          this.say(refusal, 'denied');
          return;
        }
        this.close();
        run();
      },
      'place',
    );
    place.setAttribute('aria-disabled', String(refusal !== null));
    actions.append(place);
    if (kit.habitats.homes.length || kit.fleet.vessels.length) {
      const undo = this.button(
        'Take apart…',
        () => {
          if (!kit.buildReach) {
            this.say('Taking things apart needs an assembler as well.', 'denied');
            return;
          }
          this.close();
          desk.takeApart();
        },
        'undo',
      );
      undo.setAttribute('aria-disabled', String(!kit.buildReach));
      actions.append(undo);
    }
    return actions;
  }

  // -------------------------------------------------------------------------------- Guide

  private guidePage(): Node[] {
    const { kit, services } = this;
    const deposits = (services?.content.bundle.deposits ?? []).filter((d) => !d.deprecated);
    const list = el('div', 'kit-guide');
    let unseen = 0;
    const entries = [
      ...deposits.map(({ id, yields }) => ({
        item: kit.items.get(yields[0]?.item ?? ''),
        surveyed: kit.surveyed.has(id),
      })),
      // Salvage is known on sight. There is nothing to survey.
      ...[...kit.items.values()]
        .filter(({ category }) => category === 'salvage')
        .map((item) => ({ item, surveyed: false })),
    ];
    for (const { item, surveyed } of entries) {
      if (!item) continue;
      const handled = kit.handled.has(item.id);
      if (!surveyed && !handled) {
        unseen++;
        continue;
      }
      const uses = [...kit.known(), ...kit.known('galley')]
        .filter((recipe) => recipe.ingredients.some((part) => part.item === item.id))
        .map((recipe) => kit.name(recipe.result.item));
      list.append(
        el(
          'article',
          '',
          icon(item.icon, item.tint),
          el(
            'div',
            '',
            el('h3', '', item.name),
            el('p', '', item.description),
            el(
              'p',
              'kit-source',
              surveyed || item.category === 'salvage'
                ? item.source
                : 'Hold the scan key at a site to learn where it occurs.',
            ),
            uses.length > 0 && el('p', 'kit-uses', `Used in ${uses.join(', ')}.`),
          ),
        ),
      );
    }
    if (unseen)
      list.append(
        el(
          'p',
          'kit-hint',
          `${String(unseen)} ${unseen === 1 ? 'material' : 'materials'} in these regions not recorded yet.`,
        ),
      );
    const sleds = (services?.content.bundle.salvage ?? []).filter((sled) => !sled.deprecated);
    const searched = sleds.filter(({ id, parts }) =>
      parts.some(({ part }) => kit.opened.has(`${id}:${part}`)),
    );
    if (searched.length)
      list.append(
        el(
          'p',
          'kit-hint',
          `Equipment sleds reached: ${String(searched.length)} of ${String(sleds.length)}. ${String(
            searched.filter(({ id, parts }) =>
              parts.every(({ part }) => kit.opened.has(`${id}:${part}`)),
            ).length,
          )} fully searched.`,
        ),
      );
    return [list];
  }

  update(): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    if (services.input.wasPressed('inventory')) this.open(null, 'pack');
    else if (this.desk && services.input.wasPressed('build')) this.open(null, 'build');
  }

  dispose(): void {
    this.cancel();
    for (const off of this.off.splice(0)) off();
    if (this.dialog.open) this.dialog.close();
    this.dialog.remove();
    this.services = null;
  }
}

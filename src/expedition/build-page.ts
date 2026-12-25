import type { ModuleDefinition, VehicleDefinition } from '../contracts';
import { craftClass } from './crafts';
import { el } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';
import type { Inventory } from './inventory';
import { describeVehicle, needsList, partsHeld } from './kit-menu';
import { button, type KitPage, type PageHost } from './kit-parts';

const kinds = [
  ['rooms', 'Rooms'],
  ['power', 'Power'],
  ['fittings', 'Fittings'],
  ['outside', 'Outside'],
] as const;
const MISSING = 'Materials missing';

/** What the page needs from the habitat builder at work. */
interface BuildDesk {
  start(module: string): void;
  /** Choose a place in the water for a new vehicle. */
  launch(vehicle: string): void;
  takeApart(): void;
  /** Storage that building may draw from as well as the pack. */
  stores(): readonly Inventory[];
}

/** Everything that the habitat builder can put up. It only opens with that in the hand. */
export class BuildPage implements KitPage {
  /** A habitat module or a vehicle. */
  private module: string | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly desk: BuildDesk,
  ) {}

  nodes(host: PageHost): Node[] {
    const { kit, desk } = this;
    const stores = desk.stores();
    const all = [...kit.habitats.modules.values()].filter(({ deprecated }) => !deprecated);
    const known = all.filter((module) => kit.knowsModule(module));
    const needs = (entry: ModuleDefinition | VehicleDefinition) =>
      kit.tally(entry.ingredients, stores);
    const ready = (entry: ModuleDefinition | VehicleDefinition) =>
      needs(entry).every(({ held, count }) => held >= count);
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
      const control = button(
        '',
        () => {
          this.module = entry.id;
          host.redraw();
        },
        entry.id,
      );
      control.setAttribute('aria-pressed', String(this.module === entry.id));
      const able = !note && ready(entry);
      control.append(
        icon(entry.icon, entry.tint),
        el('span', '', entry.name),
        el('small', '', note ?? (able ? 'Ready' : partsHeld(needs(entry)))),
      );
      control.toggleAttribute('data-ready', able);
      list.append(control);
    };
    if (vehicles.length || partial.length) list.append(el('h3', '', 'Vehicles'));
    for (const vehicle of vehicles) row(vehicle);
    for (const vehicle of partial) {
      const { found, needed } = kit.fragments(vehicle);
      row(vehicle, `${String(found)} of ${String(needed)} pieces`);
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
    return [el('div', 'kit-main', list), this.moduleDetail(host, stores)];
  }

  private moduleDetail(host: PageHost, stores: readonly Inventory[]): HTMLElement {
    const { kit, desk } = this;
    const panel = el('aside', 'kit-detail');
    const vehicle = kit.vehicles.get(this.module ?? '');
    if (vehicle) return this.vehicleDetail(host, vehicle, stores);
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
    const refusal = met ? null : MISSING;
    panel.append(
      ...this.about(module, facts),
      needsList(kit, needs),
      this.actions(host, 'Place', refusal, () => {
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
    host: PageHost,
    vehicle: VehicleDefinition,
    stores: readonly Inventory[],
  ): HTMLElement {
    const { kit, desk } = this;
    const { make, where } = craftClass(vehicle.craft);
    const panel = el('aside', 'kit-detail', ...this.about(vehicle, describeVehicle(vehicle)));
    if (!kit.knows(vehicle)) {
      const { found, needed } = kit.fragments(vehicle);
      panel.append(
        el(
          'p',
          'kit-hint',
          `${String(found)} of ${String(needed)} broken pieces scanned. There are more under water.`,
        ),
      );
      return panel;
    }
    const needs = kit.tally(vehicle.ingredients, stores);
    const met = needs.every(({ held, count }) => held >= count);
    const refusal = met ? null : MISSING;
    const later = vehicle.stages?.map(({ name }) => name.toLowerCase()) ?? [];
    if (later.length)
      panel.append(
        el(
          'p',
          'kit-hint',
          `This is only the frame. Aboard, ${later.slice(0, -1).join(', ')} and ${later.at(-1) ?? ''} come after it.`,
        ),
      );
    panel.append(
      needsList(kit, needs),
      this.actions(host, make, refusal, () => {
        desk.launch(vehicle.id);
      }),
      el('p', refusal ? 'kit-blocked' : 'kit-hint', refusal ?? where),
    );
    return panel;
  }

  private actions(
    host: PageHost,
    verb: string,
    refusal: string | null,
    run: () => void,
  ): HTMLElement {
    const { kit, desk } = this;
    const actions = el('div', 'kit-actions');
    const place = button(
      verb,
      () => {
        if (refusal) {
          host.say(refusal, 'denied');
          return;
        }
        host.leave(run);
      },
      'place',
    );
    place.setAttribute('aria-disabled', String(refusal !== null));
    actions.append(place);
    if (kit.habitats.homes.length || kit.fleet.vessels.length)
      actions.append(
        button(
          'Take apart…',
          () => {
            host.leave(() => {
              desk.takeApart();
            });
          },
          'undo',
        ),
      );
    return actions;
  }
}

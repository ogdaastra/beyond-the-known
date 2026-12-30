import type { ModuleDefinition, VehicleDefinition } from '../contracts';
import { craftClass } from './crafts';
import { el } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';
import type { Inventory } from './inventory';
import { describeVehicle, needsList, partsHeld } from './kit-menu';
import { button, type KitPage, type PageHost } from './kit-parts';
import type { ShelfSign } from './shelf-signs';
import { Shelves, type Shelf, type Tile } from './shelves';

type Entry = ModuleDefinition | VehicleDefinition;

/** The fittings that somebody does something at. The others are there to be lived with. */
const useful = new Set<ModuleDefinition['shape']>([
  'fabricator',
  'locker',
  'bunk',
  'planter',
  'garden',
  'cradle',
  'charger',
  'galley',
  'lab',
  'chart',
  'nest',
  'plug',
]);
const shelfKinds: readonly [ShelfSign, string, (module: ModuleDefinition) => boolean][] = [
  ['rooms', 'Rooms', ({ group }) => group === 'rooms'],
  ['power', 'Power', ({ group }) => group === 'power'],
  ['works', 'Things to use', ({ group, shape }) => group === 'fittings' && useful.has(shape)],
  ['comforts', 'Comforts', ({ group, shape }) => group === 'fittings' && !useful.has(shape)],
  ['outside', 'Outside', ({ group }) => group === 'outside'],
];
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
  private readonly shelves = new Shelves();

  constructor(
    private readonly kit: Expedition,
    private readonly desk: BuildDesk,
  ) {}

  nodes(host: PageHost): Node[] {
    const { kit, desk } = this;
    const stores = desk.stores();
    const all = [...kit.habitats.modules.values()].filter(({ deprecated }) => !deprecated);
    const known = all.filter((module) => kit.knowsModule(module));
    const needs = (entry: Entry) => kit.tally(entry.ingredients, stores);
    const ready = (entry: Entry) => needs(entry).every(({ held, count }) => held >= count);
    const tile = (entry: Entry): Tile => {
      const { id, name, icon: picture, tint } = entry;
      const able = ready(entry);
      return {
        key: id,
        name,
        picture: icon(picture, tint),
        note: able ? 'ready' : partsHeld(needs(entry)),
        ready: able,
      };
    };
    const rooms = known.length;
    const learn =
      all.length > rooms
        ? `${String(all.length - rooms)} more to learn, by handling new materials.`
        : undefined;
    const shelves: Shelf[] = shelfKinds
      .map(([key, name, holds]) => ({
        key,
        name,
        sign: key,
        tiles: known.filter(holds).map(tile),
        ...(learn && { hint: learn }),
      }))
      .filter(({ tiles }) => tiles.length > 0);
    const partial = [...kit.vehicles.values()].filter(
      (vehicle) => !kit.knows(vehicle) && kit.fragments(vehicle).found > 0,
    );
    const vehicles = [
      ...kit.knownVehicles().map(tile),
      ...partial.map((vehicle): Tile => {
        const { found, needed } = kit.fragments(vehicle);
        const note = `${String(found)} of ${String(needed)} pieces`;
        return { ...tile(vehicle), note, ready: false, partly: true };
      }),
    ];
    if (vehicles.length)
      shelves.push({ key: 'vehicle', name: 'Vehicles', sign: 'vehicle', tiles: vehicles });
    // Before there is a home, everything starts with a room.
    const first = (kit.habitats.homes.length ? known.find(ready) : undefined) ?? known[0];
    return this.shelves.nodes(shelves, first?.id ?? null, {
      detail: (key) => this.detail(host, key, stores),
      act: (key) => {
        this.begin(host, key, stores);
      },
    });
  }

  /** What there is to do with something once everything for it is there. */
  private begin(host: PageHost, key: string, stores: readonly Inventory[]): void {
    const { kit, desk } = this;
    const vehicle = kit.vehicles.get(key);
    const entry = vehicle ?? kit.habitats.modules.get(key);
    if (!entry) return;
    if (vehicle && !kit.knows(vehicle)) {
      host.say('Scan more broken pieces of it first.', 'denied');
      return;
    }
    if (kit.tally(entry.ingredients, stores).some(({ held, count }) => held < count)) {
      host.say(MISSING, 'denied');
      return;
    }
    host.leave(() => {
      if (vehicle) desk.launch(key);
      else desk.start(key);
    });
  }

  private detail(host: PageHost, key: string | null, stores: readonly Inventory[]): HTMLElement {
    const { kit } = this;
    const panel = el('aside', 'kit-detail');
    const vehicle = kit.vehicles.get(key ?? '');
    if (vehicle) return this.vehicleDetail(host, vehicle, stores);
    const module = kit.habitats.modules.get(key ?? '');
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
        this.begin(host, module.id, stores);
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
    const { kit } = this;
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
        this.begin(host, vehicle.id, stores);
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
    const place = button(verb, run, 'place');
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

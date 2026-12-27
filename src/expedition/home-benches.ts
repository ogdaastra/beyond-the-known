import type { ExperimentDefinition, ItemDefinition } from '../contracts';
import type { Expedition } from './expedition';
import type { Home, Piece } from './habitats';
import { icon } from './icons';
import { el } from './el';
import { needsList } from './kit-menu';
import { button, type KitPage, type PageHost } from './kit-parts';
import { minutes } from './minutes';
import type { ShelfSign } from './shelf-signs';
import { Shelves, type Shelf, type Tile } from './shelves';

/** What each step of a study takes, and what it is good for afterwards. */
const steps = [
  {
    samples: 4,
    power: 6,
    gives: 'You see more of it: every find gives one more.',
  },
  {
    samples: 10,
    power: 12,
    gives: 'You know how it forms, and work each place so that it recovers in half the time.',
  },
] as const;
const natural = new Set(['mineral', 'crystal', 'organic', 'extreme', 'rare']);

type Kind = ItemDefinition['category'];
const itemKinds: readonly [ShelfSign, string, readonly Kind[]][] = [
  ['mineral', 'Stone and metal', ['mineral']],
  ['crystal', 'Crystals', ['crystal']],
  ['organic', 'From living things', ['organic']],
  ['rare', 'Rare finds', ['rare', 'extreme']],
  ['equipment', 'Gear', ['equipment']],
  ['supplies', 'Supplies', ['supply']],
  ['components', 'Parts', ['component', 'salvage']],
  ['keepsake', 'Keepsakes', ['keepsake']],
];
/** Things that lie about, each with its own kind. */
const byKind = (items: readonly ItemDefinition[], tile: (item: ItemDefinition) => Tile): Shelf[] =>
  itemKinds
    .map(([key, name, kinds]) => ({
      key,
      name,
      sign: key,
      tiles: items.filter(({ category }) => kinds.includes(category)).map(tile),
    }))
    .filter(({ tiles }) => tiles.length > 0);

const underWay = ({ habitats }: Expedition, id: string): boolean =>
  habitats.homes.some(({ pieces }) => pieces.some(({ trial }) => trial === id));

/** Every experiment that somebody who has handled what they have would think of. */
export function trialsFor(kit: Expedition, running: string | null): ExperimentDefinition[] {
  const rank = ({ id }: ExperimentDefinition) => (id === running ? 0 : kit.tested.has(id) ? 2 : 1);
  return [...kit.experiments.values()]
    .filter(
      ({ id, deprecated, needs }) =>
        kit.tested.has(id) ||
        // One that is no longer offered is still seen through by whoever had begun it.
        underWay(kit, id) ||
        (!deprecated && needs.some(({ item }) => kit.handled.has(item))),
    )
    .sort((a, b) => rank(a) - rank(b));
}

/** The dish under the lens of one laboratory, which holds one experiment at a time. */
export interface Dish {
  running(): string | null;
  /** Seconds until it is over. */
  left(): number;
  lit(): boolean;
  start(experiment: ExperimentDefinition): void;
}

/**
 * Materials from outside, one at a time, under a good light. A laboratory at home also has a dish
 * for experiments. One that travels has not: they have to stand still.
 */
export class LabPage implements KitPage {
  private readonly shelves = new Shelves();

  constructor(
    private readonly kit: Expedition,
    private readonly home: Home,
    private readonly dish: Dish | null = null,
    /** An experiment that has only just told what came of it. */
    private readonly fresh: string | null = null,
  ) {
    const begun = fresh ?? dish?.running();
    if (begun) this.shelves.picked = `try-${begun}`;
  }

  private held(item: string): number {
    return this.kit.pack.count(item) + this.home.storage.count(item);
  }

  nodes(host: PageHost): Node[] {
    const { kit, dish } = this;
    const known = [...kit.items.values()].filter(
      ({ id, category, deprecated }) => !deprecated && natural.has(category) && kit.handled.has(id),
    );
    const next = (item: ItemDefinition) => steps[kit.studied.get(item.id) ?? 0];
    const enough = (item: ItemDefinition) =>
      this.held(item.id) >= (next(item)?.samples ?? Infinity);
    const materials = byKind(known, (item) => {
      const step = next(item);
      const held = this.held(item.id);
      return {
        key: `study-${item.id}`,
        name: item.name,
        picture: icon(item.icon, item.tint),
        note: step ? `${String(held)} of ${String(step.samples)} samples` : 'understood',
        ready: enough(item),
        held,
      };
    });
    const shelves: Shelf[] = [...(dish ? this.experiments() : []), ...materials];
    if (!known.length)
      shelves.push({
        key: 'mineral',
        name: 'Materials',
        sign: 'mineral',
        tiles: [],
        hint: 'Gather something outside first. Then bring it here.',
      });
    const first = known.find(enough) ?? known[0];
    return this.shelves.nodes(shelves, first ? `study-${first.id}` : null, {
      detail: (key) => {
        const [, kind, id = ''] = /^(try|study)-(.*)$/.exec(key ?? '') ?? [];
        const trial = kind === 'try' && kit.experiments.get(id);
        return trial ? this.experiment(host, trial) : this.detail(host, kit.items.get(id));
      },
    });
  }

  private stocked({ needs }: ExperimentDefinition): boolean {
    return needs.every(({ item, count }) => this.held(item) >= count);
  }
  /** Whether any laboratory at all is at work on it. */
  private busy(id: string): boolean {
    return underWay(this.kit, id);
  }

  private experiments(): Shelf[] {
    const { kit } = this;
    const trials = this.dish ? trialsFor(kit, this.dish.running()) : [];
    const tile = (trial: ExperimentDefinition): Tile => {
      const face = kit.items.get(trial.needs[0]?.item ?? '');
      const busy = this.busy(trial.id);
      const done = kit.tested.has(trial.id);
      const ready = !done && !busy && this.stocked(trial);
      return {
        key: `try-${trial.id}`,
        name: trial.name,
        picture: icon(face?.icon ?? 'microscope', face?.tint ?? '#cff2ff'),
        note: done ? 'finished' : busy ? 'under way' : ready ? 'ready to begin' : 'needs more',
        ready,
      };
    };
    const all = [...kit.experiments.values()].filter(({ deprecated }) => !deprecated).length;
    const hint = !trials.length
      ? 'New materials give you ideas. Bring something up, and look again.'
      : trials.filter(({ deprecated }) => !deprecated).length < all
        ? 'There is more to try, with things you have not found yet.'
        : undefined;
    const open = trials.filter(({ id }) => !kit.tested.has(id));
    const over = trials.filter(({ id }) => kit.tested.has(id));
    return [
      {
        key: 'trials',
        name: 'Experiments',
        sign: 'trials',
        tiles: open.map(tile),
        ...(hint && { hint }),
      },
      ...(over.length
        ? [
            {
              key: 'finished',
              name: 'Finished experiments',
              sign: 'finished' as const,
              tiles: over.map(tile),
            },
          ]
        : []),
    ];
  }

  private experiment(host: PageHost, trial: ExperimentDefinition): HTMLElement {
    const { kit, home, dish } = this;
    const panel = el('aside', 'kit-detail');
    const face = kit.items.get(trial.needs[0]?.item ?? '');
    panel.append(
      el(
        'div',
        'kit-title',
        icon(face?.icon ?? 'microscope', face?.tint ?? '#cff2ff'),
        el('h3', '', trial.name),
      ),
    );
    if (kit.tested.has(trial.id)) {
      panel.append(
        ...(this.fresh === trial.id ? [el('p', 'kit-source', 'It is finished.')] : []),
        el('p', '', trial.result),
        el(
          'div',
          'kit-effects',
          el('h4', '', 'Yours for good'),
          el('ul', '', el('li', '', trial.gives)),
        ),
      );
      return panel;
    }
    panel.append(el('p', '', trial.description));
    if (!dish) return panel;
    if (dish.running() === trial.id) {
      const left = dish.left();
      panel.append(
        el(
          'p',
          'kit-source',
          !left
            ? 'It is finished. Close this, and look into the dish.'
            : dish.lit()
              ? `Ready in ${minutes(left)}.`
              : 'It has stopped, and waits for power.',
        ),
        el('p', 'kit-hint', 'It gets on by itself. Go and dive.'),
      );
      return panel;
    }
    const needs = kit.tally(trial.needs, [home.storage]);
    panel.append(needsList(kit, needs, true));
    const short = this.busy(trial.id)
      ? 'Another laboratory of yours is at work on it.'
      : dish.running()
        ? 'The dish is in use. One thing at a time.'
        : needs.some(({ held, count }) => held < count)
          ? 'It takes more than you have here.'
          : home.power.charge < trial.power
            ? 'Not enough charge. It refills while you explore.'
            : null;
    const begin = button(
      'Begin',
      () => {
        if (short || !kit.spend(trial.needs, [home.storage])) {
          host.say(short ?? 'It takes more than you have here.', 'denied');
          return;
        }
        home.power.draw(trial.power);
        dish.start(trial);
        host.say(`It has begun. It is ready in ${minutes(trial.seconds)}.`, 'kit_fit');
        host.redraw();
      },
      'begin',
    );
    begin.setAttribute('aria-disabled', String(!!short));
    panel.append(
      el('div', 'kit-actions', begin),
      el(
        'p',
        short ? 'kit-blocked' : 'kit-hint',
        short ??
          `Takes ${minutes(trial.seconds)} and ${String(trial.power)} charge, while you are out.`,
      ),
    );
    return panel;
  }

  private detail(host: PageHost, item: ItemDefinition | undefined): HTMLElement {
    const { kit, home } = this;
    const panel = el('aside', 'kit-detail');
    if (!item) return panel;
    const done = kit.studied.get(item.id) ?? 0;
    panel.append(
      el('div', 'kit-title', icon(item.icon, item.tint), el('h3', '', item.name)),
      el('p', '', item.description),
    );
    if (done)
      panel.append(
        el(
          'div',
          'kit-effects',
          el('h4', '', 'What you have learned'),
          el('ul', '', ...steps.slice(0, done).map(({ gives }) => el('li', '', gives))),
        ),
      );
    const step = steps[done];
    if (!step) return panel;
    const held = this.held(item.id);
    const short =
      held < step.samples
        ? `It takes ${String(step.samples)} samples. You have ${String(held)}.`
        : home.power.charge < step.power
          ? 'Not enough charge. It refills while you explore.'
          : null;
    const study = button(
      done ? 'Study it further' : 'Study it',
      () => {
        const needs = [{ item: item.id, count: step.samples }];
        if (short || !kit.spend(needs, [home.storage])) {
          host.say(short ?? 'It takes more samples.', 'denied');
          return;
        }
        home.power.draw(step.power);
        kit.studied.set(item.id, done + 1);
        host.say(step.gives, 'lab_done');
        host.redraw();
      },
      'study',
    );
    study.setAttribute('aria-disabled', String(!!short));
    panel.append(
      el(
        'p',
        'kit-source',
        `Uses up ${String(step.samples)} samples and ${String(step.power)} charge.`,
      ),
      el('div', 'kit-actions', study),
      el('p', short ? 'kit-blocked' : 'kit-hint', short ?? 'What you learn stays learned.'),
    );
    return panel;
  }
}

/** One thing worth looking at, under glass. */
export class CasePage implements KitPage {
  private readonly shelves = new Shelves();

  constructor(
    private readonly kit: Expedition,
    private readonly home: Home,
    private readonly piece: Piece,
    private readonly altered: () => void,
  ) {}

  nodes(host: PageHost): Node[] {
    const { kit, home, shelves } = this;
    const ids = new Set(
      [...kit.pack.contents(), ...home.storage.contents()].flatMap((slot) =>
        slot ? [slot.item] : [],
      ),
    );
    const held = [...ids].flatMap((id) => kit.items.get(id) ?? []);
    const all = byKind(held, (item) => ({
      key: `show-${item.id}`,
      name: item.name,
      picture: icon(item.icon, item.tint),
      note: '',
      ready: true,
      held: kit.pack.count(item.id) + home.storage.count(item.id),
    }));
    if (!all.length)
      all.push({
        key: 'mineral',
        name: 'What you could show',
        sign: 'mineral',
        tiles: [],
        hint: 'Your pack and the lockers are empty.',
      });
    return shelves.nodes(all, null, {
      detail: () => this.inside(host),
      quick: true,
      act: (key) => {
        const item = kit.items.get(key.slice('show-'.length));
        if (item) this.show(host, item);
      },
    });
  }

  /** What is in the case now. */
  private inside(host: PageHost): HTMLElement {
    const panel = el('aside', 'kit-detail');
    const item = this.kit.items.get(this.piece.shows ?? '');
    if (item)
      panel.append(
        el('div', 'kit-title', icon(item.icon, item.tint), el('h3', '', item.name)),
        el('p', '', item.description),
        el(
          'div',
          'kit-actions',
          button(
            'Take it out',
            () => {
              if (this.clear(host)) {
                host.say('The case is empty.', 'kit_move');
                this.altered();
              }
              host.redraw();
            },
            'show-clear',
          ),
        ),
      );
    else
      panel.append(el('p', 'kit-hint', 'Choose one thing. It stays here until you want it back.'));
    return panel;
  }

  /** Whatever is in the case goes back to the pack or the lockers. */
  private clear(host: PageHost): boolean {
    const { kit, home, piece } = this;
    if (!piece.shows) return true;
    const back = [{ item: piece.shows, count: 1 }];
    if (!kit.reclaim(back) && !home.storage.add(back)) {
      host.say('No room in the pack or the lockers.', 'denied');
      return false;
    }
    piece.shows = undefined;
    return true;
  }

  private show(host: PageHost, item: ItemDefinition): void {
    const { kit, home, piece } = this;
    const before = piece.shows;
    if (this.clear(host)) {
      if (kit.spend([{ item: item.id, count: 1 }], [home.storage])) {
        piece.shows = item.id;
        host.say(`${item.name} is on show.`, 'kit_fit');
      }
      if (before !== piece.shows) this.altered();
    }
    host.redraw();
  }
}

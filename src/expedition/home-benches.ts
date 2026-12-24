import type { ExperimentDefinition, ItemDefinition } from '../contracts';
import type { Expedition } from './expedition';
import type { Home, Piece } from './habitats';
import { icon } from './icons';
import { el } from './el';
import { needsList } from './kit-menu';
import { button, type KitPage, type PageHost } from './kit-parts';
import { minutes } from './minutes';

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
  private picked: string | null;

  constructor(
    private readonly kit: Expedition,
    private readonly home: Home,
    private readonly dish: Dish | null = null,
    /** An experiment that has only just told what came of it. */
    private readonly fresh: string | null = null,
  ) {
    this.picked = fresh ?? dish?.running() ?? null;
  }

  private held(item: string): number {
    return this.kit.pack.count(item) + this.home.storage.count(item);
  }

  nodes(host: PageHost): Node[] {
    const { kit } = this;
    const known = [...kit.items.values()].filter(
      ({ id, category, deprecated }) => !deprecated && natural.has(category) && kit.handled.has(id),
    );
    const next = (item: ItemDefinition) => steps[kit.studied.get(item.id) ?? 0];
    const trials = this.trials();
    const trial = trials.find(({ id }) => id === this.picked);
    const first =
      known.find(({ id }) => id === this.picked) ??
      known.find((item) => this.held(item.id) >= (next(item)?.samples ?? Infinity)) ??
      known[0];
    this.picked = trial?.id ?? first?.id ?? null;
    const list = el('div', 'kit-list');
    if (this.dish) list.append(...this.experiments(host, trials));
    list.append(el('h3', '', 'Materials you have handled'));
    for (const item of known) {
      const step = next(item);
      const row = button(
        '',
        () => {
          this.picked = item.id;
          host.redraw();
        },
        `study-${item.id}`,
      );
      row.setAttribute('aria-pressed', String(this.picked === item.id));
      row.append(
        icon(item.icon, item.tint),
        el('span', '', item.name),
        el(
          'small',
          '',
          step ? `${String(this.held(item.id))} of ${String(step.samples)} samples` : 'Understood',
        ),
      );
      row.toggleAttribute('data-ready', !!step && this.held(item.id) >= step.samples);
      list.append(row);
    }
    if (!known.length)
      list.append(el('p', 'kit-hint', 'Gather something outside first. Then bring it here.'));
    return [
      el('div', 'kit-main', list),
      trial ? this.experiment(host, trial) : this.detail(host, first),
    ];
  }

  /** Every experiment that somebody who has handled what they have would think of. */
  private trials(): ExperimentDefinition[] {
    const { kit, dish } = this;
    if (!dish) return [];
    const rank = ({ id }: ExperimentDefinition) =>
      id === dish.running() ? 0 : kit.tested.has(id) ? 2 : 1;
    return [...kit.experiments.values()]
      .filter(
        ({ id, deprecated, needs }) =>
          kit.tested.has(id) || (!deprecated && needs.some(({ item }) => kit.handled.has(item))),
      )
      .sort((a, b) => rank(a) - rank(b));
  }
  private stocked({ needs }: ExperimentDefinition): boolean {
    return needs.every(({ item, count }) => this.held(item) >= count);
  }
  /** Whether any laboratory at all is at work on it. */
  private busy(id: string): boolean {
    return this.kit.habitats.homes.some(({ pieces }) => pieces.some(({ trial }) => trial === id));
  }

  private experiments(host: PageHost, trials: readonly ExperimentDefinition[]): Node[] {
    const { kit } = this;
    const nodes: Node[] = [el('h3', '', 'Experiments')];
    for (const trial of trials) {
      const face = kit.items.get(trial.needs[0]?.item ?? '');
      const done = kit.tested.has(trial.id);
      const row = button(
        '',
        () => {
          this.picked = trial.id;
          host.redraw();
        },
        `try-${trial.id}`,
      );
      row.setAttribute('aria-pressed', String(this.picked === trial.id));
      row.append(
        icon(face?.icon ?? 'microscope', face?.tint ?? '#cff2ff'),
        el('span', '', trial.name),
        el(
          'small',
          '',
          done
            ? 'Finished'
            : this.busy(trial.id)
              ? 'Under way'
              : this.stocked(trial)
                ? 'Ready to begin'
                : 'Needs more',
        ),
      );
      row.toggleAttribute('data-ready', !done && !this.busy(trial.id) && this.stocked(trial));
      nodes.push(row);
    }
    const unthought = [...kit.experiments.values()].filter(({ deprecated }) => !deprecated).length;
    if (!trials.length)
      nodes.push(
        el('p', 'kit-hint', 'New materials give you ideas. Bring something up, and look again.'),
      );
    else if (trials.length < unthought)
      nodes.push(el('p', 'kit-hint', 'There is more to try, with things you have not found yet.'));
    return nodes;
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
  constructor(
    private readonly kit: Expedition,
    private readonly home: Home,
    private readonly piece: Piece,
    private readonly altered: () => void,
  ) {}

  nodes(host: PageHost): Node[] {
    const { kit, home, piece } = this;
    const ids = new Set(
      [...kit.pack.contents(), ...home.storage.contents()].flatMap((slot) =>
        slot ? [slot.item] : [],
      ),
    );
    const list = el('div', 'kit-list', el('h3', '', 'What you could show'));
    for (const id of ids) {
      const item = kit.items.get(id);
      if (!item) continue;
      const row = button(
        '',
        () => {
          this.show(host, item);
        },
        `show-${id}`,
      );
      row.append(icon(item.icon, item.tint), el('span', '', item.name));
      list.append(row);
    }
    if (!ids.size) list.append(el('p', 'kit-hint', 'Your pack and the lockers are empty.'));
    const panel = el('aside', 'kit-detail');
    const item = kit.items.get(piece.shows ?? '');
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
    return [el('div', 'kit-main', list), panel];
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

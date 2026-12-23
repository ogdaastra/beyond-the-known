import type { ItemDefinition } from '../contracts';
import type { Expedition } from './expedition';
import type { Home, Piece } from './habitats';
import { icon } from './icons';
import { el } from './el';
import { button, type KitPage, type PageHost } from './kit-parts';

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
const natural = new Set(['mineral', 'crystal', 'organic']);

/** Materials from outside, one at a time, under a good light. */
export class LabPage implements KitPage {
  private picked: string | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly home: Home,
  ) {}

  private held(item: string): number {
    return this.kit.pack.count(item) + this.home.storage.count(item);
  }

  nodes(host: PageHost): Node[] {
    const { kit } = this;
    const known = [...kit.items.values()].filter(
      ({ id, category, deprecated }) => !deprecated && natural.has(category) && kit.handled.has(id),
    );
    const next = (item: ItemDefinition) => steps[kit.studied.get(item.id) ?? 0];
    const first =
      known.find(({ id }) => id === this.picked) ??
      known.find((item) => this.held(item.id) >= (next(item)?.samples ?? Infinity)) ??
      known[0];
    this.picked = first?.id ?? null;
    const list = el('div', 'kit-list', el('h3', '', 'Materials you have handled'));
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
    return [el('div', 'kit-main', list), this.detail(host, first)];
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

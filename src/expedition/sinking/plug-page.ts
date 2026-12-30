import { el } from '../el';
import type { Expedition } from '../expedition';
import type { Home, Piece } from '../habitats';
import { icon } from '../icons';
import { button, type KitPage, type PageHost } from '../kit-parts';
import { outlook, perMinute } from '../power-page';
import type { Offer } from './choices';
import type { Aim } from './journey';
import { depthOf, type Landing } from './landing';
import './plug-page.css';

/** The deepest that a home can go just now, and what it is that says so. */
export interface Limit {
  readonly metres: number;
  readonly by: string;
}
export interface Soundings {
  readonly down: readonly Offer[];
  /** The way back up to where it was built, if it has been sunk before and there is still room. */
  readonly back: Landing | null;
}
interface PlugDesk {
  readonly kit: Expedition;
  readonly home: Home;
  readonly limit: Limit;
  /** Whatever is docked, and the piece that it is docked at. */
  readonly docked: readonly { readonly name: string; readonly at: number }[];
  sound(): Promise<Soundings>;
  refusal(): string | null;
  begin(aims: readonly Aim[]): string | null;
}
interface Choice {
  readonly key: string;
  readonly metres: number;
  readonly landing: Landing;
  readonly aim: Aim;
  readonly up: boolean;
}

const metres = (depth: number) => `${String(Math.round(depth))} m`;

/** "Sea turbine × 2, Floodlight" */
function named(kit: Expedition, pieces: readonly Piece[]): string {
  const kinds = new Map<string, number>();
  for (const { module } of pieces) {
    const { name } = kit.habitats.module(module);
    kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  return [...kinds]
    .map(([name, count]) => (count > 1 ? `${name} × ${String(count)}` : name))
    .join(', ');
}

/** Where a home could go down to from here. Nothing happens until somebody says so twice. */
export class PlugPage implements KitPage {
  private host: PageHost | null = null;
  private choices: readonly Choice[] | null = null;
  private failed = false;
  private picked = '';

  constructor(private readonly desk: PlugDesk) {
    void desk
      .sound()
      .then(({ down, back }) => {
        const { habitats } = desk.kit;
        const depth = (landing: Landing) => depthOf(habitats, landing.saved.pieces);
        this.choices = [
          ...(back
            ? [
                {
                  key: 'back',
                  metres: depth(back),
                  landing: back,
                  aim: { to: 'back' },
                  up: true,
                } as const,
              ]
            : []),
          ...down.map((offer, i) => ({
            ...{ key: `down-${String(i)}`, metres: offer.depth, landing: offer, up: false },
            aim: { to: 'down', site: offer.site } as const,
          })),
        ];
      })
      .catch(() => {
        this.failed = true;
      })
      .finally(() => {
        this.host?.redraw();
      });
  }

  nodes(host: PageHost): Node[] {
    this.host = host;
    const { desk, choices } = this;
    const line = el('div', 'sounding');
    const here = el(
      'p',
      'sounding-here',
      icon('dome', '#e8d9b0'),
      el('b', '', metres(depthOf(desk.kit.habitats, desk.home.pieces))),
      el('span', '', 'Your home now'),
    );
    const rows = (choices ?? []).map((choice) => this.row(host, choice));
    const up = (choices ?? []).filter(({ up }) => up).length;
    line.append(...rows.slice(0, up), here, ...rows.slice(up));
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', 'Depths');
    line.setAttribute('aria-busy', String(!choices && !this.failed));
    return [el('div', 'kit-main sounding-main', line), this.detail(host)];
  }

  private row(host: PageHost, { key, metres: depth, up }: Choice): HTMLButtonElement {
    const row = button(
      '',
      () => {
        this.picked = key;
        host.say('', 'kit_move');
        host.redraw();
      },
      `sounding-${key}`,
    );
    row.append(el('b', '', metres(depth)), el('span', '', up ? 'Where you built it' : ''));
    row.setAttribute('aria-pressed', String(this.picked === key));
    if (!up) row.setAttribute('aria-label', `Down to ${metres(depth)}`);
    return row;
  }

  private detail(host: PageHost): HTMLElement {
    const { desk, choices } = this;
    const { limit } = desk;
    const panel = el('aside', 'kit-detail');
    const choice = choices?.find(({ key }) => key === this.picked);
    if (choice) {
      panel.append(...this.about(host, choice));
      return panel;
    }
    const deepest = `It can go down to ${metres(limit.metres)}. That is as deep as ${limit.by} can go.`;
    const words = this.failed
      ? 'The sea bed could not be measured. Try again in a moment.'
      : !choices
        ? 'Measuring the sea bed.'
        : choices.some(({ up }) => !up)
          ? 'Pick a depth. You ride down inside, with everything you own in here.'
          : 'There is no place further down that would hold a home this size.';
    panel.append(
      el('div', 'kit-title', el('h3', '', desk.home.name)),
      el('p', '', words),
      el('p', 'kit-source', deepest),
    );
    return panel;
  }

  private about(host: PageHost, { landing, metres: depth, up, aim }: Choice): Node[] {
    const { desk } = this;
    const { kit, home } = desk;
    const refusal = desk.refusal();
    const lines = [this.power(landing)];
    // One whose dock comes off is left where it is, like any other that is parked there.
    const along = desk.docked.filter(({ at }) => !landing.lost.some(({ id }) => id === at));
    if (along.length)
      lines.push(
        `${along.map(({ name }) => name).join(' and ')} ${along.length > 1 ? 'are' : 'is'} docked, and ${along.length > 1 ? 'come' : 'comes'} along.`,
      );
    lines.push('Vehicles parked outside stay where they are.');
    if (landing.lost.length)
      lines.push(
        `No room down there for: ${named(kit, landing.lost)}. You get back what they were made of, in your lockers.`,
      );
    if (!up && !home.stood) lines.push('This place is kept, so you can float back up to it later.');
    const go = button(
      up ? 'Float back up' : 'Pull the plug',
      () => {
        const why = desk.refusal();
        if (why) {
          host.say(why, 'denied');
          return;
        }
        // Should the first of them not hold it after all, the others come after it.
        const others = (this.choices ?? []).flatMap((other) =>
          up || other.up || other.aim === aim ? [] : [other.aim],
        );
        host.leave(() => {
          desk.begin([aim, ...others]);
        });
      },
      'sounding-go',
    );
    go.setAttribute('aria-disabled', String(!!refusal));
    return [
      el('div', 'kit-title', el('h3', '', up ? 'Back up' : `Down to ${metres(depth)}`)),
      el('div', 'kit-effects', el('ul', '', ...lines.map((line) => el('li', '', line)))),
      el('div', 'kit-actions', go),
      refusal ? el('p', 'kit-blocked', refusal) : el('p', 'kit-hint', 'It takes about a minute.'),
    ];
  }

  /** What its machines would make down there. */
  private power({ saved, lost }: Landing): string {
    const { kit, home } = this.desk;
    const { habitats } = kit;
    const { used } = habitats.flow(home);
    const gone = new Set(lost.map(({ id }) => id));
    const made = saved.pieces
      .filter(({ id }) => !gone.has(id))
      .reduce((sum, piece) => sum + Math.max(0, habitats.output(piece)), 0);
    const { charge, capacity } = home.power;
    return `Makes ${perMinute(made)} charge a minute there and uses ${perMinute(used)}. ${outlook(charge, capacity, made - used)}`;
  }
}

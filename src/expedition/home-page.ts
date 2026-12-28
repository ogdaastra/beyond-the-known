import type { Vec3 } from '../contracts';
import type { Expedition } from './expedition';
import { whereabouts } from './field-bags';
import type { HabitatSystem } from './habitat-system';
import { berthKey, TITLE, type Home } from './habitats';
import { craftFloor } from './home-floors';
import { breathSeconds, LONGEST } from './held-breath';
import { restMinutes } from './home-life';
import { calls, waiting, wordFrom, type Word } from './home-watch';
import { icon } from './icons';
import { el } from './el';
import { button, type KitPage, type PageHost } from './kit-parts';
import { BEST_NIGHT } from './survival';
import { roughly, type WayBack } from './way-back';

const words: Record<Word, string> = {
  steady: 'Powered',
  low: 'Power low',
  out: 'No power',
  silent: 'Out of hearing',
};

/** How well anybody sleeps there. */
const comfortWords = (comfort: number): string => {
  const minutes = restMinutes(comfort);
  if (!minutes) return 'Bare walls. Furniture and living things would make it a home.';
  const breath = breathSeconds(minutes / BEST_NIGHT);
  return `${comfort < 8 ? 'Comfortable' : comfort < 15 ? 'A real home' : 'The best place on this world'}. A sleep here does you good for ${String(minutes)} minutes. You can hold your breath for ${String(breath)} seconds instead of ${String(LONGEST)}, and a scare wears off sooner.`;
};

const plural = (count: number, one: string, many = `${one}s`) =>
  `${String(count)} ${count === 1 ? one : many}`;

/** Every home there is, how each one stands, and the way there. */
export class HomePage implements KitPage {
  /** By number. 0 is the survey craft. */
  private picked = 0;

  constructor(
    private readonly kit: Expedition,
    private readonly system: HabitatSystem,
    private readonly way: WayBack,
  ) {}

  nodes(host: PageHost): Node[] {
    const { homes } = this.kit.habitats;
    const home = homes.find(({ id }) => id === this.picked) ?? null;
    if (!home) this.picked = 0;
    const list = el('div', 'kit-list');
    list.append(el('h3', '', 'Homes'), this.row(host, null));
    for (const each of homes) list.append(this.row(host, each));
    if (!homes.length)
      list.append(
        el('p', 'kit-hint', 'Homes you build with the brickie are listed here, near or far.'),
      );
    else if (!homes.some((each) => calls(this.kit.habitats, each)))
      list.append(
        el(
          'p',
          'kit-hint',
          'A signal mast lets a home call you from any distance. Without one, the suit only hears it from nearby.',
        ),
      );
    return [el('div', 'kit-main', list), this.detail(host, home)];
  }

  private row(host: PageHost, home: Home | null): HTMLButtonElement {
    const { habitats } = this.kit;
    const id = home?.id ?? 0;
    const row = button(
      '',
      () => {
        this.picked = id;
        host.redraw();
      },
      `home-${String(id)}`,
    );
    const pieces = home?.pieces.map((piece) => habitats.module(piece.module)) ?? [];
    const face =
      pieces.find(({ shape }) => shape === 'room' || shape === 'dome' || shape === 'pod') ??
      pieces[0];
    const word = home ? wordFrom(habitats, home, host.eye) : 'steady';
    row.setAttribute('aria-pressed', String(this.picked === id));
    row.append(
      icon(face?.icon ?? 'dome', face?.tint ?? '#e8d9b0'),
      el('span', '', home?.name ?? 'Survey craft'),
      el('small', '', words[word], this.kit.guide === id && ' · guiding'),
    );
    row.toggleAttribute('data-ready', word === 'steady');
    return row;
  }

  private detail(host: PageHost, home: Home | null): HTMLElement {
    const panel = el('aside', 'kit-detail');
    if (home) panel.append(...this.about(host, home));
    else
      panel.append(
        el('div', 'kit-title', el('h3', '', 'Survey craft')),
        el('p', '', 'Where the expedition began. Its bodger and locker are always there.'),
        el('p', 'kit-source', this.away(host, craftFloor.feet)),
      );
    panel.append(...this.actions(host, home));
    return panel;
  }

  private away({ eye, yaw }: PageHost, at: Vec3): string {
    const way = whereabouts(eye, yaw, at);
    return `${way.charAt(0).toUpperCase()}${way.slice(1)}.`;
  }

  private about(host: PageHost, home: Home): Node[] {
    const { kit, system } = this;
    const { habitats } = kit;
    const word = wordFrom(habitats, home, host.eye);
    const nodes: Node[] = [
      el('div', 'kit-title', el('h3', '', home.name)),
      this.naming(host, home),
      el('p', 'kit-source', this.away(host, home.origin)),
    ];
    if (word === 'silent') {
      nodes.push(
        el(
          'p',
          '',
          'It is too far away to hear. Go closer, or build a signal mast there next time.',
        ),
      );
      return nodes;
    }
    const lines = [system.report(home), comfortWords(habitats.comfort(home))];
    if (home.asleep) lines.push('It is asleep, and uses about a quarter of its power.');
    const { storage } = home;
    if (storage.capacity)
      lines.push(`${String(storage.used)} of ${String(storage.capacity)} storage spaces in use.`);
    const growing = home.pieces.filter(
      (piece) => habitats.module(piece.module).grows ?? piece.trial,
    ).length;
    const ready = waiting(system, habitats, home);
    if (growing)
      lines.push(
        ready
          ? `${plural(ready, 'bed or bench is', 'beds and benches are')} ready.`
          : `${plural(growing, 'thing is', 'things are')} still on the way.`,
      );
    const docked = kit.fleet.vessels.filter(({ berth }) =>
      home.pieces.some((piece) => berth?.key === berthKey(home, piece)),
    );
    if (docked.length) lines.push(`Docked here: ${docked.map(({ name }) => name).join(', ')}.`);
    const kinds = new Map<string, number>();
    for (const piece of home.pieces) {
      const { name } = habitats.module(piece.module);
      kinds.set(name, (kinds.get(name) ?? 0) + 1);
    }
    nodes.push(
      el('div', 'kit-effects', el('ul', '', ...lines.map((line) => el('li', '', line)))),
      el(
        'p',
        'kit-uses',
        `${[...kinds].map(([name, count]) => (count > 1 ? `${name} × ${String(count)}` : name)).join(', ')}.`,
      ),
    );
    return nodes;
  }

  private naming(host: PageHost, home: Home): HTMLElement {
    const field = el('input', 'kit-name');
    field.type = 'text';
    field.maxLength = TITLE;
    field.value = home.title;
    field.placeholder = 'Give it a name';
    field.setAttribute('aria-label', `Name for ${home.name}`);
    field.dataset['key'] = 'home-name';
    field.autocomplete = 'off';
    field.onchange = () => {
      const title = field.value.replace(/\s+/g, ' ').trim().slice(0, TITLE);
      if (title === home.title) return;
      home.title = title;
      host.say(title ? `It is called ${title} now.` : 'It has no name now.', 'kit_move');
      host.redraw();
    };
    return field;
  }

  private actions(host: PageHost, home: Home | null): Node[] {
    const { kit, way } = this;
    const id = home?.id ?? 0;
    const refusal = way.refusal(home);
    const go = button(
      'Go there',
      () => {
        const why = way.refusal(home);
        if (why) host.say(why, 'denied');
        else
          host.leave(() => {
            void way.go(home);
          });
      },
      'home-go',
    );
    go.setAttribute('aria-disabled', String(!!refusal));
    const guiding = kit.guide === id;
    const bar = el(
      'div',
      'kit-actions',
      go,
      button(
        guiding ? 'Stop guiding' : 'Guide me',
        () => {
          kit.guide = guiding ? null : id;
          host.say(guiding ? '' : 'The way there is shown at the top of your view.', 'kit_move');
          host.redraw();
        },
        'home-guide',
      ),
    );
    if (home)
      bar.append(
        button(
          home.sleeps ? 'Keep it running' : 'Sleep while I am away',
          () => {
            home.sleeps = !home.sleeps;
            host.say(
              home.sleeps
                ? 'It turns itself down when nobody is near. Plants keep their lamps.'
                : 'It runs the same whether you are there or not.',
              'kit_move',
            );
            host.redraw();
          },
          'home-sleep',
        ),
      );
    return [
      bar,
      el(
        'p',
        refusal ? 'kit-blocked' : 'kit-hint',
        refusal ??
          `The suit finds the way by itself. The walk takes ${roughly(way.cost(home))}, and the day moves on by that much.`,
      ),
    ];
  }
}

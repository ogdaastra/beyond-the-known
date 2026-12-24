import { el } from './el';
import type { Expedition } from './expedition';
import type { Vessel } from './fleet';
import { pieces, portrait, type Piece } from './horizon-decor';
import { spots } from './horizon-plan';
import { icon } from './icons';
import { needsList } from './kit-menu';
import { button, type KitPage, type PageHost } from './kit-parts';

/** The first stage has no name of its own in the plans, because it is all that is launched. */
const FRAME = {
  name: 'The frame',
  description: 'Keel, ribs and tanks, with one screw and a bare helm. She floats, and she creeps.',
};
const NO_PARTS = 'Materials missing';

/** The stages of a large vessel: what stands, what comes next and what that takes. */
export class RefitPage implements KitPage {
  private picked: number | null = null;

  /** `order` is called once the ingredients are taken and the game is going again. */
  constructor(
    private readonly kit: Expedition,
    private readonly vessel: Vessel,
    private readonly order: () => void,
  ) {}

  nodes(host: PageHost): Node[] {
    const { kit, vessel } = this;
    const { stage, rising } = vessel;
    const stages = [{ ...FRAME, ingredients: null }, ...(vessel.definition.stages ?? [])];
    const chosen = this.picked ?? Math.min(stage, stages.length - 1);
    const list = el('div', 'kit-list', el('h3', '', 'From her keel to her cushions'));
    for (const [i, { name, ingredients }] of stages.entries()) {
      const row = button(
        '',
        () => {
          this.picked = i;
          host.redraw();
        },
        `stage-${String(i)}`,
      );
      const next = i === stage && !rising;
      const ready = next && !!ingredients && this.held(ingredients);
      row.setAttribute('aria-pressed', String(i === chosen));
      row.append(
        icon(vessel.definition.icon, i < stage ? vessel.definition.tint : '#5f7480'),
        el('span', '', name),
        el(
          'small',
          '',
          i < stage
            ? 'Finished'
            : i > stage
              ? 'Later'
              : rising
                ? 'Going up'
                : ready
                  ? 'Ready'
                  : 'Missing parts',
        ),
      );
      row.toggleAttribute('data-ready', ready);
      list.append(row);
    }
    if (stage >= stages.length)
      list.append(
        el(
          'p',
          'kit-hint',
          `The ${vessel.name} is finished. What is left is yours to choose: there are places to furnish in her rooms, and modules are fitted in her stores.`,
        ),
      );

    const panel = el('aside', 'kit-detail');
    const shown = stages[chosen];
    if (!shown) return [el('div', 'kit-main', list), panel];
    const { name, description, ingredients } = shown;
    panel.append(
      el(
        'div',
        'kit-title',
        icon(vessel.definition.icon, vessel.definition.tint),
        el('h3', '', name),
      ),
      el('p', '', description),
    );
    if (chosen < stage) panel.append(el('p', 'kit-hint', 'This part of her is finished.'));
    else if (ingredients) {
      panel.append(needsList(kit, kit.tally(ingredients, [vessel.storage])));
      const refusal =
        chosen > stage
          ? 'What comes before it has to stand first.'
          : rising
            ? 'It is going up now.'
            : this.held(ingredients)
              ? null
              : NO_PARTS;
      const build = button(
        'Build',
        () => {
          if (refusal || !kit.spend(ingredients, [vessel.storage])) {
            host.say(refusal ?? NO_PARTS, 'denied');
            return;
          }
          this.picked = null;
          host.leave(this.order);
        },
        'build',
      );
      build.setAttribute('aria-disabled', String(!!refusal));
      panel.append(
        el('div', 'kit-actions', build),
        el(
          'p',
          refusal ? 'kit-blocked' : 'kit-hint',
          refusal ??
            'It is taken from your pack and from her hold. Nobody has to wait beside it while it goes up.',
        ),
      );
    }
    return [el('div', 'kit-main', list), panel];
  }

  private held(ingredients: Piece['ingredients']): boolean {
    return this.kit
      .tally(ingredients, [this.vessel.storage])
      .every(({ held, count }) => held >= count);
  }
}

/** What stands in one of the places aboard that are left to whoever lives there. */
export class FurnishPage implements KitPage {
  private picked: string | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly vessel: Vessel,
    private readonly spot: number,
    private readonly changed: () => void,
  ) {}

  nodes(host: PageHost): Node[] {
    const { vessel, spot } = this;
    const fitting = pieces.filter(({ stand }) => stand === spots[spot]?.stand);
    const here = vessel.decor[spot] ?? null;
    const chosen =
      fitting.find(({ key }) => key === this.picked) ??
      fitting.find(({ key }) => key === here) ??
      fitting[0];
    const list = el('div', 'kit-list', el('h3', '', 'What could go here'));
    for (const piece of fitting) {
      const row = button(
        '',
        () => {
          this.picked = piece.key;
          host.redraw();
        },
        `piece-${piece.key}`,
      );
      const able = this.short(piece) === null;
      row.setAttribute('aria-pressed', String(piece === chosen));
      row.append(
        portrait(piece.key),
        el('span', '', piece.name),
        el('small', '', piece.key === here ? 'Here now' : able ? 'Ready' : 'Missing parts'),
      );
      row.toggleAttribute('data-ready', able && piece.key !== here);
      list.append(row);
    }
    const panel = el('aside', 'kit-detail');
    if (chosen) this.detail(host, panel, chosen, here);
    return [el('div', 'kit-main', list), panel];
  }

  private detail(host: PageHost, panel: HTMLElement, piece: Piece, here: string | null): void {
    const { kit, vessel } = this;
    panel.append(el('div', 'kit-title', portrait(piece.key), el('h3', '', piece.name)));
    if (piece.key === here) {
      const away = button(
        'Take it away',
        () => {
          if (this.clear(host)) {
            host.say(`${piece.name} taken away.`, 'kit_move');
            this.changed();
          }
          host.redraw();
        },
        'furnish',
      );
      panel.append(
        el('div', 'kit-actions', away),
        el(
          'p',
          'kit-hint',
          `Returns ${piece.ingredients
            .map(({ item, count }) => `${String(count)} ${kit.name(item).toLowerCase()}`)
            .join(' and ')}.`,
        ),
      );
      return;
    }
    panel.append(needsList(kit, kit.tally(piece.ingredients, [vessel.storage])));
    const refusal = this.short(piece);
    const put = button(
      'Put it here',
      () => {
        const stood = vessel.decor[this.spot] ?? null;
        if (refusal) host.say(refusal, 'denied');
        else if (this.clear(host)) {
          if (kit.spend(piece.ingredients, [vessel.storage])) {
            this.put(piece.key);
            host.say(`${piece.name}, here.`, 'kit_fit');
          }
          if (stood !== (vessel.decor[this.spot] ?? null)) this.changed();
        }
        host.redraw();
      },
      'furnish',
    );
    put.setAttribute('aria-disabled', String(!!refusal));
    panel.append(
      el('div', 'kit-actions', put),
      el(
        'p',
        refusal ? 'kit-blocked' : 'kit-hint',
        refusal ?? (here ? 'It takes the place of what is here.' : 'It can always be moved again.'),
      ),
    );
  }

  private short(piece: Piece): string | null {
    const { kit, vessel } = this;
    return kit.tally(piece.ingredients, [vessel.storage]).every(({ held, count }) => held >= count)
      ? null
      : NO_PARTS;
  }

  private put(key: string | null): void {
    const { decor } = this.vessel;
    while (decor.length < this.spot) decor.push(null);
    decor[this.spot] = key;
  }

  /** What stands here is taken to pieces, and those go to the pack or the hold. */
  private clear(host: PageHost): boolean {
    const { kit, vessel, spot } = this;
    const gone = pieces.find(({ key }) => key === vessel.decor[spot]);
    if (gone && !kit.reclaim(gone.ingredients) && !vessel.storage.add(gone.ingredients)) {
      host.say('No room in the pack or the hold for what it was made of.', 'denied');
      return false;
    }
    this.put(null);
    return true;
  }
}

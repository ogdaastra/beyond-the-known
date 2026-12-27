import type { ItemDefinition, RecipeDefinition } from '../contracts';
import { el, named } from './el';
import type { Expedition } from './expedition';
import { icon } from './icons';
import { needsList } from './kit-menu';
import { button, settle, type KitPage, type PageHost } from './kit-parts';
import type { MaterialGuide } from './material-guide';

/** Modules are equipment as well, but of a vehicle's. */
const groupOf = ({ category, fits }: ItemDefinition) => (fits ? 'module' : category);
const headings = [
  ['mineral', 'Stone and ore'],
  ['crystal', 'Crystal'],
  ['organic', 'Plants and living things'],
  ['extreme', 'Too hot or too cold to touch'],
  ['rare', 'Rare'],
  ['salvage', 'From wrecks'],
  ['component', 'Components'],
  ['supply', 'Supplies'],
  ['equipment', 'Equipment'],
  ['module', 'Vehicle modules'],
  ['keepsake', 'Keepsakes'],
] as const;

/** Everything that was ever held or surveyed, and what makes it, where something does. */
export class MaterialsPage implements KitPage {
  private picked: string | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly guide: MaterialGuide,
    /** What there is to say about an item wherever it is shown. */
    private readonly describe: (item: ItemDefinition) => Node[],
  ) {}

  /** Open it with this chosen the next time that it is drawn. */
  goTo(item: string | undefined): void {
    if (item) this.picked = item;
  }

  nodes(host: PageHost): Node[] {
    const { kit, guide } = this;
    const makes = this.recipes();
    const found = [...kit.items.values()].filter(({ id }) => guide.found(id) || makes.has(id));
    const panel = el('aside', 'kit-detail');
    if (!found.length) {
      panel.append(
        el('p', 'kit-hint', 'What you gather, make or survey is kept here, with what makes it.'),
      );
      return [el('div', 'kit-main', el('p', 'kit-hint', 'Nothing found yet.')), panel];
    }
    if (!found.some(({ id }) => id === this.picked)) this.picked = found[0]?.id ?? null;
    let shown = '';
    // Whatever the pointer is on is told about at once. Nothing else on the page changes.
    const tell = (id: string | null) => {
      const item = kit.items.get(id ?? '');
      if (!item || shown === item.id) return;
      shown = item.id;
      panel.replaceChildren(...this.about(host, item, makes.get(item.id) ?? []));
      settle(panel);
    };
    const main = el('div', 'kit-main kit-stock');
    for (const [group, heading] of headings) {
      const some = found.filter((item) => groupOf(item) === group);
      if (!some.length) continue;
      const cells = some.map((item) => this.cell(host, item, tell));
      main.append(
        el('div', 'kit-bar', el('h3', '', heading, el('span', '', String(some.length)))),
        el('div', 'kit-grid', ...cells),
      );
    }
    main.append(...guide.left().map((line) => el('p', 'kit-hint', line)));
    main.onpointerleave = () => {
      tell(this.picked);
    };
    tell(this.picked);
    return [main, panel];
  }

  /** The recipes that are known, and those of whatever was found, by what they make. */
  private recipes(): Map<string, RecipeDefinition[]> {
    const { kit, guide } = this;
    const makes = new Map<string, RecipeDefinition[]>();
    const known = [...kit.known(), ...kit.known('galley')];
    // Somebody who has one in the hand can see what went into it, before they can make one.
    const taught = new Set(known.map(({ result }) => result.item));
    const seen = [...kit.recipes.values()].filter(
      ({ deprecated, result: { item } }) => !deprecated && !taught.has(item) && guide.found(item),
    );
    for (const recipe of [...known, ...seen]) {
      const { item } = recipe.result;
      makes.set(item, [...(makes.get(item) ?? []), recipe]);
    }
    return makes;
  }

  private cell(
    host: PageHost,
    item: ItemDefinition,
    tell: (id: string) => void,
  ): HTMLButtonElement {
    const { kit } = this;
    const { id, name } = item;
    const cell = button(
      '',
      () => {
        this.picked = id;
        host.redraw();
      },
      `stock-${id}`,
    );
    const held = kit.pack.count(id);
    cell.className = 'kit-cell';
    cell.setAttribute('aria-pressed', String(this.picked === id));
    cell.setAttribute('aria-label', held ? `${name}, ${String(held)} in the pack` : name);
    cell.toggleAttribute('data-unmade', !this.guide.found(id));
    cell.append(icon(item.icon, item.tint));
    if (held) cell.append(el('b', '', String(held)));
    cell.onpointerenter = cell.onfocus = () => {
      tell(id);
    };
    return cell;
  }

  private about(host: PageHost, item: ItemDefinition, makes: readonly RecipeDefinition[]): Node[] {
    const { kit, guide } = this;
    const held = kit.pack.count(item.id);
    const [title, ...words] = this.describe(item);
    if (title instanceof Element)
      title.append(
        el(
          'small',
          '',
          held
            ? `${String(held)} in the pack`
            : kit.handled.has(item.id)
              ? 'none in the pack'
              : 'not held yet',
        ),
      );
    const nodes = [title, ...words].filter((node) => node !== undefined);
    // Straight under its name: it is what somebody comes to this page for.
    const made = makes.flatMap((recipe, i) => {
      const { result, power, station } = recipe;
      const known = kit.knows(recipe);
      const parts = kit
        .tally(recipe.ingredients)
        .filter(({ item: part }) => known || guide.found(part));
      const hidden = recipe.ingredients.length - parts.length;
      const each = result.count > 1 ? ` · makes ${String(result.count)}` : '';
      return [
        el('h4', '', `${i ? 'Or from' : 'Made from'}${each}`),
        ...(parts.length ? [needsList(kit, parts)] : []),
        ...(hidden
          ? [
              el(
                'p',
                'kit-hint',
                `${String(hidden)} ${hidden === 1 ? 'part' : 'parts'} of it not found yet.`,
              ),
            ]
          : []),
        el(
          'p',
          'kit-source',
          known
            ? `At a ${station ?? 'bodger'}, for ${String(power)} charge.`
            : 'How to make it is not known yet.',
        ),
      ];
    });
    nodes.splice(1, 0, ...made);
    const from = guide.living(item.id);
    if (from) nodes.push(el('p', 'kit-source', ...named(from.name, from.species)));
    nodes.push(...guide.origin(item.id).map((line) => el('p', 'kit-source', line)));
    const uses = [...kit.known(), ...kit.known('galley')]
      .filter(({ ingredients }) => ingredients.some((part) => part.item === item.id))
      .map(({ result }) => kit.name(result.item));
    if (uses.length) nodes.push(el('p', 'kit-uses', `Used in ${[...new Set(uses)].join(', ')}.`));
    // The way to a recipe is only worth following from the first one.
    const first = makes.find((recipe) => kit.knows(recipe));
    if (first) {
      const on = kit.tracked === first.id;
      const short = kit.tally(first.ingredients).some(({ held, count }) => held < count);
      nodes.push(
        el(
          'div',
          'kit-actions',
          button(
            on ? 'Stop tracking' : short ? 'Track what is missing' : 'Track',
            () => {
              this.picked = item.id;
              kit.track(on ? null : first.id);
              host.say(on ? '' : 'Tracked. Each find will show what is still needed.', 'kit_move');
              host.redraw();
            },
            'track',
          ),
        ),
      );
    }
    return nodes;
  }
}

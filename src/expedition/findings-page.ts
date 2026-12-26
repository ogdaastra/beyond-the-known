import type { Finding, FindingCategory, FindingsService } from '../contracts';
import { el, named } from './el';
import { button, type KitPage, type PageHost } from './kit-parts';
import { kindIcon } from './tab-icons';

const categories: readonly (readonly [FindingCategory, string])[] = [
  ['flora', 'Flora'],
  ['fauna', 'Fauna'],
  ['architecture', 'Architecture'],
  ['artefact', 'Artefacts'],
  ['inscription', 'Inscriptions'],
  ['signal', 'Signals'],
  ['phenomenon', 'Phenomena'],
  ['place', 'Places'],
];
const titles = new Map(categories);

/** What the list down the side can be on. The last three are not about one kind of thing. */
type Kind = 'all' | FindingCategory | 'depths' | 'homes' | 'expedition';

/** For so long "New" stands where the place of a find belongs. Then the place takes over. */
const NEW_MS = 3000;

const metres = (depth: number) => `${String(Math.round(depth))} m`;

/** Everything found out so far, by what kind of thing it is, and what the explorer has going. */
export class FindingsPage implements KitPage {
  private kind: Kind = 'all';
  private picked: string | null = null;
  /** When each find was first listed as new, since the sheet came up. */
  private readonly listedAt = new Map<string, number>();

  constructor(
    private readonly findings: FindingsService,
    private readonly others: { readonly homes?: KitPage; readonly expedition?: KitPage },
  ) {}

  /** Open it here the next time that it is drawn. */
  goTo(kind: Kind, entry?: string): void {
    this.kind = kind;
    if (entry) this.picked = entry;
  }
  /** The sheet has come up again: what is still unread says so once more. */
  opened(): void {
    this.listedAt.clear();
  }
  /** Open it on whatever came in last and was not looked at yet, if there is something. */
  catchUp(): void {
    const fresh = this.newest().find((entry) => entry.fresh);
    if (!fresh) return;
    this.kind = 'all';
    this.picked = fresh.id;
  }

  private newest(): Finding[] {
    return this.findings.entries().toSorted((a, b) => b.seconds - a.seconds);
  }

  /** Both words in one spot. The style sheet fades from the one to the other. */
  private newFirst({ id, place }: Finding): HTMLElement {
    const now = performance.now();
    const since = this.listedAt.get(id) ?? now;
    this.listedAt.set(id, since);
    const both = el('small', 'kit-when', el('span', '', 'New'), el('span', '', place));
    // A page that is drawn again goes on from where it was.
    both.style.setProperty('--wait', `${String(NEW_MS - (now - since))}ms`);
    return both;
  }

  nodes(host: PageHost): Node[] {
    const { homes, expedition } = this.others;
    const entries = this.newest();
    // Read before the list is drawn, so that it is not marked as new beside its own words.
    const listed =
      this.kind === 'all' ? entries : entries.filter(({ category }) => category === this.kind);
    const entry = listed.find(({ id }) => id === this.picked) ?? listed[0];
    const reading = this.kind === 'all' || titles.has(this.kind as FindingCategory);
    if (reading && entry) this.findings.markSeen(entry.id);

    const nav = el('nav', 'kit-kinds');
    nav.setAttribute('aria-label', 'Kinds of findings');
    const add = (kind: Kind, name: string, count?: number, fresh = false) => {
      const control = button(
        '',
        () => {
          this.kind = kind;
          host.redraw();
        },
        `kind-${kind}`,
      );
      control.append(kindIcon(kind), el('span', '', name));
      if (count !== undefined) control.append(el('small', '', String(count)));
      if (this.kind === kind) control.setAttribute('aria-current', 'page');
      if (fresh) {
        control.dataset['fresh'] = '';
        control.append(el('em', '', 'new'));
      }
      nav.append(control);
    };
    const unread = entries.filter(({ id, fresh }) => fresh && !(reading && id === entry?.id));
    add('all', 'Everything', entries.length, unread.length > 0);
    for (const [category, name] of categories) {
      const some = entries.filter((each) => each.category === category);
      if (some.length || this.kind === category)
        add(
          category,
          name,
          some.length,
          unread.some((each) => each.category === category),
        );
    }
    nav.append(el('hr'));
    add('depths', 'Depths');
    if (homes) add('homes', 'Homes');
    if (expedition) add('expedition', 'Expedition');

    const page =
      this.kind === 'homes'
        ? homes?.nodes(host)
        : this.kind === 'expedition'
          ? expedition?.nodes(host)
          : this.kind === 'depths'
            ? this.depths()
            : [this.list(host, listed, entry), this.about(entry)];
    return [nav, ...(page ?? [])];
  }

  private list(
    host: PageHost,
    entries: readonly Finding[],
    entry: Finding | undefined,
  ): HTMLElement {
    const list = el('div', 'kit-list');
    const row = (each: Finding) => {
      const control = button(
        '',
        () => {
          this.picked = each.id;
          host.redraw();
        },
        `find-${each.id}`,
      );
      control.setAttribute('aria-pressed', String(each === entry));
      const fresh = each.fresh && each !== entry;
      control.toggleAttribute('data-fresh', fresh);
      control.append(
        kindIcon(each.category),
        el('span', '', ...named(each.title, each.species)),
        fresh ? this.newFirst(each) : el('small', '', each.place),
      );
      return control;
    };
    if (this.kind === 'all')
      for (const [category, name] of categories) {
        const some = entries.filter((each) => each.category === category);
        if (some.length) list.append(el('h3', '', name), ...some.map(row));
      }
    else list.append(...entries.map(row));
    if (!entries.length)
      list.append(
        el(
          'p',
          'kit-hint',
          `Nothing yet. Hold ${host.press('scan')} on whatever looks worth knowing.`,
        ),
      );
    return el('div', 'kit-main', list);
  }

  private about(entry: Finding | undefined): HTMLElement {
    const panel = el('aside', 'kit-detail');
    if (!entry) {
      panel.append(
        el('p', 'kit-hint', 'What you scan, hear and come across is kept here, in your own order.'),
      );
      return panel;
    }
    const { category, title, species, text, story, notes, insights, place, depth } = entry;
    const where = [titles.get(category), place, depth !== null && depth > 0 && metres(depth)];
    panel.append(
      el(
        'div',
        'kit-title',
        kindIcon(category),
        el('h3', '', ...named(title, species)),
        el('small', '', where.filter(Boolean).join(' · ')),
      ),
      el('p', '', text),
      ...(story ? [el('blockquote', '', story)] : []),
    );
    if (notes.length)
      panel.append(
        el('h4', '', 'Understood since'),
        el('div', 'kit-effects', el('ul', '', ...notes.map((note) => el('li', '', note)))),
      );
    for (const insight of insights)
      panel.append(el('h4', '', insight.title), el('p', '', insight.text));
    return panel;
  }

  private depths(): Node[] {
    const { deepest, reach, bands } = this.findings.depths();
    // How many layers there are, and how far down the last one goes, is for the player to find out.
    const known = bands.filter((_, i) => i === 0 || bands[i - 1]?.reached);
    const rows = known.map(({ name, from, to, reached, found }) => {
      const row = el(
        'li',
        '',
        el(
          'b',
          '',
          reached ? `${String(Math.round(from))} to ${metres(to)}` : `From ${metres(from)}`,
        ),
        el('span', '', reached ? name : 'Not reached yet'),
        el(
          'small',
          '',
          reached ? `${String(found)} found` : reach >= from ? 'In reach' : 'Too deep',
        ),
      );
      row.toggleAttribute('data-reached', reached);
      row.style.setProperty(
        '--done',
        String(Math.max(0, Math.min(1, (deepest - from) / Math.max(1, to - from)))),
      );
      return row;
    });
    return [
      el(
        'div',
        'kit-main',
        el('div', 'kit-bar', el('h3', '', 'How far down', el('span', '', metres(deepest)))),
        el('ol', 'kit-depths', ...rows),
      ),
      el(
        'aside',
        'kit-detail',
        el('div', 'kit-title', el('h3', '', `${metres(deepest)} so far`)),
        el('p', '', `What you wear and drive now is good to ${metres(reach)}.`),
        el(
          'p',
          'kit-hint',
          'A better suit or a stronger hull goes further down. Materials shows what makes them.',
        ),
      ),
    ];
  }
}

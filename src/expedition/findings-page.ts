import type { Finding, FindingCategory, FindingsService, StoryThread } from '../contracts';
import { el } from './el';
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

/** What the list down the side can be on. The last four are not about one kind of thing. */
type Kind = 'all' | FindingCategory | 'questions' | 'depths' | 'homes' | 'expedition';

const metres = (depth: number) => `${String(Math.round(depth))} m`;

/** Everything found out so far, by what kind of thing it is, and what the explorer has going. */
export class FindingsPage implements KitPage {
  private kind: Kind = 'all';
  private picked: string | null = null;
  private question: string | null = null;

  constructor(
    private readonly findings: FindingsService,
    private readonly others: { readonly homes?: KitPage; readonly expedition?: KitPage },
  ) {}

  /** Open it here the next time that it is drawn. */
  goTo(kind: Kind): void {
    this.kind = kind;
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

  nodes(host: PageHost): Node[] {
    const { homes, expedition } = this.others;
    const entries = this.newest();
    const threads = this.findings.threads();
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
    if (threads.length)
      add('questions', 'Questions', threads.filter(({ state }) => state === 'open').length);
    add('depths', 'Depths');
    if (homes) add('homes', 'Homes');
    if (expedition) add('expedition', 'Expedition');

    const page =
      this.kind === 'homes'
        ? homes?.nodes(host)
        : this.kind === 'expedition'
          ? expedition?.nodes(host)
          : this.kind === 'questions'
            ? this.questions(host, threads)
            : this.kind === 'depths'
              ? this.depths()
              : [this.list(host, listed, entry), this.about(host, entry, threads)];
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
        el('span', '', each.title),
        el('small', '', fresh ? 'New' : each.place),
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

  private about(
    host: PageHost,
    entry: Finding | undefined,
    threads: readonly StoryThread[],
  ): HTMLElement {
    const panel = el('aside', 'kit-detail');
    if (!entry) {
      panel.append(
        el('p', 'kit-hint', 'What you scan, hear and come across is kept here, in your own order.'),
      );
      return panel;
    }
    const { category, title, text, story, caption, notes, place, depth } = entry;
    const where = [titles.get(category), place, depth !== null && depth > 0 && metres(depth)];
    panel.append(
      el(
        'div',
        'kit-title',
        kindIcon(category),
        el('h3', '', title),
        el('small', '', where.filter(Boolean).join(' · ')),
      ),
      el('p', '', text),
      ...(story ? [el('blockquote', '', story)] : []),
      ...(caption ? [el('p', 'kit-hint', caption)] : []),
    );
    if (notes.length)
      panel.append(
        el('h4', '', 'Understood since'),
        el('div', 'kit-effects', el('ul', '', ...notes.map((note) => el('li', '', note)))),
      );
    const part = threads.filter(({ id }) => entry.threads.includes(id));
    if (part.length)
      panel.append(
        el('h4', '', 'Bears on'),
        ...part.map((thread) =>
          this.link(host, thread.question, () => {
            this.kind = 'questions';
            this.question = thread.id;
          }),
        ),
      );
    return panel;
  }

  /** From one page of these to another. */
  private link(host: PageHost, text: string, go: () => void): HTMLButtonElement {
    const control = button(text, () => {
      go();
      host.redraw();
    });
    control.className = 'kit-link';
    return control;
  }

  private questions(host: PageHost, threads: readonly StoryThread[]): Node[] {
    const thread = threads.find(({ id }) => id === this.question) ?? threads[0];
    const list = el('div', 'kit-list');
    for (const [state, name] of [
      ['open', 'Open'],
      ['answered', 'Answered'],
    ] as const) {
      const some = threads.filter((each) => each.state === state);
      if (some.length) list.append(el('h3', '', name));
      for (const each of some) {
        const control = button(
          '',
          () => {
            this.question = each.id;
            host.redraw();
          },
          `question-${each.id}`,
        );
        control.setAttribute('aria-pressed', String(each === thread));
        const { length } = each.findings;
        control.append(
          kindIcon('questions'),
          el('span', '', each.title),
          el('small', '', `${String(length)} ${length === 1 ? 'finding' : 'findings'}`),
        );
        list.append(control);
      }
    }
    const panel = el('aside', 'kit-detail');
    if (thread) {
      const found = new Map(this.findings.entries().map((entry) => [entry.id, entry]));
      panel.append(
        el(
          'div',
          'kit-title',
          kindIcon('questions'),
          el('h3', '', thread.title),
          el('small', '', thread.state === 'open' ? 'Open question' : 'Answered'),
        ),
        el('p', '', thread.question),
        ...thread.realisations.flatMap(({ title, text }) => [
          el('h4', '', title),
          el('p', '', text),
        ]),
      );
      if (thread.leads.length)
        panel.append(
          el('h4', '', 'Where to look'),
          el(
            'ul',
            'kit-leads',
            ...thread.leads.map(({ text, depth, reachable }) => {
              const line = el(
                'li',
                '',
                text,
                el('small', '', reachable ? metres(depth) : `${metres(depth)}, too deep for now`),
              );
              line.toggleAttribute('data-far', !reachable);
              return line;
            }),
          ),
        );
      const evidence = thread.findings.flatMap((id) => found.get(id) ?? []);
      if (evidence.length)
        panel.append(
          el('h4', '', 'What bears on it'),
          ...evidence.map((entry) =>
            this.link(host, entry.title, () => {
              this.kind = 'all';
              this.picked = entry.id;
            }),
          ),
        );
    }
    return [el('div', 'kit-main', list), panel];
  }

  private depths(): Node[] {
    const { deepest, reach, bands } = this.findings.depths();
    const rows = bands.map(({ name, from, to, reached, found }) => {
      const row = el(
        'li',
        '',
        el('b', '', `${String(Math.round(from))} to ${metres(to)}`),
        // What lies further down is not given away.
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

import {
  FINDING_CATEGORIES,
  type Finding,
  type FindingCategory,
  type FindingsService,
} from '../contracts';
import './journal.css';

const names: Record<FindingCategory, string> = {
  flora: 'Flora',
  fauna: 'Fauna',
  architecture: 'Architecture',
  artefact: 'Artefacts',
  inscription: 'Inscriptions',
  signal: 'Signals',
  phenomenon: 'Phenomena',
  place: 'Places',
};

function labelled(tag: 'h3' | 'h4' | 'p' | 'li', text: string, className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

/** Everything the player knows, as one plain list. */
export function renderJournal(root: HTMLElement, findings: FindingsService | undefined): void {
  root.replaceChildren();
  const entries = findings?.entries() ?? [];
  if (!findings || !entries.length) {
    root.append(labelled('p', 'Nothing recorded yet.'));
    return;
  }
  const book = document.createElement('div');
  book.className = 'journal-book';
  root.append(book);
  const { deepest, bands } = findings.depths();
  if (bands.length) {
    const here = bands.findLast((band) => band.reached) ?? bands[0];
    book.append(
      labelled('h3', 'Depth'),
      labelled('p', `${String(deepest)} m, in ${here?.name ?? 'the sea'}.`),
    );
  }
  const threads = findings.threads();
  if (threads.length) book.append(labelled('h3', 'Questions'));
  for (const { title, question, state, leads, realisations } of threads) {
    book.append(labelled('h4', title), labelled('p', question));
    for (const each of realisations) book.append(labelled('p', each.text, 'journal-annotation'));
    if (state === 'answered' || !leads.length) continue;
    const list = document.createElement('ul');
    for (const { text, depth, reachable } of leads.slice(0, 3))
      list.append(
        labelled('li', `${text} ${String(depth)} m${reachable ? '' : ', too deep for this suit'}.`),
      );
    book.append(list);
  }
  const show = ({ title, text, story, notes, place, depth }: Finding) => {
    const row = document.createElement('li');
    row.append(
      labelled('h4', title),
      labelled('p', depth === null ? place : `${place}, ${String(depth)} m`, 'log-caption'),
      labelled('p', text),
      ...(story ? [labelled('p', story)] : []),
      ...notes.map((note) => labelled('p', note, 'journal-annotation')),
    );
    return row;
  };
  for (const category of FINDING_CATEGORIES) {
    const own = entries.filter((entry) => entry.category === category);
    if (!own.length) continue;
    const list = document.createElement('ul');
    list.append(...own.map(show));
    book.append(labelled('h3', `${names[category]} (${String(own.length)})`), list);
  }
}

import {
  regionId,
  type ContentService,
  type DiscoveryId,
  type DiscoveryService,
  type DiscoveryType,
} from '../contracts';
import { renderChapters, type recordedChapters } from './chapters';
import './journal.css';

interface Entry {
  title: string;
  text: string;
}
interface Observation extends Entry {
  id: DiscoveryId;
  type: DiscoveryType;
  annotations: string[];
}
interface RegionPage {
  name: string;
  entries: Observation[];
}

/** Read the player's records, never the full catalogue of possible evidence. */
export function journalPages(
  content: Pick<ContentService, 'region' | 'discovery' | 'insight'>,
  discovery: Pick<DiscoveryService, 'recordedDiscoveries' | 'earnedInsights'>,
) {
  const regions = new Map<string, RegionPage>();
  const observations = new Map<string, Observation>();
  for (const record of discovery.recordedDiscoveries()) {
    const definition = content.discovery(record.discovery);
    if (!definition) continue;
    const { region, title, observation } = definition;
    let page = regions.get(region);
    if (!page) {
      page = { name: content.region(regionId(region))?.name ?? 'Unknown region', entries: [] };
      regions.set(region, page);
    }
    const entry: Observation = {
      id: record.discovery,
      type: definition.type,
      title,
      text: observation,
      annotations: [],
    };
    observations.set(record.discovery, entry);
    page.entries.push(entry);
  }
  const insights: Entry[] = [];
  for (const record of discovery.earnedInsights()) {
    const definition = content.insight(record.insight);
    if (!definition) continue;
    for (const note of definition.recontextualizes) {
      observations.get(note.discovery)?.annotations.push(note.annotation);
    }
    insights.push({ title: definition.title, text: definition.statement });
  }
  for (const page of regions.values()) page.entries.sort((a, b) => a.type.localeCompare(b.type));
  return { regions: [...regions.values()], insights };
}

function labelled(tag: 'h3' | 'h4' | 'p', text: string) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

export function renderJournal(
  root: HTMLElement,
  pages: ReturnType<typeof journalPages>,
  propose: (ids: readonly DiscoveryId[]) => boolean,
  story?: ReturnType<typeof recordedChapters>,
  captions = true,
): void {
  root.replaceChildren();
  const selected = new Set<DiscoveryId>();
  const connect = document.createElement('button');
  connect.type = 'button';
  connect.textContent = 'Connect observations';
  connect.disabled = true;
  const controls: HTMLInputElement[] = [];
  const evidence = new Map<DiscoveryId, HTMLInputElement>();
  const toolbar = document.createElement('div');
  toolbar.className = 'journal-tools';
  const count = document.createElement('span');
  count.setAttribute('aria-live', 'polite');
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = 'Clear';
  clear.setAttribute('aria-label', 'Clear selection');
  const update = () => {
    clear.hidden = !selected.size;
    count.textContent = selected.size ? String(selected.size) + ' selected' : 'Select at least two';
    connect.disabled = selected.size < 2;
  };
  const book = document.createElement('div');
  book.className = 'journal-book';
  const index = document.createElement('select');
  index.setAttribute('aria-label', 'Journal section');
  index.add(new Option('Jump to section', ''));
  const section = (name: string, label: string) => {
    const heading = labelled('h3', name);
    heading.tabIndex = -1;
    heading.id = 'journal-section-' + String(index.length);
    index.add(new Option(label, heading.id));
    book.append(heading);
    return heading;
  };
  index.onchange = () => {
    const heading = document.getElementById(index.value);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
    index.selectedIndex = 0;
  };
  if (
    story?.sequence ||
    story?.ordered.length ||
    pages.regions.length + Number(pages.insights.length > 0) > 1
  )
    toolbar.append(index);
  root.append(toolbar, book);
  const revisions: HTMLButtonElement[] = [];
  for (const region of pages.regions) {
    const list = document.createElement('ul');
    for (const entry of region.entries) {
      const row = document.createElement('li');
      const heading = labelled('h4', '');
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      controls.push(check);
      evidence.set(entry.id, check);
      check.onchange = () => {
        if (check.checked) selected.add(entry.id);
        else selected.delete(entry.id);
        update();
      };
      label.append(check, entry.title + ' · ' + entry.type);
      heading.append(label);
      row.append(heading, labelled('p', entry.text));
      for (const annotation of entry.annotations) {
        const note = labelled('p', annotation);
        note.className = 'journal-annotation';
        row.append(note);
      }
      list.append(row);
    }
    const changes = region.entries.filter((entry) => entry.annotations.length > 0).length;
    const summary = changes === 1 ? '1 entry updated' : String(changes) + ' entries updated';
    const heading = section(region.name, region.name + ' (' + String(region.entries.length) + ')');
    const total = document.createElement('span');
    total.className = 'journal-total';
    total.textContent =
      region.entries.length === 1 ? '1 record' : String(region.entries.length) + ' records';
    heading.append(' ', total);
    if (changes) {
      const badge = document.createElement('span');
      badge.className = 'journal-updates';
      badge.textContent = summary;
      heading.append(' ', badge);
      const jump = document.createElement('button');
      jump.type = 'button';
      jump.textContent = region.name + ' · ' + summary;
      jump.onclick = () => {
        const first = list.querySelector<HTMLInputElement>('li:has(.journal-annotation) input');
        first?.focus({ preventScroll: true });
        first?.closest('li')?.scrollIntoView({ block: 'start' });
      };
      revisions.push(jump);
    }
    book.append(list);
  }
  if (!pages.regions.length) root.append(labelled('p', 'No observations recorded yet.'));
  if (controls.length > 1) {
    update();
    toolbar.append(count, clear, connect);
    const resetSelection = () => {
      const first = controls.find((check) => check.checked);
      selected.clear();
      for (const check of controls) check.checked = false;
      update();
      first?.focus();
    };
    clear.onclick = resetSelection;
    connect.onclick = () => {
      const gained = propose([...selected]);
      if (gained) {
        root.querySelector<HTMLElement>('[data-insights]')?.focus();
        return;
      }
      resetSelection();
    };
  }
  if (pages.insights.length) {
    const heading = section('Insights', 'Insights (' + String(pages.insights.length) + ')');
    heading.dataset['insights'] = '';
    book.append(...revisions);

    for (const entry of pages.insights)
      book.append(labelled('h4', entry.title), labelled('p', entry.text));
  }
  if (story?.sequence) {
    const heading = section('Field sequence', 'Field sequence');
    heading.className = 'sequence-heading';
    const sequence = document.createElement('article');
    sequence.className = 'log-content sequence-record';
    for (const beat of story.sequence.beats) {
      sequence.append(labelled('h4', beat.heading), labelled('p', beat.text));
      if (captions) {
        const caption = labelled('p', '♪ ' + beat.caption);
        caption.className = 'log-caption';
        sequence.append(caption);
      }
    }
    sequence.append(labelled('p', story.sequence.returnPrompt));
    book.append(sequence);
  }
  if (story?.ordered.length) {
    index.add(new Option('Story record', 'story-record'));
    book.prepend(renderChapters(story, evidence, captions));
  }
}

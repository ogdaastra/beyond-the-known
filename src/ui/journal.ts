import {
  regionId,
  type ContentService,
  type DiscoveryId,
  type DiscoveryService,
  type DiscoveryType,
} from '../contracts';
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
): void {
  root.replaceChildren();
  const selected = new Set<DiscoveryId>();
  const connect = document.createElement('button');
  connect.type = 'button';
  connect.textContent = 'Connect observations';
  connect.disabled = true;
  const controls: HTMLInputElement[] = [];
  for (const region of pages.regions) {
    const list = document.createElement('ul');
    for (const entry of region.entries) {
      const row = document.createElement('li');
      const heading = labelled('h4', '');
      const label = document.createElement('label');
      const check = document.createElement('input');
      check.type = 'checkbox';
      controls.push(check);
      check.onchange = () => {
        if (check.checked) selected.add(entry.id);
        else selected.delete(entry.id);
        connect.disabled = selected.size < 2;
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
    root.append(labelled('h3', region.name), list);
  }
  if (!pages.regions.length) root.append(labelled('p', 'No observations recorded yet.'));
  if (controls.length > 1) {
    root.prepend(labelled('p', 'Select two or more observations to connect them.'));
    root.append(connect);
    connect.onclick = () => {
      const gained = propose([...selected]);
      if (gained) {
        root.querySelector<HTMLElement>('[data-insights]')?.focus();
        return;
      }
      selected.clear();
      for (const check of controls) check.checked = false;
      connect.disabled = true;
      controls[0]?.focus();
    };
  }
  if (pages.insights.length) {
    const heading = labelled('h3', 'Insights');
    heading.tabIndex = -1;
    heading.dataset['insights'] = '';
    root.append(heading);
    for (const entry of pages.insights)
      root.append(labelled('h4', entry.title), labelled('p', entry.text));
  }
}

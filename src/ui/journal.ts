import { regionId, type ContentService, type DiscoveryService } from '../contracts';
import './journal.css';

interface Entry {
  title: string;
  text: string;
}
interface RegionPage {
  name: string;
  entries: Entry[];
}

/** Read the player's records, never the full catalogue of possible evidence. */
export function journalPages(
  content: Pick<ContentService, 'region' | 'discovery' | 'insight'>,
  discovery: Pick<DiscoveryService, 'recordedDiscoveries' | 'earnedInsights'>,
) {
  const regions = new Map<string, RegionPage>();
  for (const record of discovery.recordedDiscoveries()) {
    const definition = content.discovery(record.discovery);
    if (!definition) continue;
    const { region, title, observation } = definition;
    let page = regions.get(region);
    if (!page) {
      page = { name: content.region(regionId(region))?.name ?? 'Unknown region', entries: [] };
      regions.set(region, page);
    }
    page.entries.push({ title, text: observation });
  }
  const insights: Entry[] = [];
  for (const record of discovery.earnedInsights()) {
    const definition = content.insight(record.insight);
    if (definition) insights.push({ title: definition.title, text: definition.statement });
  }
  return { regions: [...regions.values()], insights };
}

function labelled(tag: 'h3' | 'h4' | 'p', text: string) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

export function renderJournal(root: HTMLElement, pages: ReturnType<typeof journalPages>): void {
  root.replaceChildren();
  const group = (name: string, entries: Entry[]) => {
    const list = document.createElement('ul');
    for (const entry of entries) {
      const row = document.createElement('li');
      row.append(labelled('h4', entry.title), labelled('p', entry.text));
      list.append(row);
    }
    root.append(labelled('h3', name), list);
  };
  for (const region of pages.regions) group(region.name, region.entries);
  if (!pages.regions.length) root.append(labelled('p', 'No observations recorded yet.'));
  if (pages.insights.length) group('Insights', pages.insights);
}

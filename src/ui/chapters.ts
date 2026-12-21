import type { ContentService, DiscoveryId, DiscoveryService } from '../contracts';
import type { RevelationStaging, ChapterDefinition } from '../contracts';
import { momentOf } from './reader';

interface RecordedPage {
  id: DiscoveryId;
  seconds: number;
  title: string;
  text: string;
  kind: 'read' | 'listen' | 'witness';
  caption: string | undefined;
}
interface Chapter {
  number: number;
  description: ChapterDefinition | undefined;
  entries: RecordedPage[];
}

/** Group only the player's own history, preserving the order in which they found it. */
export function recordedChapters(
  content: Pick<ContentService, 'discovery' | 'bundle'>,
  discovery: Pick<DiscoveryService, 'recordedDiscoveries'>,
  sequence?: RevelationStaging,
) {
  const definitions = content.bundle.story?.[0]?.chapters;
  const chapters = new Map<number, Chapter>();
  let latest: DiscoveryId | undefined;
  for (const record of discovery.recordedDiscoveries()) {
    const id = record.discovery;
    const def = content.discovery(id);
    if (!def) continue;
    const beat = momentOf(def);
    const number = beat.chapter ?? 0;
    const chapter: Chapter = chapters.get(number) ?? {
      number,
      description: definitions?.find((item) => item.number === number),
      entries: [],
    };
    chapter.entries.push({ ...beat, id, seconds: Math.floor(record.playtimeSeconds) });
    chapters.set(number, chapter);
    latest = id;
  }
  const ordered = [...chapters.values()].sort(
    (a, b) => (a.number || Infinity) - (b.number || Infinity),
  );
  return { ordered, latest, sequence };
}

export function renderChapters(
  record: ReturnType<typeof recordedChapters>,
  evidence: ReadonlyMap<DiscoveryId, HTMLInputElement>,
  captions: boolean,
) {
  const panel = document.createElement('section');
  panel.className = 'journal-log';
  const heading = document.createElement('h3');
  heading.id = 'story-record';
  heading.tabIndex = -1;
  heading.textContent = 'Story record';
  const overview = document.createElement('details');
  overview.className = 'log-overview';
  const name = document.createElement('summary');
  const lead = document.createElement('p');
  overview.append(name, lead);
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Story record');
  const chapter = document.createElement('select');
  chapter.setAttribute('aria-label', 'Story chapter');
  const entry = document.createElement('select');
  entry.name = 'entry';
  entry.setAttribute('aria-label', 'Recorded moment');
  nav.append(chapter, entry);
  const content = document.createElement('article');
  content.className = 'log-content';
  content.setAttribute('aria-live', 'polite');
  const time = document.createElement('small');
  const title = document.createElement('h4');
  const text = document.createElement('p');
  const caption = document.createElement('p');
  caption.className = 'log-caption';
  content.append(time, title, text, caption);
  const show = document.createElement('button');
  show.type = 'button';
  show.className = 'log-evidence';
  show.textContent = 'Show evidence';
  show.onclick = () => {
    const check = evidence.get(entry.value as DiscoveryId);
    check?.focus({ preventScroll: true });
    check?.closest('li')?.scrollIntoView({ block: 'start' });
  };
  const read = () => {
    const page = record.ordered[chapter.selectedIndex]?.entries[entry.selectedIndex];
    if (!page) return;
    const label = { read: 'Transcript', listen: 'Listening', witness: 'Field observation' }[
      page.kind
    ];
    time.textContent = `${label}   ·   ${Math.floor(page.seconds / 60)}:${String(page.seconds % 60).padStart(2, '0')}`;
    title.textContent = page.title;
    text.textContent = page.text;
    caption.textContent = page.caption ?? '';
    caption.hidden = !captions || !page.caption;
  };
  const list = (selected?: DiscoveryId) => {
    entry.replaceChildren();
    const group = record.ordered[chapter.selectedIndex];
    if (!group) return;
    overview.hidden = !group.description;
    overview.open = false;
    name.textContent = group.description?.title ?? '';
    lead.textContent = group.description?.summary ?? '';
    group.entries.forEach((item, i) => {
      entry.add(new Option(`${i + 1}   ·   ${item.title}`, item.id, false, item.id === selected));
    });
    read();
  };
  for (const item of record.ordered) {
    const name = item.number ? `Chapter ${item.number}` : 'Field notes';
    chapter.add(
      new Option(
        `${name}   (${item.entries.length})`,
        String(item.number),
        false,
        item.entries.some((page) => page.id === record.latest),
      ),
    );
  }
  chapter.onchange = () => {
    list();
  };
  entry.onchange = read;
  list(record.latest);
  panel.append(heading, nav, overview, content, show);
  return panel;
}

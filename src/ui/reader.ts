import {
  audioCueId,
  SYSTEM_ORDER,
  type DiscoveryDefinition,
  type DiscoveryId,
  type EventBus,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import './reader.css';

type Kind = 'read' | 'listen' | 'witness';
interface Moment {
  readonly discovery: DiscoveryId;
  readonly kind: Kind;
  readonly title: string;
  readonly text: string;
  readonly replay: boolean;
}
export interface MomentEvents {
  'story:moment-experienced': Moment;
}

interface AuthoredMoment {
  heading: string;
  body: string;
  kind: Kind;
  caption?: string | undefined;
  chapter: number;
  audioCue?: string | undefined;
}

// Use the content contract as soon as the optional story fields are present.
export function momentOf(
  definition: DiscoveryDefinition & {
    storyMoment?: AuthoredMoment | undefined;
    chapter?: number | undefined;
  },
  event?: Moment,
) {
  const beat = definition.storyMoment;
  const trigger = definition.trigger;
  const kind: Kind =
    beat?.kind ?? event?.kind ?? (trigger === 'listen' || trigger === 'read' ? trigger : 'witness');
  return {
    kind,
    title: beat?.heading ?? event?.title ?? definition.title,
    text: beat?.body ?? event?.text ?? definition.observation,
    caption: beat?.caption,
    cue: beat?.audioCue,
    chapter: beat?.chapter ?? definition.chapter,
  };
}

/** Split at sentence boundaries where possible. No text is dropped on short screens. */
export function passages(text: string, limit: number): string[] {
  const pages: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    if (
      line &&
      (line.length + 1 + word.length > limit || (line.length >= limit * 0.6 && /[.!?]$/.test(line)))
    ) {
      pages.push(line);
      line = '';
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) pages.push(line);
  return pages;
}
const styles = {
  read: ['Transcript', 'journal_entry', 'A clear chime.'],
  listen: ['Listening', 'shelf_fifth', 'A sustained low note.'],
  witness: ['Field observation', 'shelf_octave', 'A soft tone swells.'],
} as const;

/** This card never takes focus or pointer lock away from a swimmer. */
export function storyReader(
  root: HTMLElement,
  events: Pick<EventBus<MomentEvents>, 'on'>,
  captions: () => boolean,
): GameSystem {
  const card = document.createElement('article');
  card.className = 'story-reader';
  card.setAttribute('aria-live', 'polite');
  card.setAttribute('aria-atomic', 'true');
  const mode = document.createElement('strong');
  const title = document.createElement('h2');
  const body = document.createElement('p');
  body.className = 'story-copy';
  const sound = document.createElement('div');
  sound.className = 'story-caption';
  const keys = document.createElement('small');
  const progress = document.createElement('div');
  progress.className = 'story-progress';
  card.append(mode, title, body, sound, progress, keys);
  card.hidden = true;
  let timer = 0;
  const off: Unsubscribe[] = [];
  const close = () => {
    window.clearTimeout(timer);
    card.hidden = true;
  };
  return {
    id: 'story-reader',
    order: SYSTEM_ORDER.ui,
    init({ bus, content, discovery, clock, input, audio }) {
      root.append(card);
      let last: DiscoveryId | undefined;
      let pages: string[] = [];
      let page = 0;
      const canRead = () =>
        !Object.values(input.bindings()).some((codes) => codes.includes('KeyR'));
      const advance = () => {
        window.clearTimeout(timer);
        const text = pages[page];
        if (!text) {
          close();
          return;
        }
        body.textContent = text;
        for (const [i, segment] of Array.from(progress.children).entries())
          segment.toggleAttribute('data-read', i <= page);
        keys.textContent =
          `${page + 1} / ${pages.length}` +
          (canRead()
            ? page + 1 === pages.length
              ? '   ·   R to close'
              : '   ·   R for next page'
            : '');
        timer = window.setTimeout(
          () => {
            page++;
            advance();
          },
          Math.max(6500, text.length * 69),
        );
      };
      const present = (id: DiscoveryId, event?: Moment) => {
        const def = content.discovery(id);
        if (!def || !discovery.isRecorded(id)) return;
        const beat = momentOf(def, event);
        const [name, cue, description] = styles[beat.kind];
        const replay = event?.replay ?? last === id;
        last = id;
        mode.textContent = name + (replay ? '   /   Replay' : '   /   Recorded');
        card.dataset['kind'] = beat.kind;
        title.textContent = beat.title;
        sound.hidden = !captions();
        sound.textContent = '♪ ' + (beat.caption ?? description);
        audio.play(audioCueId(beat.cue ?? cue));
        audio.play(audioCueId('score_' + beat.kind));
        const scale = Number(root.style.getPropertyValue('--text-scale')) || 1;
        pages = passages(beat.text, Math.ceil((innerHeight <= 480 ? 95 : 180) / scale));
        progress.replaceChildren(...pages.map(() => document.createElement('i')));
        page = 0;
        card.hidden = false;
        advance();
      };
      const read = (e: KeyboardEvent) => {
        if (
          e.code !== 'KeyR' ||
          e.repeat ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.isComposing ||
          clock.paused ||
          !canRead()
        )
          return;
        if (e.target !== document.body && !(e.target instanceof HTMLCanvasElement)) return;
        if (!card.hidden) {
          page++;
          advance();
          return;
        }
        const id = last ?? discovery.recordedDiscoveries().at(-1)?.discovery;
        if (id) {
          last = id;
          present(id);
        }
      };
      window.addEventListener('keydown', read);
      // A5 presents synchronously after record. Fall back only for a standalone record.
      const pending = new Set<DiscoveryId>();
      off.push(
        () => {
          window.removeEventListener('keydown', read);
          pending.clear();
        },
        bus.on('discovery:recorded', ({ discovery: id }) => {
          pending.add(id);
          queueMicrotask(() => {
            if (pending.delete(id)) present(id);
          });
        }),
        events.on('story:moment-experienced', (event) => {
          pending.delete(event.discovery);
          present(event.discovery, event);
        }),
        bus.on('save:loaded', () => {
          pending.clear();
          last = undefined;
          close();
        }),
        bus.on('journal:opened', close),
        bus.on('engine:paused', ({ paused }) => {
          if (card.hidden) return;
          if (paused) window.clearTimeout(timer);
          else advance();
        }),
      );
    },
    dispose() {
      close();
      for (const stop of off) stop();
      card.remove();
    },
  };
}

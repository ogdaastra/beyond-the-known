import {
  audioCueId,
  SYSTEM_ORDER,
  type DiscoveryDefinition,
  type DiscoveryId,
  type GameEventMap,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import type { RevelationStaging } from '../contracts';
import { codeName, mayMove } from '../core';
import './reader.css';

type Kind = 'read' | 'listen' | 'witness';
type Moment = GameEventMap['story:moment-experienced'];
export function momentOf(definition: DiscoveryDefinition, event?: Moment) {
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
  read: ['Written', 'journal_entry', 'A clear chime.'],
  listen: ['Heard', 'shelf_fifth', 'A sustained low note.'],
  witness: ['Seen', 'shelf_octave', 'A soft tone swells.'],
} as const;

/**
 * This card never takes focus or pointer lock away from a swimmer. Without `commentary` there is no
 * card: a find is only heard, and what it said is in the findings.
 */
export function storyReader(
  root: HTMLElement,
  commentary: () => boolean,
  sequence: RevelationStaging | undefined,
): GameSystem {
  const card = document.createElement('article');
  card.className = 'story-reader';
  card.setAttribute('aria-live', 'polite');
  card.setAttribute('aria-atomic', 'true');
  const mode = document.createElement('strong');
  const trace = document.createElement('span');
  trace.className = 'story-motif';
  trace.setAttribute('aria-hidden', 'true');
  const title = document.createElement('h2');
  const body = document.createElement('p');
  body.className = 'story-copy';
  const sound = document.createElement('div');
  sound.className = 'story-caption';
  const sheet = document.createElement('div');
  sheet.className = 'story-sheet';
  sheet.append(title, body, sound);
  const keys = document.createElement('small');
  const progress = document.createElement('div');
  progress.className = 'story-progress';
  card.append(mode, sheet, progress, keys);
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
      let staged = false;
      /** When a sequence that nobody reads is over, on the clock of the world. */
      let stagedUntil = 0;
      let pages: { text: string; heading: string; caption: string; duration: number }[] = [];
      const limit = () => {
        const scale = Number(root.style.getPropertyValue('--text-scale')) || 1;
        return Math.ceil((innerHeight <= 480 ? 95 : 180) / scale);
      };
      let page = 0;
      let column = 0;
      /** Somebody turning pages themselves sets the pace. The next one waits longer for them. */
      let byHand = false;
      const canRead = () =>
        !Object.values(input.bindings()).some((codes) => codes.includes('KeyR'));
      /** A pad turns it with one of the shoulder buttons (src/ui/pad-menu.ts). */
      const turnKey = () => ({ pad: codeName('PadRB'), touch: 'Tap for', keys: 'R' })[input.device];
      // CSS flows a tall passage into columns at line boundaries. Only the
      // current column is in view. The footer and the motif stay in place.
      const columns = () => Math.max(1, Math.round(sheet.scrollWidth / (sheet.clientWidth || 1)));
      const layout = () => {
        if (card.hidden) return;
        const count = columns();
        column = Math.min(column, count - 1);
        sheet.scrollLeft = column * sheet.getBoundingClientRect().width;
        const more = column + 1 < count || page + 1 < pages.length;
        const position =
          count > 1 ? `Part ${column + 1}/${count}` : `${page + 1} / ${pages.length}`;
        keys.textContent =
          position +
          (input.device === 'touch' || canRead()
            ? ` · ${turnKey()} ${more ? 'next' : 'close'}`
            : '');
      };
      const rest = () => {
        window.clearTimeout(timer);
        const current = pages[page];
        if (!current) return;
        timer = window.setTimeout(
          turn,
          (current.duration
            ? Math.max(current.duration, current.text.length * 42)
            : Math.max(6500, current.text.length * 69)) * (byHand ? 3 : 1),
        );
      };
      // A new window size moves every line. Give the reader the whole page time
      // again, so an automatic turn never lands on top of their own key press.
      const resize = new ResizeObserver(() => {
        layout();
        if (!card.hidden && !clock.paused) rest();
      });
      resize.observe(sheet);
      off.push(() => {
        resize.disconnect();
      });
      const turn = () => {
        if (column + 1 < columns()) column++;
        else {
          column = 0;
          page++;
        }
        advance();
      };
      const advance = (turned = true) => {
        window.clearTimeout(timer);
        const current = pages[page];
        if (!current) {
          close();
          return;
        }
        if (!column) {
          body.textContent = current.text;
          title.textContent = current.heading;
          sound.textContent = '♪ ' + current.caption;
        }
        for (const [i, segment] of Array.from(progress.children).entries())
          segment.toggleAttribute('data-read', i <= page);
        layout();
        rest();
        // The next page comes from the right, as in a book.
        if (turned && mayMove(card))
          sheet.animate(
            { opacity: [0, 1], transform: ['translateX(1.1em)', 'none'] },
            { duration: 260, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)' },
          );
      };
      const begin = () => {
        if (!commentary()) {
          close();
          return;
        }
        progress.replaceChildren(...pages.map(() => document.createElement('i')));
        page = 0;
        column = 0;
        byHand = false;
        card.hidden = false;
        advance(false);
      };
      const presentSequence = (replay: boolean) => {
        if (!sequence) return;
        staged = true;
        stagedUntil =
          clock.elapsed + sequence.beats.reduce((sum, beat) => sum + beat.durationSeconds, 0);
        mode.textContent = replay ? 'Seen (replay)' : 'Seen';
        card.dataset['kind'] = 'sequence';
        pages = sequence.beats.flatMap((beat) =>
          passages(beat.text, limit()).map((text) => ({
            text,
            heading: beat.heading,
            caption: beat.caption,
            duration: beat.durationSeconds * 1000,
          })),
        );
        if (replay) audio.play(audioCueId('score_revelation'));
        begin();
      };
      const present = (id: DiscoveryId, event?: Moment) => {
        // A record from this same action is still available in the findings.
        if (staged && (commentary() ? !card.hidden : clock.elapsed < stagedUntil)) return;
        const def = content.discovery(id);
        if (!def || !discovery.isRecorded(id)) return;
        staged = false;
        const beat = momentOf(def, event);
        const [name, cue, description] = styles[beat.kind];
        const replay = event?.replay ?? last === id;
        last = id;
        const motif = def.storyMoment?.motif;
        mode.textContent = name + (replay ? ' (replay)' : '');
        card.dataset['kind'] = beat.kind;
        card.dataset['replay'] = String(replay);
        audio.play(audioCueId(beat.cue ?? cue));
        if (motif) {
          trace.replaceChildren(
            ...motif.map((degree) => {
              const glint = document.createElement('b');
              glint.style.bottom = String(degree * 18) + '%';
              return glint;
            }),
          );
          mode.append(trace);
        }
        audio.play(audioCueId('score_' + beat.kind), motif ? { motif } : {});
        pages = passages(beat.text, limit()).map((text) => ({
          text,
          heading: beat.title,
          caption: beat.caption ?? description,
          duration: 0,
        }));
        begin();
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
          !commentary() ||
          !canRead()
        )
          return;
        // Closing the pause menu returns keyboard focus to Pause.
        if (
          e.target !== document.body &&
          !(e.target instanceof HTMLCanvasElement) &&
          !(e.target instanceof HTMLButtonElement && e.target.matches('.pause-open'))
        )
          return;
        const replay = card.hidden;
        if (replay && staged) presentSequence(true);
        else if (replay) {
          const id = last ?? discovery.recordedDiscoveries().at(-1)?.discovery;
          if (!id) return;
          last = id;
          present(id);
        }
        byHand = true;
        if (replay) rest();
        else turn();
      };
      window.addEventListener('keydown', read);
      card.addEventListener('click', () => {
        if (card.hidden || clock.paused) return;
        byHand = true;
        turn();
      });
      // The story presents synchronously after record. Fall back only for a standalone record.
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
        bus.on('story:moment-experienced', (event) => {
          pending.delete(event.discovery);
          present(event.discovery, event);
        }),
        bus.on('revelation:staged', ({ puzzle }) => {
          if (puzzle === sequence?.puzzle) presentSequence(false);
        }),
        bus.on('save:loaded', () => {
          staged = false;
          pending.clear();
          last = undefined;
          close();
        }),
        bus.on('journal:opened', close),
        bus.on('engine:paused', ({ paused }) => {
          if (card.hidden) return;
          if (paused) window.clearTimeout(timer);
          else if (commentary()) advance(false);
          else close();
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

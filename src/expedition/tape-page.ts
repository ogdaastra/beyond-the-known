import type { Song } from '../contracts';
import { el } from './el';
import { icon } from './icons';
import { button, type KitPage, type PageHost } from './kit-parts';
import { SONG_FILES, type Brought, type OwnSongs } from './own-songs';
import { TAPE_NAMES, TAPES } from './tapes';
import './tape-page.css';

/** What the page asks of the machine that it belongs to. */
export interface TapeDeck {
  /** Which of the tapes of the crew is on, from 1. */
  tape(): number | null;
  putTape(tape: number): void;
  putSong(song: Song): void;
  stop(): void;
  lit(): boolean;
}

type Row =
  | { readonly key: string; readonly name: string; readonly seconds: number; readonly song: Song }
  | {
      readonly key: string;
      readonly name: string;
      readonly seconds: number;
      readonly tape: number;
    };

/** Minutes and seconds, as on a sleeve. */
export function length(seconds: number): string {
  const whole = Math.round(seconds);
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, '0')}`;
}

const some = (count: number) => (count === 1 ? '1 song' : `${String(count)} songs`);

/** What to say of the files that were brought. */
export function told({ added, refused, full }: Brought): string {
  const [first] = refused;
  return [
    added.length ? `Added ${some(added.length)}.` : '',
    full ? 'This browser has no room for more. Take some songs off first.' : '',
    first === undefined
      ? ''
      : refused.length === 1
        ? `This browser can't play ${first}.`
        : `This browser can't play ${some(refused.length)} of these.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const tapes: readonly Row[] = TAPE_NAMES.map((name, i) => ({
  ...{ key: `tape-${String(i + 1)}`, name, seconds: TAPES[i] ?? 0 },
  tape: i + 1,
}));

/** The tapes of the crew, and whatever music the player has brought along. */
export class TapePage implements KitPage {
  private picked: string | null = null;
  private shown = '';
  private host: PageHost | null = null;
  private list: HTMLElement | null = null;
  private dragging: AbortController | null = null;

  constructor(
    private readonly deck: TapeDeck,
    private readonly songs: OwnSongs | null,
    private readonly tint: string,
  ) {
    void songs?.load();
    this.picked = this.on();
  }

  /** The row that is heard now. */
  private on(): string | null {
    const tape = this.deck.tape();
    if (tape !== null) return `tape-${String(tape)}`;
    const id = this.songs?.playing?.id;
    return id === undefined ? null : `song-${id}`;
  }

  private rows(): Row[] {
    return (this.songs?.songs ?? []).map((song) => ({
      ...{ key: `song-${song.id}`, name: song.name, seconds: song.seconds, song },
    }));
  }

  private state(): string {
    return `${String(this.songs?.version)} ${String(this.on())}`;
  }

  nodes(host: PageHost): Node[] {
    this.host = host;
    this.shown = this.state();
    const own = this.rows();
    const on = this.on();
    const all = [...own, ...tapes];
    const chosen =
      all.find(({ key }) => key === this.picked) ??
      all.find(({ key }) => key === on) ??
      own[0] ??
      null;
    const line = (row: Row) => {
      const control = button(
        '',
        () => {
          this.picked = row.key;
          if (row.key === this.on()) host.redraw();
          else this.put(row);
        },
        row.key,
      );
      control.setAttribute('aria-pressed', String(row === chosen));
      if (row.key === on) control.setAttribute('data-ready', '');
      control.append(
        el('span', '', row.name),
        el('small', '', row.key === on ? 'Playing' : row.seconds ? length(row.seconds) : ''),
      );
      return control;
    };
    const list = el('div', 'kit-list tape-list');
    if (this.songs)
      list.append(
        el('h3', '', 'Your music'),
        ...own.map(line),
        ...(own.length
          ? []
          : [el('p', 'kit-hint', 'None yet. Add songs here, or drop the files on this list.')]),
      );
    list.append(el('h3', '', "The crew's tapes"), ...tapes.map(line));
    this.list = list;
    if (this.songs) this.catch();
    return [el('div', 'kit-main', list), this.detail(host, chosen, on)];
  }

  private detail(host: PageHost, row: Row | null, on: string | null): HTMLElement {
    const { songs } = this;
    const panel = el(
      'aside',
      'kit-detail',
      el('div', 'kit-title', icon('tape', this.tint), el('h3', '', row?.name ?? 'Your music')),
    );
    const song = row && 'song' in row ? row.song : null;
    if (row && !song)
      panel.append(el('p', '', 'Made from a very old record, with all of its crackle.'));
    if (song && song.id === songs?.failed?.id)
      panel.append(el('p', 'kit-blocked', "It won't play. Try taking it off and adding it again."));
    if (songs && !(row && !song))
      panel.append(
        el(
          'p',
          '',
          'Your songs are copied into this browser and stay on this computer. Nothing is uploaded, and an exported save leaves them out.',
        ),
      );
    const actions = el('div', 'kit-actions tape-actions');
    const act = (text: string, run: () => void, key: string) => {
      actions.append(button(text, run, key));
    };
    if (row && row.key === on)
      act(
        'Stop',
        () => {
          this.deck.stop();
          host.redraw();
        },
        'tape-act',
      );
    else if (row)
      act(
        'Play',
        () => {
          this.put(row);
        },
        'tape-act',
      );
    if (songs?.playing && songs.songs.length > 1)
      act(
        'Next song',
        () => {
          this.picked = null;
          void songs.next();
        },
        'tape-next',
      );
    if (songs)
      act(
        'Add songs',
        () => {
          this.choose();
        },
        'tape-add',
      );
    if (song && songs)
      act(
        'Take off',
        () => {
          this.picked = null;
          songs.remove(song).then(
            () => {
              host.say(`${song.name} is off the player. Your own file is still where it was.`);
            },
            () => {
              host.say("It couldn't be taken off. Try again.");
            },
          );
        },
        'tape-remove',
      );
    panel.append(actions);
    return panel;
  }

  private put(row: Row): void {
    const { host, deck } = this;
    if (!deck.lit()) {
      host?.say('There is no power for it.', 'denied');
      return;
    }
    this.picked = row.key;
    if ('song' in row) deck.putSong(row.song);
    else deck.putTape(row.tape);
    host?.say('');
    host?.redraw();
  }

  /** The browser's own window, to choose files from. */
  private choose(): void {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.multiple = true;
    picker.accept = SONG_FILES;
    picker.onchange = () => {
      void this.add([...(picker.files ?? [])]);
    };
    picker.click();
  }

  private async add(files: readonly File[]): Promise<void> {
    const { songs } = this;
    if (!songs || !files.length) return;
    this.host?.say(`Adding ${some(files.length)}…`);
    const brought = await songs.add(files);
    const [first] = brought.added;
    if (first) this.picked = `song-${first.id}`;
    this.host?.say(told(brought));
    if (this.list?.isConnected) this.host?.redraw();
  }

  /** While the page is open, files can be dropped anywhere. A browser would leave the game for them. */
  private catch(): void {
    if (this.dragging) return;
    const { signal } = (this.dragging = new AbortController());
    const over = (event: DragEvent, on: boolean): boolean => {
      if (!this.list?.isConnected) {
        this.dragging?.abort();
        this.dragging = null;
        return false;
      }
      if (!event.dataTransfer?.types.includes('Files')) return false;
      event.preventDefault();
      this.list.toggleAttribute('data-over', on);
      return true;
    };
    window.addEventListener('dragover', (event) => void over(event, true), { signal });
    window.addEventListener('dragleave', (event) => void over(event, false), { signal });
    window.addEventListener(
      'drop',
      (event) => {
        if (over(event, false)) void this.add([...(event.dataTransfer?.files ?? [])]);
      },
      { signal },
    );
  }

  tick(): void {
    // A song may come to its end, or be read from the disk, while somebody looks on.
    if (this.state() !== this.shown) this.host?.redraw();
  }
}

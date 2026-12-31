import { mayMove } from '../../core';
import glad from '../../../assets/audio/recorded/animals/burble-glad-1.ogg?url';
import peep from '../../../assets/audio/recorded/animals/burble-peep-1.ogg?url';
import in1 from '../../../assets/audio/recorded/body/plunge-1.ogg?url';
import in2 from '../../../assets/audio/recorded/body/plunge-2.ogg?url';
import out1 from '../../../assets/audio/recorded/body/surface-1.ogg?url';
import out2 from '../../../assets/audio/recorded/body/surface-2.ogg?url';
import a from '../../../assets/audio/recorded/tools/pipe-b-1.ogg?url';
import b from '../../../assets/audio/recorded/tools/pipe-c-1.ogg?url';
import d from '../../../assets/audio/recorded/tools/pipe-d-1.ogg?url';
import e from '../../../assets/audio/recorded/tools/pipe-e-1.ogg?url';
import g from '../../../assets/audio/recorded/tools/pipe-a-1.ogg?url';
import bell from '../../../assets/audio/recorded/tools/ship-bell-1.ogg?url';
import font from '../fonts/saira.woff2?url';
import { menuAction } from '../menu-icons';
import type { Cover } from '../launch';
import { keepLoading } from './last';
import type { FromFrame, SoundName, ToFrame } from './leap/messages';
import './cover.css';

const SOUNDS: Readonly<Record<SoundName, string>> = {
  ...{ 'out-1': out1, 'out-2': out2, 'in-1': in1, 'in-2': in2 },
  ...{ glad, peep, bell, g, a, b, d, e },
};
const BEST = 'beyond-the-known-leap';
/** Milliseconds that the loading waits for the first picture of the game, so that it can come up. */
const PATIENCE = 300;
/** How long it takes to come and to go. cover.css says the same. */
const [COMES, GOES] = [250, 500];

const files = (url: string) =>
  fetch(url, { priority: 'low' }).then((answer) =>
    answer.ok ? answer.arrayBuffer() : Promise.reject(new Error(url)),
  );

const best = {
  read: () => {
    try {
      const height = Number(localStorage.getItem(BEST));
      return Number.isFinite(height) && height > 0 && height < 1000 ? height : 0;
    } catch {
      return 0;
    }
  },
  write: (height: number) => {
    try {
      localStorage.setItem(BEST, String(height));
    } catch {
      // Then it only counts for this once.
    }
  },
};

/** The frame, which is laid ready while the title is still up. Nothing in it runs before it opens. */
class Frame {
  readonly dialog = document.createElement('dialog');
  readonly element = document.createElement('iframe');
  /** It has drawn something, or never will. */
  readonly drawn: Promise<boolean>;
  enter = () => {};
  /** When the loading began, in milliseconds. */
  since = 0;
  private readonly queue: [ToFrame, Transferable[]][] = [];
  private here = false;
  private seen: (seen: boolean) => void = () => {};

  constructor(root: HTMLElement) {
    this.drawn = new Promise((resolve) => (this.seen = resolve));
    const { dialog, element } = this;
    dialog.className = 'cover';
    dialog.setAttribute('aria-label', 'Loading');
    // It reads the controller by itself.
    dialog.toggleAttribute('data-capture', true);
    element.title = 'Something to play while the save loads';
    element.setAttribute('sandbox', 'allow-scripts');
    element.allow = 'gamepad *; autoplay *';
    window.addEventListener('message', this.hear);
    dialog.append(element);
    root.append(dialog);
    import('./leap/frame.ts?framed').then(
      ({ default: code }) => {
        element.srcdoc = `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Loading</title><body><script>${code}</script></body></html>`;
      },
      () => {
        this.seen(false);
      },
    );
    // Without these it is played in silence, or lettered in another font.
    const get = async (url: string, make: (file: ArrayBuffer) => ToFrame) => {
      const file = await files(url);
      this.send(make(file), [file]);
    };
    get(font, (file) => ({ kind: 'font', file })).catch(() => undefined);
    for (const [name, url] of Object.entries(SOUNDS) as [SoundName, string][])
      get(url, (file) => ({ kind: 'sound', name, file })).catch(() => undefined);
  }

  send(message: ToFrame, give: Transferable[] = []): void {
    if (this.here) this.element.contentWindow?.postMessage(message, '*', give);
    else this.queue.push([message, give]);
  }

  private readonly hear = ({ source, data }: MessageEvent<FromFrame>) => {
    if (source !== this.element.contentWindow) return;
    switch (data.kind) {
      case 'here':
        this.here = true;
        for (const [message, give] of this.queue.splice(0)) this.send(message, give);
        break;
      case 'drawn':
        this.element.toggleAttribute('data-drawn', true);
        this.focus();
        this.seen(true);
        break;
      case 'best':
        best.write(data.best);
        break;
      case 'ran':
        keepLoading({
          build: __APP_COMMIT__,
          seconds: (performance.now() - this.since) / 1000,
          smooth: data.smooth,
        });
        break;
      case 'enter':
        this.enter();
        break;
    }
  };

  /** Gives it the keyboard. Chrome does not listen to the first for a frame with its own process. */
  focus(): void {
    this.element.focus();
    this.element.contentWindow?.focus();
  }

  remove(): void {
    window.removeEventListener('message', this.hear);
    this.dialog.remove();
  }
}

let laid: Frame | null = null;

/** Lays everything ready, so that the cover is there at once when it is wanted. */
export function prepareCover(root: HTMLElement): void {
  laid ??= new Frame(root);
}

/** Lays the cover over the page. */
export function coverUp(
  root: HTMLElement,
  over: {
    /** From 0 to 1. */
    readonly volume: number;
    readonly fresh: boolean;
  },
): Cover & {
  /** The loading may begin, though it keeps the page from doing anything else. */
  readonly up: Promise<void>;
  /** It has come up all the way, and what is under it can go. */
  readonly closed: Promise<void>;
} {
  prepareCover(root);
  const frame = laid;
  if (!frame) throw new Error('There is no cover');
  laid = null;
  frame.since = performance.now();
  const { dialog, element } = frame;
  const moves = mayMove(root);
  const wait = (ms: number) =>
    new Promise<void>((resolve) => window.setTimeout(resolve, moves ? ms : 0));
  const bar = document.createElement('progress');
  bar.max = 1;
  bar.value = 0;
  bar.setAttribute('aria-label', 'Loading progress');
  dialog.append(bar);
  dialog.showModal();
  frame.focus();
  const device = document.documentElement.dataset['device'];
  frame.send({
    kind: 'open',
    ...over,
    calm: !moves,
    best: best.read(),
    device: device === 'pad' || device === 'touch' ? device : 'keys',
  });
  let failed = false;
  return {
    up: Promise.race([
      frame.drawn.then(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, PATIENCE)),
    ]),
    closed: wait(COMES),
    progress(share) {
      bar.value = share;
      frame.send({ kind: 'share', share });
    },
    async ready() {
      bar.value = 1;
      frame.send({ kind: 'ready' });
      await new Promise<void>((resolve) => {
        frame.enter = resolve;
        dialog.oncancel = (event) => {
          event.preventDefault();
          resolve();
        };
        // Without the game there is nothing to wait for.
        if (!element.hasAttribute('data-drawn')) resolve();
      });
      dialog.toggleAttribute('data-leaving', true);
      dialog.close();
    },
    leave() {
      dialog.toggleAttribute('data-gone', true);
      void wait(GOES).then(() => {
        frame.remove();
      });
    },
    fail(words) {
      if (failed) return;
      failed = true;
      element.remove();
      bar.remove();
      const fault = document.createElement('div');
      fault.className = 'cover-fault';
      const message = document.createElement('p');
      message.setAttribute('role', 'alert');
      message.textContent = words;
      const back = document.createElement('button');
      back.textContent = 'Back to the title';
      menuAction(back, true);
      back.onclick = () => {
        location.reload();
      };
      fault.append(message, back);
      dialog.append(fault);
      if (!dialog.open) dialog.showModal();
      dialog.oncancel = (event) => {
        event.preventDefault();
      };
      back.focus();
    },
  };
}

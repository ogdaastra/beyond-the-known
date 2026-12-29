/**
 * The copy of the whole game that plays without a connection. Nothing of this happens until
 * somebody asks for it on the title. From then on the copy is brought up to date whenever the title
 * is open and there is a connection. public/sw.js hands its files out.
 */
const CACHE = 'offline-copy';
/** Written by the build: every file with a hash of what is in it, and its size. */
const LIST = '/offline-files.json';
/** So many files at once. There are over a thousand small ones. */
const AT_ONCE = 8;

type Files = Readonly<Record<string, readonly [hash: string, size: number]>>;

/** Chrome's and Edge's own question whether to install a page. It is not in the types. */
interface InstallQuestion extends Event {
  prompt(): Promise<unknown>;
}

let question: InstallQuestion | null = null;
let ask = () => {};
window.addEventListener('beforeinstallprompt', (event) => {
  question = event as InstallQuestion;
  ask();
});
window.addEventListener('appinstalled', () => {
  question = null;
  ask();
});

const installed = () =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

/** Files whose name says what is in them keep it. The rest get their hash, so builds never mix. */
const place = (path: string, hash: string) =>
  path.startsWith('/assets/') ? path : `${path}?${hash}`;

async function hashOf(bytes: ArrayBuffer): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class OfflineCopy {
  private readonly ending = new AbortController();
  private busy = false;
  private whole = false;
  private failed = false;
  /** Bytes that are here, and bytes there are. */
  private done = 0;
  private total = 0;
  private changed = () => {};

  /** Only a browser that can keep files and only a build have one. */
  static readonly possible =
    'serviceWorker' in navigator && 'caches' in window && import.meta.env.PROD;

  /** Goes on with a copy that was asked for before. An installed game always has one. */
  async resume(): Promise<void> {
    const wanted = !!(await navigator.serviceWorker.getRegistration());
    if (wanted) {
      this.whole = !!(await (await caches.open(CACHE)).match(LIST));
      this.changed();
    }
    if (wanted || installed()) await this.fetch();
  }

  /** The game is about to load, and has the connection to itself. The rest comes next time. */
  stop(): void {
    this.ending.abort();
  }

  /** Has a button and the line under the menu say how it stands. */
  show(control: HTMLButtonElement, line: HTMLElement): void {
    const words = control.querySelector('span') ?? control;
    this.changed = () => {
      const percent = this.total ? Math.floor((this.done / this.total) * 100) : 0;
      const first = this.busy && !this.whole;
      words.textContent = first
        ? `Downloading ${percent}%`
        : this.whole
          ? 'Install the app'
          : 'Play offline';
      control.hidden = this.whole && (!question || installed());
      line.textContent = first
        ? `${Math.ceil(this.total / 1e6)} MB. Stay on this page until it's done. If you leave, it carries on next time.`
        : this.failed && !this.whole
          ? "The download stopped. Check your connection and the free space, then press Play offline again. What's here already is kept."
          : this.whole
            ? 'Plays without internet'
            : '';
    };
    ask = () => {
      this.changed();
    };
    control.onclick = () => {
      // The browser only allows the question right after a press, so it comes before the download.
      const install = question;
      question = null;
      void install?.prompt().catch(() => undefined);
      if (!this.whole) void this.fetch();
      this.changed();
    };
    this.changed();
  }

  private async fetch(): Promise<void> {
    const stopped = () => this.ending.signal.aborted;
    if (this.busy || stopped()) return;
    this.busy = true;
    this.failed = false;
    this.changed();
    try {
      await navigator.serviceWorker.register('/sw.js');
      void navigator.storage.persist().catch(() => false);
      // Two tabs would fetch everything twice.
      await navigator.locks.request(CACHE, () => this.fill());
      this.whole = true;
    } catch (error) {
      if (!stopped()) {
        this.failed = true;
        console.info('[offline] the copy is not up to date', error);
      }
    }
    this.busy = false;
    this.changed();
  }

  private async fill(): Promise<void> {
    const { signal } = this.ending;
    const cache = await caches.open(CACHE);
    const answer = await fetch(LIST, { cache: 'no-store', signal });
    if (!answer.ok) throw new Error(`No list of files (${answer.status})`);
    const text = await answer.text();
    const files = Object.entries(JSON.parse(text) as Files);
    const before = (await (await cache.match(LIST))?.json()) as Files | undefined;

    const wanted = new Set(files.map(([path, [hash]]) => place(path, hash)));
    // This page may itself be from the copy before, so that one stays until the next time.
    const older = Object.entries(before ?? {}).map(([path, [hash]]) => place(path, hash));
    const keep = new Set([...wanted, ...older, LIST, '/from-copy']);
    const here = new Set<string>();
    for (const { url } of await cache.keys()) {
      const { pathname, search } = new URL(url);
      if (keep.has(pathname + search)) here.add(pathname + search);
      else await cache.delete(url);
    }

    const missing = files.filter(([path, [hash]]) => !here.has(place(path, hash)));
    this.total = files.reduce((sum, [, [, size]]) => sum + size, 0);
    this.done = this.total - missing.reduce((sum, [, [, size]]) => sum + size, 0);
    this.changed();
    const next = async (): Promise<void> => {
      for (let entry = missing.pop(); entry; entry = missing.pop()) {
        const [path, [hash, size]] = entry;
        const response = await fetch(path, {
          cache: path.startsWith('/assets/') ? 'default' : 'no-cache',
          priority: 'low',
          signal,
        });
        const bytes = await response.arrayBuffer();
        // A newer build may have gone live in between. The next time gets that one.
        if (!response.ok || (await hashOf(bytes)) !== hash) throw new Error(`${path} is not right`);
        signal.throwIfAborted();
        const type = response.headers.get('Content-Type') ?? '';
        await cache.put(
          place(path, hash),
          new Response(bytes, { headers: { 'Content-Type': type } }),
        );
        this.done += size;
        this.changed();
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
    // Only now is it a copy one can play. Until here the one before was.
    await cache.put(LIST, new Response(text));
  }
}

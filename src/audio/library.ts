import { decodeFine } from './fine';

/** Every recording that the game comes with, by its path under assets/audio/recorded and without `.ogg`. */
export const recordings: ReadonlyMap<string, string> = new Map(
  Object.entries(
    import.meta.glob<string>('../../assets/audio/recorded/**/*.ogg', {
      eager: true,
      import: 'default',
      // Without this the shortest become text in the program, and the title waits for them.
      query: '?url&no-inline',
    }),
  ).map(([path, url]) => [path.replace(/^.*\/recorded\/|\.ogg$/g, ''), url]),
);

/** Downloads at a time. The land is still arriving when the first sound is. */
const AT_ONCE = 4;

interface Order {
  readonly name: string;
  readonly done: (buffer: AudioBuffer | null) => void;
}

/**
 * Holds the recordings. Each is downloaded and decoded once, and is silent until then: a step that
 * comes late is worse than one that is missed.
 */
export class Library {
  private readonly ready = new Map<string, AudioBuffer>();
  private readonly coming = new Map<string, Promise<AudioBuffer | null>>();
  private readonly orders: Order[] = [];
  /** Downloaded, and not unpacked until somebody wants to hear it. That takes a hundredth of the room. */
  private readonly stocked = new Map<string, ArrayBuffer>();
  private readonly toStock: string[] = [];
  private busy = 0;

  constructor(
    private readonly context: BaseAudioContext,
    private readonly signal: AbortSignal,
    private readonly urls: ReadonlyMap<string, string> = recordings,
  ) {
    signal.addEventListener(
      'abort',
      () => {
        for (const { done } of this.orders.splice(0)) done(null);
      },
      { once: true },
    );
  }

  /** The recording, if it is here already. If it isn't, it is sent for. */
  get(name: string): AudioBuffer | null {
    const buffer = this.ready.get(name);
    if (!buffer) void this.load(name);
    return buffer ?? null;
  }

  /** Comes as soon as it can, before whatever was only prepared. Null if it can't be had. */
  load(name: string): Promise<AudioBuffer | null> {
    const waiting = this.orders.findIndex((order) => order.name === name);
    if (waiting > 0) this.orders.unshift(...this.orders.splice(waiting, 1));
    return this.order(name, true);
  }

  /** Have these before they are wanted, in this order. */
  prepare(names: Iterable<string>): void {
    for (const name of names) void this.order(name, false);
  }

  /** Download these when there is nothing else to do, for whoever wants them in a hurry later on. */
  stock(names: Iterable<string>): void {
    this.toStock.push(...names);
    this.next();
  }

  /** Let go of a long one that nobody is listening to. It is downloaded again when next asked for. */
  release(name: string): void {
    if (this.ready.delete(name)) this.coming.delete(name);
  }

  private order(name: string, soon: boolean): Promise<AudioBuffer | null> {
    const known = this.coming.get(name);
    if (known) return known;
    const coming = new Promise<AudioBuffer | null>((done) => {
      this.orders[soon ? 'unshift' : 'push']({ name, done });
    });
    this.coming.set(name, coming);
    this.next();
    return coming;
  }

  private next(): void {
    while (this.busy < AT_ONCE) {
      const order = this.orders.shift();
      if (!order) {
        // One at a time, so that there is always room for something that is wanted now.
        const name = this.busy ? undefined : this.toStock.shift();
        if (name === undefined) return;
        this.busy++;
        void this.bytes(name)
          .catch(() => null)
          .then((bytes) => {
            if (bytes) this.stocked.set(name, bytes);
            this.busy--;
            this.next();
          });
        return;
      }
      this.busy++;
      void this.fetch(order.name)
        // Without a recording there is only silence. The game never waits for one.
        .catch(() => null)
        .then((buffer) => {
          this.busy--;
          order.done(buffer);
          this.next();
        });
    }
  }

  private async bytes(name: string): Promise<ArrayBuffer | null> {
    const stocked = this.stocked.get(name);
    // Unpacking uses up what it is given.
    if (stocked) return stocked.slice(0);
    const url = this.urls.get(name);
    if (!url || this.signal.aborted) return null;
    const response = await fetch(url, { signal: this.signal });
    return response.ok ? response.arrayBuffer() : null;
  }

  private async fetch(name: string): Promise<AudioBuffer | null> {
    const bytes = await this.bytes(name);
    if (!bytes) return null;
    const buffer = await decodeFine(this.context, bytes, name.startsWith('world/'));
    this.ready.set(name, buffer);
    return buffer;
  }
}

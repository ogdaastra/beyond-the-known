import type { WebGLRenderer } from 'three';

/** Longest wait for a driver that does not say that it is done, in milliseconds. */
const LONGEST = 20_000;
/** Milliseconds between two pieces of work, in which the loading screen can show a picture. */
const ROOM = 4;
/** How long a piece of work should take, and how often to look whether it is done. */
const [PIECE, LOOK] = [20, 4];
/** The most pieces that one thing is dealt out in, so that a slow card is not kept resting for ever. */
const PIECES = 24;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Browsers draw all that they show on the thread that also does what WebGL asks for, one after the
 * other, whichever process it comes from. Hundreds of first draws in one go hold up everything on
 * the screen for as long as they take, which is seconds. So while somebody looks at a loading screen
 * that moves, the work is dealt out in small pieces: the next is only handed over once the last is
 * done and the screen has had its turn.
 */
export function createTurns(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let gentle = false;
  /** Set behind the last piece. It tells without waiting whether the driver is through with it. */
  let mark: { readonly sync: WebGLSync; readonly since: number; readonly count: number } | null =
    null;
  let free = -Infinity;
  /** What else waits for its turn. Returns whether it has handed anything over. */
  let other: () => boolean = () => false;

  function busy(): boolean {
    if (!mark) return gentle && performance.now() - free < ROOM;
    const { sync, since, count } = mark;
    if (
      gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED &&
      performance.now() - since < LONGEST
    )
      return true;
    gl.deleteSync(sync);
    mark = null;
    free = performance.now();
    // For the speed test.
    if (count) performance.mark(`drawn: ${String(count)} in ${((free - since) / 1000).toFixed(1)}`);
    return gentle;
  }
  /** Something has been handed over, with so many shaders in it that were never drawn with before. */
  function sent(count = 0): void {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (mark) gl.deleteSync(mark.sync);
    mark = sync && { sync, since: performance.now(), count };
    gl.flush();
  }
  async function through(): Promise<void> {
    while (busy()) await pause(LOOK);
  }

  /** Has `work` do all of it, a few at a time if somebody looks on, or else at once. */
  async function deal<T>(all: readonly T[], work: (some: readonly T[]) => void): Promise<void> {
    if (!gentle) {
      work(all);
      return;
    }
    const least = Math.ceil(all.length / PIECES);
    let size = least;
    for (let i = 0; i < all.length;) {
      // Turn and turn about, or nothing else would ever find the driver free.
      await through();
      if (other()) await through();
      const from = performance.now();
      const some = all.slice(i, i + size);
      work(some);
      sent();
      i += some.length;
      while (mark && busy()) await pause(LOOK);
      const took = Math.max(1, performance.now() - from);
      size = Math.max(least, Math.round(size * Math.min(2, PIECE / took)));
    }
    await through();
  }

  return {
    get gentle() {
      return gentle;
    },
    /** Somebody looks at something that moves, until the game begins. */
    begin(): void {
      gentle = true;
    },
    end(): void {
      gentle = false;
    },
    /** Something else has work of its own. It is asked for a piece of it between two others. */
    share(next: () => boolean): void {
      other = next;
    },
    busy,
    sent,
    /** Resolves when the next piece can be handed over. */
    through,
    deal,
  };
}
export type Turns = ReturnType<typeof createTurns>;

/** How long the last frames were, from one to the next, in milliseconds. */
const lengths: number[] = [];
const KEPT = 9;
/** When the frame that is under way began. */
let began = NaN;
/** Milliseconds before the next frame in which nothing is begun any more. */
const MARGIN = 1.5;
/** With less time than this it is not worth beginning. */
const LEAST = 1;

/** The game loop says when each frame begins. */
export function frameBegan(timeMs: number): void {
  const length = timeMs - began;
  began = timeMs;
  if (!(length > 0)) return;
  lengths.push(length);
  if (lengths.length > KEPT) lengths.shift();
}

/**
 * Milliseconds until the next frame, if it does not come sooner than most of the last ones. Not the
 * usual length: work that ran over would make that longer, and so get itself more and more time.
 */
function left(): number {
  const short = [...lengths].sort((a, b) => a - b)[lengths.length >> 2];
  if (short === undefined || lengths.length < KEPT) return 0;
  const since = performance.now() - began;
  return since < 0 ? 0 : short - since - MARGIN;
}

export interface Rest {
  /**
   * Ask for the time after this frame. Returns whether there was any the last time, so that somebody
   * who never gets a rest can do the work in the frame.
   */
  ask(): boolean;
  dispose(): void;
}

/**
 * Work that can wait until a frame is done and the graphics card is busy with it, when the game has
 * nothing to do but wait. The browser has `requestIdleCallback` for that, but it only knows how often
 * the screen could show a picture. A game that is held up by the graphics card and shows every
 * second one never got a turn there.
 *
 * `work` is told how many milliseconds it has, `most` at most.
 */
export function createRest(most: number, work: (ms: number) => void): Rest {
  let waiting: ReturnType<typeof setTimeout> | null = null;
  let done = false;
  return {
    ask() {
      const before = done;
      done = false;
      waiting ??= setTimeout(() => {
        waiting = null;
        const spare = Math.min(most, left());
        if (spare < LEAST) return;
        done = true;
        work(spare);
      }, 0);
      return before;
    },
    dispose() {
      if (waiting !== null) clearTimeout(waiting);
      waiting = null;
    },
  };
}

import type { InputAction, InputService } from '../contracts';
import { FADE_MS, keyName } from '../core';
import './first-line.css';

type Hands = Pick<InputService, 'bindings' | 'device' | 'inUse' | 'once'>;

/** The few things that the first minutes ever say to somebody. There is one at a time. */
export type Say = 'hold' | 'move' | 'dive' | null;
const says: Readonly<Record<NonNullable<Say>, readonly [words: string, action: InputAction]>> = {
  hold: ['Hold your breath', 'hold_breath'],
  move: ['Move', 'move_forward'],
  dive: ['Dive', 'swim_down'],
};
/** All four keys, and not only the one that goes forward. */
const keysOf = (input: Hands, action: InputAction): string =>
  action === 'move_forward' && input.device === 'keys'
    ? (['move_forward', 'move_left', 'move_back', 'move_right'] as const)
        .map((each) => keyName(input, each))
        .join(' ')
    : keyName(input, action);

/**
 * What the first minutes put on the screen: one line in the middle, a way past all of it, and the
 * name of the game once that has been earned.
 */
export class FirstLine {
  private readonly line = document.createElement('p');
  private readonly skip = document.createElement('button');
  private shown = '';
  private leaves = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly input: Hands,
    skipped: () => void,
  ) {
    this.line.className = 'first-line';
    this.line.setAttribute('role', 'status');
    this.skip.type = 'button';
    this.skip.className = 'first-skip';
    this.skip.dataset['gameInput'] = '';
    this.skip.onclick = skipped;
    root.append(this.line);
  }

  say(what: Say): void {
    const { input, line } = this;
    const [words, action] = what ? says[what] : ['', null];
    const keys = action ? keysOf(input, action) : '';
    const now = `${words} ${keys}`;
    if (now === this.shown) return;
    this.shown = now;
    window.clearTimeout(this.leaves);
    line.toggleAttribute('data-shown', !!what);
    const fill = () => {
      const cap = document.createElement('kbd');
      cap.textContent = keys;
      // What it is comes first. The key is only how.
      line.replaceChildren(words, ...(keys ? [cap] : []));
    };
    // The words are still there while they fade.
    if (what) fill();
    else
      this.leaves = window.setTimeout(() => {
        line.replaceChildren();
      }, FADE_MS);
  }

  /** Whether the way past it is on offer now. */
  offer(on: boolean): void {
    const { skip, root, input } = this;
    if (on === skip.isConnected) return;
    if (!on) {
      skip.remove();
      return;
    }
    const cap = document.createElement('kbd');
    cap.textContent = 'Enter';
    cap.setAttribute('aria-hidden', 'true');
    // A controller finds it in the pause menu.
    skip.replaceChildren('Skip opening', ...(input.device === 'keys' ? [cap] : []));
    root.append(skip);
  }

  /** The name of the game, for as long as src/ui/first-line.css says. */
  title(): void {
    const name = document.createElement('div');
    name.className = 'first-title';
    name.setAttribute('role', 'img');
    name.setAttribute('aria-label', 'Beyond the Known');
    name.onanimationend = () => {
      name.remove();
    };
    this.root.append(name);
  }

  dispose(): void {
    window.clearTimeout(this.leaves);
    this.line.remove();
    this.skip.remove();
  }
}

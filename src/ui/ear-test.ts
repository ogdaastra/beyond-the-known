import type { AudioService, Audition, Ears } from '../contracts';
import { EarMatch, type Verdict } from './ear-match';
import './ear-test.css';

const USUAL: Ears = 'usual';
/** Seconds that each is heard for before the other one's turn, until somebody presses a button. */
const TURN = 7;

const make = <K extends keyof HTMLElementTagNameMap>(kind: K, name = '', text = '') => {
  const element = document.createElement(kind);
  if (name) element.className = name;
  if (text) element.textContent = text;
  return element;
};

/**
 * The page on which somebody finds the ears that are most like their own. The same small animal runs
 * round their head twice, and they choose the one that is more real, until it is clear whose they are.
 */
export function earTest(
  audio: Pick<AudioService, 'audition'>,
  /** What they want to hear with, and what they have found, which is nothing if that is the usual. */
  keep: (ears: Ears, tuned: Ears) => void,
  leave: () => void,
) {
  const view = make('section', 'ear-test');
  view.hidden = true;
  const heading = make('h2', '', 'Tune to my ears');
  heading.id = 'ear-test-title';
  const steps = make('div', 'ear-steps');
  const words = make('p');
  words.setAttribute('role', 'status');

  /** Their head from above, and where the animal is. */
  const dial = make('div', 'ear-dial');
  dial.setAttribute('aria-hidden', 'true');
  const dot = make('i');
  dial.append(make('span', '', 'Ahead'), make('b'), dot);

  const button = (text: string, run: () => void, name = '') => {
    const control = make('button', name, text);
    control.type = 'button';
    control.onclick = run;
    return control;
  };
  const pair = make('div', 'ear-pair');
  const answers = make('div', 'ear-answers');
  const bar = make('div', 'ear-progress');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', 'How far the test is');
  bar.append(make('i'));
  steps.append(words, dial, pair, answers, bar);
  view.append(heading, steps);

  let audition: Audition | null = null;
  let match: EarMatch | null = null;
  let two: readonly [Ears, Ears] = [USUAL, USUAL];
  let heard: 0 | 1 = 0;
  /** They have not touched either button yet, so each has its turn by itself. */
  let byItself = true;
  let since = 0;
  /** Counts up with every start and stop, so that whatever comes too late is let go. */
  let run = 0;
  let busy = false;
  const players = ([0, 1] as const).map((which) =>
    button('', () => {
      byItself = false;
      hear(which);
    }),
  );
  pair.append(...players);

  function hear(which: 0 | 1): void {
    heard = which;
    since = performance.now();
    audition?.listen(two[which]);
    for (const [i, player] of players.entries())
      player.setAttribute('aria-pressed', String(i === which));
  }

  function show(text: string, names: readonly string[], controls: readonly HTMLElement[]): void {
    words.textContent = text;
    for (const [i, player] of players.entries()) player.textContent = names[i] ?? '';
    pair.hidden = !names.length;
    dial.hidden = !names.length;
    // A controller would lose its place if they were put there anew.
    if (controls.some((control, i) => answers.children[i] !== control) || !controls.length)
      answers.replaceChildren(...controls);
  }

  function fail(): void {
    stop();
    show(
      'The sounds for this test didn’t load. Check your connection and try again.',
      [],
      [button('Try again', () => void begin(), 'ear-main')],
    );
    bar.hidden = true;
    answers.querySelector('button')?.focus();
  }

  /** Two to listen to, from the front and by turns. */
  async function present(next: readonly [Ears, Ears]): Promise<boolean> {
    const mine = run;
    two = next;
    audition?.listen(null);
    await audition?.ready(next);
    if (mine !== run || !audition) return false;
    byItself = true;
    audition.again();
    hear(0);
    return true;
  }

  const choose = button('', () => void judge(heard ? 'other' : 'one'), 'ear-main');
  const same = button('I hear no difference', () => void judge('same'));

  async function ask(): Promise<void> {
    if (!match) return;
    if (match.done) {
      await finish(match.best);
      return;
    }
    const far = Math.round(100 * match.far);
    bar.style.setProperty('--far', `${String(far)}%`);
    bar.setAttribute('aria-valuenow', String(far));
    if (!(await present(match.next()))) return;
    show(
      'A small animal runs round your head. Which one is more real: outside your head, and where the dot is?',
      ['First', 'Second'],
      [choose, same],
    );
  }

  async function judge(verdict: Verdict): Promise<void> {
    if (busy || !match) return;
    busy = true;
    answers.setAttribute('aria-busy', 'true');
    match.judge(two[0], two[1], verdict);
    try {
      await ask();
    } catch {
      fail();
    }
    busy = false;
    answers.removeAttribute('aria-busy');
  }

  async function finish(best: Ears): Promise<void> {
    match = null;
    bar.hidden = true;
    if (best === USUAL) {
      stop();
      keep(USUAL, '');
      show(
        'The usual sound fits you best, so nothing changes.',
        [],
        [button('Done', leave, 'ear-main')],
      );
      answers.querySelector('button')?.focus();
      return;
    }
    if (!(await present([best, USUAL]))) return;
    const take = (ears: Ears) => () => {
      stop();
      keep(ears, best);
      leave();
    };
    show(
      'These ears fit you best. Compare them with the usual sound, then keep one.',
      ['Your ears', 'The usual sound'],
      [
        button('Keep your ears', take(best), 'ear-main'),
        button('Keep the usual sound', take(USUAL)),
      ],
    );
    answers.querySelector('button')?.focus();
  }

  async function begin(): Promise<void> {
    stop();
    const mine = run;
    show('Put your headset on. One moment…', [], []);
    bar.hidden = false;
    bar.style.setProperty('--far', '0%');
    try {
      const made = (await audio.audition?.()) ?? null;
      if (mine !== run) {
        made?.stop();
        return;
      }
      if (!made) {
        fail();
        return;
      }
      audition = made;
      match = new EarMatch(made.names, (one, other) => made.unlike(one, other));
      follow();
      await ask();
      if (mine === run) players[0]?.focus();
    } catch {
      if (mine === run) fail();
    }
  }

  function stop(): void {
    run++;
    busy = false;
    match = null;
    audition?.stop();
    audition = null;
  }

  /** The dot goes where the sound is, for as long as the page is open. */
  function follow(): void {
    const mine = run;
    const frame = () => {
      if (mine !== run) return;
      if (!view.checkVisibility()) {
        stop();
        return;
      }
      if (audition) {
        audition.update();
        const [turn, lift] = audition.where();
        dot.style.setProperty('--turn', `${turn.toFixed(1)}deg`);
        dot.style.setProperty('--lift', (lift / 90).toFixed(2));
        if (byItself && performance.now() - since > 1000 * TURN) hear(heard ? 0 : 1);
        choose.textContent = heard ? 'The second is more real' : 'The first is more real';
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  return { view, begin: () => void begin() };
}

import type { Moment } from '../contracts';
import { longAgo } from './save-controls';

/** The page of the pause menu that takes the whole game back to an earlier moment. */
export function rewindPage(past: {
  moments(): Promise<readonly Moment[]>;
  /** False if it failed. Otherwise the game is loaded again, and this page is gone. */
  to(moment: Moment): Promise<boolean>;
}): { readonly view: HTMLElement; refresh(): Promise<void> } {
  const view = document.createElement('section');
  view.hidden = true;
  const heading = document.createElement('h2');
  heading.id = 'rewind-title';
  heading.textContent = 'Rewind';
  const steps = document.createElement('div');
  steps.className = 'rewind-steps';
  const what = document.createElement('p');
  what.textContent =
    'For when a bug costs you something. You, your pack, vehicles, homes and findings go back to how they were. The game loads again, and you choose Continue.';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const list = document.createElement('div');
  steps.append(what, status, list);
  view.append(heading, steps);

  let busy = false;
  const choose = async (moment: Moment, button: HTMLButtonElement) => {
    // The buttons stay as they are, or a controller would lose its place on the page.
    if (busy) return;
    busy = true;
    status.textContent = 'Rewinding…';
    if (await past.to(moment)) return;
    busy = false;
    status.textContent = 'That didn’t work, so nothing has changed. Try a different one.';
    button.focus();
  };
  return {
    view,
    async refresh() {
      const moments = await past.moments().catch(() => []);
      status.textContent = moments.length ? '' : 'Nothing to go back to yet. Play on for a moment.';
      list.replaceChildren(
        ...moments.map((moment) => {
          const button = document.createElement('button');
          button.textContent = moment.undo ? 'Undo the last rewind' : `${longAgo(moment.ago)} ago`;
          button.onclick = () => void choose(moment, button);
          return button;
        }),
      );
      list.querySelector('button')?.setAttribute('data-focus', '');
    },
  };
}

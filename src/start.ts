/**
 * What the page runs first. It opens the title, which is small and there at once, and starts the
 * game only when somebody has chosen what to play. index.html marks a page that goes straight to
 * the game, such as a speed test or an address with `?debug`, and shows its plain loading screen.
 */
import { openTitle } from './front';
import type { Launch } from './ui/launch';

/** The files of the game did not arrive, or are no longer there because a newer build is. */
const LOST = 'The game could not download. Check your connection and try again.';

// The build of the title. The game puts its own state here once it is started.
window.__BTK_STATUS__ = {
  ...{ ready: false, error: null, contentSet: null, frames: 0 },
  version: `${__APP_VERSION__}+${__APP_COMMIT__}`,
};

function fail(words: string): void {
  document.getElementById('loading')?.remove();
  const message = document.getElementById('boot-error');
  if (!message) return;
  message.textContent = words;
  message.hidden = false;
}

const load = async (launch: Launch | null) => {
  try {
    const { start } = await import('./main');
    start(launch);
  } catch (error) {
    console.error('[start] failed', error);
    if (launch) launch.cover.fail(LOST);
    else fail(LOST);
  }
};

const canvas = document.getElementById('game-canvas');
const root = document.getElementById('ui-root');
if (document.documentElement.hasAttribute('data-straight')) void load(null);
else if (canvas instanceof HTMLCanvasElement && root) {
  document.getElementById('loading')?.remove();
  openTitle(canvas, root, (launch) => void load(launch)).catch((error: unknown) => {
    console.error('[title] failed', error);
    fail('The title could not open. Reload the page to try again.');
  });
}

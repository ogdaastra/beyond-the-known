import type { GameServices } from '../contracts';
import './last-page.css';

/** The view goes dark first. src/ui/last-page.css brings the words in after that. */
const DARK_MS = 1300;
/** Nobody reads this with their thumb still on the button that swims up. */
const HELD_MS = 1600;

const long = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return (hours ? `${String(hours)} h ` : '') + `${String(minutes % 60)} min`;
};

/**
 * The end of a journey with permanent death. `erased` says whether its save is gone. There is no
 * way back into the game from here, only to the title.
 */
export async function showLastPage(
  root: HTMLElement,
  { clock, findings }: GameServices,
  words: string,
  erased: Promise<boolean>,
): Promise<void> {
  const facts: [name: string, value: string][] = [['Time out here', long(clock.elapsed)]];
  if (findings) {
    const deepest = Math.round(findings.depths().deepest);
    if (deepest > 0) facts.push(['Deepest', `${String(deepest)} m`]);
    facts.push(['Findings', String(findings.entries().length)]);
  }
  const [gone] = await Promise.all([
    erased,
    new Promise((done) => {
      window.setTimeout(done, DARK_MS);
    }),
  ]);

  const page = document.createElement('dialog');
  page.className = 'last-page';
  page.setAttribute('aria-labelledby', 'last-words');
  const heading = document.createElement('h2');
  heading.id = 'last-words';
  heading.textContent = words;
  const line = document.createElement('p');
  line.textContent = 'Your expedition ends here.';
  const list = document.createElement('dl');
  for (const [name, value] of facts) {
    const fact = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = name;
    const said = document.createElement('dd');
    said.textContent = value;
    fact.append(term, said);
    list.append(fact);
  }
  const fate = document.createElement('p');
  fate.className = 'last-fate';
  fate.textContent = gone
    ? 'This save had permanent death, and it has been erased.'
    : 'This save could not be erased. You can delete it under Manage saves.';
  const leave = document.createElement('button');
  leave.type = 'button';
  leave.className = 'primary';
  leave.textContent = 'Back to title';
  leave.hidden = true;
  const title = () => {
    location.reload();
  };
  leave.onclick = title;
  page.append(heading, line, list, fate, leave);
  page.onkeydown = (event) => {
    if (event.repeat) event.preventDefault();
    event.stopPropagation();
  };
  page.oncancel = (event) => {
    event.preventDefault();
    if (!leave.hidden) title();
  };
  // A browser may close a dialog whatever it is told. The game under this one is over.
  page.onclose = title;
  root.append(page);
  // The modal must exist before the pointer is released, or the pause menu takes over.
  page.showModal();
  if (document.pointerLockElement) document.exitPointerLock();
  window.setTimeout(() => {
    leave.hidden = false;
    leave.focus();
  }, HELD_MS);
}

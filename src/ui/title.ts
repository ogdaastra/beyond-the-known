import type { GameServices, SaveSlotSummary } from '../contracts';
import './title.css';

export interface StartMenu {
  preview(): Promise<SaveSlotSummary | undefined>;
  restart(): Promise<void>;
  playOpening: () => void;
}

/** Keep the scene rendering, with input and automatic writes held until the choice is settled. */
export function showTitle(
  root: HTMLElement,
  { clock, bus }: GameServices,
  checkpoint: SaveSlotSummary | undefined,
  play: (fresh: boolean) => Promise<void>,
  backup: () => void,
  playOpening: () => void,
): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'title-screen';
  dialog.setAttribute('aria-labelledby', 'game-name');
  dialog.innerHTML = `
    <div class="title-content">
      <div class="title-orbit" aria-hidden="true"><i></i></div>
      <h1 id="game-name">Beyond <small>the</small> Known</h1>
      <div class="title-actions"></div>
      <p role="status"></p>
    </div>`;
  const actions = dialog.querySelector('.title-actions');
  const status = dialog.querySelector('p');
  if (!actions || !status) throw new Error('Missing title elements');
  const button = (label: string, action: () => void) => {
    const control = document.createElement('button');
    control.textContent = label;
    control.onclick = action;
    actions.append(control);
    return control;
  };
  let busy = false;
  let confirming = false;
  const launch = async (fresh: boolean) => {
    if (busy) return;
    busy = true;
    status.textContent = fresh ? 'Starting…' : 'Restoring checkpoint…';
    actions.querySelectorAll('button').forEach((item) => (item.disabled = true));
    try {
      await play(fresh);
      dialog.close();
      dialog.remove();
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
      if (fresh) playOpening();
    } catch {
      busy = false;
      home();
      status.textContent = 'Could not start. Check storage and reload before trying again.';
    }
  };
  const confirm = () => {
    confirming = true;
    status.textContent = 'Replace your local progress? Your settings will carry over.';
    actions.replaceChildren();
    button('Cancel', home).focus();
    button('Download save', backup);
    button('Replace save', () => void launch(true));
  };
  const home = () => {
    confirming = false;
    actions.replaceChildren();
    if (checkpoint) {
      const seconds = Math.floor(checkpoint.playtimeSeconds);
      status.textContent =
        'Local checkpoint · ' +
        new Date(checkpoint.updatedAt).toLocaleString() +
        ' · ' +
        String(Math.floor(seconds / 60)) +
        ':' +
        String(seconds % 60).padStart(2, '0');
      button('Continue', () => void launch(false));
    } else status.textContent = 'Progress saves on this device.';
    button('New game', checkpoint ? confirm : () => void launch(true));
    actions.querySelector('button')?.focus();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    if (confirming && !busy) home();
  };
  dialog.onkeydown = (event) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  };
  clock.setPaused(true);
  root.append(dialog);
  home();
  dialog.showModal();
  return () => {
    dialog.remove();
  };
}

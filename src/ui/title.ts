import type { GameServices, SaveSlotSummary, SaveSlotId } from '../contracts';
import { manageSlots, checkpointTime, slotName, type SlotMenu } from './slots';
import landscape from '../../assets/textures/title-horizon.webp?url';
import './title.css';

export interface StartMenu extends SlotMenu {
  restart(slot: SaveSlotId): Promise<void>;
  playOpening: () => void;
}

/** Keep the scene rendering, with input and automatic writes held until the choice is settled. */
export function showTitle(
  root: HTMLElement,
  { clock, bus }: GameServices,
  checkpoint: SaveSlotSummary | undefined,
  play: (fresh: boolean) => Promise<void>,
  backup: () => void,
  menu: StartMenu,
  active: SaveSlotId,
  switchSlot: (slot: SaveSlotId) => void,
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
  // Keep the menu independent of the current save and of terrain streaming.
  // A missing image leaves the dark sky underneath the controls.
  const view = document.createElement('img');
  view.className = 'title-landscape';
  view.alt = '';
  view.decoding = 'async';
  view.onerror = () => {
    view.remove();
  };
  view.src = landscape;
  dialog.prepend(view);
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
      if (fresh) menu.playOpening();
    } catch {
      busy = false;
      home();
      status.textContent = 'Could not start. Check storage and reload before trying again.';
    }
  };
  const confirm = () => {
    confirming = true;
    status.textContent =
      'Replace progress in ' + slotName(active) + '? Your settings will carry over.';
    actions.replaceChildren();
    button('Cancel', home).focus();
    button('Download save', backup);
    button('Replace save', () => void launch(true));
  };
  const home = () => {
    confirming = false;
    actions.replaceChildren();
    if (checkpoint) {
      status.textContent = slotName(active) + ' · ' + checkpointTime(checkpoint);
      button('Continue', () => void launch(false));
    } else status.textContent = slotName(active) + ' · Progress saves on this device.';
    button('New game', checkpoint ? confirm : () => void launch(true));
    button('Manage saves', () => {
      manageSlots(dialog, menu, active, (id, saved) => {
        switchSlot(id);
        active = id;
        checkpoint = saved;
        home();
      });
    });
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

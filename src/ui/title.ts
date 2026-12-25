import type { GameServices, SaveSlotSummary, SaveSlotId } from '../contracts';
import { shut } from '../core';
import { manageSlots, checkpointTime, slotName, type SlotMenu } from './slots';
import { difficultyField, type Difficulty } from './difficulty';
import landscape from '../../assets/textures/title-horizon.webp?url';
import { menuAction, icon, type MenuIcon } from './menu-icons';
import './menus.css';
import './title.css';

export interface StartMenu extends SlotMenu {
  restart(slot: SaveSlotId): Promise<void>;
  playOpening: () => void;
  readonly difficulty?: Difficulty;
  /** The settings, over the title. `done` is called once they are shut again. */
  readonly settings?: (done: () => void) => void;
}

/** How long the title takes to give way to the world. src/ui/motion.css says the same. */
const LEAVING_MS = 900;

/** Keep the scene rendering, with input and automatic writes held until the choice is settled. */
export function showTitle(
  root: HTMLElement,
  { clock, bus, input }: GameServices,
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
      <h1 id="game-name">Beyond the Known</h1>
      <div class="title-actions"></div>
      <div class="title-difficulty"></div>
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
  const rules = dialog.querySelector<HTMLElement>('.title-difficulty');
  const status = dialog.querySelector<HTMLElement>('[role=status]');
  if (!actions || !rules || !status) throw new Error('Missing title elements');
  const button = (label: string, symbol: MenuIcon, action: () => void) => {
    const control = document.createElement('button');
    control.textContent = label;
    menuAction(control, symbol, !actions.childElementCount);
    control.onclick = action;
    actions.append(control);
    return control;
  };
  /** Asked only where a new game is one press away, and already answered with the default. */
  const ask = (wanted: boolean) => {
    rules.replaceChildren();
    if (!wanted || !menu.difficulty) return;
    const { row, words } = difficultyField(menu.difficulty, 'title-difficulty');
    row.prepend(icon('difficulty'));
    rules.append(row, words);
  };
  let busy = false;
  let confirming = false;
  const launch = async (fresh: boolean) => {
    if (busy) return;
    busy = true;
    status.textContent = fresh ? 'Starting…' : 'Restoring checkpoint…';
    dialog
      .querySelectorAll<HTMLButtonElement | HTMLSelectElement>('.title-content :is(button, select)')
      .forEach((item) => (item.disabled = true));
    try {
      await play(fresh);
      shut(
        dialog,
        () => {
          dialog.remove();
        },
        LEAVING_MS,
      );
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
      if (fresh) menu.playOpening();
      else input.requestPointerLock();
    } catch {
      busy = false;
      home();
      status.textContent = 'Could not start. Check storage and reload before trying again.';
    }
  };
  const confirm = () => {
    confirming = true;
    dialog.setAttribute('data-confirm', '');
    status.textContent =
      'Replace progress in ' + slotName(active) + '? Your settings will carry over.';
    actions.replaceChildren();
    button('Cancel', 'back', home).focus();
    button('Download save', 'download', backup);
    button('Replace save', 'replay', () => void launch(true)).classList.add('danger');
    ask(true);
  };
  const home = () => {
    confirming = false;
    dialog.removeAttribute('data-confirm');
    actions.replaceChildren();
    if (checkpoint) {
      status.textContent = slotName(active) + ' · ' + checkpointTime(checkpoint);
      button('Continue', 'play', () => void launch(false));
    } else status.textContent = slotName(active) + ' · Autosaves on this device';
    button(
      'New game',
      checkpoint ? 'plus' : 'play',
      checkpoint ? confirm : () => void launch(true),
    );
    button('Manage saves', 'saves', () => {
      manageSlots(dialog, menu, active, (id, saved) => {
        switchSlot(id);
        active = id;
        checkpoint = saved;
        home();
      });
    });
    const { settings } = menu;
    if (settings) {
      const control = button('Settings', 'settings', () => {
        settings(() => {
          control.focus();
        });
      });
    }
    status.prepend(icon(checkpoint ? 'clock' : 'saves'));
    ask(!checkpoint);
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

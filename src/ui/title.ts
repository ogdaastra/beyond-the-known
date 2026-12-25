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
    const choice = document.createElement('label');
    choice.className = 'difficulty';
    const name = document.createElement('span');
    name.textContent = 'Permanent death';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.name = 'one-life';
    box.checked = oneLife;
    const cost = document.createElement('p');
    cost.className = 'difficulty-words';
    cost.id = 'title-one-life';
    cost.textContent = 'You have one life. If you die, this save is erased for good.';
    box.setAttribute('aria-describedby', cost.id);
    const say = () => {
      // The words take up room, so they are here only for somebody who wants to know.
      cost.hidden = !box.checked;
    };
    box.onchange = () => {
      oneLife = box.checked;
      say();
    };
    say();
    choice.append(icon('skull'), name, box);
    rules.append(row, words, choice, cost);
  };
  let busy = false;
  let confirming = false;
  /** Permanent death is off until somebody asks for it, and is asked about once more. */
  let oneLife = false;
  const launch = async (fresh: boolean) => {
    if (busy) return;
    busy = true;
    status.textContent = fresh ? 'Starting…' : 'Restoring checkpoint…';
    dialog
      .querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(
        '.title-content :is(button, select, input)',
      )
      .forEach((item) => (item.disabled = true));
    try {
      if (fresh) menu.difficulty?.begin(oneLife);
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
  const begin = () => {
    if (!oneLife) {
      void launch(true);
      return;
    }
    confirming = true;
    dialog.setAttribute('data-confirm', '');
    status.textContent = checkpoint
      ? 'Replace progress in ' + slotName(active) + ' and play with permanent death?'
      : 'Start with permanent death?';
    actions.replaceChildren();
    button('Cancel', 'back', home).focus();
    button('Start with one life', 'skull', () => void launch(true)).classList.add('danger');
    rules.replaceChildren();
    const words = document.createElement('p');
    words.className = 'difficulty-words';
    words.textContent =
      'If you die, the save in ' +
      slotName(active) +
      ' is erased for good. This cannot be turned off later.';
    rules.append(words);
  };
  const confirm = () => {
    confirming = true;
    dialog.setAttribute('data-confirm', '');
    status.textContent =
      'Replace progress in ' + slotName(active) + '? Your settings will carry over.';
    actions.replaceChildren();
    button('Cancel', 'back', home).focus();
    button('Download save', 'download', backup);
    button('Replace save', 'replay', begin).classList.add('danger');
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
    button('New game', checkpoint ? 'plus' : 'play', checkpoint ? confirm : begin);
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

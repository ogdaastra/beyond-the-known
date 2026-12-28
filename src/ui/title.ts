import type { GameServices, SaveSlotSummary, SaveSlotId } from '../contracts';
import { shut } from '../core';
import { manageSlots, checkpointTime, slotName, type SlotMenu } from './slots';
import { difficultyField, type Difficulty } from './difficulty';
import landscape from '../../assets/textures/title-arches.webp?url';
import { fullScreenButton } from './full-screen';
import { menuAction } from './menu-icons';
import { beating } from './title-beat';
import './glass.css';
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
  { audio, clock, bus, input }: GameServices,
  checkpoint: SaveSlotSummary | undefined,
  play: (fresh: boolean) => Promise<void>,
  backup: () => void,
  menu: StartMenu,
  active: SaveSlotId,
  switchSlot: (slot: SaveSlotId) => void,
  /** What has just been done to this save, if anything. */
  news: string | null = null,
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
  const rest = beating(dialog, view, { audio, bus });
  /** Ends what the button for full screen listens to. */
  let screen = new AbortController();
  const tidy = () => {
    screen.abort();
    rest();
    dialog.remove();
  };
  const actions = dialog.querySelector('.title-actions');
  const rules = dialog.querySelector<HTMLElement>('.title-difficulty');
  const status = dialog.querySelector<HTMLElement>('[role=status]');
  if (!actions || !rules || !status) throw new Error('Missing title elements');
  const button = (label: string, action: () => void) => {
    const control = document.createElement('button');
    control.textContent = label;
    menuAction(control, !actions.childElementCount);
    control.onclick = action;
    actions.append(control);
    return control;
  };
  /** Asked only where a new game is one press away, and already answered with the default. */
  const ask = (wanted: boolean) => {
    rules.replaceChildren();
    if (!wanted || !menu.difficulty) return;
    const { row, words } = difficultyField(menu.difficulty, 'title-difficulty');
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
    choice.append(name, box);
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
      shut(dialog, tidy, LEAVING_MS);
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
    button('Cancel', home).focus();
    button('Start with one life', () => void launch(true)).classList.add('danger');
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
    button('Cancel', home).focus();
    button('Download save', backup);
    button('Replace save', begin).classList.add('danger');
    ask(true);
  };
  const home = () => {
    confirming = false;
    dialog.removeAttribute('data-confirm');
    actions.replaceChildren();
    if (checkpoint) {
      status.textContent =
        (news ? news + ' · ' : '') + slotName(active) + ' · ' + checkpointTime(checkpoint);
      button('Continue', () => void launch(false));
    } else status.textContent = slotName(active) + ' · Autosaves on this device';
    button('New game', checkpoint ? confirm : begin);
    button('Manage saves', () => {
      manageSlots(dialog, menu, active, (id, saved) => {
        switchSlot(id);
        news = null;
        active = id;
        checkpoint = saved;
        home();
      });
    });
    const { settings } = menu;
    if (settings) {
      const control = button('Settings', () => {
        settings(() => {
          control.focus();
        });
      });
    }
    screen.abort();
    screen = new AbortController();
    const whole = button('', () => undefined);
    fullScreenButton(whole, screen.signal);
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
  return tidy;
}

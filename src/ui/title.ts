import type { SaveSlotSummary, SaveSlotId } from '../contracts';
import { manageSlots, checkpointTime, slotName, type SlotMenu } from './slots';
import { difficultyField, type Difficulty } from './difficulty';
import landscape from '../../assets/textures/title-arches.webp?url';
import { fullScreenButton } from './full-screen';
import { menuAction } from './menu-icons';
import type { OfflineCopy } from './offline';
import { beating, type Drum } from './title-beat';
import './glass.css';
import './menus.css';
import './title.css';
import './motion.css';

export interface StartMenu extends SlotMenu {
  readonly difficulty?: Difficulty;
  /** The settings, over the title. `done` is called once they are shut again. */
  readonly settings?: (done: () => void) => void;
  /** The copy for playing without a connection, where the browser can keep one. */
  readonly offline?: OfflineCopy;
}

/** The first thing there is. Nothing of the game itself is loaded, or needed, for any of it. */
export function showTitle(
  root: HTMLElement,
  drum: Drum,
  checkpoint: SaveSlotSummary | undefined,
  /** Loads the game. It lies over the title from the start, which is taken away underneath. */
  play: (fresh: boolean) => void,
  backup: () => void,
  menu: StartMenu,
  active: SaveSlotId,
  switchSlot: (slot: SaveSlotId) => void,
  /** What has just been done to this save, if anything. */
  news: string | null = null,
  /** There is a save, and it cannot be read. */
  broken = false,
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
      <p class="title-offline"></p>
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
  const rest = beating(dialog, view, drum);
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
  const offline = dialog.querySelector<HTMLElement>('.title-offline');
  if (!actions || !rules || !status || !offline) throw new Error('Missing title elements');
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
  const launch = (fresh: boolean) => {
    if (busy) return;
    busy = true;
    dialog
      .querySelectorAll<HTMLButtonElement | HTMLSelectElement | HTMLInputElement>(
        '.title-content :is(button, select, input)',
      )
      .forEach((item) => (item.disabled = true));
    if (fresh) menu.difficulty?.begin(oneLife);
    play(fresh);
  };
  const begin = () => {
    if (!oneLife) {
      launch(true);
      return;
    }
    confirming = true;
    dialog.setAttribute('data-confirm', '');
    status.textContent =
      checkpoint || broken
        ? 'Replace progress in ' + slotName(active) + ' and play with permanent death?'
        : 'Start with permanent death?';
    actions.replaceChildren();
    button('Cancel', home).focus();
    button('Start with one life', () => {
      launch(true);
    }).classList.add('danger');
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
      button('Continue', () => {
        launch(false);
      });
    } else
      status.textContent = broken
        ? 'The save in ' + slotName(active) + ' cannot be read. Nothing in it has changed.'
        : slotName(active) + ' · Autosaves on this device';
    button('New game', checkpoint || broken ? confirm : begin);
    button('Manage saves', () => {
      manageSlots(dialog, menu, active, (id, saved, unreadable) => {
        switchSlot(id);
        news = null;
        broken = unreadable;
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
    menu.offline?.show(
      button('', () => undefined),
      offline,
    );
    screen.abort();
    screen = new AbortController();
    const whole = button('', () => undefined);
    fullScreenButton(whole, screen.signal);
    ask(!checkpoint && !broken);
    actions.querySelector('button')?.focus();
  };
  dialog.oncancel = (event) => {
    event.preventDefault();
    if (confirming && !busy) home();
  };
  dialog.onkeydown = (event) => {
    if (event.repeat && event.key === 'Enter') event.preventDefault();
  };
  root.append(dialog);
  home();
  dialog.showModal();
  return tidy;
}

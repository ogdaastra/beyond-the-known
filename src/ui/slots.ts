import type { SaveSlotId, SaveSlotSummary } from '../contracts';
import { follows, padKeys, shut } from '../core';
import './slots.css';

export interface SlotMenu {
  ids: readonly SaveSlotId[];
  preview(slot: SaveSlotId, applySettings?: boolean): Promise<SaveSlotSummary | undefined>;
  copy(source: SaveSlotId, target: SaveSlotId): Promise<void>;
  remove(slot: SaveSlotId): Promise<void>;
}

const activeKey = 'btk.activeSlot';
const labelKey = (id: SaveSlotId) => 'btk.slotName.' + id;

export function preferredSlot(slots: SlotMenu, fallback: SaveSlotId) {
  try {
    const id = localStorage.getItem(activeKey);
    return slots.ids.find((slot) => slot === id) ?? fallback;
  } catch {
    return fallback;
  }
}

export function slotName(id: SaveSlotId) {
  const number = 'Slot ' + id.slice(id.lastIndexOf('_') + 1);
  try {
    const name = localStorage.getItem(labelKey(id));
    if (name) return number + ' · ' + name;
  } catch {
    // Saving still works if only localStorage is unavailable.
  }
  return number;
}

export const savedAt = ({ updatedAt }: Pick<SaveSlotSummary, 'updatedAt'>) =>
  new Date(updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function playTime({ playtimeSeconds }: Pick<SaveSlotSummary, 'playtimeSeconds'>) {
  const minutes = Math.floor(playtimeSeconds / 60);
  const rest = `${String(minutes % 60)} min`;
  return minutes < 60 ? rest : `${String(Math.floor(minutes / 60))} h ${rest}`;
}

export function checkpointTime(saved: SaveSlotSummary) {
  return savedAt(saved) + ' · ' + playTime(saved) + (saved.oneLife ? ' · Permanent death' : '');
}

/** Only the title may switch slots. Autosave stays disabled until launch. */
export function manageSlots(
  parent: HTMLDialogElement,
  slots: SlotMenu,
  active: SaveSlotId,
  select: (id: SaveSlotId, checkpoint: SaveSlotSummary | undefined, broken: boolean) => void,
) {
  const modal = document.createElement('dialog');
  modal.className = 'slot-dialog';
  modal.setAttribute('aria-label', 'Local saves');
  const title = document.createElement('h2');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const body = document.createElement('div');
  modal.append(title, status, body, padKeys(['A', 'Choose'], ['B', 'Back']));
  parent.append(modal);
  // It has nothing on it before the saves have been read, and stays out of sight until then.
  modal.toggleAttribute('data-waiting', true);
  modal.showModal();
  const follow = follows(modal);
  let busy = false;
  let editing = false;
  const button = (container: HTMLElement, text: string, fn: () => void) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = text;
    item.onclick = fn;
    container.append(item);
    return item;
  };
  const run = (action: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    body.inert = true;
    void action()
      .catch(() => {
        title.textContent = 'Could not update saves';
        status.textContent =
          'Check storage or changes in other tabs, then reload to see current saves.';
        body.replaceChildren();
        button(body, 'Reload', () => {
          location.reload();
        });
      })
      .finally(() => {
        busy = false;
        body.inert = false;
        modal.removeAttribute('data-waiting');
        body.querySelector('button')?.focus();
      });
  };
  function use(id: SaveSlotId) {
    run(async () => {
      let checkpoint: SaveSlotSummary | undefined;
      let broken = false;
      try {
        checkpoint = await slots.preview(id);
      } catch {
        broken = true;
      }
      try {
        localStorage.setItem(activeKey, id);
      } catch {
        // The player can still select and use this slot for the current session.
      }
      shut(modal, () => {
        modal.remove();
      });
      select(id, checkpoint, broken);
    });
  }
  const back = () => {
    run(() => list());
  };
  const confirm = (heading: string, detail: string) => {
    follow();
    editing = true;
    title.textContent = heading;
    status.textContent = detail;
    body.replaceChildren();
    button(body, 'Cancel', back).focus();
  };
  function rename(id: SaveSlotId) {
    confirm('Rename slot', 'Choose a name for ' + slotName(id) + ' on this device.');
    const name = document.createElement('input');
    name.maxLength = 32;
    name.setAttribute('aria-label', 'Slot name');
    name.placeholder = 'Slot name';
    try {
      name.value = localStorage.getItem(labelKey(id)) ?? '';
    } catch {
      status.textContent = 'Local names are unavailable in this browser.';
      return;
    }
    body.prepend(name);
    const save = button(body, 'Save name', () => {
      try {
        localStorage.setItem(labelKey(id), name.value.trim());
        back();
      } catch {
        status.textContent = 'Could not store this name.';
      }
    });
    name.onkeydown = (event) => {
      if (event.key === 'Enter') save.click();
    };
    name.select();
    name.focus();
  }
  function copy(id: SaveSlotId, empty: SaveSlotId[]) {
    confirm(
      'Copy save',
      'Keep ' + slotName(id) + ' and copy its progress and settings to an empty slot.',
    );
    for (const target of empty) {
      button(body, 'Copy to ' + slotName(target), () => {
        run(async () => {
          await slots.copy(id, target);
          await list('Copied to ' + slotName(target) + '.');
        });
      });
    }
  }
  function erase(id: SaveSlotId) {
    confirm(
      'Delete save?',
      'Permanently erase progress and settings in ' + slotName(id) + ' on this device?',
    );
    button(body, 'Delete permanently', () => {
      run(async () => {
        await slots.remove(id);
        await list('Deleted the save in ' + slotName(id) + '.');
      });
    }).classList.add('danger');
  }
  async function list(message = 'Select a slot to continue or start a new game.') {
    const saves = new Map<SaveSlotId, SaveSlotSummary>();
    /** Something is in there that is no save of this game any more. */
    const broken = new Set<SaveSlotId>();
    const empty: SaveSlotId[] = [];
    for (const id of slots.ids) {
      try {
        const save = await slots.preview(id, false);
        if (save) saves.set(id, save);
        else empty.push(id);
      } catch {
        broken.add(id);
      }
    }
    follow();
    editing = false;
    title.textContent = 'Local saves';
    status.textContent = message;
    body.replaceChildren();
    for (const id of slots.ids) {
      const row = document.createElement('section');
      row.setAttribute('aria-label', slotName(id));
      row.toggleAttribute('data-selected', id === active);
      const heading = document.createElement('h3');
      heading.textContent = slotName(id);
      const save = saves.get(id);
      const detail = document.createElement('p');
      detail.textContent =
        (id === active ? 'Selected  ·  ' : '') +
        (save ? checkpointTime(save) : broken.has(id) ? 'Cannot be read' : 'Empty');
      const description = document.createElement('div');
      description.append(heading, detail);
      row.append(description);
      button(row, 'Use slot', () => {
        use(id);
      });
      button(row, 'Rename', () => {
        rename(id);
      });
      if (save) {
        const duplicate = button(row, 'Copy', () => {
          copy(id, empty);
        });
        duplicate.disabled = !empty.length || save.oneLife;
        if (save.oneLife) duplicate.title = 'A save with permanent death has no copies';
        else if (!empty.length) duplicate.title = 'Copy requires an empty slot';
      }
      if (save || broken.has(id))
        button(row, 'Delete', () => {
          erase(id);
        }).classList.add('danger');
      body.append(row);
    }
    button(body, 'Back to title', () => {
      use(active);
    });
  }
  modal.oncancel = (event) => {
    event.preventDefault();
    if (busy) return;
    if (editing) back();
    else use(active);
  };
  back();
}

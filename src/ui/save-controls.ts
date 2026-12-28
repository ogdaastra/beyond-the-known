import {
  SYSTEM_ORDER,
  type GameSystem,
  type Moment,
  type SaveSlotId,
  type SaveReason,
} from '../contracts';
import type { Launch } from './launch';
import { playTime, savedAt, slotName } from './slots';
import { readSaveFile, whyRefused } from './save-file';
import { showLastPage } from './last-page';
import { menuAction } from './menu-icons';
import './save-controls.css';

export function download(json: string, slot: SaveSlotId, suffix = ''): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `beyond-the-known-${slot}${suffix}.json`;
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(link.href);
  }, 1000);
}

export interface SaveSystem extends GameSystem {
  /** Loads or begins the game that was chosen on the title. Until then nothing is written. */
  begin(): Promise<void>;
  /** Writes what there is and goes back to the title. It stays, and says so, if that fails. */
  quit(): Promise<boolean>;
  /** What the game can go back to, the latest first. */
  moments(): Promise<readonly Moment[]>;
  /**
   * Goes back to a moment by loading the whole game again, so that nothing of a bug is left. False
   * if that failed, and then nothing has changed.
   */
  rewind(to: Moment): Promise<boolean>;
}

/** Seconds of play from one moment that is kept to the next. */
const MOMENT_EVERY = 15;

/** Told to the title of the game that comes up after a rewind. */
const REWOUND = 'btk.rewound';
export function rewound(): string | null {
  try {
    const said = sessionStorage.getItem(REWOUND);
    sessionStorage.removeItem(REWOUND);
    return said;
  } catch {
    return null;
  }
}

/** How long ago a moment was, as somebody would say it. */
export function longAgo(seconds: number): string {
  if (seconds < 55) return `${String(Math.max(1, Math.round(seconds)))} seconds`;
  const minutes = Math.max(1, Math.floor(seconds / 60));
  return minutes === 1 ? '1 minute' : `${String(minutes)} minutes`;
}

/** A game that was chosen on the title, and the parts of it that only the game itself can do. */
export interface Start extends Pick<Launch, 'slot' | 'fresh'> {
  /** Puts a new game into the slot. */
  restart(slot: SaveSlotId): Promise<void>;
}

/** What lies beside a save, and has to go into a file with it. */
export interface SaveFiles {
  pack(json: string): Promise<string>;
  unpack(data: object): Promise<object>;
}

/** One active slot per session. Restore before enabling any automatic writes. */
export function createSaveSystem(
  root: HTMLElement,
  fallback: SaveSlotId,
  start?: Start,
  files: SaveFiles = {
    pack: (json) => Promise.resolve(json),
    unpack: (data) => Promise.resolve(data),
  },
): SaveSystem {
  const slot = start?.slot ?? fallback;
  const panel = document.createElement('details');
  panel.className = 'save-controls';
  const heading = document.createElement('summary');
  const headingText = document.createElement('span');
  headingText.textContent = 'Saves';
  heading.title = 'Saves';
  heading.append(headingText);
  menuAction(heading);
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  const save = document.createElement('button');
  save.textContent = 'Save now';
  const exportFile = document.createElement('button');
  exportFile.textContent = 'Export save';
  const importFile = document.createElement('button');
  importFile.textContent = 'Import save';
  const previous = document.createElement('button');
  previous.textContent = 'Download previous save';
  previous.hidden = true;
  const details = document.createElement('p');
  details.className = 'save-details';
  details.hidden = true;
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.hidden = true;
  picker.setAttribute('aria-label', 'Save file');
  panel.append(heading, message, details, save, exportFile, importFile, previous, picker);
  const stop = new AbortController();
  let dispose = () => {};
  let begin = () => Promise.resolve();
  let quit = () => Promise.resolve(false);
  let moments: SaveSystem['moments'] = () => Promise.resolve([]);
  let rewind: SaveSystem['rewind'] = () => Promise.resolve(false);

  return {
    begin: () => begin(),
    quit: () => quit(),
    moments: () => moments(),
    rewind: (to) => rewind(to),
    id: 'saves',
    order: SYSTEM_ORDER.ui,
    async init(services) {
      const { bus, clock, persistence } = services;
      root.append(panel);
      let enabled = false;
      let importing = false;
      let backupFile: string | undefined;
      previous.onclick = () => {
        if (!backupFile) return;
        void files.pack(backupFile).then((json) => {
          download(json, slot, '-previous');
        });
      };
      const describe = () => {
        if (!panel.open) return;
        void persistence
          .list()
          .then((entries) => {
            const current = entries.find((entry) => entry.slot === slot);
            details.hidden = !current;
            if (!current) return;
            details.textContent =
              (start ? slotName(slot) + ' · ' : '') +
              `Saved ${savedAt(current)} · Play time ${playTime(current)}` +
              (current.oneLife ? ' · Permanent death' : '') +
              (backupFile ? ' · Previous save available until reload.' : '');
          })
          .catch(() => {
            details.hidden = true;
          });
      };
      panel.ontoggle = describe;
      const warn = (text: string) => {
        message.textContent = text;
        panel.setAttribute('data-warning', '');
        headingText.textContent = 'Saves · Attention';
        bus.emit('ui:notification', { kind: 'alert', text });
      };
      const report = (text: string) => {
        panel.removeAttribute('data-warning');
        headingText.textContent = 'Saves';
        message.textContent = text;
        describe();
      };
      begin = async () => {
        if (start?.fresh) await start.restart(slot);
        const restored = !start?.fresh && (await persistence.load(slot));
        report(restored ? 'Local save restored.' : 'Autosaves every two minutes on this device.');
        enabled = true;
      };
      // A game from the title begins once all of it is there. Its loading screen says if it cannot.
      if (!start) {
        try {
          await begin();
        } catch {
          save.disabled = true;
          warn('Cannot restore. Autosave is off. Try exporting before importing a replacement.');
        }
      }

      const saved = 'Saved on this device.';
      let writing = 0;
      const request = (reason: SaveReason) => {
        if (!enabled || importing) return;
        writing++;
        // Never claim to be saved while a newer change is still on its way to the disk.
        if (message.textContent === saved) message.textContent = 'Saving…';
        void persistence.save(slot, reason).then(
          () => {
            if (--writing === 0) report(saved);
          },
          () => {
            writing--;
            warn('Save failed. Check storage and other open game tabs.');
          },
        );
      };
      quit = async () => {
        try {
          if (enabled) await persistence.save(slot, 'manual');
        } catch {
          warn('Save failed, so the game stays open. Check storage and other open game tabs.');
          return false;
        }
        location.reload();
        return true;
      };
      moments = () => (enabled ? persistence.moments(slot) : Promise.resolve([]));
      rewind = async (to) => {
        if (!enabled || importing) return false;
        // From here on nothing may write over the moment that takes the place of the save.
        enabled = false;
        try {
          const reached = await persistence.rewind(slot, to);
          const ago = longAgo(clock.elapsed - reached);
          try {
            sessionStorage.setItem(REWOUND, to.undo ? 'Rewind undone' : `Rewound ${ago}`);
          } catch {
            // Only the words on the title are lost.
          }
        } catch {
          enabled = true;
          return false;
        }
        location.reload();
        return true;
      };
      let remembered = -Infinity;
      const remember = () => {
        // A save that is loaded can lie before the last of them.
        if (!enabled || importing || clock.paused) return;
        if (Math.abs(clock.elapsed - remembered) < MOMENT_EVERY) return;
        remembered = clock.elapsed;
        // Somebody whose storage is full hears about it from the save.
        persistence.remember(slot).catch(() => undefined);
      };
      const memory = window.setInterval(() => {
        // Between two pictures, and not in the middle of one.
        if ('requestIdleCallback' in window) requestIdleCallback(remember, { timeout: 2000 });
        else remember();
      }, 1000);
      const off = bus.on('save:requested', ({ reason }) => {
        request(reason);
      });
      const timer = window.setInterval(() => {
        if (!clock.paused) request('auto');
      }, 120_000);
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) request('auto');
        },
        { signal: stop.signal },
      );
      const over = bus.on('survival:ended', ({ words }) => {
        // Before anything else: closing the game now must not bring them back.
        const kept = enabled;
        enabled = false;
        save.disabled = importFile.disabled = exportFile.disabled = true;
        const erased = kept
          ? persistence.remove(slot).then(
              () => true,
              () => false,
            )
          : Promise.resolve(false);
        void showLastPage(root, services, words, erased);
      });
      dispose = () => {
        off();
        over();
        window.clearInterval(timer);
        window.clearInterval(memory);
        stop.abort();
      };

      save.onclick = () => {
        request('manual');
      };
      exportFile.onclick = () => {
        void persistence
          .exportSlot(slot)
          .then((json) => files.pack(json))
          .then((json) => {
            download(json, slot);
          })
          .catch(() => {
            warn('No readable save. Save before exporting.');
          });
      };
      importFile.onclick = () => {
        picker.click();
      };
      picker.onchange = async () => {
        const file = picker.files?.[0];
        picker.value = '';
        if (
          !file ||
          !window.confirm(
            `Replace ${start ? 'progress in ' + slotName(slot) : 'local progress'} with this file? Export first to keep a backup.`,
          )
        )
          return;
        importing = true;
        save.disabled = importFile.disabled = exportFile.disabled = true;
        try {
          const data = readSaveFile(await file.text(), slot);
          // A provider can still throw during restore even after its parser succeeds.
          const backup =
            enabled && (await persistence.list()).some((entry) => entry.slot === slot)
              ? await persistence.exportSlot(slot)
              : undefined;
          await persistence.importSave(JSON.stringify(await files.unpack(data)));
          const wasEnabled = enabled;
          enabled = false;
          try {
            if (!(await persistence.load(slot))) throw new Error('Cannot restore');
          } catch (error) {
            if (backup !== undefined) await persistence.importSave(backup);
            else if (wasEnabled) await persistence.remove(slot);
            enabled = wasEnabled;
            throw error;
          }
          enabled = true;
          backupFile = backup;
          previous.hidden = !backupFile;
          report('Save imported and restored.');
        } catch (error) {
          console.error('Import failed', error);
          warn(
            `Import failed. ${whyRefused(error)} ${enabled ? 'Local save unchanged.' : 'Autosave is off.'}`,
          );
        } finally {
          importing = false;
          save.disabled = !enabled;
          importFile.disabled = exportFile.disabled = false;
        }
      };
    },
    dispose() {
      dispose();
      panel.remove();
    },
  };
}

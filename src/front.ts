/**
 * The title and nothing else. It is a small page of its own that has to be there at once, so it may
 * import only what it shows. The game is a file fifty times as large, and is asked for once somebody
 * has chosen what to play.
 */
import { saveSlotId, type GameEventMap, type SaveSlotId, type SurvivalMode } from './contracts';
import { SimulationClock, TypedEventBus } from './core';
import { IndexedPictures, packPictures } from './persistence/pictures';
import { Persistence } from './persistence/persistence';
import { BrowserInput } from './player/browser-input';
import { createDrum } from './ui/drum';
import { coverUp, prepareCover } from './ui/loading/cover';
import type { Launch } from './ui/launch';
import { fetchGame } from './ui/game-files';
import { OfflineCopy } from './ui/offline';
import { PadMenus } from './ui/pad-menu';
import { download, rewound } from './ui/save-controls';
import { Settings } from './ui/settings';
import { preferredSlot } from './ui/slots';
import { showTitle, type StartMenu } from './ui/title';

const VERSION = `${__APP_VERSION__}+${__APP_COMMIT__}`;
const SLOTS = ['main_slot_1', 'main_slot_2', 'main_slot_3'].map((id) => saveSlotId(id));

export async function openTitle(
  canvas: HTMLCanvasElement,
  root: HTMLElement,
  play: (launch: Launch) => void,
): Promise<void> {
  const bus = new TypedEventBus<GameEventMap>();
  const clock = new SimulationClock();
  clock.setPaused(true);
  const padMenus = new PadMenus(root);
  const input = new BrowserInput(canvas, clock, {
    menu: padMenus,
    changed: (device) => {
      document.documentElement.dataset['device'] = device;
      bus.emit('input:device-changed', { device });
    },
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const debug = new URLSearchParams(location.search).has('debug');
  let hear = (_level: number) => {};
  const settings = new Settings(
    input,
    reduced,
    (level) => {
      hear(level);
    },
    'medium',
    debug,
  );
  const keeper = settings.provider(() => {
    settings.dress(root);
  });
  settings.dress(root);
  const persistence = new Persistence({ bus, clock, gameVersion: VERSION });
  persistence.register(keeper);
  const drum = createDrum(() => settings.values.volume / 100);

  let slot: SaveSlotId = SLOTS[0] ?? saveSlotId('main_slot_1');
  const rules = { mode: 'expedition' as SurvivalMode, oneLife: false };
  const difficulty = {
    current: () => rules.mode,
    choose: (mode: SurvivalMode) => {
      rules.mode = mode;
    },
    oneLife: () => rules.oneLife,
    begin: (oneLife: boolean) => {
      rules.oneLife = oneLife;
    },
  };
  /** The settings of the game itself, with its sound to try them on. They come when they are asked for. */
  let options: Promise<Awaited<ReturnType<typeof load>>> | null = null;
  const load = async () => {
    const { titleSettings } = await import('./title-settings');
    const page = await titleSettings({ root, settings, version: VERSION, bus, clock, difficulty });
    hear = page.hear;
    return page;
  };
  const offline = OfflineCopy.possible ? new OfflineCopy() : undefined;
  const menu: StartMenu = {
    ...(offline && { offline }),
    ids: SLOTS,
    preview: (id, apply) => persistence.preview(id, apply),
    copy: (from, to) => persistence.copyToEmpty(from, to),
    remove: (id) => persistence.remove(id),
    difficulty,
    settings: (done) => {
      options ??= load();
      options.then(
        (page) => {
          page.show(done);
        },
        () => {
          options = null;
          done();
        },
      );
    },
  };
  slot = preferredSlot(menu, slot);
  let broken = false;
  let chosen = false;
  const saved = await persistence.preview(slot).catch(() => {
    broken = true;
    return undefined;
  });

  const close = showTitle(
    root,
    drum,
    saved,
    (fresh) => {
      chosen = true;
      offline?.stop();
      const cover = coverUp(root, { volume: settings.values.volume / 100, fresh });
      fetchGame();
      const launch: Launch = {
        slot,
        fresh,
        seen: persistence.seen(slot),
        settings: keeper.capture(),
        early: settings.early,
        ...rules,
        cover,
      };
      // Everything of the title goes before the game puts its own in the same places.
      input.dispose();
      padMenus.dispose();
      drum.dispose();
      void options?.then((page) => {
        page.dispose();
      });
      void cover.closed.then(close);
      void cover.up.then(() => {
        play(launch);
      });
    },
    () => {
      void persistence
        .exportSlot(slot)
        .then((json) => packPictures(new IndexedPictures(), json))
        .then((json) =>
          packPictures(new IndexedPictures('beyond-the-known-photo-sounds'), json, 'sounds'),
        )
        .then((json) => {
          download(json, slot);
        });
    },
    menu,
    slot,
    (id) => {
      slot = id;
    },
    rewound(),
    broken,
  );
  document.getElementById('first')?.remove();
  // Everything after this is for later, and nobody should notice it.
  whenIdle(() => {
    // Whoever was quicker than that has a cover already, and nobody would clear a second away.
    if (chosen) return;
    prepareCover(root);
    if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) fetchGame();
    offline?.resume().catch((error: unknown) => {
      console.info('[offline] no copy', error);
    });
  });
}

/** Once the title has been drawn and nothing else is going on. Not every browser can tell when. */
function whenIdle(then: () => void): void {
  requestAnimationFrame(() => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(then, { timeout: 1500 });
    else setTimeout(then, 300);
  });
}

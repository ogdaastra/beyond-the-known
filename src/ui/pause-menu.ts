import {
  audioCueId,
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type GameSystem,
  type InputAction,
} from '../contracts';
import type { recordedChapters } from './chapters';
import { journalPages, renderJournal } from './journal';
import { createControlHints } from './control-hints';
import { difficultyField, type Difficulty } from './difficulty';
import { Layers } from './layers';
import type { Preferences, Settings } from './settings';
import { icon, menuAction } from './menu-icons';
import './pause-menu.css';

const labels: Record<InputAction, string> = {
  move_forward: 'Move forward',
  move_back: 'Move back',
  move_left: 'Move left',
  move_right: 'Move right',
  jump: 'Jump and climb',
  sprint: 'Sprint / drive throttle',
  crouch: 'Crouch',
  swim_up: 'Swim up',
  swim_down: 'Swim down',
  interact: 'Interact',
  scan: 'Scan',
  use_equipment: 'Use equipment',
  journal: 'Journal',
  inventory: 'Pack',
  lamp: 'Lamp',
  quick_use: 'Use a supply',
  recharge: 'Fit power cell',
  build: 'Build',
  quiet: 'Quiet motors',
  outside_view: 'See your vehicle from outside',
  horn: 'Sound the horn',
  glance: 'Check your wrist',
  pause: 'Pause',
  debug_menu: 'Debug menu',
};

/** A dialog of somebody else's that has room for this menu at its side. */
export interface MenuFrame {
  readonly dialog: HTMLDialogElement;
  /** Always in view, for the menu itself. */
  readonly rail: HTMLElement;
  /** In view while one of the menu's pages is open. */
  readonly page: HTMLElement;
  /** Open, with the game going on behind it. */
  readonly live: boolean;
  /**
   * Open it, and with `stop` stop the game. False when it cannot. `released` is a pointer lost just
   * before.
   */
  call(released: boolean, stop: boolean): boolean;
  /** Stop the game behind it. */
  stop(): void;
  close(): void;
  watch(watcher: { opened(): void; closed(): void; turned(): void }): void;
}

export function createPauseMenu(
  root: HTMLElement,
  settings: Settings,
  version: string,
  story?: {
    playOpening: () => void;
    chapters: () => ReturnType<typeof recordedChapters>;
    difficulty?: Difficulty;
  },
  /** Asked for once, when the game starts. Without one the menu has a dialog of its own. */
  within: () => MenuFrame | undefined = () => undefined,
): GameSystem {
  const offerHints = !!story;
  const opener = document.createElement('button');
  opener.className = 'pause-open';
  opener.append(icon('pause'));
  opener.title = 'Pause';
  opener.dataset['gameInput'] = '';
  opener.setAttribute('aria-label', 'Pause');
  opener.setAttribute('aria-haspopup', 'dialog');
  let dialog = document.createElement('dialog');
  dialog.className = 'pause-menu';
  let layers = new Layers(dialog);
  const controller = new AbortController();
  const signal = controller.signal;
  const home = document.createElement('section');
  home.className = 'pause-home';
  const options = document.createElement('section');
  const groups = document.createElement('div');
  groups.className = 'setting-groups';
  const keys = document.createElement('section');
  const journal = document.createElement('section');
  const pages = document.createElement('div');
  pages.className = 'journal-pages';
  const views = [home, options, keys, journal];

  function button(text: string, run: () => void): HTMLButtonElement {
    const control = document.createElement('button');
    control.textContent = text;
    control.onclick = run;
    return control;
  }

  function title(view: HTMLElement, name: string, id: string): void {
    const heading = document.createElement('h2');
    heading.textContent = name;
    heading.id = id;
    view.append(heading);
    view.hidden = true;
  }

  title(home, 'Paused', 'pause-title');
  title(options, 'Settings', 'settings-title');
  options.append(groups);
  title(keys, 'Key bindings', 'keys-title');
  title(journal, 'Journal', 'journal-title');
  const feedback = document.createElement('div');
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('aria-atomic', 'true');
  journal.append(feedback, pages);
  const brand = document.createElement('div');
  brand.className = 'menu-brand';
  brand.textContent = 'Beyond the Known';
  const instructions = document.createElement('p');
  instructions.setAttribute('role', 'status');
  const rows = document.createElement('div');
  const controls = new Map<InputAction, HTMLElement>();
  let capture: { action: InputAction; index: number } | undefined;
  let previouslyPaused = false;
  let relock = false;
  let saves: HTMLDetailsElement | null = null;
  const refreshers: (() => void)[] = [];
  let finish = () => {};
  let closeJournal = () => {};
  /** Put away whatever page is open, for another one or for none. */
  let leave = () => {};

  return {
    id: 'pause-menu',
    order: SYSTEM_ORDER.ui,
    init(services) {
      const { input, bus, clock, persistence } = services;
      const frame = within();
      if (frame) {
        ({ dialog } = frame);
        layers = new Layers(dialog, frame.page);
        home.hidden = false;
        // What it is called is what it does. Beside a pack it is only one of the menus.
        const heading = home.querySelector('h2');
        heading?.setAttribute('aria-label', 'Paused');
        if (heading) heading.textContent = 'Menu';
        frame.rail.append(home);
        frame.page.append(options, keys, journal);
      } else dialog.append(brand, ...views);
      /** Opened for one page, which is then all that there is to go back to. */
      let direct = false;
      let called = false;
      const refresh = () => {
        settings.apply(services, root);
        for (const update of refreshers) update();
        for (const [action, row] of controls) {
          const codes = input.bindings()[action];
          if (row.childElementCount !== codes.length) {
            row.replaceChildren(labels[action]);
            codes.forEach((_, index) => {
              const control = button('', () => {
                cancelCapture();
                capture = { action, index };
                control.textContent = 'Press a key…';
                instructions.textContent = `New key for ${labels[action]}. Escape cancels.`;
              });
              row.append(control);
            });
          }
          row.querySelectorAll('button').forEach((control, index) => {
            const code = codes[index] ?? '';
            control.textContent = code
              .replace(/^Key(?=[A-Z]$)|^Digit(?=[0-9]$)/, '')
              .replace(/^(Shift|Control|Alt)(Left|Right)$/, '$2 $1')
              .replace(/^Arrow(Up|Down|Left|Right)$/, '$1');
            control.title = code;
            control.setAttribute('aria-label', `${labels[action]}: ${code}`);
          });
        }
      };
      const changed = () => {
        refresh();
        bus.emit('save:requested', { reason: 'auto' });
      };
      const field = (
        key: Exclude<keyof Preferences, 'preset'>,
        label: string,
        min = 0,
        max = 1,
        step = 1,
        unit = '',
      ) => {
        const row = document.createElement('label');
        const name = document.createElement('span');
        name.textContent = label;
        const control = document.createElement('input');
        control.setAttribute('aria-label', label);
        control.name = key;
        const reading = document.createElement('span');
        reading.className = 'reading';
        const numeric = typeof settings.values[key] === 'number';
        control.type = numeric ? 'range' : 'checkbox';
        if (numeric) {
          control.min = String(min);
          control.max = String(max);
          control.step = String(step);
        }
        const update = () => {
          const value = settings.values[key];
          if (typeof value === 'number') {
            control.value = String(value);
            control.style.setProperty('--fill', String(((value - min) / (max - min)) * 100) + '%');
            reading.textContent = String(value) + unit;
            control.setAttribute('aria-valuetext', reading.textContent);
          } else control.checked = value;
        };
        refreshers.push(update);
        control.oninput = () => {
          settings.values = {
            ...settings.values,
            [key]: numeric ? control.valueAsNumber : control.checked,
          };
          settings.apply(services, root);
          update();
        };
        control.onchange = changed;
        row.append(name, control);
        if (numeric) row.append(reading);
        currentGroup.append(row);
        return control;
      };
      function cancelCapture() {
        capture = undefined;
        instructions.textContent = 'Select an action, then press a key. Escape cancels.';
        refresh();
      }
      function back() {
        if (capture) {
          cancelCapture();
          return;
        }
        if (frame && layers.depth < (direct ? 2 : 1)) {
          frame.close();
          return;
        }
        closeJournal();
        layers.back();
        placeGoal();
        if (!dialog.open) finish();
      }
      const resume = button('', () => {
        if (frame?.live) {
          frame.stop();
          dress();
        } else if (frame) frame.close();
        else back();
      });
      const verb = document.createElement('span');
      verb.textContent = 'Resume';
      resume.append(verb);
      resume.setAttribute('data-focus', '');
      const configure = button('Settings', () => {
        // The title screen or another save may have changed what this page shows.
        for (const update of refreshers) update();
        if (frame) leave();
        layers.push(options, configure);
      });
      const bindings = button('Key bindings', () => {
        if (frame) leave();
        layers.push(keys, bindings);
      });
      // Keep the live region mounted while successful submissions rebuild the pages.
      const offAttempt = bus.on('discovery:connection-attempted', ({ insight }) => {
        if (journal.hidden) return;
        feedback.textContent = insight ? 'New insight recorded.' : 'Selection cleared.';
      });
      signal.addEventListener('abort', offAttempt, { once: true });
      pages.addEventListener(
        'change',
        () => {
          feedback.textContent = '';
        },
        { signal },
      );

      const goal = root.querySelector<HTMLElement>(':scope > .route-goal');
      // A single live question follows the journal, also shown in the field on request.
      function placeGoal() {
        if (!goal) return;
        if (settings.values.showGoal && journal.hidden) {
          if (goal.parentElement !== root) root.append(goal);
        } else if (goal.parentElement !== journal) journal.insertBefore(goal, feedback);
      }
      function showJournal(trigger: HTMLButtonElement) {
        feedback.textContent = '';
        function refresh() {
          renderJournal(
            pages,
            journalPages(services.content, services.discovery),
            (ids) => {
              if (!services.discovery.proposeConnection(ids)) return false;
              bus.emit('save:requested', { reason: 'checkpoint' });
              refresh();
              return true;
            },
            story?.chapters(),
            settings.values.commentary,
          );
        }
        refresh();
        layers.push(journal, trigger);
        placeGoal();
        bus.emit('journal:opened', {});
      }
      closeJournal = () => {
        if (!journal.hidden) bus.emit('journal:closed', {});
      };
      const browse = button('Journal', () => {
        if (frame) leave();
        showJournal(browse);
      });
      const close = button('Back', back);
      close.className = 'menu-back';
      close.setAttribute('data-focus', '');
      close.prepend(icon('back'));
      journal.prepend(close);
      const context = document.createElement('p');
      context.className = 'pause-context';
      const build = document.createElement('span');
      build.textContent = 'Build ' + version;
      const look = document.createElement('span');
      context.append(look, build);
      menuAction(resume, 'play', true);
      menuAction(configure, 'settings');
      menuAction(bindings, 'keys');
      menuAction(browse, 'journal');
      home.append(resume, browse, configure, bindings);
      if (story) {
        const replay = button('Replay opening', story.playOpening);
        menuAction(replay, 'replay');
        home.append(replay);
      }
      home.append(context);
      function group(name: string) {
        const heading = document.createElement('h3');
        heading.textContent = name;
        const block = document.createElement('div');
        block.append(heading);
        groups.append(block);
        return block;
      }
      let currentGroup = group('View and movement');
      if (offerHints) {
        const hints = createControlHints(input, () => {
          settings.values.controlHints = false;
          changed();
        });
        root.append(hints.panel);
        signal.addEventListener(
          'abort',
          () => {
            hints.panel.remove();
          },
          { once: true },
        );
        refreshers.push(() => {
          hints.refresh(settings.values.controlHints);
        });
        field('controlHints', 'Control hints');
        if (goal) {
          refreshers.push(placeGoal);
          field('showGoal', 'Show investigation during play');
        }
      }
      field('commentary', 'Captions and notices during play');
      field('sensitivity', 'Mouse sensitivity', 0.1, 3, 0.1, '×');
      field('invertY', 'Invert vertical look');
      currentGroup = group('Graphics');
      const graphics = document.createElement('label');
      const label = document.createElement('span');
      label.textContent = 'Graphics preset';
      const preset = document.createElement('select');
      preset.name = 'preset';
      const detail = document.createElement('p');
      detail.className = 'graphics-detail';
      detail.id = 'graphics-detail';
      detail.setAttribute('role', 'status');
      preset.setAttribute('aria-describedby', detail.id);
      const descriptions = {
        low: 'Less detail and softer edges for slower computers.',
        medium: 'Balanced detail and distance for everyday play.',
        high: 'More distant scenery, with a higher graphics load.',
      };
      for (const name of ['low', 'medium', 'high'] as const) {
        const item = new Option(name.charAt(0).toUpperCase() + name.slice(1), name);
        preset.add(item);
      }
      preset.onchange = () => {
        const next = preset.value;
        if (next !== 'low' && next !== 'medium' && next !== 'high') return;
        settings.values.preset = next;
        changed();
      };
      refreshers.push(() => {
        const key = settings.values.preset;
        preset.value = key;
        const { resolutionScale, viewDistance } = QUALITY_PRESETS[key];
        const summary =
          'Resolution scale ' +
          String(Math.round(resolutionScale * 100)) +
          '% · View distance up to ' +
          viewDistance.toLocaleString() +
          ' m';
        detail.textContent = summary + '. ' + descriptions[key];
      });
      graphics.append(label, preset);
      currentGroup.append(graphics, detail);
      const fov = field('fov', 'Field of view', 50, 100, 1, '°');
      const guide = document.createElement('p');
      guide.className = 'graphics-detail';
      guide.id = 'view-guide';
      guide.textContent = 'A wider view shows more on both sides.';
      fov.setAttribute('aria-describedby', guide.id);
      currentGroup.append(guide);
      field('brightNights', 'Brighter nights and storms');
      if (story?.difficulty) {
        const { current, choose } = story.difficulty;
        currentGroup = group('Survival');
        const { row, words, refresh } = difficultyField(
          {
            current,
            choose: (mode) => {
              choose(mode);
              changed();
            },
          },
          'difficulty-words',
        );
        words.classList.add('graphics-detail');
        refreshers.push(refresh);
        currentGroup.append(row, words);
      }
      currentGroup = group('Reading and motion');
      field('reducedMotion', 'Reduce motion');
      field('textScale', 'Text size', 100, 150, 5, '%');
      currentGroup = group('Audio');
      field('volume', 'Master volume', 0, 100, 1, '%');
      if (story) {
        field('music', 'Music volume', 0, 100, 1, '%');
        currentGroup.append(
          button('Preview music', () => {
            services.audio.play(audioCueId('score_sample'));
          }),
        );
      }
      options.append(
        button('Reset settings', () => {
          settings.values = { ...settings.defaults };
          changed();
        }),
      );
      rows.className = 'bindings';
      keys.append(instructions, rows);
      for (const action of settings.actions) {
        const row = document.createElement('div');
        row.className = 'binding';
        controls.set(action, row);
        rows.append(row);
      }
      keys.append(
        button('Reset bindings', () => {
          settings.resetBindings();
          cancelCapture();
          changed();
        }),
      );
      cancelCapture();
      for (const view of [options, keys]) {
        const close = button('Back', back);
        close.className = 'menu-back';
        close.prepend(icon('back'));
        view.prepend(close);
        view.querySelector('input, .binding button')?.setAttribute('data-focus', '');
      }
      persistence.register(settings.provider(refresh));
      root.append(opener);
      if (!frame) root.append(dialog);

      function dress() {
        const live = !!frame?.live;
        verb.textContent = live ? 'Pause the game' : 'Resume';
        resume.querySelector('.menu-icon')?.replaceWith(icon(live ? 'pause' : 'play'));
        home.querySelector('h2')?.setAttribute('aria-label', live ? 'Menu' : 'Paused');
        look.textContent = live
          ? dialog.hasAttribute('data-walk')
            ? 'You can still move.'
            : 'The game goes on.'
          : relock
            ? 'Resuming will return to mouse look.'
            : 'Click the view after resuming to look around.';
        look.hidden = !offerHints;
        saves ??= root.querySelector<HTMLDetailsElement>(':scope > .save-controls');
        if (saves) home.insertBefore(saves, context);
      }
      function undress() {
        if (!saves) return;
        saves.open = false;
        root.append(saves);
        saves = null;
      }
      function open(withJournal = false, releasedPointer = false) {
        if (dialog.open || root.querySelector('dialog[open]')) return;
        relock = input.pointerLocked || releasedPointer;
        if (frame) {
          // The journal is a page like the pack, and has a key like it. The game only waits for
          // somebody who asks for that.
          if (!frame.call(releasedPointer, !withJournal)) return;
          dress();
          called = true;
          direct = withJournal;
          dialog.setAttribute('aria-labelledby', 'pause-title');
          if (withJournal) showJournal(browse);
          else resume.focus();
          return;
        }
        previouslyPaused = clock.paused;
        dress();
        if (document.pointerLockElement) document.exitPointerLock();
        if (!previouslyPaused) {
          clock.setPaused(true);
          bus.emit('engine:paused', { paused: true });
        }
        if (withJournal) showJournal(opener);
        else layers.push(home, opener);
      }
      finish = () => {
        undress();
        if (!previouslyPaused) {
          clock.setPaused(false);
          bus.emit('engine:paused', { paused: false });
        }
        if (relock) input.requestPointerLock();
      };
      leave = () => {
        if (capture) cancelCapture();
        closeJournal();
        layers.clear();
        placeGoal();
        direct = false;
      };
      frame?.watch({
        opened() {
          relock ||= input.pointerLocked;
          dress();
        },
        closed() {
          leave();
          undress();
          relock = false;
          if (called) opener.focus();
          called = false;
        },
        turned: leave,
      });
      let wasLocked = input.pointerLocked;
      root.toggleAttribute('data-mouse-look', wasLocked);
      document.addEventListener(
        'pointerlockchange',
        () => {
          const locked = input.pointerLocked;
          root.toggleAttribute('data-mouse-look', locked);
          if (wasLocked && !locked && !dialog.open) {
            open(false, true);
          }
          wasLocked = locked;
        },
        { signal },
      );
      opener.onclick = () => {
        open();
      };
      dialog.addEventListener(
        'cancel',
        (event) => {
          // A file chooser on one of the pages can be cancelled as well.
          if (event.target !== dialog) return;
          event.preventDefault();
          event.stopImmediatePropagation();
          back();
        },
        { capture: true, signal },
      );
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.isComposing || event.altKey || event.metaKey) return;
          if (
            (!dialog.open && clock.paused) ||
            (event.target instanceof Element && event.target.closest('.opening'))
          )
            return;
          // Another dialog, such as that of a fabricator, has its keys to itself.
          const other = event.target instanceof Element && event.target.closest('dialog[open]');
          if (other && other !== dialog) return;
          const escape = event.code === 'Escape';
          const pause = escape || input.bindings().pause.includes(event.code);
          // Keep native Tab navigation outside pointer lock and inside the dialog.
          const journalKey =
            !event.ctrlKey &&
            input.bindings().journal.includes(event.code) &&
            (event.code !== 'Tab' || input.pointerLocked);
          if (!capture && !pause) {
            if (!journalKey || (dialog.open && journal.hidden)) return;
            if (
              !dialog.open &&
              event.target !== document.body &&
              event.target !== opener &&
              !(event.target instanceof HTMLCanvasElement)
            )
              return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (!event.repeat) {
              if (dialog.open) back();
              else open(true);
            }
            return;
          }
          event.preventDefault();
          event.stopImmediatePropagation();
          if (event.repeat) return;
          if (capture) {
            if (escape) {
              cancelCapture();
              return;
            }
            const { action, index } = capture;
            if (
              !event.code ||
              event.code === 'Unidentified' ||
              event.code === 'F3' ||
              (action === 'pause' &&
                ['Enter', 'NumpadEnter', 'Tab', 'Space'].includes(event.code)) ||
              (action !== 'pause' && pause) ||
              (action === 'pause' &&
                settings.actions.some(
                  (a) => a !== 'pause' && input.bindings()[a].includes(event.code),
                ))
            ) {
              instructions.textContent =
                'That key is reserved. Choose another key or press Escape.';
              return;
            }
            const codes = [...input.bindings()[action]];
            if (codes.some((code, i) => i !== index && code === event.code)) {
              instructions.textContent =
                'Already assigned to this action. Choose another key or press Escape.';
              return;
            }
            const conflict = settings.actions.find(
              (other) => other !== action && input.bindings()[other].includes(event.code),
            );
            if (
              conflict &&
              !window.confirm(
                `Also use ${event.code} for ${labels[action]}? It is bound to ${labels[conflict]}.`,
              )
            ) {
              cancelCapture();
              return;
            }
            codes[index] = event.code;
            input.rebind(action, codes);
            cancelCapture();
            changed();
          } else if (dialog.open) back();
          else open();
        },
        { capture: true, signal },
      );
      if (!frame)
        dialog.onkeydown = (event) => {
          event.stopPropagation();
        };
    },
    dispose() {
      controller.abort();
      root.removeAttribute('data-mouse-look');
      // One that stands in somebody else's dialog is shut along with it.
      if (dialog.className === 'pause-menu') {
        if (dialog.open) {
          relock = false;
          closeJournal();
          dialog.close();
          finish();
        }
        dialog.remove();
      }
      opener.remove();
    },
  };
}

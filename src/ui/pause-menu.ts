import {
  audioCueId,
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type GameSystem,
  type InputAction,
} from '../contracts';
import { codeName, onPad, shut } from '../core';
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
  journal: 'Findings',
  inventory: 'Pack',
  lamp: 'Lamp',
  quick_use: 'Use a supply',
  recharge: 'Fit power cell',
  build: 'Habitat builder',
  quiet: 'Quiet motors',
  outside_view: 'See your vehicle from outside',
  horn: 'Sound the horn',
  glance: 'Check your wrist',
  pause: 'Pause',
  debug_menu: 'Debug menu',
};

/** What stops the game: its settings, its keys and its saves. Nothing of the explorer's is in it. */
export function createPauseMenu(
  root: HTMLElement,
  settings: Settings,
  version: string,
  story?: {
    playOpening: () => void;
    difficulty?: Difficulty;
  },
): GameSystem {
  const offerHints = !!story;
  const opener = document.createElement('button');
  opener.className = 'pause-open';
  opener.append(icon('pause'));
  opener.title = 'Pause';
  opener.dataset['gameInput'] = '';
  opener.setAttribute('aria-label', 'Pause');
  opener.setAttribute('aria-haspopup', 'dialog');
  const dialog = document.createElement('dialog');
  dialog.className = 'pause-menu';
  const rail = document.createElement('div');
  rail.className = 'pause-rail';
  const page = document.createElement('div');
  page.className = 'pause-page';
  page.hidden = true;
  const layers = new Layers(dialog, page);
  const controller = new AbortController();
  const signal = controller.signal;
  const home = document.createElement('nav');
  home.className = 'pause-home';
  const options = document.createElement('section');
  const groups = document.createElement('div');
  groups.className = 'setting-groups';
  const keys = document.createElement('section');
  const stored = document.createElement('section');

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
  home.hidden = false;
  title(options, 'Settings', 'settings-title');
  options.append(groups);
  title(keys, 'Keybinds', 'keys-title');
  title(stored, 'Saves', 'saves-title');
  const brand = document.createElement('div');
  brand.className = 'menu-brand';
  brand.textContent = 'Beyond the Known';
  rail.append(brand, home);
  page.append(options, keys, stored);
  dialog.append(rail, page);
  const instructions = document.createElement('p');
  instructions.setAttribute('role', 'status');
  const rows = document.createElement('div');
  const controls = new Map<InputAction, HTMLElement>();
  let capture: { action: InputAction; index: number; pad: boolean } | undefined;
  let previouslyPaused = false;
  let relock = false;
  let saves: HTMLDetailsElement | null = null;
  const refreshers: (() => void)[] = [];
  let finish = () => {};
  let tidy = () => {};
  let stopDevice = () => {};

  return {
    id: 'pause-menu',
    order: SYSTEM_ORDER.ui,
    init(services) {
      const { input, bus, clock, persistence } = services;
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
                const pad = onPad(input.bindings()[action][index] ?? '');
                capture = { action, index, pad };
                dialog.toggleAttribute('data-capture', true);
                control.textContent = pad ? 'Press a button…' : 'Press a key…';
                instructions.textContent = pad
                  ? `New controller button for ${labels[action]}. The two buttons trade places. Escape cancels.`
                  : `New key for ${labels[action]}. Escape cancels.`;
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
            const pad = onPad(code);
            if (pad) control.textContent = codeName(code);
            control.title = pad ? `Controller: ${codeName(code)}` : code;
            control.toggleAttribute('data-pad', pad);
            control.setAttribute(
              'aria-label',
              `${labels[action]}: ${pad ? `controller ${codeName(code)}` : code}`,
            );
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
        dialog.removeAttribute('data-capture');
        instructions.textContent =
          'Select an action, then press a key or a controller button. Escape cancels.';
        refresh();
      }
      function back() {
        if (capture) {
          cancelCapture();
          return;
        }
        if (layers.depth) layers.back();
        else close();
      }
      const resume = button('Resume', close);
      resume.setAttribute('data-focus', '');
      /** One page at a time, and the list of them stays where it is. */
      const turn = (view: HTMLElement, trigger: HTMLElement) => {
        if (capture) cancelCapture();
        layers.clear();
        layers.push(view, trigger);
      };
      const configure = button('Settings', () => {
        // The title screen or another save may have changed what this page shows.
        for (const update of refreshers) update();
        turn(options, configure);
      });
      const bindings = button('Keybinds', () => {
        turn(keys, bindings);
      });
      const files = button('Saves', () => {
        turn(stored, files);
        stored.querySelector<HTMLElement>('button:not(.menu-back):enabled')?.focus();
      });
      const context = document.createElement('p');
      context.className = 'pause-context';
      const build = document.createElement('span');
      build.textContent = 'Build ' + version;
      const look = document.createElement('span');
      context.append(look, build);
      menuAction(resume, 'play', true);
      menuAction(configure, 'settings');
      menuAction(bindings, 'keys');
      menuAction(files, 'saves');
      home.append(resume, configure, bindings, files);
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
      }
      if (offerHints) field('notices', 'Notifications for finds and items');
      field('commentary', 'Captions and notices during play');
      field('sensitivity', 'Mouse sensitivity', 0.1, 3, 0.1, '×');
      field('stickSpeed', 'Controller look speed', 0.1, 3, 0.1, '×');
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
        button('Reset keybinds', () => {
          settings.resetBindings();
          cancelCapture();
          changed();
        }),
      );
      if (story) {
        const replay = button('Replay opening', story.playOpening);
        replay.className = 'keys-replay';
        replay.prepend(icon('replay'));
        keys.append(replay);
      }
      cancelCapture();
      for (const view of [options, keys, stored]) {
        const close = button('Back', back);
        close.className = 'menu-back';
        close.prepend(icon('back'));
        view.prepend(close);
        view.querySelector('input, .binding button')?.setAttribute('data-focus', '');
      }
      persistence.register(settings.provider(refresh));
      root.append(opener, dialog);

      function open(releasedPointer = false) {
        if (dialog.open || root.querySelector('dialog[open]')) return;
        tidy();
        relock = input.pointerLocked || releasedPointer;
        previouslyPaused = clock.paused;
        look.textContent = relock
          ? 'Resuming will return to mouse look.'
          : 'Click the view after resuming to look around.';
        hideLook();
        saves ??= root.querySelector<HTMLDetailsElement>(':scope > .save-controls');
        if (saves) {
          const words = files.querySelector('span');
          if (words)
            words.textContent = saves.hasAttribute('data-warning') ? 'Saves · Attention' : 'Saves';
          saves.open = true;
          stored.append(saves);
        }
        files.hidden = !saves;
        dialog.setAttribute('aria-labelledby', 'pause-title');
        // The modal must exist before the pointer is released, or losing it would open this again.
        dialog.showModal();
        resume.focus();
        if (document.pointerLockElement) document.exitPointerLock();
        if (!previouslyPaused) {
          clock.setPaused(true);
          bus.emit('engine:paused', { paused: true });
        }
      }
      const putBack = () => {
        layers.clear();
        if (!saves) return;
        saves.open = false;
        root.append(saves);
        saves = null;
      };
      finish = () => {
        tidy();
        tidy = shut(dialog, putBack);
        if (!previouslyPaused) {
          clock.setPaused(false);
          bus.emit('engine:paused', { paused: false });
        }
      };
      function close() {
        finish();
        if (relock) input.requestPointerLock();
        else opener.focus();
      }
      let wasLocked = input.pointerLocked;
      // With a controller they look around whether or not the mouse has been taken in.
      const hideLook = () => {
        look.hidden = !offerHints || input.device === 'pad';
      };
      const showLook = () => {
        root.toggleAttribute('data-mouse-look', input.pointerLocked || input.device === 'pad');
      };
      showLook();
      stopDevice = bus.on('input:device-changed', () => {
        showLook();
        hideLook();
        for (const update of refreshers) update();
      });
      document.addEventListener(
        'pointerlockchange',
        () => {
          const locked = input.pointerLocked;
          showLook();
          if (wasLocked && !locked && !dialog.open) {
            open(true);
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
            // Another dialog, such as that of a fabricator, has its keys to itself.
            (!dialog.open && (clock.paused || root.querySelector('dialog[open]'))) ||
            (event.target instanceof Element && event.target.closest('.opening'))
          )
            return;
          const escape = event.code === 'Escape';
          const pause = escape || input.bindings().pause.includes(event.code);
          if (!capture && !pause) return;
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
              (action !== 'pause' && pause && !onPad(event.code)) ||
              (action === 'pause' &&
                !onPad(event.code) &&
                settings.actions.some(
                  (a) => a !== 'pause' && input.bindings()[a].includes(event.code),
                ))
            ) {
              instructions.textContent =
                'That key is reserved. Choose another key or press Escape.';
              return;
            }
            const codes = [...input.bindings()[action]];
            const button = onPad(event.code);
            if (button !== capture.pad) {
              if (button) cancelCapture();
              else
                instructions.textContent =
                  'That is a key. Press a button on the controller, or Escape.';
              return;
            }
            if (button) {
              const old = codes[index] ?? '';
              // Every button has a use. One that is given a new one hands over its own.
              for (const each of settings.actions) {
                const now = input.bindings()[each];
                if (!now.includes(old) && !now.includes(event.code)) continue;
                input.rebind(
                  each,
                  now.map((code) => (code === old ? event.code : code === event.code ? old : code)),
                );
              }
              cancelCapture();
              changed();
              return;
            }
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
      dialog.onkeydown = (event) => {
        event.stopPropagation();
      };
    },
    dispose() {
      controller.abort();
      stopDevice();
      root.removeAttribute('data-mouse-look');
      if (dialog.open) finish();
      tidy();
      dialog.remove();
      opener.remove();
    },
  };
}

import {
  audioCueId,
  QUALITY_PRESETS,
  SYSTEM_ORDER,
  type GameSystem,
  type InputAction,
  type Microphone,
  type Moment,
} from '../contracts';
import { BESIDE, codeName, MENU, onPad, padKeys, shut } from '../core';
import { createControlHints } from './control-hints';
import { difficultyField, unaided, type Difficulty } from './difficulty';
import { Layers } from './layers';
import { earTest } from './ear-test';
import { fullScreenButton } from './full-screen';
import { micField } from './mic-field';
import { rewindPage } from './rewind-page';
import type { Preferences, Settings } from './settings';
import { icon, menuAction } from './menu-icons';
import './waterline.css';
import './pause-menu.css';

const labels: Record<InputAction, string> = {
  move_forward: 'Move forward',
  move_back: 'Move back',
  move_left: 'Move left',
  move_right: 'Move right',
  jump: 'Jump and climb',
  sprint: 'Sprint, front crawl, drive throttle',
  crouch: 'Crouch',
  swim_up: 'Swim up',
  swim_down: 'Swim down',
  interact: 'Interact',
  scan: 'Scan',
  use_equipment: 'Vehicle tool or course',
  camera: 'Camera in or out',
  shutter: 'Take a picture',
  journal: 'Findings',
  inventory: 'Pack',
  lamp: 'Lamp',
  quick_use: 'Use a supply',
  recharge: 'Swap dry cell',
  build: 'Build with the brickie',
  bare_hands: 'Put away or take out what you hold',
  quiet: 'Quiet motors',
  hold_breath: 'Hold your breath',
  whistle: 'Whistle: tap, hold, or a few in a row',
  close_eyes: 'Close your eyes and listen',
  outside_view: 'See your vehicle from outside',
  horn: 'Sound the horn',
  throttle_up: 'Throttle up',
  throttle_down: 'Throttle down',
  yaw_left: 'Yaw left',
  yaw_right: 'Yaw right',
  pitch_up: 'Stick back',
  pitch_down: 'Stick forward',
  roll_left: 'Roll left',
  roll_right: 'Roll right',
  free_look: 'Look round with the mouse',
  glance: 'Check your wrist',
  look_up: 'Look up',
  look_down: 'Look down',
  look_left: 'Look left',
  look_right: 'Look right',
  pause: 'Pause',
  debug_menu: 'Debug menu',
};

/** What flies the Manta by hand. */
const aloft: readonly InputAction[] = [
  'throttle_up',
  'throttle_down',
  'pitch_up',
  'pitch_down',
  'roll_left',
  'roll_right',
  'yaw_left',
  'yaw_right',
  'free_look',
];
/** What nobody does while they fly by hand. Sharing a key with that takes nothing from either. */
const afoot: readonly InputAction[] = [
  ...(['move_forward', 'move_back', 'move_left', 'move_right'] as const),
  ...(['jump', 'crouch', 'hold_breath', 'whistle'] as const),
];
const apart = (a: InputAction, b: InputAction) =>
  (aloft.includes(a) && afoot.includes(b)) || (afoot.includes(a) && aloft.includes(b));

/** The actions as somebody looks for them, in two columns. What is not here comes at the end. */
const families: readonly (readonly [name: string, actions: readonly InputAction[]])[][] = [
  [
    [
      'Moving',
      [
        'move_forward',
        'move_back',
        'move_left',
        'move_right',
        'sprint',
        'jump',
        'crouch',
        'swim_up',
        'swim_down',
        'hold_breath',
        'whistle',
      ],
    ],
    ['Looking', ['look_up', 'look_down', 'look_left', 'look_right', 'close_eyes']],
    ['Flying the Manta', aloft],
  ],
  [
    [
      'Hands and tools',
      [
        ...(['interact', 'scan', 'use_equipment', 'bare_hands'] as const),
        ...(['lamp', 'quick_use', 'recharge', 'build', 'camera', 'shutter'] as const),
      ],
    ],
    ['Vehicles', ['quiet', 'outside_view', 'horn']],
    ['Wrist and menus', ['inventory', 'journal', 'glance', 'pause', 'debug_menu']],
  ],
];

/** The click that ends a choice does not begin another one. */
const hush = (event: Event) => {
  event.stopImmediatePropagation();
};
const once = { once: true, capture: true };

/** A second click on the way to a key is only an unsteady finger. Milliseconds. */
const STEADY = 450;

/** Settings that are one of a few things, and neither on and off nor a number. */
type Choice = 'listening' | 'flying' | 'ears';

export interface PauseMenu extends GameSystem {
  /** The settings by themselves, over the title. `done` is called once they are shut. */
  showSettings(done: () => void): void;
}

/** What stops the game: its settings, its keys and its saves. Nothing of the explorer's is in it. */
export function createPauseMenu(
  root: HTMLElement,
  settings: Settings,
  version: string,
  story?: {
    /** What the ship wrote down before all of this. */
    readRecorder: () => void;
    /** Goes on without the rest of the opening, while there is any left. */
    opening?: { running(): boolean; skip(): void };
    difficulty?: Difficulty;
    /** Their own microphone, which is off until they want it. */
    mic?: Microphone;
    /** Saves, and goes back to the title. False if nothing could be saved. */
    quit?: () => Promise<boolean>;
    /** Takes somebody who cannot move on to an open place nearby. */
    unstuck?: () => void;
    /**
     * Loads the game again to test how fast it runs, and saves before that if anybody plays. False
     * if nothing could be saved.
     */
    speedTest?: () => Promise<boolean>;
    /** Goes back a minute or more, for when something has gone wrong. */
    rewind?: {
      moments(): Promise<readonly Moment[]>;
      to(moment: Moment): Promise<boolean>;
    };
  },
): PauseMenu {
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
  const paused = home.querySelector('h2');
  paused?.classList.add('waterline');
  if (paused) paused.dataset['words'] = 'Paused';
  title(options, 'Settings', 'settings-title');
  options.append(groups);
  title(keys, 'Keybinds', 'keys-title');
  title(stored, 'Saves', 'saves-title');
  rail.append(home);
  const past = story?.rewind && rewindPage(story.rewind);
  page.append(options, keys, stored, ...(past ? [past.view] : []));
  dialog.append(rail, page);
  const instructions = document.createElement('p');
  instructions.setAttribute('role', 'status');
  const rows = document.createElement('div');
  const controls = new Map<InputAction, HTMLElement>();
  /** A key that does something else already, and has been pressed once for this as well. */
  let shared = '';
  let capture:
    | { action: InputAction; index: number; pad: boolean; control: HTMLElement; since: number }
    | undefined;
  let previouslyPaused = false;
  /** Open over the title, which is told when that is over. */
  let over: { readonly done: () => void } | null = null;
  let byButton = false;
  let stopEarly = () => {};
  let relock = false;
  let saves: HTMLDetailsElement | null = null;
  const refreshers: (() => void)[] = [];
  /** What of it depends on the moment that it is opened in. */
  let depends = () => {};
  const ears = story?.mic && micField(story.mic);
  let finish = () => {};
  let tidy = () => {};
  let stopDevice = () => {};
  let alone = (done: () => void) => {
    done();
  };

  return {
    showSettings(done) {
      alone(done);
    },
    id: 'pause-menu',
    order: SYSTEM_ORDER.ui,
    update(dt) {
      ears?.update(dt);
    },
    init(services) {
      const { input, bus, clock, persistence, audio } = services;
      let trial: HTMLElement | undefined;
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
                capture = { action, index, pad, control, since: performance.now() };
                dialog.toggleAttribute('data-capture', true);
                control.textContent = pad ? 'Press a button…' : 'Press a key…';
                instructions.textContent = pad
                  ? `New controller button for ${labels[action]}. The two buttons trade places. Press ${codeName(input.bindings()[action][index] ?? '')} again to leave it as it is.`
                  : `New key or mouse button for ${labels[action]}. For a left click, click the same box again. Escape cancels.`;
              });
              row.append(control);
            });
          }
          row.querySelectorAll('button').forEach((control, index) => {
            const code = codes[index] ?? '';
            control.textContent = code
              .replace(/^Key(?=[A-Z]$)|^Digit(?=[0-9]$)/, '')
              .replace(/^(Shift|Control|Alt)(Left|Right)$/, '$2 $1')
              .replace(/^(Left|Right) Control$/, '$1 Ctrl')
              .replace(/^Arrow(Up|Down|Left|Right)$/, '$1');
            const pad = onPad(code);
            if (pad || /^(Mouse|Numpad|Backquote)/.test(code)) control.textContent = codeName(code);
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
        if (over) settings.early = { ...settings.values };
        refresh();
        bus.emit('save:requested', { reason: 'auto' });
      };
      const field = (
        key: Exclude<keyof Preferences, 'preset' | 'tuned' | Choice>,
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
      /** One of a few ways to have something, and a line on what the chosen one does. */
      const choice = <K extends Choice>(
        key: K,
        label: string,
        kinds: Readonly<Record<Preferences[K], string>>,
        about: (chosen: Preferences[K]) => string,
      ) => {
        const row = document.createElement('label');
        const name = document.createElement('span');
        name.textContent = label;
        const control = document.createElement('select');
        control.name = key;
        const ways = Object.entries(kinds) as [Preferences[K], string][];
        for (const [value, text] of ways) control.add(new Option(text, value));
        const detail = document.createElement('p');
        detail.className = 'graphics-detail';
        detail.id = `${key}-detail`;
        control.setAttribute('aria-describedby', detail.id);
        control.onchange = () => {
          const chosen = ways.find(([value]) => value === control.value);
          if (!chosen) return;
          settings.values = { ...settings.values, [key]: chosen[0] };
          changed();
        };
        refreshers.push(() => {
          control.value = settings.values[key];
          detail.textContent = about(settings.values[key]);
        });
        row.append(name, control);
        currentGroup.append(row, detail);
        return { row, detail };
      };
      function cancelCapture() {
        capture = undefined;
        shared = '';
        dialog.removeAttribute('data-capture');
        instructions.textContent =
          input.device === 'touch'
            ? 'A keyboard or a controller is needed to change these.'
            : input.device === 'pad'
              ? 'Choose a button, then press the one that you want in its place.'
              : 'Choose a key or a button, then press the one that you want in its place.';
        refresh();
      }
      /** The key or button that they have chosen for whatever waits for one. */
      function assign(code: string) {
        if (!capture) return;
        const { action, index } = capture;
        if (
          !code ||
          code === 'Unidentified' ||
          code === 'F3' ||
          (action === 'pause' && ['Enter', 'NumpadEnter', 'Tab', 'Space'].includes(code)) ||
          (action !== 'pause' && input.bindings().pause.includes(code) && !onPad(code)) ||
          (action === 'pause' && code.startsWith('Mouse')) ||
          (action === 'pause' &&
            !onPad(code) &&
            settings.actions.some((a) => a !== 'pause' && input.bindings()[a].includes(code)))
        ) {
          instructions.textContent = 'That key is reserved. Choose another key or press Escape.';
          return;
        }
        const codes = [...input.bindings()[action]];
        const button = onPad(code);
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
            if (!now.includes(old) && !now.includes(code)) continue;
            input.rebind(
              each,
              now.map((each) => (each === old ? code : each === code ? old : each)),
            );
          }
          cancelCapture();
          changed();
          return;
        }
        if (codes.some((each, i) => i !== index && each === code)) {
          instructions.textContent =
            'Already assigned to this action. Choose another key or press Escape.';
          return;
        }
        const conflict = settings.actions.find(
          (other) =>
            other !== action && !apart(other, action) && input.bindings()[other].includes(code),
        );
        if (conflict && shared !== code) {
          shared = code;
          instructions.textContent = `${codeName(code)} is already for ${labels[conflict]}. Press it again to use it for both, or Escape.`;
          return;
        }
        codes[index] = code;
        input.rebind(action, codes);
        cancelCapture();
        changed();
      }
      function back() {
        if (capture) {
          cancelCapture();
          return;
        }
        if (layers.depth > (over ? 1 : 0)) layers.back();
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
        if (input.device === 'pad') keys.querySelector<HTMLElement>('[data-pad]')?.focus();
      });
      const files = button('Saves', () => {
        turn(stored, files);
        stored.querySelector<HTMLElement>('button:not(.menu-back):enabled')?.focus();
      });
      const context = document.createElement('div');
      context.className = 'pause-context';
      const build = document.createElement('span');
      build.textContent = 'Build ' + version;
      const look = document.createElement('span');
      context.append(look, build);
      menuAction(resume, true);
      menuAction(configure);
      menuAction(bindings);
      menuAction(files);
      home.append(resume, configure, bindings, files);
      const ahead = story?.opening;
      if (ahead) {
        const past = button('Skip opening', () => {
          close();
          ahead.skip();
        });
        menuAction(past);
        home.append(past);
        depends = () => {
          past.hidden = !ahead.running();
        };
      }
      const free = story?.unstuck;
      if (free) {
        const unstuck = button('Unstuck', () => {
          close();
          free();
        });
        unstuck.title = 'Moves you to an open place nearby. You keep everything you carry.';
        menuAction(unstuck);
        home.append(unstuck);
      }
      if (past) {
        const rewind = button('Rewind', () => {
          // It reads what there is first, so that the page does not change under their thumb.
          void past.refresh().then(() => {
            if (dialog.open) turn(past.view, rewind);
          });
        });
        menuAction(rewind);
        home.append(rewind);
      }
      const whole = button('', () => undefined);
      menuAction(whole);
      fullScreenButton(whole, signal);
      home.append(whole);
      const race = story?.speedTest;
      if (race && story.quit) {
        const test = button('Speed test', () => {
          void race().then((left) => {
            if (!left) files.click();
          });
        });
        test.title = 'Goes to two places by itself and says how fast the game runs. Saves first.';
        menuAction(test);
        home.append(test);
      }
      const leave = story?.quit;
      if (leave) {
        const quit = button('Save and quit', () => {
          // The page of saves says what is wrong.
          void leave().then((left) => {
            if (!left) files.click();
          });
        });
        menuAction(quit);
        quit.classList.add('pause-quit');
        home.append(quit);
      }
      context.prepend(padKeys(['A', 'Choose'], ['B', 'Back']));
      home.append(context);
      function group(name: string) {
        const heading = document.createElement('h3');
        heading.textContent = name;
        const block = document.createElement('div');
        block.dataset['part'] = '';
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
      field('commentary', 'Notices and story text during play');
      field('sensitivity', 'Mouse and touch sensitivity', 0.1, 3, 0.1, '×');
      field('stickSpeed', 'Controller and keyboard look speed', 0.1, 3, 0.1, '×');
      field('invertY', 'Invert vertical look');
      const raw = field('rawMouse', 'Raw mouse');
      const steady = document.createElement('p');
      steady.className = 'graphics-detail';
      steady.id = 'raw-mouse';
      steady.textContent =
        'The same move of your hand always turns you as far. Not every browser can do it.';
      raw.setAttribute('aria-describedby', steady.id);
      currentGroup.append(steady);
      choice(
        'flying',
        'Flying the Manta',
        { pull: 'By hand', push: 'By hand, push to climb', look: 'It follows your eyes' },
        (flying) =>
          flying === 'look'
            ? 'It goes wherever you look.'
            : `Like a plane, with a throttle. ${flying === 'pull' ? 'Pull' : 'Push'} the stick to climb. ${settings.values.levels ? 'Let go and it levels out.' : 'It stays at the angle you leave it.'}`,
      );
      field('easyTouch', 'Easy Manta steering on touch screens');
      const levels = field('levels', 'The Manta levels out by itself');
      refreshers.push(() => {
        levels.disabled = settings.values.flying === 'look';
      });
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
        low: 'For slower computers.',
        medium: 'Right for most computers.',
        high: 'Shows more in the distance, and needs a fast graphics card.',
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
      field('fov', 'Field of view', 50, 100, 1, '°');
      field('brightNights', 'Brighter nights and storms');
      field('richLight', 'Richer light');
      // In the game it stands on the first page. Over the title there is none.
      if (race && !story.quit) {
        const test = button('Speed test', () => void race());
        test.classList.add('settings-test');
        const what = document.createElement('p');
        what.className = 'graphics-detail';
        what.id = 'speed-test-guide';
        what.textContent =
          'Goes to two places by itself and says how fast the game runs. Your saves are not touched.';
        test.setAttribute('aria-describedby', what.id);
        currentGroup.append(test, what);
      }
      if (story?.difficulty) {
        const { current, choose } = story.difficulty;
        currentGroup = group('Survival');
        currentGroup.dataset['journey'] = '';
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
        const { oneLife } = story.difficulty;
        const last = document.createElement('p');
        last.className = 'graphics-detail';
        last.textContent = 'Permanent death is on. If you die, this save is erased for good.';
        refreshers.push(() => {
          last.hidden = !oneLife();
        });
        currentGroup.append(last);
        const help = document.createElement('p');
        help.className = 'graphics-detail';
        help.id = 'swimming-help';
        help.textContent = 'Survival difficulty and permanent death come without this help.';
        for (const [key, label] of [
          ['calmCurrents', 'Weaker currents when you swim'],
          ['easyAscent', 'Swim up faster'],
        ] as const) {
          const box = field(key, label);
          box.setAttribute('aria-describedby', help.id);
          refreshers.push(() => {
            box.disabled = unaided({ current, oneLife });
            box.checked = !box.disabled && settings.values[key];
          });
        }
        currentGroup.append(help);
      }
      currentGroup = group('Reading and motion');
      field('reducedMotion', 'Reduce motion');
      field('motionBlur', 'Motion blur');
      if (offerHints) field('focus', 'Soft background behind your wrist');
      if (offerHints) {
        field('headMotion', 'Head movement', 0, 100, 10, '%');
        field('pointerDrift', 'View follows the pointer', 0, 200, 25, '%');
      }
      field('textScale', 'Text size', 100, 150, 5, '%');
      field('noticeTime', 'Time to read notices', 100, 300, 25, '%');
      if (offerHints) {
        currentGroup = group('Keys and buttons');
        // They feel at once how much it is.
        field('rumble', 'Controller vibration', 0, 100, 10, '%').addEventListener('input', () => {
          input.shake?.(0.6, 0.4);
        });
        field('toggleRun', 'Press once to run');
        field('toggleCrouch', 'Press once to crouch');
        const once = field('toggleHold', 'Press once for what is held');
        const what = document.createElement('p');
        what.className = 'graphics-detail';
        what.id = 'hold-guide';
        what.textContent = 'To scan, gather, take apart or look at your wrist.';
        once.setAttribute('aria-describedby', what.id);
        currentGroup.append(what);
      }
      currentGroup = group('Audio');
      field('captions', 'Captions for sounds');
      choice(
        'listening',
        'Listening with',
        { inzone: 'INZONE H6 Air', headphones: 'Other headphones', speakers: 'Speakers' },
        (listening) =>
          listening === 'speakers'
            ? 'Sound comes from the left and the right.'
            : 'Sound comes from all round. Turn off any other surround or spatial sound.',
      );
      if (audio.audition) {
        const test = earTest(
          audio,
          (ears, tuned) => {
            settings.values = {
              ...settings.values,
              ears: ears === tuned ? 'tuned' : 'usual',
              tuned,
            };
            changed();
          },
          back,
        );
        const whose = choice(
          'ears',
          'Ears',
          { usual: 'The usual ones', tuned: 'Tuned to you' },
          (ears) =>
            ears === 'tuned'
              ? 'You hear through the measured ears that you chose in the test.'
              : "Everybody's ears are different. A test finds the ones that make sound most real to you.",
        );
        const tune = button('Tune to my ears', () => {
          layers.push(test.view, tune);
          test.begin();
        });
        tune.classList.add('ear-tune');
        currentGroup.append(tune);
        page.append(test.view);
        trial = test.view;
        refreshers.push(() => {
          const { listening, tuned } = settings.values;
          // From speakers both ears hear everything, whoever they belong to.
          tune.hidden = whose.detail.hidden = listening === 'speakers';
          whose.row.hidden = listening === 'speakers' || !tuned;
        });
      }
      field('softSounds', 'Soften sudden loud sounds');
      field('volume', 'Master volume', 0, 100, 1, '%');
      if (story) {
        field('music', 'Music volume', 0, 100, 1, '%');
        currentGroup.append(
          button('Preview music', () => {
            services.audio.play(audioCueId('score_sample'));
          }),
        );
      }
      if (ears) {
        currentGroup = group('Microphone');
        currentGroup.append(...ears.parts);
        refreshers.push(ears.refresh);
        root.append(ears.mark);
      }
      const sure = document.createElement('div');
      sure.className = 'reset-settings';
      sure.hidden = true;
      const asks = document.createElement('p');
      asks.id = 'reset-question';
      asks.textContent =
        'Put every setting back to how it was at first? Your tuned ears and your keybinds stay.';
      const reset = button('Reset settings', () => {
        reset.hidden = true;
        sure.hidden = false;
        keep.focus();
      });
      const settled = () => {
        const inside = sure.contains(document.activeElement);
        sure.hidden = true;
        reset.hidden = false;
        if (inside) reset.focus();
      };
      const keep = button('Cancel', settled);
      const wipe = button('Reset them all', () => {
        story?.mic?.turnOff();
        story?.mic?.tune(50);
        story?.mic?.echo?.turn(false);
        story?.mic?.echo?.tune(50);
        settings.reset();
        changed();
        settled();
      });
      wipe.classList.add('danger');
      wipe.setAttribute('aria-describedby', asks.id);
      sure.append(asks, keep, wipe);
      refreshers.push(() => {
        sure.hidden = true;
        reset.hidden = false;
      });
      options.append(reset, sure);
      rows.className = 'bindings';
      keys.append(instructions, rows);
      const left = new Set(settings.actions);
      for (const column of families) {
        const side = document.createElement('div');
        rows.append(side);
        for (const [name, actions] of column) {
          const block = document.createElement('section');
          const heading = document.createElement('h3');
          heading.textContent = name;
          block.append(heading);
          block.dataset['part'] = '';
          const rest = column === families.at(-1) && name === column.at(-1)?.[0];
          for (const action of rest ? [...actions, ...left] : actions) {
            if (!left.delete(action)) continue;
            const row = document.createElement('div');
            row.className = 'binding';
            controls.set(action, row);
            block.append(row);
            if (action !== 'debug_menu') continue;
            // Always F3, so it is shown and cannot be chosen.
            const readout = document.createElement('div');
            readout.className = 'binding';
            const key = button('F3', () => {});
            key.disabled = true;
            key.setAttribute('aria-label', 'Frame rate readout: F3');
            readout.append('Frame rate readout', key);
            block.append(readout);
          }
          side.append(block);
        }
      }
      keys.append(
        button('Reset keybinds', () => {
          settings.resetBindings();
          cancelCapture();
          changed();
        }),
      );
      if (story) {
        const replay = button('Flight recorder', story.readRecorder);
        replay.className = 'keys-replay';
        keys.append(replay);
      }
      cancelCapture();
      for (const view of [options, keys, stored, ...[past?.view, trial].filter((page) => !!page)]) {
        const close = button('Back', back);
        close.className = 'menu-back';
        view.prepend(close);
        view.querySelector('input, .binding button')?.setAttribute('data-focus', '');
        view.append(
          view === stored || view === past?.view || view === trial
            ? padKeys(['A', 'Choose'], ['B', 'Back'])
            : padKeys(['LB RB', 'Next part'], ['A', 'Change'], ['B', 'Back']),
        );
      }
      persistence.register(settings.provider(refresh));
      root.append(opener, dialog);

      function open(releasedPointer = false) {
        if (dialog.open || root.querySelector(MENU)) return;
        tidy();
        depends();
        byButton = document.activeElement === opener;
        relock = input.pointerLocked || releasedPointer || !!root.querySelector(BESIDE);
        previouslyPaused = clock.paused;
        look.textContent = relock ? '' : 'Click the view to look around.';
        hideLook();
        saves ??= root.querySelector<HTMLDetailsElement>(':scope > .save-controls');
        if (saves) {
          const words = files.querySelector('span');
          if (words)
            words.textContent = saves.hasAttribute('data-warning') ? 'Saves (problem)' : 'Saves';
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
        const { done } = over ?? {};
        over = null;
        finish();
        dialog.removeAttribute('data-alone');
        if (done) done();
        else if (relock) input.requestPointerLock();
        // Whoever came by a key goes on with the keys. On the button, the one to jump would pause.
        else if (byButton) opener.focus();
      }
      alone = (done) => {
        if (dialog.open) return;
        tidy();
        over = { done };
        relock = byButton = false;
        previouslyPaused = clock.paused;
        dialog.toggleAttribute('data-alone', true);
        for (const update of refreshers) update();
        dialog.showModal();
        layers.push(options, configure);
      };
      stopEarly = bus.on('engine:paused', ({ paused }) => {
        // The journey has begun, and has a save that can keep what was chosen before it.
        if (paused || !settings.early) return;
        settings.early = null;
        bus.emit('save:requested', { reason: 'auto' });
      });
      // They are at another window. The mouse gives its pointer back then. A controller and a finger have none.
      window.addEventListener(
        'blur',
        () => {
          if (!clock.paused && input.device !== 'keys') open();
        },
        { signal },
      );
      let wasLocked = input.pointerLocked;
      // With a controller or a finger they look around whether or not the mouse has been taken in.
      const hideLook = () => {
        look.hidden = !offerHints || input.device !== 'keys';
      };
      const showLook = () => {
        const looks =
          input.pointerLocked || input.device !== 'keys' || !!root.querySelector(BESIDE);
        root.toggleAttribute('data-mouse-look', looks);
      };
      showLook();
      stopDevice = bus.on('input:device-changed', () => {
        showLook();
        hideLook();
        for (const update of refreshers) update();
        if (!capture) cancelCapture();
      });
      document.addEventListener(
        'pointerlockchange',
        () => {
          const locked = input.pointerLocked;
          showLook();
          // Whoever touched the screen gave it back themselves, and plays on.
          const lost = wasLocked && !locked && input.device !== 'touch';
          if (lost && !dialog.open && !root.querySelector(BESIDE)) {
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
            (!dialog.open &&
              (clock.paused ||
                root.querySelector(event.code === 'Escape' ? 'dialog[open]' : MENU))) ||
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
            assign(event.code);
          } else if (dialog.open) back();
          else open();
        },
        { capture: true, signal },
      );
      window.addEventListener(
        'mousedown',
        (event) => {
          if (!capture || capture.pad || input.device === 'touch') return;
          // A left click also works the menu, so it only counts on the box that waits for it.
          const again =
            event.target === capture.control && performance.now() - capture.since > STEADY;
          if (event.button === 0 && !again) return;
          event.preventDefault();
          if (event.button === 0) capture.control.addEventListener('click', hush, once);
          assign(`Mouse${String(event.button)}`);
        },
        { capture: true, signal },
      );
      dialog.addEventListener(
        'mouseup',
        (event) => {
          // The ones at the side would leave the page.
          if (event.button > 2) event.preventDefault();
        },
        { signal },
      );
      dialog.addEventListener(
        'contextmenu',
        (event) => {
          event.preventDefault();
        },
        { signal },
      );
      dialog.onkeydown = (event) => {
        event.stopPropagation();
      };
    },
    dispose() {
      controller.abort();
      stopDevice();
      stopEarly();
      root.removeAttribute('data-mouse-look');
      if (dialog.open) finish();
      tidy();
      dialog.remove();
      opener.remove();
      ears?.mark.remove();
    },
  };
}

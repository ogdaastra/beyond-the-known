import type { InputAction, InputService } from '../contracts';

/** The buttons of a controller, in the order of the browser's standard layout, and their names. */
export const PAD_BUTTONS = [
  ['PadA', 'A'],
  ['PadB', 'B'],
  ['PadX', 'X'],
  ['PadY', 'Y'],
  ['PadLB', 'LB'],
  ['PadRB', 'RB'],
  ['PadLT', 'LT'],
  ['PadRT', 'RT'],
  ['PadView', 'View'],
  ['PadMenu', 'Menu'],
  ['PadLS', 'LS'],
  ['PadRS', 'RS'],
  ['PadUp', 'D-pad ↑'],
  ['PadDown', 'D-pad ↓'],
  ['PadLeft', 'D-pad ←'],
  ['PadRight', 'D-pad →'],
] as const;

/** Both sticks pushed in at once, which is a button of its own (src/player/sticks.ts). */
export const BOTH_STICKS = 'PadSticks';

const pads = new Map<string, string>([...PAD_BUTTONS, [BOTH_STICKS, 'LS + RS']]);
/** The buttons of a mouse, in the browser's order. The last two are at the side of it. */
const names = new Map<string, string>([
  ...pads,
  ['Mouse0', 'Left click'],
  ['Mouse1', 'Middle click'],
  ['Mouse2', 'Right click'],
  ['Mouse3', 'Mouse 4'],
  ['Mouse4', 'Mouse 5'],
  ['Backquote', '`'],
]);

/**
 * What is written on the screen for whoever plays on it (src/ui/touch-controls.ts). One button goes
 * up in every way that there is, and one goes down.
 */
const touches: Partial<Record<InputAction, string>> = {
  move_forward: 'Left thumb',
  move_back: 'Left thumb',
  move_left: 'Left thumb',
  move_right: 'Left thumb',
  sprint: 'Full push',
  jump: 'Up',
  swim_up: 'Up',
  crouch: 'Down',
  swim_down: 'Down',
  interact: 'Use',
  scan: 'Scan',
  use_equipment: 'Tool',
  camera: 'Camera',
  inventory: 'Pack',
  lamp: 'Lamp',
  quick_use: 'Supply',
  recharge: 'Power',
  build: 'Build',
  bare_hands: 'Hands',
  quiet: 'Quiet',
  hold_breath: 'Breath',
  whistle: 'Whistle',
  close_eyes: 'Eyes',
  outside_view: 'View',
  horn: 'Horn',
  throttle_up: 'Faster',
  throttle_down: 'Slower',
  yaw_left: 'Left',
  yaw_right: 'Right',
  pitch_up: 'Left thumb',
  pitch_down: 'Left thumb',
  roll_left: 'Left thumb',
  roll_right: 'Left thumb',
  glance: 'Wrist',
  pause: 'Pause',
};

/** After the code of a button: the same one, held down, where a click on it is something else. */
export const HELD_DOWN = ':held';
const button = (code: string) =>
  code.endsWith(HELD_DOWN) ? code.slice(0, -HELD_DOWN.length) : code;

/** Whether a code in the bindings is a button of a controller, and not a key. */
export const onPad = (code: string): boolean => pads.has(button(code));

/** What is written on a key or a button. */
export const codeName = (code: string): string =>
  names.get(button(code)) ??
  code
    .replace(/^(?:Key|Digit)(?=[A-Z0-9]$)/, '')
    .replace(/^Numpad(?=.)/, 'Num ')
    .replace(/^(Shift|Control|Alt)(?:Left|Right)$/, '$1');

/**
 * What to press for an action, on whatever the explorer has in their hands. Empty when nothing on
 * it does this.
 */
export function keyName(
  input: Pick<InputService, 'bindings' | 'device' | 'inUse'>,
  action: InputAction,
): string {
  if (input.device === 'touch') return touches[action] ?? '';
  const pad = input.device === 'pad';
  if (pad && /^(move|pitch|roll)_/.test(action)) return 'Left stick';
  const code = (input.inUse?.() ?? input.bindings())[action].find((each) => onPad(each) === pad);
  return code ? codeName(code) : '';
}

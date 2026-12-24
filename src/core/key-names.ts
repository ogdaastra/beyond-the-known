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

const names = new Map<string, string>(PAD_BUTTONS);

/** Whether a code in the bindings is a button of a controller, and not a key. */
export const onPad = (code: string): boolean => names.has(code);

/** What is written on a key or a button. */
export const codeName = (code: string): string =>
  names.get(code) ??
  code
    .replace(/^(?:Key|Digit)(?=[A-Z0-9]$)/, '')
    .replace(/^(Shift|Control|Alt)(?:Left|Right)$/, '$1');

/**
 * What to press for an action, on whatever the explorer has in their hands. Empty when nothing on
 * it does this.
 */
export function keyName(
  input: Pick<InputService, 'bindings' | 'device'>,
  action: InputAction,
): string {
  const pad = input.device === 'pad';
  if (pad && action.startsWith('move_')) return 'Left stick';
  const code = input.bindings()[action].find((each) => onPad(each) === pad);
  return code ? codeName(code) : '';
}

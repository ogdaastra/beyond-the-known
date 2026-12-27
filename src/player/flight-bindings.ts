import type { InputAction } from '../contracts';
import { HELD_DOWN } from '../core';

type Layout = Readonly<Record<InputAction, readonly string[]>>;

/** What flies a vehicle by hand. Only there, so each can share its key with something on foot. */
export const FLIGHT: readonly InputAction[] = [
  'throttle_up',
  'throttle_down',
  'yaw_left',
  'yaw_right',
  'pitch_up',
  'pitch_down',
  'roll_left',
  'roll_right',
  'free_look',
];

/**
 * The same keys for somebody who flies by hand. Whatever flies the hull does nothing else for as
 * long. Of what lost its button on a controller, the scanner goes to the one for the outside view,
 * which is then held down instead of clicked, and the bracelet and the listening horn go where
 * nothing else works from a seat.
 */
export function inFlight(layout: Layout): Layout {
  const taken = new Set(FLIGHT.flatMap((action) => layout[action]));
  const lost = (action: InputAction) => layout[action].some((code) => pad(code) && taken.has(code));
  const more: Partial<Record<InputAction, string>> = {};
  const view = layout.outside_view.find((code) => pad(code) && !taken.has(code));
  if (view && lost('scan')) more.scan = view + HELD_DOWN;
  const spare = (from: InputAction) => layout[from].find((code) => pad(code) && !taken.has(code));
  const wrist = spare('bare_hands');
  if (wrist && lost('glance')) more.glance = wrist;
  const tool = spare('build');
  if (tool && lost('use_equipment')) more.use_equipment = tool;
  const moved = new Set(Object.values(more));
  return Object.fromEntries(
    Object.entries(layout).map(([name, codes]) => {
      const action = name as InputAction;
      if (FLIGHT.includes(action)) return [action, codes];
      const kept = codes.filter((code) => !taken.has(code) && !moved.has(code));
      const extra = more[action];
      return [action, extra ? [...kept, extra] : kept];
    }),
  ) as Record<InputAction, readonly string[]>;
}

const pad = (code: string) => code.startsWith('Pad');

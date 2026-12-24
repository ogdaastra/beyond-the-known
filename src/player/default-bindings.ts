import type { InputAction } from '../contracts';

/** `KeyboardEvent.code` values, so bindings follow physical key positions on any layout. */
export const DEFAULT_BINDINGS: Readonly<Record<InputAction, readonly string[]>> = {
  move_forward: ['KeyW', 'ArrowUp'],
  move_back: ['KeyS', 'ArrowDown'],
  move_left: ['KeyA', 'ArrowLeft'],
  move_right: ['KeyD', 'ArrowRight'],
  jump: ['Space'],
  sprint: ['ShiftLeft'],
  crouch: ['ControlLeft', 'KeyC'],
  swim_up: ['Space'],
  swim_down: ['ControlLeft', 'KeyC'],
  interact: ['KeyE'],
  scan: ['KeyQ'],
  use_equipment: ['KeyF'],
  journal: ['KeyJ', 'Tab'],
  inventory: ['KeyV', 'KeyI'],
  lamp: ['KeyL'],
  quick_use: ['KeyG'],
  recharge: ['KeyB'],
  build: ['KeyN'],
  quiet: ['KeyX'],
  outside_view: ['KeyT'],
  horn: ['KeyH'],
  glance: ['KeyZ'],
  pause: ['Escape'],
  debug_menu: ['Backquote'],
};

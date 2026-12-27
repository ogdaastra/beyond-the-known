import type { InputAction } from '../contracts';

/**
 * `KeyboardEvent.code` values, so bindings follow physical key positions on any layout, and the
 * buttons of a controller (src/core/key-names.ts). All sixteen buttons have a use. An action that
 * is only for one kind of place can share a button with one that is only for another.
 */
export const DEFAULT_BINDINGS: Readonly<Record<InputAction, readonly string[]>> = {
  move_forward: ['KeyW', 'ArrowUp'],
  move_back: ['KeyS', 'ArrowDown'],
  move_left: ['KeyA', 'ArrowLeft'],
  move_right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'PadA'],
  sprint: ['ShiftLeft', 'PadLS'],
  crouch: ['ControlLeft', 'KeyC', 'PadB'],
  swim_up: ['Space', 'PadA'],
  swim_down: ['ControlLeft', 'KeyC', 'PadB'],
  interact: ['KeyE', 'PadX'],
  scan: ['KeyQ', 'PadLT'],
  use_equipment: ['KeyF', 'PadRT'],
  // A controller has no button left for it. There the one for the brickie is held (src/expedition/snapper.ts).
  camera: ['KeyP'],
  // Only while the camera is up. Its other uses rest then.
  shutter: ['KeyF', 'Mouse0', 'PadRT'],
  journal: ['KeyJ', 'Tab'],
  inventory: ['KeyV', 'KeyI', 'PadView'],
  lamp: ['KeyL', 'PadY'],
  quick_use: ['KeyG', 'PadUp'],
  recharge: ['KeyB', 'PadDown'],
  build: ['KeyN', 'PadLeft'],
  // Only a vessel has a horn, and nobody at its wheel has anything in their hands.
  bare_hands: ['KeyH', 'PadRight'],
  // Both of them are for not being heard, one in a vehicle and one out of it.
  quiet: ['KeyX', 'PadRB'],
  hold_breath: ['KeyX', 'PadRB'],
  // There is nobody to whistle to from a seat, and nothing to see from outside without one.
  whistle: ['KeyT', 'PadRS'],
  outside_view: ['KeyT', 'PadRS'],
  // Both sticks in at once. What each of them does by itself does not happen then (src/player/sticks.ts).
  close_eyes: ['KeyY', 'PadSticks'],
  // These come first for whoever flies by hand (src/player/flight-bindings.ts). The left stick of a
  // pad, the one on the screen and the mouse all pitch and roll as well.
  throttle_up: ['KeyW', 'PadRB'],
  throttle_down: ['KeyS', 'PadLB'],
  yaw_left: ['KeyA', 'PadLT'],
  yaw_right: ['KeyD', 'PadRT'],
  pitch_up: ['ArrowDown'],
  pitch_down: ['ArrowUp'],
  roll_left: ['ArrowLeft'],
  roll_right: ['ArrowRight'],
  free_look: ['Mouse2'],
  horn: ['KeyH', 'PadRight'],
  glance: ['KeyZ', 'PadLB'],
  look_up: ['Numpad8'],
  look_down: ['Numpad2'],
  look_left: ['Numpad4'],
  look_right: ['Numpad6'],
  pause: ['Escape', 'PadMenu'],
  debug_menu: ['Backquote'],
};

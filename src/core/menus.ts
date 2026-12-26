/** A menu that somebody is in. Everything else waits, or is out of sight, until it is shut. */
export const MENU = 'dialog[open]:not([data-beside])';
/**
 * A hologram that hangs in the world while the game goes on: they walk, look and use things as ever,
 * and only the mouse is a pointer. The style sheets call it the same.
 */
export const BESIDE = 'dialog[open][data-beside]';

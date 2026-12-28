/** Not in every browser, and not in the types either. */
interface KeyboardLock {
  lock?(codes: readonly string[]): Promise<void>;
  unlock?(): void;
}
const keyboard = (): KeyboardLock | undefined =>
  (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/**
 * What the browser hands over while the game has the whole screen, so that Ctrl to dive and W to go
 * on do not close the tab. Escape only opens the menu then, and has to be held to leave. Alt, Tab and
 * the keys of the system stay with the system.
 */
export const handedOver: readonly string[] = [
  'Escape',
  ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (letter) => `Key${letter}`),
  ...Array.from('0123456789', (digit) => `Digit${digit}`),
];

/** Turns it on or off. A browser that refuses leaves everything as it is. */
async function turn(doc: Document): Promise<void> {
  if (doc.fullscreenElement) {
    keyboard()?.unlock?.();
    await doc.exitFullscreen();
    return;
  }
  await doc.documentElement.requestFullscreen({ navigationUI: 'hide' });
  await keyboard()?.lock?.(handedOver);
}

/**
 * Has a button of a menu turn full screen on and off, and say which of the two it does. It is hidden
 * where there is no full screen, as on some phones.
 */
export function fullScreenButton(control: HTMLElement, signal: AbortSignal): void {
  const doc = control.ownerDocument;
  control.hidden = !doc.fullscreenEnabled;
  const words = control.querySelector('span') ?? control;
  const say = () => {
    words.textContent = doc.fullscreenElement ? 'Leave full screen' : 'Full screen';
  };
  control.onclick = () => {
    void turn(doc).catch(() => undefined);
  };
  doc.addEventListener('fullscreenchange', say, { signal });
  say();
}

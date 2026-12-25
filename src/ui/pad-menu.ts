import './pad-menu.css';

/** Where each button goes. The left stick moves about like the four of the cross. */
const ways: Readonly<Record<string, readonly [x: number, y: number]>> = {
  PadLeft: [-1, 0],
  PadRight: [1, 0],
  PadUp: [0, -1],
  PadDown: [0, 1],
  StickLeft: [-1, 0],
  StickRight: [1, 0],
  StickUp: [0, -1],
  StickDown: [0, 1],
};
const CONTROLS =
  'button, input, select, textarea, summary, a[href], [tabindex]:not([tabindex="-1"])';
const OPEN = '[role="tab"][aria-selected="true"]';
/** Something a little to the side is further off than something straight ahead. */
const ASIDE = 2.6;

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** How far it is from one box to another in a direction, or null when it does not lie that way. */
export function reach(from: Box, to: Box, [x, y]: readonly [number, number]): number | null {
  const middle = (box: Box) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2] as const;
  const [[fx, fy], [tx, ty]] = [middle(from), middle(to)];
  const on = (tx - fx) * x + (ty - fy) * y;
  const gap = x
    ? x > 0
      ? to.left - from.right
      : from.left - to.right
    : y > 0
      ? to.top - from.bottom
      : from.top - to.bottom;
  // Neighbours may overlap by a hair, on a sheet that is seen at an angle.
  const size = x ? from.right - from.left : from.bottom - from.top;
  if (on <= 1 || gap < -size / 2) return null;
  const [low, high, a, b] = x
    ? [from.top, from.bottom, to.top, to.bottom]
    : [from.left, from.right, to.left, to.right];
  const aside = Math.max(0, a - high, low - b);
  const off = x ? Math.abs(ty - fy) : Math.abs(tx - fx);
  return Math.max(0, gap) + aside * ASIDE + off * 0.12;
}

const send = (target: Element, type: string) => {
  target.dispatchEvent(new Event(type, { bubbles: true }));
};

/**
 * A controller in any dialog of the game: the cross and the left stick go to the nearest control
 * that way, A presses it, B goes back, the shoulder buttons turn pages and the right stick
 * scrolls. Something marked with `data-swift` does the obvious thing at one press, as a double click
 * does, and X leads on to the rest of what can be done with it. Dialogs need nothing for this but ordinary controls. One marked with `data-capture`
 * waits for a button to give to an action, so it gets all of them as they are.
 */
export class PadMenus {
  /** Where they last were, for when a page is drawn again without what they were on. */
  private last: Box | null = null;
  /** A slider or a list that has been moved, and has not been told that this is the end of it. */
  private moved: HTMLElement | null = null;
  private settle = 0;

  constructor(private readonly root: HTMLElement) {}

  private get dialog(): HTMLDialogElement | null {
    const on = document.activeElement?.closest<HTMLDialogElement>('dialog[open]');
    if (on) return on;
    return [...this.root.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1) ?? null;
  }

  /** The wrist leaves them their legs, so there the stick walks and only the cross moves about. */
  get wantsStick(): boolean {
    const { dialog } = this;
    return !!dialog && !dialog.hasAttribute('data-walk') && !dialog.hasAttribute('data-capture');
  }

  press(code: string, again: boolean): boolean {
    const { dialog } = this;
    if (!dialog) {
      if (code === 'PadRB' && !again) this.turnCard();
      return false;
    }
    if (dialog.hasAttribute('data-capture')) return false;
    const way = ways[code];
    if (way) {
      this.go(dialog, way);
      return true;
    }
    switch (code) {
      case 'PadA':
        this.use(dialog);
        return true;
      case 'PadX': {
        const more = this.on(dialog)?.matches('[data-swift]') && this.actions(dialog);
        if (more) this.focus(more);
        return !!more;
      }
      case 'PadMenu':
        // The pause menu knows its own button, wherever that has been moved to.
        if (dialog.classList.contains('pause-menu')) return false;
        this.leave(dialog);
        return true;
      case 'PadB':
        this.leave(dialog);
        return true;
      case 'PadLB':
      case 'PadRB':
        this.turn(dialog, code === 'PadLB' ? 'ArrowLeft' : 'ArrowRight');
        return true;
      default:
        return false;
    }
  }

  scroll(x: number, y: number, dt: number): void {
    if (!dt) return;
    const { dialog } = this;
    const on = dialog && (this.on(dialog) ?? dialog);
    const rolls = (box: Element) =>
      box.scrollHeight > box.clientHeight + 1 &&
      /auto|scroll/.test(getComputedStyle(box).overflowY);
    let box: Element | null = on;
    while (box && box !== dialog && !rolls(box)) box = box.parentElement;
    // The page they are on may lie beside whatever they are on.
    if (dialog && (!box || !rolls(box)))
      box = [...dialog.querySelectorAll('*')].find(rolls) ?? null;
    box?.scrollBy({ top: y, left: x, behavior: 'instant' });
  }

  /** A card of the story turns with a key of its own. It takes nothing else from the game. */
  private turnCard(): void {
    if (!this.root.querySelector('.story-reader:not([hidden])')) return;
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
  }

  private on(dialog: HTMLElement): HTMLElement | null {
    const { activeElement: on } = document;
    return on instanceof HTMLElement && on !== dialog && dialog.contains(on) ? on : null;
  }

  private controls(dialog: HTMLElement): HTMLElement[] {
    return [...dialog.querySelectorAll<HTMLElement>(CONTROLS)].filter(
      (each) =>
        !each.matches(':disabled, [tabindex="-1"]') &&
        each.checkVisibility({ visibilityProperty: true }) &&
        each.getBoundingClientRect().width > 0,
    );
  }

  private go(dialog: HTMLElement, way: readonly [number, number]): void {
    const on = this.on(dialog);
    if (on && way[0] && this.adjust(on, way[0])) return;
    if (on?.matches('[role="tab"]')) {
      if (way[0]) {
        this.turn(dialog, way[0] < 0 ? 'ArrowLeft' : 'ArrowRight');
        return;
      }
      // Into the page, at whatever is chosen there, and not at whatever hangs lowest over it.
      const page = dialog.querySelector<HTMLElement>('[role="tabpanel"]');
      if (way[1] > 0 && page) {
        const all = this.controls(page);
        this.focus(all.find((each) => each.matches('[aria-pressed="true"]')) ?? all[0]);
        return;
      }
    }
    const from = on?.getBoundingClientRect() ?? this.last;
    const all = this.controls(dialog);
    if (!from) {
      this.focus(all[0]);
      return;
    }
    let best: HTMLElement | undefined;
    let least = Infinity;
    for (const each of all) {
      if (each === on) continue;
      const box = each.getBoundingClientRect();
      // What they were on is gone. Whatever is nearest to there will do.
      const far = on ? reach(from, box, way) : Math.hypot(box.left - from.left, box.top - from.top);
      if (far === null || far >= least) continue;
      least = far;
      best = each;
    }
    // Of the tabs only the one that is open is a place to be.
    const tab = !on?.matches('[role="tab"]') && best?.matches('[role="tab"]');
    this.focus((tab && dialog.querySelector<HTMLElement>(OPEN)) || best);
  }

  private focus(next: HTMLElement | undefined): void {
    if (!next) return;
    this.finish();
    // Not in every browser's types yet. Where it is not known the style sheet does the same.
    next.focus({ focusVisible: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.last = next.getBoundingClientRect();
  }

  /** Left and right move a slider and go through a list of choices. */
  private adjust(on: HTMLElement, step: number): boolean {
    if (on instanceof HTMLInputElement && on.type === 'range') {
      const before = on.value;
      if (step > 0) on.stepUp();
      else on.stepDown();
      if (on.value !== before) this.changed(on);
      return true;
    }
    if (!(on instanceof HTMLSelectElement)) return false;
    const next = on.selectedIndex + step;
    if (next >= 0 && next < on.length) {
      on.selectedIndex = next;
      this.changed(on);
    }
    return true;
  }

  /** Every step shows. Only the last one is kept, or a slider would save the game at each of them. */
  private changed(on: HTMLElement): void {
    send(on, 'input');
    this.moved = on;
    window.clearTimeout(this.settle);
    this.settle = window.setTimeout(() => {
      this.finish();
    }, 300);
  }

  private finish(): void {
    window.clearTimeout(this.settle);
    const { moved } = this;
    this.moved = null;
    if (moved) send(moved, 'change');
  }

  private use(dialog: HTMLElement): void {
    const on = this.on(dialog);
    if (!on) {
      this.go(dialog, [0, 1]);
      return;
    }
    this.last = on.getBoundingClientRect();
    if (on instanceof HTMLSelectElement) {
      on.selectedIndex = (on.selectedIndex + 1) % on.length;
      this.changed(on);
      return;
    }
    if (on.matches('[data-swift]')) {
      send(on, 'dblclick');
      return;
    }
    // Pressed again, something that is chosen already leads on to what can be done with it.
    const next =
      on.matches(':is(.kit-grid, .kit-list) [aria-pressed="true"]') && this.actions(dialog);
    if (next) this.focus(next);
    else on.click();
  }

  private actions(dialog: HTMLElement): HTMLElement | null {
    return dialog.querySelector('.kit-actions button:enabled:not([aria-disabled="true"])');
  }

  /** What Escape does. */
  private leave(dialog: HTMLDialogElement): void {
    this.finish();
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  }

  private turn(dialog: HTMLElement, key: string): void {
    const tab = dialog.querySelector(OPEN);
    if (!tab?.checkVisibility()) return;
    tab.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  dispose(): void {
    this.finish();
  }
}

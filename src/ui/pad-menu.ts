import { lying, MENU, reach, type Box } from '../core';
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
/** Whole menus on the page, where the arrow keys go about as well. The wrist has its own ways. */
const FLAT = '.title-screen, .pause-menu, .slot-dialog';
const arrows: Readonly<Record<string, string>> = {
  ArrowLeft: 'PadLeft',
  ArrowRight: 'PadRight',
  ArrowUp: 'PadUp',
  ArrowDown: 'PadDown',
};
const OPEN = '[role="tab"][aria-selected="true"]';
const upright = (tab: Element) =>
  tab.closest('[role="tablist"]')?.getAttribute('aria-orientation') === 'vertical';
/** Milliseconds that something stays pressed after a button of the pad was. */
const PRESSED = 130;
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

  /**
   * What hangs beside them and is no menu (`data-beside`). It hears of a button first, and answers
   * whether it was for it. To all else that is on a controller it is not there.
   */
  beside: (code: string, again: boolean) => boolean = () => false;

  /** It is an arrow key that asks, and not a controller. */
  private typing = false;
  private readonly gone = new AbortController();

  constructor(private readonly root: HTMLElement) {
    window.addEventListener(
      'keydown',
      (event) => {
        this.key(event);
      },
      { capture: true, signal: this.gone.signal },
    );
  }

  /** The arrow keys go from one line to the next. Along a slider or a choice they stay what they are. */
  private key(event: KeyboardEvent): void {
    const code = arrows[event.key];
    if (!code || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { dialog } = this;
    if (!dialog?.matches(FLAT) || dialog.hasAttribute('data-capture')) return;
    const on = this.on(dialog);
    const along = code === 'PadLeft' || code === 'PadRight';
    if (on instanceof HTMLInputElement && !['range', 'checkbox'].includes(on.type)) return;
    if (along && on?.matches('input, select')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.typing = true;
    this.press(code, event.repeat);
    this.typing = false;
  }

  private get dialog(): HTMLDialogElement | null {
    const on = document.activeElement?.closest<HTMLDialogElement>(MENU);
    return on ?? [...this.root.querySelectorAll<HTMLDialogElement>(MENU)].at(-1) ?? null;
  }

  /** The wrist leaves them their legs, so there the stick walks and only the cross moves about. */
  get wantsStick(): boolean {
    const { dialog } = this;
    return !!dialog && !dialog.hasAttribute('data-walk') && !dialog.hasAttribute('data-capture');
  }

  press(code: string, again: boolean): boolean {
    const { dialog } = this;
    if (!dialog) {
      if (this.beside(code, again)) return true;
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
      case 'PadB': {
        // From what can be done with a thing it is one step back to the thing.
        const thing =
          this.on(dialog)?.closest('.kit-detail') &&
          dialog.querySelector<HTMLElement>('.kit-tile[aria-pressed="true"]');
        if (thing) this.focus(thing);
        else this.leave(dialog);
        return true;
      }
      case 'PadLB':
      case 'PadRB':
        this.turn(dialog, code === 'PadLB' ? -1 : 1);
        return true;
      default:
        return false;
    }
  }

  scroll(x: number, y: number, dt: number): void {
    if (!dt) return;
    const { dialog } = this;
    // Something that is looked at from all sides turns with it instead.
    if (dialog?.hasAttribute('data-turns')) {
      dialog.dispatchEvent(new CustomEvent('pad:turn', { detail: [x, y] }));
      return;
    }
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
        // Only a key can take the place of a key.
        (this.typing || !each.matches('.binding button:not([data-pad])')) &&
        each.checkVisibility({ visibilityProperty: true }) &&
        each.getBoundingClientRect().width > 0,
    );
  }

  private go(dialog: HTMLElement, way: readonly [number, number]): void {
    const on = this.on(dialog);
    if (on && way[0] && this.adjust(on, way[0])) return;
    if (on?.matches('[role="tab"]')) {
      const [along, into] = upright(on) ? [way[1], way[0]] : way;
      if (along) {
        this.turn(dialog, along);
        return;
      }
      // Into the page, at whatever is chosen there, and not at whatever hangs lowest over it.
      const page =
        document.getElementById(on.getAttribute('aria-controls') ?? '') ??
        dialog.querySelector<HTMLElement>('[role="tabpanel"]');
      if (into > 0 && page) {
        const all = this.controls(page);
        this.focus(all.find((each) => each.matches('[aria-pressed="true"]')) ?? all[0]);
        return;
      }
    }
    const best = lying(dialog, () => this.nearest(dialog, on, way));
    // Of the tabs only the one that is open is a place to be.
    const tab = !on?.matches('[role="tab"]') && best?.matches('[role="tab"]');
    this.focus(
      (tab && best?.closest('[role="tablist"]')?.querySelector<HTMLElement>(OPEN)) || best,
    );
  }

  private nearest(
    dialog: HTMLElement,
    on: HTMLElement | null,
    way: readonly [number, number],
  ): HTMLElement | undefined {
    const from = on?.getBoundingClientRect() ?? this.last;
    const all = this.controls(dialog);
    if (!from) return all[0];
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
    return best;
  }

  private focus(next: HTMLElement | undefined): void {
    if (!next) return;
    this.finish();
    // Not in every browser's types yet. Where it is not known the style sheet does the same.
    next.focus({ focusVisible: true });
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.stay(next);
  }

  private stay(on: HTMLElement): void {
    const box = () => on.getBoundingClientRect();
    const dialog = on.closest<HTMLElement>(MENU);
    this.last = dialog ? lying(dialog, box) : box();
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
    this.stay(on);
    // It goes in under a finger that is not there.
    on.dispatchEvent(new Event('pad:press', { bubbles: true }));
    on.setAttribute('data-pressed', '');
    window.setTimeout(() => {
      on.removeAttribute('data-pressed');
    }, PRESSED);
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
      on.matches(':is(.kit-grid, .kit-tiles, .kit-list) [aria-pressed="true"]') &&
      this.actions(dialog);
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

  private turn(dialog: HTMLElement, step: number): void {
    const tab = [...dialog.querySelectorAll(OPEN)].find((each) => each.checkVisibility());
    if (!tab) {
      this.leap(dialog, step);
      return;
    }
    const [back, on] = upright(tab) ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const key = step < 0 ? back : on;
    tab.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  /** A long page has parts (`data-part`), and goes from one to the next without all between them. */
  private leap(dialog: HTMLElement, step: number): void {
    const parts = [...dialog.querySelectorAll<HTMLElement>('[data-part]')].filter(
      (part) => part.checkVisibility() && this.controls(part).length,
    );
    const at = parts.findIndex((part) => part.contains(document.activeElement));
    const next = parts[at < 0 ? (step > 0 ? 0 : parts.length - 1) : at + step];
    if (!next) return;
    next.scrollIntoView({ block: 'start' });
    this.focus(this.controls(next)[0]);
  }

  dispose(): void {
    this.gone.abort();
    this.finish();
  }
}

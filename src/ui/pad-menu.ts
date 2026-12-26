import { BESIDE, reach, type Box } from '../core';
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

  constructor(private readonly root: HTMLElement) {}

  private get dialog(): HTMLDialogElement | null {
    const on = document.activeElement?.closest<HTMLDialogElement>('dialog[open]');
    if (on) return on;
    const all = [...this.root.querySelectorAll<HTMLDialogElement>('dialog[open]')];
    return all.findLast((each) => !each.matches(BESIDE)) ?? all.at(-1) ?? null;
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
    const beside = dialog.matches(BESIDE);
    const way = ways[code];
    if (way) {
      this.go(dialog, way);
      return true;
    }
    switch (code) {
      case 'PadA':
        // It came up by itself just now, and they may have meant to jump.
        if (!dialog.hasAttribute('data-fresh')) this.use(dialog);
        return true;
      case 'PadX': {
        // They look at something else that can be used.
        if (dialog.hasAttribute('data-other')) return false;
        const more = this.on(dialog)?.matches('[data-swift]') && this.actions(dialog);
        if (more) this.focus(more);
        return !!more;
      }
      case 'PadMenu':
        // The pause menu knows its own button, wherever that has been moved to.
        if (beside || dialog.classList.contains('pause-menu')) return false;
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
    this.focus(
      (tab && best?.closest('[role="tablist"]')?.querySelector<HTMLElement>(OPEN)) || best,
    );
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
    if (!tab) return;
    const [back, on] = upright(tab) ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const key = step < 0 ? back : on;
    tab.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  dispose(): void {
    this.finish();
  }
}

import { smooth } from './step-in';

/** Seconds in which the view comes back to somebody who has stepped out. */
const LIGHTENS = 0.45;

/** The moment of dark in which somebody goes from one side of a door to the other. */
export class Veil {
  readonly element = document.createElement('div');

  constructor() {
    this.element.className = 'helm-veil';
    this.element.hidden = true;
  }

  /** 0 is a clear view, and 1 is none. */
  set(dark: number): void {
    const { element } = this;
    element.hidden = dark <= 0;
    element.style.transition = '';
    element.style.opacity = smooth(Math.min(1, Math.max(0, dark) * 1.25)).toFixed(3);
  }
  /** They are through, and nobody asks after it any more. The light never comes back all at once. */
  lift(): void {
    const { style } = this.element;
    style.transition = `opacity ${String(LIGHTENS)}s ease-out`;
    style.opacity = '0';
  }
  /** Gone, at once. */
  drop(): void {
    this.element.hidden = true;
  }
}

import { follows } from '../core';

/**
 * A single native modal owns focus. Each nested view remembers the control that opened it. With a
 * `page`, the views are guests in a dialog that somebody else opens and shuts, and the page is only
 * there while it has one of them on it.
 */
export class Layers {
  private readonly stack: { view: HTMLElement; trigger: HTMLElement }[] = [];
  /** What the dialog was called before the first view gave it another name. */
  private name = '';

  /** Called before the size of what is on the dialog changes. */
  private readonly follow: () => void;

  constructor(
    private readonly dialog: HTMLDialogElement,
    private readonly page?: HTMLElement,
  ) {
    this.follow = follows(dialog, page);
  }

  get depth(): number {
    return this.stack.length;
  }

  push(view: HTMLElement, trigger: HTMLElement): void {
    this.follow();
    const previous = this.stack.at(-1);
    if (previous) previous.view.hidden = true;
    else this.name = this.dialog.getAttribute('aria-labelledby') ?? '';
    this.stack.push({ view, trigger });
    view.hidden = false;
    if (this.page) {
      this.page.hidden = false;
      trigger.setAttribute('aria-current', 'page');
    }
    const title = view.querySelector('h2');
    if (title) this.dialog.setAttribute('aria-labelledby', title.id);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.scrollTop = 0;
    view.querySelector<HTMLElement>('[data-focus]')?.focus();
  }

  back(): void {
    this.follow();
    const trigger = this.pop();
    if (this.page) this.page.hidden = !this.depth;
    else if (!this.depth) this.dialog.close();
    trigger?.focus();
  }

  /** Take every view away, and leave the keyboard where it is. */
  clear(): void {
    this.follow();
    while (this.depth) this.pop();
    if (this.page) this.page.hidden = true;
  }

  private pop(): HTMLElement | undefined {
    const layer = this.stack.pop();
    if (!layer) return undefined;
    layer.view.hidden = true;
    layer.trigger.removeAttribute('aria-current');
    const previous = this.stack.at(-1);
    if (previous) previous.view.hidden = false;
    const title = previous ? previous.view.querySelector('h2')?.id : this.name;
    if (title) this.dialog.setAttribute('aria-labelledby', title);
    return layer.trigger;
  }
}

/** A single native modal owns focus. Each nested view remembers the control that opened it. */
export class Layers {
  private readonly stack: { view: HTMLElement; trigger: HTMLElement }[] = [];

  constructor(private readonly dialog: HTMLDialogElement) {}

  push(view: HTMLElement, trigger: HTMLElement): void {
    const previous = this.stack.at(-1);
    if (previous) previous.view.hidden = true;
    this.stack.push({ view, trigger });
    view.hidden = false;
    const title = view.querySelector('h2');
    if (title) this.dialog.setAttribute('aria-labelledby', title.id);
    if (!this.dialog.open) this.dialog.showModal();
    this.dialog.scrollTop = 0;
    view.querySelector<HTMLElement>('[data-focus]')?.focus();
  }

  back(): void {
    const layer = this.stack.pop();
    if (!layer) return;
    layer.view.hidden = true;
    const previous = this.stack.at(-1);
    if (previous) {
      previous.view.hidden = false;
      const title = previous.view.querySelector('h2');
      if (title) this.dialog.setAttribute('aria-labelledby', title.id);
    } else this.dialog.close();
    layer.trigger.focus();
  }
}

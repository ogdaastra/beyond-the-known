import { el } from './el';

export interface Vital {
  readonly name: string;
  /** From 1, which is well, to 0. */
  readonly level: number;
  readonly low: boolean;
}

/** A row of levels, each a ring like those on the bracelet, with its number and its name. */
export function vitals() {
  const root = el('div', 'kit-vitals');
  const rows = new Map<string, { row: HTMLElement; reading: HTMLElement; fill: HTMLElement }>();
  function make(name: string) {
    const reading = el('strong');
    const fill = el('i');
    const row = el('div', '', fill, reading, el('span', '', name));
    row.setAttribute('role', 'meter');
    row.setAttribute('aria-label', name);
    row.setAttribute('aria-valuemin', '0');
    row.setAttribute('aria-valuemax', '100');
    const made = { row, reading, fill };
    rows.set(name, made);
    return made;
  }
  return {
    root,
    show(list: readonly Vital[]): void {
      const now = list.map(({ name, level, low }) => {
        const { row, reading, fill } = rows.get(name) ?? make(name);
        const share = Math.max(0, Math.min(1, level));
        const percent = String(Math.ceil(share * 100));
        if (reading.textContent !== percent) {
          reading.textContent = percent;
          row.setAttribute('aria-valuenow', percent);
        }
        row.toggleAttribute('data-low', low);
        fill.style.setProperty('--level', share.toFixed(3));
        return row;
      });
      if (now.some((row, i) => root.children[i] !== row) || root.children.length !== now.length)
        root.replaceChildren(...now);
    },
  };
}

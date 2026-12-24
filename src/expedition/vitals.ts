import { el } from './el';

export interface Vital {
  readonly name: string;
  /** From 1, which is well, to 0. */
  readonly level: number;
  readonly low: boolean;
}

/** A row of levels, each with its name, its number and a bar. */
export function vitals() {
  const root = el('div', 'kit-vitals');
  const rows = new Map<string, { row: HTMLElement; reading: HTMLElement; fill: HTMLElement }>();
  function make(name: string) {
    const reading = el('strong');
    const fill = el('i');
    const row = el('div', '', el('span', '', name), reading, el('em', '', fill));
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
      root.replaceChildren(
        ...list.map(({ name, level, low }) => {
          const { row, reading, fill } = rows.get(name) ?? make(name);
          const percent = String(Math.ceil(Math.max(0, Math.min(1, level)) * 100));
          reading.textContent = `${percent}%`;
          row.setAttribute('aria-valuenow', percent);
          row.toggleAttribute('data-low', low);
          fill.style.transform = `scaleX(${String(level)})`;
          return row;
        }),
      );
    },
  };
}

import { Color } from 'three';
import { surfaceTint, underwaterTint } from './water';

/** Display sRGB directly, outside scene exposure, so an artist can compare exact targets. */
export function waterReview(): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'water-review';
  const label = document.createElement('label');
  const range = document.createElement('input');
  range.type = 'range';
  range.min = '0';
  range.max = '50';
  range.value = '12';
  range.setAttribute('aria-label', 'Sight path through water in metres');
  const distance = document.createElement('span');
  label.append('Sight path', range, distance);
  const row = document.createElement('div');
  const chips = [
    ['Down', surfaceTint, 1],
    ['Grazing', surfaceTint, 0.1],
    ['Level', underwaterTint, 0],
    ['Up', underwaterTint, 1],
  ] as const;
  const tint = new Color();
  const samples = chips.map(([title, sample, direction]) => {
    const chip = document.createElement('div');
    const swatch = document.createElement('div');
    swatch.className = 'water-chip';
    const code = document.createElement('span');
    chip.append(title, swatch, code);
    row.append(chip);
    return (metres: number) => {
      const hex = '#' + sample(metres, direction, tint).getHexString().toUpperCase();
      swatch.style.backgroundColor = hex;
      code.textContent = hex;
    };
  });
  function update() {
    const metres = range.valueAsNumber;
    distance.textContent = String(metres) + ' m';
    range.setAttribute('aria-valuetext', distance.textContent);
    for (const sample of samples) sample(metres);
  }
  range.oninput = update;
  update();
  panel.append(row, label);
  panel.hidden = true;
  return panel;
}

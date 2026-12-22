import { Color } from 'three';
import { seaHue } from '../sea-optics';

/** Display sRGB directly, outside scene exposure, so an artist can compare exact targets. */
export function waterReview(): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'water-review';
  const label = document.createElement('label');
  const range = document.createElement('input');
  range.type = 'range';
  range.min = '0';
  range.max = '130';
  range.value = '12';
  range.setAttribute('aria-label', 'Depth in metres');
  const distance = document.createElement('span');
  label.append('Depth', range, distance);
  const row = document.createElement('div');
  const chips = [
    ['Up', -8],
    ['Level', 0],
    ['Down', 8],
  ] as const;
  const tint = new Color();
  const samples = chips.map(([title, further]) => {
    const chip = document.createElement('div');
    const swatch = document.createElement('div');
    swatch.className = 'water-chip';
    const code = document.createElement('span');
    chip.append(title, swatch, code);
    row.append(chip);
    return (metres: number) => {
      const hex =
        '#' +
        seaHue(metres + further, tint)
          .getHexString()
          .toUpperCase();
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

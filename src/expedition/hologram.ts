import { el } from './el';
import './hologram.css';

const SVG = 'http://www.w3.org/2000/svg';
/** Milliseconds that a tear lasts, one entry for each shape that it has on the way. */
const TEAR = [55, 70, 45] as const;
/** The strips that slip, by their least and most height in shares of the picture. */
const STRIPS = [
  [0.035, 0.075],
  [0.012, 0.03],
  [0.006, 0.018],
] as const;
const RED = '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0';
/** Two halves over each other let less through than the one picture did, and would leave a dark bar. */
const THIN = '1.33 0 0 0 0  0 1.33 0 0 0  0 0 1.33 0 0  0 0 0 0.75 0';
const REST = '0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0';

function shape(name: string, attributes: Readonly<Record<string, string>>, ...inside: Element[]) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...inside);
  return node;
}

/**
 * What is wrong with a picture that stands in the air: a band of light that wanders down it, and
 * now and then a line or two that slip sideways. The style sheet does the rest. None of it moves
 * for somebody who asked for less motion. `name` is what the style sheet calls its tear.
 */
export function hologram(dialog: HTMLElement, name = 'holo-tear') {
  // Each strip is cut out of the picture and put back a little to the side, its red not quite as far.
  const strips = STRIPS.map(([least, most], i) => {
    const id = String(i);
    const cut = shape('feFlood', { result: `hole${id}`, x: '-0.05', width: '1.1' });
    const part = (values: string, name: string) => ({
      move: shape('feOffset', { in: 'SourceGraphic', x: '-0.05', width: '1.1' }),
      keep: shape('feColorMatrix', { values, result: name + id }),
    });
    const red = part(RED, 'red');
    const rest = part(REST, 'rest');
    const join = shape('feBlend', {
      in: `red${id}`,
      in2: `rest${id}`,
      mode: 'screen',
    });
    const thin = shape('feColorMatrix', { values: THIN, result: `strip${id}` });
    const all = [cut, red.move, red.keep, rest.move, rest.keep, join, thin];
    return {
      all,
      slip: () => {
        const height = least + Math.random() * (most - least);
        const y = String(Math.random() * (1 - height));
        for (const node of all) {
          node.setAttribute('y', y);
          node.setAttribute('height', String(height));
        }
        const far = (Math.random() < 0.5 ? -1 : 1) * (0.006 + 0.016 * Math.random());
        red.move.setAttribute('dx', String(far * 0.55));
        rest.move.setAttribute('dx', String(far));
      },
    };
  });
  const holes = strips.map((_, i) =>
    shape('feComposite', {
      in: i ? `left${String(i - 1)}` : 'SourceGraphic',
      in2: `hole${String(i)}`,
      operator: 'out',
      result: `left${String(i)}`,
    }),
  );
  const filter = shape(
    'filter',
    {
      id: name,
      x: '-0.05',
      y: '-0.02',
      width: '1.1',
      height: '1.04',
      primitiveUnits: 'objectBoundingBox',
      'color-interpolation-filters': 'sRGB',
    },
    ...strips.flatMap(({ all }) => all),
    ...holes,
    shape(
      'feMerge',
      {},
      ...[`left${String(strips.length - 1)}`, ...strips.map((_, i) => `strip${String(i)}`)].map(
        (name) => shape('feMergeNode', { in: name }),
      ),
    ),
  );
  const plate = shape('svg', { class: 'holo-plate', 'aria-hidden': 'true' }, filter);
  const band = el('div', 'holo-band');
  band.setAttribute('aria-hidden', 'true');
  // The picture again, fainter, further back and a little later. Only one on the wrist has these.
  const echoes = [0, 1].map(() => {
    const echo = el('div', 'holo-echo');
    echo.setAttribute('aria-hidden', 'true');
    return echo;
  });
  dialog.append(plate, band, ...echoes);
  const touch = el('div', 'holo-touch');
  touch.setAttribute('aria-hidden', 'true');
  dialog.append(touch);
  dialog.addEventListener('pointerdown', ({ target, offsetX, offsetY }) => {
    if (target instanceof HTMLElement) press(target.closest('button'), target, offsetX, offsetY);
  });
  // A controller has no place on a button. It says that it has pressed one, and that is its middle.
  dialog.addEventListener('pad:press', ({ target }) => {
    if (target instanceof HTMLElement)
      press(target, target, target.offsetWidth / 2, target.offsetHeight / 2);
  });
  /** Light runs out from where a button was touched. `x` and `y` are on `from`, as it lies there. */
  function press(on: HTMLElement | null, from: HTMLElement, x: number, y: number): void {
    if (!on || still()) return;
    let at: HTMLElement | null = from;
    while (at && at !== dialog) {
      x += at.offsetLeft - at.scrollLeft;
      y += at.offsetTop - at.scrollTop;
      const up: Element | null = at.offsetParent;
      // Whatever scrolls between the two moves it as well.
      for (let box: Element | null = at.parentElement; box && box !== up; box = box.parentElement) {
        x -= box.scrollLeft;
        y -= box.scrollTop;
      }
      at = up instanceof HTMLElement ? up : null;
    }
    touch.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    for (const one of touch.getAnimations()) one.cancel();
    touch.animate(
      { opacity: [0.95, 0], scale: ['0.15', '1'] },
      { duration: 380, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
    );
  }
  let timer = 0;

  const still = () =>
    dialog.closest('[data-motion]')?.getAttribute('data-motion') === 'reduced' ||
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tear(at = 0): void {
    clearTimeout(timer);
    const lasts = TEAR[at];
    if (lasts === undefined || still()) {
      dialog.removeAttribute('data-tear');
      wait();
      return;
    }
    for (const { slip } of strips) slip();
    dialog.setAttribute('data-tear', '');
    timer = window.setTimeout(tear, lasts, at + 1);
  }
  function wait(): void {
    timer = window.setTimeout(tear, 3500 + Math.random() * 5000);
  }
  return {
    start: wait,
    /** Another picture takes the place of this one. */
    turn(): void {
      if (dialog.hasAttribute('data-tear')) return;
      tear(1);
    },
    stop(): void {
      clearTimeout(timer);
      dialog.removeAttribute('data-tear');
    },
  };
}

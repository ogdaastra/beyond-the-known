import type { Pattern } from './livery';

const SVG = 'http://www.w3.org/2000/svg';
const draw = (tag: string, of: Readonly<Record<string, string>>, ...inside: Element[]) => {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(of)) node.setAttribute(key, value);
  node.append(...inside);
  return node;
};

/** The hull from above with its nose at the top, a metre to every ten. */
const HULL =
  'M0-15C3-15 5-13.5 6-10.5C11-9.5 18-5 24.5 4.5C17 3.6 12 5 7.6 9.4C6 13 4 19 2.6 21H-2.6C-4 19-6 13-7.6 9.4C-12 5-17 3.6-24.5 4.5C-18-5-11-9.5-6-10.5C-5-13.5-3-15 0-15Z';
/** What is on the starboard wing. The other one has the same. */
const marks: Record<Pattern, string> = {
  plain: '',
  band: 'M14.5-12H18.7V9H14.5Z',
  stripes: 'M12-12h1.5V9H12ZM15-12h1.5V9H15ZM18-12h1.5V9H18ZM21-12h1.5V9H21Z',
  chevrons: 'M8.5-12L25-1.5V1L8.5-9.5ZM8.5-7L25 3.5V6L8.5-4.5ZM8.5-2L25 8.5V11L8.5 .5Z',
  tips: 'M19-12H26V9H19Z',
  shoulders: 'M9-6.5C11.5-9 16-6.6 17-2.6C15.5-3.6 13-3.6 11.6-1C9.5-1 8-4 9-6.5Z',
  eyes: 'M15.6-3.4a3.2 3.2 0 1 1-.01 0ZM15.6-2.3a2.1 2.1 0 1 0 .01 0ZM15.2-1.4a1.2 1.2 0 1 1-.01 0Z',
  swell:
    'M9-5.6q2.4-1.7 4.6 0t4.6 0V-4.4q-2.4 1.7-4.6 0t-4.6 0ZM9-2q2.4-1.7 4.6 0t4.6 0t4.6 0V-.8q-2.4 1.7-4.6 0t-4.6 0t-4.6 0ZM9 1.6q2.4-1.7 4.6 0t4.6 0V2.8q-2.4 1.7-4.6 0t-4.6 0Z',
};

/** A wing with a pattern on it, in the colours that are on the hull. */
export function wingSign(pattern: Pattern): SVGElement {
  const id = `wing-${pattern}`;
  const mark = () => draw('path', { d: marks[pattern], 'fill-rule': 'evenodd' });
  const port = mark();
  port.setAttribute('transform', 'scale(-1 1)');
  return draw(
    'svg',
    { viewBox: '-26 -17 52 40', 'aria-hidden': 'true', class: 'wing-sign' },
    draw('clipPath', { id }, draw('path', { d: HULL })),
    draw('path', { d: HULL, class: 'wing-skin' }),
    draw('g', { 'clip-path': `url(#${id})`, class: 'wing-ink' }, mark(), port),
    draw('path', {
      d: 'M6-10.5C11-9.5 18-5 24.5 4.5M-6-10.5C-11-9.5-18-5-24.5 4.5',
      class: 'wing-trim',
    }),
  );
}

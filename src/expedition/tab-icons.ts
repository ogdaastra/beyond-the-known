const SVG = 'http://www.w3.org/2000/svg';

/** Drawn with the same thin line as the signs of the game's own menu. */
const paths = {
  pack: 'M6 21V10a6 6 0 0 1 12 0v11ZM9 5V4a3 3 0 0 1 6 0v1M9 13h6v4H9Z',

  build: 'M12 3 21 8v8l-9 5-9-5V8ZM3 8l9 5 9-5M12 13v8',
  materials: 'M12 3l5 5-5 13L7 8ZM7 8h10M12 3v18',
  findings: 'M4 6h5m-5 6h4m-4 6h6M15 6a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm3.500 8.500L22 18',
} as const;
/** The kinds of things that the findings are sorted into. */
const kinds = {
  all: 'M4 5h7v6H4ZM13 5h7v6h-7ZM4 13h7v6H4ZM13 13h7v6h-7Z',
  flora: 'M12 21V9M12 13Q6 13 5 6q7 0 7 7Zm0-3q0-6 7-7 0 7-7 7',
  fauna: 'M3 12q5-6 11-2l5-4v12l-5-4Q8 18 3 12Zm4-.500h.1',
  architecture: 'M4 20h16M6 20V9m4 11V9m4 11V9m4 11V9M4 9h16L12 4Z',
  artefact: 'M12 3l7 5v8l-7 5-7-5V8ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  inscription: 'M6 3h12v18H6ZM9 8l3 3 3-3M9 13h6M9 17h3',
  signal: 'M12 21v-9M8.500 15a5 5 0 1 1 7 0M5.500 18a9 9 0 1 1 13 0',
  phenomenon: 'M3 9q3-4 6 0t6 0 6 0M3 15q3-4 6 0t6 0 6 0',
  place: 'M12 21q-7-7-7-11a7 7 0 0 1 14 0q0 4-7 11ZM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  questions:
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300q-1 .500-1 1.700M12 16.500v.100',
  depths: 'M12 3v15m-5-5 5 5 5-5M4 21h16',
  homes: 'M3 19a9 9 0 0 1 18 0ZM10 19v-4h4v4M12 10V5m0 0h4',
  expedition:
    'M5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm2-2h6a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7m0-3 3 3-3 3',
} as const;

export const tabIcon = (name: keyof typeof paths) => sign(paths[name]);
export const kindIcon = (name: keyof typeof kinds) => sign(kinds[name]);

/** A sign on a grid of 24, drawn with one thin line. */
export function sign(d: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('menu-icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

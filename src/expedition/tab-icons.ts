const SVG = 'http://www.w3.org/2000/svg';

/** Drawn with the same thin line as the signs of the game's own menu, which stand under them. */
const paths = {
  pack: 'M6 21V10a6 6 0 0 1 12 0v11ZM9 5V4a3 3 0 0 1 6 0v1M9 13h6v4H9Z',
  make: 'M4 20h16M6 20v-5h12v5M12 3v6m-3-3 3 3 3-3M9 12h6',
  build: 'M12 3 21 8v8l-9 5-9-5V8ZM3 8l9 5 9-5M12 13v8',
  homes: 'M3 19a9 9 0 0 1 18 0ZM10 19v-4h4v4M12 10V5m0 0h4',
  plan: 'M5 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm2-2h6a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7m0-3 3 3-3 3',
  guide: 'M12 3l5 5-5 13L7 8ZM7 8h10M12 3v18',
} as const;

export function tabIcon(name: keyof typeof paths): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('menu-icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

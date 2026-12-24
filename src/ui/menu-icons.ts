/** One stroke weight for both the field controls and their larger menu versions. */
const paths = {
  play: 'M7 4.5 19 12 7 19.5Z',
  plus: 'M5 12h14M12 5v14',
  saves: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 11h18',
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  difficulty: 'M2 19 9 6l4 7 3-5 6 11Zm7 0 4-6',
  journal: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5Q16 3 12 6v14',
  keys: 'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15.5h8',
  replay: 'M3 5v6h6M3.5 11A8.5 8.5 0 1 1 6 18',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  back: 'M21 12H3m7-7-7 7 7 7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  chevron: 'm9 6 6 6-6 6',
  pause: 'M8 5v14m8-14v14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
};

export type MenuIcon = keyof typeof paths;

export function icon(name: MenuIcon) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('menu-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

export function menuAction(control: HTMLElement, name: MenuIcon, primary = false) {
  control.classList.add('menu-action');
  control.classList.toggle('primary', primary);
  // The words have an element of their own, so that they can be moved like the signs beside them.
  const words = document.createElement('span');
  words.append(...control.childNodes);
  control.append(words);
  control.prepend(icon(name));
  control.append(icon(primary ? 'arrow' : 'chevron'));
}

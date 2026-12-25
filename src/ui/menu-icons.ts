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
  skull:
    'M8 20v-3a8 8 0 1 1 8 0v3ZM12 20v-2.500M8.700 11.500a.8.8 0 1 0 .1 0m6.500 0a.8.8 0 1 0 .1 0',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  back: 'M21 12H3m7-7-7 7 7 7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  chevron: 'm9 6 6 6-6 6',
  pause: 'M8 5v14m8-14v14',
  scan: 'M4 8V5q0-1 1-1h3m8 0h3q1 0 1 1v3m0 8v3q0 1-1 1h-3m-8 0H5q-1 0-1-1v-3M7 12h10',
  hear: 'M12 20v-8M8.500 15a5 5 0 1 1 7 0M5.500 18a9 9 0 1 1 13 0',
  read: 'M6 3h12v18H6ZM9 8h6m-6 4h6m-6 4h3',
  see: 'M2 12q10-10 20 0-10 10-20 0Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  question:
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300q-1 .500-1 1.700M12 16.500v.100',
  insight: 'M9 18h6m-5 3h4M8.500 15a6 6 0 1 1 7 0v3h-7Z',
  blueprint: 'M4 5h16v14H4ZM8 5v14M11 15v-3l3.500-3 3 3v3Z',
  depth: 'M12 3v15m-5-5 5 5 5-5M4 21h16',
  material: 'M12 3l5 5-5 13L7 8ZM7 8h10M12 3v18',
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

import { sign } from './tab-icons';

/** What stands for each group of things on a sheet of light. Drawn with the line of the other signs. */
export const shelfSigns = {
  tools: 'M4 9q8-7 16 0M12 5.500V21M9.500 21h5M12 9.500l-3-.500m3 .500 3-.500',
  suits: 'M9 3h6l5 5-2 4-2-1.500V21h-3v-6h-2v6H8V10.500L6 12 4 8ZM9 3a3 3 0 0 0 6 0M9 12h6',
  gear: 'M7 3h6v8q0 3 4 5l3 5H9L7 13ZM7 9h6M11 21l-1-6m5 6-3-6',
  supplies: 'M9 3h6v3H9ZM10 6v3l-3 3v9h10v-9l-3-3V6M7 15h10',
  components: 'M7 7h10v10H7ZM10 10h4v4h-4ZM9 7V3m6 4V3M9 21v-4m6 4v-4M3 9h4m-4 6h4m10-6h4m-4 6h4',
  machine: 'M4 5h16v14H4ZM4 9h16M8 5v4m8-4v4M8 13h8M8 16h5',
  photos: 'M3 6h18v13H3ZM3 16l5-5 4 4 3-3 6 5M16.500 8.500a1 1 0 1 0 .1 0Z',
  fragments: 'M4 5h7l-2 5 3 3-3 6H4ZM14 5h6v14h-7l3-6-3-3Z',
  manta: 'M12 6q3 3 10 5-6 1-8 4l-2 5-2-5q-2-3-8-4 7-2 10-5ZM10.500 11h3',
  strider: 'M3 14V9h10l4 3h4v2ZM7 15a3 3 0 1 0 .1 0ZM17 15a3 3 0 1 0 .1 0ZM6 9V6h5v3',
  atlas: 'M8 3h8v6H8ZM10 9v3m4-3v3M7 12h10v4H7ZM8 16l-2 5m10-5 2 5M7 13l-4 4m14-4 4 4M10.500 6h3',
  horizon: 'M2 13h20l-3 6H6ZM6 13V9h9l2 4M10 9V5h3v4M8 11h.1m2.900 0h.1',
  vehicle: 'M3 14q1-6 9-6t9 6q-2 4-9 4t-9-4ZM10 8V5h4v3M8 13a1.500 1.500 0 1 0 .1 0ZM15 12.500h3',
  rooms: 'M3 9l5-4h8l5 4v8l-4 3H7l-4-3ZM12 10a3 3 0 1 0 .1 0Z',
  power: 'M13 3 6 13h5l-1 8 8-11h-6Z',
  works: 'M4 21V4h16v17ZM4 13h16M8 8h8M9 17h6',
  comforts: 'M5 12V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v4M3 12h3v4h12v-4h3v7H3ZM6 19v2m12-2v2',
  outside: 'M12 21V8M8 21h8M8 8h8l-1.500-5h-5ZM4 6l-2 1m18-1 2 1M4 10l-2-.500m18 .500 2-.500',
  trials: 'M9 3h6M10 3v7l-6 9q0 2 2 2h12q2 0 2-2l-6-9V3M7.500 15h9',
  finished: 'M9 3h6M10 3v7l-6 9q0 2 2 2h12q2 0 2-2l-6-9V3M9 16.500l2 2 4-4',
  mineral: 'M4 15l3-8 6-2 6 4 2 6-4 5H8ZM7 7l5 5 7-3m-7 3-2 8',
  crystal: 'M12 3l4 6-1 12H9L8 9ZM8 9h8M4 13l3-2m13 2-3-2M5 21l-1-8m15 8 1-8',
  organic: 'M12 21V9M12 13Q6 13 5 6q7 0 7 7Zm0-3q0-6 7-7 0 7-7 7',
  rare: 'M7 4h10l4 6-9 11L3 10ZM3 10h18M9 10l3 11 3-11-3-6Z',
  equipment: 'M7 21V10a5 5 0 0 1 10 0v11ZM10 5V3h4v2M10 13h4v4h-4Z',
  keepsake: 'M4 10h16v10H4ZM3 6h18v4H3ZM12 6v14M12 6Q6 5 8 3q3-1 4 3 1-4 4-3 2 2-4 3',
  arrival_basin: 'M2 9q5 0 6 5t4 5q3 0 4-5t6-5M9 9q3-2 6 0',
  submerged_ruins: 'M4 21h16M6 21V9m4 12V12m4 9V7m4 14v-6M4 5q4-3 8 0t8 0',
  silent_city: 'M3 21h18M5 21V11h4v10M10 21V4h4v17M15 21v-8h4v8M12 8v.1m0 3.900v.1',
  drowned_expanse: 'M3 8q3-4 6 0t6 0 6 0M3 17q9-6 18 0M7 21h10',
  the_fracture: 'M3 6h7l-2 6 3 3-2 6M21 6h-7l-1 5 3 4-1 6',
  the_hollow: 'M3 20V12a9 9 0 0 1 18 0v8M8 20v-7a4 4 0 0 1 8 0v7',
  the_sounding: 'M4 5h16M7 9h10M9.500 13h5M12 17v4m-2-2 2 2 2-2',
} as const;

export type ShelfSign = keyof typeof shelfSigns;

export const shelfSign = (name: ShelfSign) => sign(shelfSigns[name]);
export const isSign = (name: string): name is ShelfSign => name in shelfSigns;

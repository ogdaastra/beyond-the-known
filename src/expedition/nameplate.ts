import type { Vessel } from './fleet';

/** What a vehicle is called and how full its cell is, for whoever stands in front of it. */
export const nameplate = ({ name, charge }: Pick<Vessel, 'name' | 'charge'>): string =>
  `${name} · ${String(Math.ceil(charge * 100))}% charged`;

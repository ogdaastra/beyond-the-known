import { components } from './components';
import type { Models } from './models';
import { sheets } from './photo';
import { supplies } from './supplies';
import { lamps, tools } from './tools';
import { wear } from './wear';
import { modules } from './modules';
import { Smith, type Piece } from './smith';

/** Everything that can be made, as it lies on the plate when it is done. */
export const printed: Models = {
  ...components,
  ...supplies,
  ...tools,
  ...lamps,
  ...wear,
  ...modules,
};

/** One that is made. What it stands on while it is shown can be left out. */
export function make(item: string, stand = true): Piece | null {
  const model = printed[item] ?? sheets[item];
  if (!model) return null;
  const [size, build] = model;
  const smith = new Smith(null, stand ? null : 'stand');
  build(smith);
  return smith.finish(size);
}

import { buffersOf, pack, type Packed } from './packed';
import { drawHeld, heldNames, type HeldName } from './printed/held';

export interface HeldReply {
  readonly name: HeldName;
  readonly solid: Packed;
  readonly clear: Packed | null;
}

/** Each takes up to a third of a second, with the dark in all of its corners. */
for (const name of heldNames) {
  const made = drawHeld(name);
  const [solid, clear] = [pack(made.solid), made.clear && pack(made.clear)];
  self.postMessage({ name, solid, clear } satisfies HeldReply, {
    transfer: [solid, clear].flatMap((one) => (one ? buffersOf(one) : [])),
  });
}
self.close();

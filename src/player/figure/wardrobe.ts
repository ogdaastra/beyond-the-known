import type { BufferGeometry } from 'three';
import { suitLook, type SuitLook } from '../../contracts';
import { figureShape } from './shape';

/** What they have on their head, drawn from between the eyes. */
export type Headgear = (look: SuitLook, bare: boolean) => BufferGeometry;

/**
 * The explorer in whatever they wear, drawn once for all the places that they are seen in. Only the
 * suit that was worn last is kept, and nothing is drawn before somebody looks.
 */
export class Wardrobe {
  private readonly made = new Map<string, { look: SuitLook; shape: BufferGeometry }>();

  constructor(
    private readonly headgear: Headgear,
    private readonly wears: () => string | undefined,
  ) {}

  /** In a `plain` suit, or in theirs, and with a mask before their face or without one. */
  shape(bare = false, plain = false): BufferGeometry {
    const look = suitLook(plain ? null : this.wears());
    const key = `${String(bare)}${String(plain)}`;
    const known = this.made.get(key);
    if (known?.look === look) return known.shape;
    known?.shape.dispose();
    const head = this.headgear(look, bare);
    const shape = figureShape(look, head, bare);
    head.dispose();
    this.made.set(key, { look, shape });
    return shape;
  }

  dispose(): void {
    for (const { shape } of this.made.values()) shape.dispose();
    this.made.clear();
  }
}

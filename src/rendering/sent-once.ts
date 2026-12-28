import type { WebGLRenderer } from 'three';

type Numbers = ArrayLike<number>;
/** What three keeps for each uniform of a program. Its types leave this out. */
interface Uniform {
  readonly type?: number;
  readonly size?: number;
  setValue(gl: WebGL2RenderingContext, value: unknown, textures: unknown): void;
}
type Upload = (
  gl: WebGL2RenderingContext,
  list: readonly Uniform[],
  values: unknown,
  textures: unknown,
) => void;
interface Uniforms {
  upload: Upload;
}

/** Numbers in each entry of a list, by the kind of uniform. A list of pictures is none of these. */
const NUMBERS: Readonly<Record<number, number>> = {
  0x1406: 1, // FLOAT
  0x8b50: 2, // FLOAT_VEC2
  0x8b51: 3, // FLOAT_VEC3
  0x8b52: 4, // FLOAT_VEC4
  0x8b5b: 9, // FLOAT_MAT3
  0x8b5c: 16, // FLOAT_MAT4
};
type Entry = Partial<Record<'x' | 'y' | 'z' | 'w', number>> & { readonly elements?: Numbers };

/** Write a list of vectors, matrices or plain numbers over what was there. Returns if any of it is new. */
export function overwrite(kept: Float64Array, value: ArrayLike<unknown>, each: number): boolean {
  let fresh = false;
  const put = (at: number, next: number) => {
    if (kept[at] === next) return;
    kept[at] = next;
    fresh = true;
  };
  if (typeof value[0] === 'number') {
    for (let i = 0; i < value.length; i++) put(i, value[i] as number);
    return fresh;
  }
  for (let i = 0, at = 0; at < kept.length; i++, at += each) {
    const entry = value[i] as Entry | undefined;
    if (entry?.elements) {
      for (let k = 0; k < each; k++) put(at + k, entry.elements[k] ?? NaN);
      continue;
    }
    // Not a number is never the same as anything, so whatever is not known here is always sent.
    put(at, entry?.x ?? NaN);
    put(at + 1, entry?.y ?? NaN);
    if (each > 2) put(at + 2, entry?.z ?? NaN);
    if (each > 3) put(at + 3, entry?.w ?? NaN);
  }
  return fresh;
}

const spared = new WeakSet<Uniform>();

function spare(uniform: Uniform) {
  const each = NUMBERS[uniform.type ?? 0];
  if (!each || !uniform.size || spared.has(uniform)) return;
  spared.add(uniform);
  const kept = new Float64Array(uniform.size * each).fill(NaN);
  const send = uniform.setValue.bind(uniform);
  uniform.setValue = (gl, value, textures) => {
    const list = value as ArrayLike<unknown>;
    const known = typeof list[0] !== 'number' || list.length <= kept.length;
    if (!known || overwrite(kept, list, each)) send(gl, value, textures);
  };
}

const helped = new WeakSet<Uniforms>();

/**
 * A program on the graphics card keeps what it was told. For single numbers and vectors three
 * remembers that, but it sends whole lists again for every material it draws, and each thing in the
 * sea has nine of them. From now on a list is only sent when something in it has changed.
 * It needs one finished program to begin with, and returns whether there was one.
 */
export function sendOnce(renderer: WebGLRenderer): boolean {
  for (const program of renderer.info.programs ?? []) {
    const made = program as unknown as { isReady(): boolean; getUniforms(): object };
    if (!made.isReady()) continue;
    const uniforms = made.getUniforms().constructor as unknown as Uniforms;
    if (helped.has(uniforms)) return true;
    helped.add(uniforms);
    const upload = uniforms.upload;
    const seen = new WeakSet<readonly Uniform[]>();
    uniforms.upload = (gl, list, values, textures) => {
      if (!seen.has(list)) {
        seen.add(list);
        list.forEach(spare);
      }
      upload(gl, list, values, textures);
    };
    return true;
  }
  return false;
}

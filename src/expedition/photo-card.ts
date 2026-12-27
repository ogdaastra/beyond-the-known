import type { MeshBasicMaterial } from 'three';
import {
  BufferGeometry,
  Float32BufferAttribute,
  MeshLambertMaterial,
  Vector4,
  type Material,
  type Texture,
} from 'three';
import { interiorMaterial } from './habitat-view';
import { CARD, DEVELOP, FRAME } from './printed/photo';

/** What a card is larger by on a wall than in the hands, so that it can be seen across a room. */
const SHOWN = 1.32;
/** A card on a wall. */
export const HANGING = { scale: SHOWN, wide: CARD.wide * SHOWN, high: CARD.high * SHOWN } as const;
/** Metres from the middle of a card up to the magnet that it hangs from. */
export const HOOK = CARD.high / 2 - 0.021;

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * A card, with the magnet at its origin and its front to +Z. Paper is never quite flat: the lower
 * corners stand off a little. `hung` has the soft shadow that it throws on the wall, too.
 */
export function cardShape(hung: boolean): BufferGeometry {
  const at: number[] = [];
  const out: number[] = [];
  const uv: number[] = [];
  const tint: number[] = [];
  const faces: number[] = [];
  /** A place on the card that is only paper. */
  const bare = [0.02, 0.5] as const;
  const sheet = (
    nx: number,
    ny: number,
    point: (
      u: number,
      v: number,
    ) => {
      at: readonly [number, number, number];
      tint: readonly [number, number, number, number];
      uv: readonly [number, number];
    },
  ) => {
    const first = at.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const one = point(i / nx, j / ny);
        at.push(...one.at);
        out.push(0, 0, 1);
        uv.push(...one.uv);
        tint.push(...one.tint);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [p, q] = [first + j * (nx + 1) + i, first + (j + 1) * (nx + 1) + i];
        faces.push(p, p + 1, q + 1, p, q + 1, q);
      }
  };
  const { wide, high } = CARD;
  if (hung) {
    // It reaches further out below, where the paper stands off and the light comes from above.
    const [side, over, under] = [0.018, 0.006, 0.034];
    sheet(12, 12, (u, v) => {
      const x = (u - 0.5) * (wide + side * 2);
      const y = -HOOK - high / 2 - under + v * (high + under + over);
      const near = (d: number, soft: number) => smooth(Math.min(1, Math.max(0, d / soft)));
      const edge =
        near(wide / 2 + side - Math.abs(x), side * 1.7) *
        near(v * (high + under + over), under * 1.25) *
        near((1 - v) * (high + under + over), over * 2);
      return { at: [x, y, -0.0022], tint: [0, 0, 0, 0.5 * edge], uv: bare };
    });
  }
  const lift = (x: number, down: number) =>
    0.0125 * smooth(down) * (0.35 + 0.65 * (Math.abs(x) / (wide / 2)) ** 2);
  sheet(8, 8, (u, v) => {
    const x = (u - 0.5) * wide;
    const down = 1 - v;
    // The part that bends out looks a little more at the floor.
    const light = 0.93 - 0.1 * smooth(down) * (0.4 + 0.6 * Math.abs(2 * u - 1));
    return {
      at: [x, -HOOK - high / 2 + v * high, lift(x, down)],
      tint: [light, light, light, 1],
      uv: [u, v],
    };
  });
  if (hung) {
    const [r, deep, steps] = [0.0105, 0.0062, 22];
    const ring = (radius: number, z: number, light: number) => {
      const first = at.length / 3;
      for (let i = 0; i <= steps; i++) {
        const turn = (i / steps) * 2 * Math.PI;
        const [x, y] = [Math.cos(turn), Math.sin(turn)];
        at.push(x * radius, y * radius, z);
        out.push(0, 0, 1);
        uv.push(...bare);
        const shade = light * (0.84 + 0.2 * y);
        tint.push(0.86 * shade, 0.23 * shade, 0.05 * shade, 1);
      }
      return first;
    };
    const rings = [
      ring(r, 0.0004, 0.6),
      ring(r, deep * 0.8, 0.8),
      ring(r * 0.88, deep, 1.12),
      ring(0.0001, deep * 1.02, 1),
    ];
    for (let k = 0; k < 3; k++)
      for (let i = 0; i < steps; i++) {
        const [p, q] = [(rings[k] ?? 0) + i, (rings[k + 1] ?? 0) + i];
        faces.push(p, p + 1, q + 1, p, q + 1, q);
      }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(at, 3));
  shape.setAttribute('normal', new Float32BufferAttribute(out, 3));
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  shape.setAttribute('color', new Float32BufferAttribute(tint, 4));
  shape.setIndex(faces);
  return shape;
}

/** The picture on it comes up slowly. `grown` goes from 0 to 1. */
function developing<T extends Material>(material: T, grown: { value: number }): T {
  const before = material.onBeforeCompile.bind(material);
  const name = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms['grown'] = grown;
    shader.uniforms['frame'] = { value: new Vector4(...FRAME) };
    shader.fragmentShader =
      `uniform float grown;\nuniform vec4 frame;\n${DEVELOP}\n` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `{
          vec4 shot = texture2D(map, vMapUv);
          vec2 inner = step(frame.xy, vMapUv) * step(vMapUv, frame.zw);
          if (inner.x * inner.y > 0.5 && grown < 1.0) shot.rgb = developed(shot.rgb, grown);
          diffuseColor *= shot;
        }`,
      );
  };
  material.customProgramCacheKey = () => `${name}-photo`;
  return material;
}

/** On a wall, in the light of the room that `room` is the paint of. */
export function hungPaint(
  map: Texture,
  room: { readonly color: MeshBasicMaterial['color']; readonly clearance: { value: number } },
  grown: { value: number },
): MeshBasicMaterial {
  const paint = interiorMaterial(room.clearance);
  paint.map = map;
  paint.transparent = true;
  // The same light as the walls, now and after it changes.
  paint.color = room.color;
  return developing(paint, grown);
}

/** In the hands, in whatever light those are in. */
export function heldPaint(grown: { value: number }): MeshLambertMaterial {
  const paint = new MeshLambertMaterial({ vertexColors: true });
  // White paper is the brightest thing in most rooms.
  paint.color.setScalar(1.45);
  return developing(paint, grown);
}

import { WING, wingHalf, wingSweep } from './manta-model';

/**
 * The film on the Manta's wings that charges its cell in daylight. It is laid in whole cells, as on
 * any solar wing, and only a shade darker than the skin round it.
 */
const CELL = 0.142;
const [FRONT, STERN] = [0.92, -1.19];
export const FILM_ROWS = Math.round((FRONT - STERN) / CELL);
const ROOT = 0.98;

/** First cell of a row and the one after its last, counted outwards from the root of the wing. */
export function filmRow(row: number): readonly [from: number, to: number] {
  const [fore, aft] = [FRONT - row * CELL, FRONT - (row + 1) * CELL];
  // It keeps clear of the hatch to the hold, and of the motors behind it.
  const clear = aft < -0.86 ? 1.38 : aft < -0.48 ? 1.33 : ROOT;
  const edge = Math.min(wingHalf(fore), wingHalf(aft)) * WING.stripe - 0.03;
  const from = Math.ceil((clear - ROOT) / CELL - 1e-6);
  return [from, Math.max(from, Math.floor((edge - ROOT) / CELL))];
}

const float = (value: number) => value.toFixed(4);
const rows = Array.from({ length: FILM_ROWS }, (_, row) => filmRow(row));

/**
 * `solarFilm(at, up)` takes a point of the hull at rest, so that the cells bend with the wing, and
 * how far its skin faces up. It gives how much of a cell is there, and a shade of the cell's own.
 */
export const solarFilm = /* glsl */ `
  vec2 solarFilm(vec3 at, float up) {
    const vec2 rows[${String(FILM_ROWS)}] = vec2[${String(FILM_ROWS)}](${rows
      .map(([from, to]) => `vec2(${float(from)}, ${float(to)})`)
      .join(', ')});
    float out_ = abs(at.x);
    float sweep = max(0.0, out_ - ${float(WING.root)});
    // Rows run along the sweep of the wing.
    vec2 q = vec2(out_ - ${float(ROOT)}, ${float(FRONT)} + at.z - sweep * sweep * ${float(wingSweep)}) / ${float(CELL)};
    vec2 blur = max(fwidth(q), vec2(1e-4));
    vec2 id = floor(q);
    if (up < 0.3 || id.y < 0.0 || id.y >= ${float(FILM_ROWS)}) return vec2(0.0);
    vec2 row = rows[int(id.y)];
    if (id.x < row.x || id.x >= row.y) return vec2(0.0);
    // The seams between cells, and the corners cut off them. From afar they blur into the rest.
    vec2 rim = 0.5 - abs(q - id - 0.5);
    vec2 seam = clamp((rim - 0.03) / blur + 0.5, 0.0, 1.0);
    float corner = clamp((rim.x + rim.y - 0.19) / (blur.x + blur.y) + 0.5, 0.0, 1.0);
    float own = fract(sin(dot(id, vec2(41.3, 289.1)) + step(0.0, at.x)) * 43758.5);
    return vec2(min(seam.x * seam.y, corner), own);
  }
  /** What the skin is multiplied by. */
  vec3 solarTint(vec2 film) {
    return mix(vec3(1.0), vec3(0.7, 0.81, 0.98) * (0.97 + 0.06 * film.y), film.x);
  }
`;

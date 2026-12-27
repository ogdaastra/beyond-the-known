import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  RGFormat,
  Vector4,
  type Texture,
} from 'three';
import {
  BREAKING,
  BREAKS,
  CHART,
  LEAN,
  LEAN_MEAN,
  SHARP,
  SPREAD,
  SURF_BREAKS,
  SURF_LEAN,
  TRAINS,
  type OpenSea,
  type Waves,
} from '../core';

const float = (value: number) => value.toFixed(5);

/** The same sum as in `src/core/waves.ts`, for the graphics card. Change both or neither. */
export const seaWaves = `
  uniform vec4 seaTrains[${TRAINS.length}]; // Radians for each metre on XZ, where it has got to, and its height.
  uniform float seaRough;
  uniform sampler2D seaReach;
  uniform vec4 seaLee;
  // What the chart has here: how much of their height is left, and how much they break.
  vec2 seaHeld(vec2 p) {
    vec2 held = texture2D(seaReach, (p - ${float(CHART.min)}) / ${float(CHART.pitch * CHART.size)}).rg;
    if (seaLee.w > 0.0) held.r *= 0.2 + 0.8 * smoothstep(seaLee.z, seaLee.w, distance(p, seaLee.xy));
    return held;
  }
  // Only how high it stands, for everything that is painted in the sea or close over it.
  float seaRise(vec2 p) {
    vec2 held = seaHeld(p);
    float share = seaRough * held.r;
    if (share < 0.002) return 0.0;
    float lean = ${float(LEAN)} + ${float(SURF_LEAN)} * held.g;
    float sum = 0.0;
    for (int i = 0; i < ${TRAINS.length}; i++) {
      float t = dot(seaTrains[i].xy, p) + seaTrains[i].z;
      sum += seaTrains[i].w * (cos(t + lean * (1.0 - cos(t))) - ${float(LEAN_MEAN)});
    }
    float high = share * sum;
    return high + ${float(SHARP)} * (high * high - share * share * ${float(SPREAD)});
  }
  // How high the water stands, how it slopes, and how much a crest breaks. The short waves are left
  // out far off, where the surface has too few corners to show them.
  vec4 seaWave(vec2 p, float far) {
    vec2 held = seaHeld(p);
    // The last ring lies flat, and so does everything past it.
    float share = seaRough * held.r * (1.0 - smoothstep(300.0, 500.0, far));
    if (share < 0.002) return vec4(0.0);
    float lean = ${float(LEAN)} + ${float(SURF_LEAN)} * held.g;
    float sum = 0.0;
    vec2 slope = vec2(0.0);
    for (int i = 0; i < ${TRAINS.length}; i++) {
      vec4 train = seaTrains[i];
      float high = train.w * (1.0 - smoothstep(23.0, 46.0, far * length(train.xy)));
      float t = dot(train.xy, p) + train.z;
      float q = t + lean * (1.0 - cos(t));
      sum += high * (cos(q) - ${float(LEAN_MEAN)});
      slope -= high * sin(q) * (1.0 + lean * sin(t)) * train.xy;
    }
    float high = share * sum;
    float breaks = smoothstep(${float(BREAKS[0])}, ${float(BREAKS[1])}, sum + ${float(SURF_BREAKS)} * held.g)
      * smoothstep(${float(BREAKING[0])}, ${float(BREAKING[1])}, seaRough * max(held.r, 0.7 * held.g));
    return vec4(
      high + ${float(SHARP)} * (high * high - share * share * ${float(SPREAD)}),
      slope * share * (1.0 + ${float(2 * SHARP)} * high),
      breaks
    );
  }
`;

/** What the shaders know of the waves. Everything that asks for the sea shares it. */
export function createWaveUniforms() {
  const calm = new DataTexture(new Uint8Array(2), 1, 1, RGFormat);
  calm.unpackAlignment = 1;
  calm.needsUpdate = true;
  let known: OpenSea | null = null;
  let chart: DataTexture | undefined;
  const uniforms = {
    seaTrains: { value: TRAINS.map(({ kx, kz, high }) => new Vector4(kx, kz, 0, high)) },
    seaRough: { value: 0 },
    seaReach: { value: calm as Texture },
    seaLee: { value: new Vector4() },
  };
  return {
    uniforms,
    follow({ chart: next, height, phases, lee }: Waves) {
      uniforms.seaRough.value = height;
      if (!height) return;
      if (next && next !== known) {
        known = next;
        chart?.dispose();
        chart = new DataTexture(next.points, next.size, next.size, RGFormat);
        chart.unpackAlignment = 1;
        chart.minFilter = chart.magFilter = LinearFilter;
        chart.needsUpdate = true;
        uniforms.seaReach.value = chart;
      }
      uniforms.seaTrains.value.forEach((train, i) => (train.z = phases[i] ?? 0));
      uniforms.seaLee.value.set(lee.x, lee.z, lee.inner, lee.outer);
    },
    dispose() {
      calm.dispose();
      chart?.dispose();
    },
  };
}

/** Metres that the middle of the surface keeps to, so that its near corners stay where they are. */
export const SNAP = 4;
/** Half the width of each square ring, and the size of its cells, in metres. */
const rings = [
  { half: 8, cell: 0.5 },
  { half: 20, cell: 1 },
  { half: 56, cell: 2 },
  { half: 128, cell: 4 },
  { half: 256, cell: 8 },
  { half: 512, cell: 16 },
] as const;
/** Everything past the last ring is flat, and lost in the haze. */
const FAR = 6000;

/**
 * A surface with small cells near the middle and larger ones further out. Where the cells get larger,
 * those on the outside have one more corner on that side, so that there is no gap between the two.
 * The nearest cells come first, so that a wave hides the ones behind it before they are painted.
 */
export function seaGrid(): BufferGeometry {
  const known = new Map<string, number>();
  const points: number[] = [];
  const corner = (x: number, z: number) => {
    const key = `${x},${z}`;
    let n = known.get(key);
    if (n === undefined) {
      known.set(key, (n = points.length / 3));
      points.push(x, 0, z);
    }
    return n;
  };
  const cells: { far: number; faces: number[] }[] = [];
  let hole = 0;
  for (const { half, cell } of rings) {
    const count = half / cell;
    for (let j = -count; j < count; j++)
      for (let i = -count; i < count; i++) {
        const [x, z] = [i * cell, j * cell];
        const [cx, cz] = [x + cell / 2, z + cell / 2];
        const out = Math.max(Math.abs(cx), Math.abs(cz));
        if (out < hole) continue;
        const beside = hole > 0 && out < hole + cell && Math.min(Math.abs(cx), Math.abs(cz)) < hole;
        // Round the cell, counter-clockwise from above, with a corner halfway where a finer ring begins.
        const round: number[] = [];
        const sides = [
          [x, z, 0, 1],
          [x, z + cell, 1, 0],
          [x + cell, z + cell, 0, -1],
          [x + cell, z, -1, 0],
        ] as const;
        for (const [sx, sz, u, v] of sides) {
          round.push(corner(sx, sz));
          const [mx, mz] = [sx + (u * cell) / 2, sz + (v * cell) / 2];
          if (beside && Math.max(Math.abs(mx), Math.abs(mz)) === hole) round.push(corner(mx, mz));
        }
        const faces: number[] = [];
        if (round.length === 4) {
          const [a = 0, b = 0, c = 0, d = 0] = round;
          // The cut goes the other way in every other cell, so that no direction stands out.
          if ((i + j) % 2) faces.push(a, b, c, a, c, d);
          else faces.push(b, c, d, b, d, a);
        } else {
          const middle = corner(cx, cz);
          round.forEach((from, n) => faces.push(middle, from, round[(n + 1) % round.length] ?? 0));
        }
        cells.push({ far: Math.hypot(cx, cz), faces });
      }
    hole = half;
  }
  cells.sort((a, b) => a.far - b.far);
  const index = cells.flatMap(({ faces }) => faces);
  for (const [u, v] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ] as const) {
    const at = (size: number, side: number) => corner(u * size + v * side, v * size - u * side);
    const [a, b, c, d] = [at(hole, -hole), at(hole, hole), at(FAR, FAR), at(FAR, -FAR)];
    index.push(a, c, b, a, d, c);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from(points), 3));
  geometry.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
  return geometry;
}

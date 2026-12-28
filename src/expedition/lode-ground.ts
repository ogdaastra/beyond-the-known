import { BufferAttribute, BufferGeometry, Color } from 'three';
import { blend, Carver, dice, facing, lumps, shade, smooth, TAU, type Paint } from './carve';
import { LODE_HIGH, LODE_WIDE, type Lode } from './lode-plan';

/** Metres from one point of the dirt over a lode to the next. */
const STEP = 0.13;
const SIDE = Math.ceil(LODE_WIDE / STEP) * 2 + 1;
const HALF = (SIDE - 1) / 2;
/** Plates of ground that the lode has pushed apart, and how far down each of them goes. */
const PLATES = 96;
const THICK = 0.4;
/** How far apart they stand, in the middle and at the edge. */
const GAPS = [0.034, 0.008] as const;

/** The hole that a drill has made, in metres from the middle, and how much has come out of it. */
export interface Hole {
  readonly x: number;
  readonly z: number;
  readonly share: number;
}
type Level = (x: number, z: number) => number;

const seedOf = ({ key }: Lode) => key.length * 7 + (key.codePointAt(5) ?? 0);

/** How far the ground is pushed up here, as a share of the most. */
function rises({ key }: Lode, x: number, z: number): number {
  const off = key.length;
  const far = Math.hypot(x, z) + 0.7 * lumps(x * 0.8 + off, 3, z * 0.8);
  return (1 - smooth(far, 0.2, LODE_WIDE - 0.35)) * (1 + 0.3 * lumps(x * 0.6, off, z * 0.6));
}
/** Once it is empty nothing holds it up. */
const sinks = (hole: Hole | null) => (hole ? 1 - 0.6 * hole.share : 1);

/** Broken plates of ground, tipped away from the middle, with the stain of the lode on their sides. */
export function plates(lode: Lode, heightAt: Level, hole: Hole | null): BufferGeometry {
  const seed = seedOf(lode);
  const roll = dice(seed);
  const c = new Carver();
  const sites = Array.from({ length: PLATES }, (_, i) => {
    const far = Math.sqrt((i + 0.5) / PLATES) * LODE_WIDE;
    const turn = i * 2.39996;
    const [x, z] = [far * Math.cos(turn), far * Math.sin(turn)];
    // Pushed together here and pulled apart there, so that some are twice as wide as others.
    const pull = (n: number) => 0.62 * lumps(x * 0.9 + n, seed, z * 0.9) + roll(-0.13, 0.13);
    return { x: x + pull(4), z: z + pull(19) };
  });
  const sunk = sinks(hole);
  for (const [i, { x, z }] of sites.entries()) {
    const [up, lean, over, tone, turn] = [roll(-0.035, 0.05), roll(0, 0.26), roll(-0.13, 0.13), roll(0.78, 1.12), roll(0, TAU)]; // prettier-ignore
    const rise = rises(lode, x, z);
    if (rise < 0.09) continue;
    // The bit has gone through this one.
    const nearest = hole && Math.min(...sites.map((one) => Math.hypot(one.x - hole.x, one.z - hole.z))); // prettier-ignore
    if (hole && Math.hypot(x - hole.x, z - hole.z) === nearest) continue;
    const gap = GAPS[1] + (GAPS[0] - GAPS[1]) * rise + roll(0, 0.018);
    const sides = sites.flatMap((other) => {
      const [dx, dz] = [other.x - x, other.z - z];
      const far = Math.hypot(dx, dz);
      return far > 0.01 && far < 1.4 ? [facing(Math.atan2(dz, dx), roll(-0.1, 0.1), far / 2 - gap)] : []; // prettier-ignore
    });
    // Those at the edge have nothing beyond them, so they come to an end by themselves.
    for (let k = 0; k < 7; k++)
      sides.push(facing(turn + ((k + roll(-0.2, 0.2)) / 7) * TAU, roll(0, 0.3), roll(0.4, 0.62)));
    const flat: Paint = ({ x: px, z: pz, up: sky }) => {
      const worn = 0.9 + 0.5 * lumps((x + px) * 2.2, i, (z + pz) * 2.2);
      const top = blend(shade(lode.ground), shade(lode.stain), 0.03 + 0.09 * rise);
      const side = blend(shade(lode.stain), shade(lode.ground), 0.38);
      const [r, g, b, a] = blend(side, top, smooth(sky, 0.45, 0.93));
      return [r * tone * worn, g * tone * worn, b * tone * worn, a];
    };
    const away = Math.atan2(z, x);
    c.hewn(
      [facing(0, -Math.PI / 2, THICK), facing(roll(0, TAU), 1.571 - roll(0, 0.1), 0), ...sides].map(
        (plane) => ({ ...plane }),
      ),
      0.028,
      flat,
      {
        at: [x, heightAt(x, z) + LODE_HIGH * rise * sunk + up * rise * sunk + 0.03, z],
        turn: [lean * rise * Math.sin(away) + over * rise, 0, -lean * rise * Math.cos(away)],
      },
    );
  }
  const grit: Paint = ({ rise, up }) =>
    blend(
      blend(shade(lode.stain), shade(lode.ground), 0.4 + rise),
      shade(lode.ground),
      0.5 * smooth(up, 0.3, 1),
    );
  // Bits that have come off their edges.
  for (let i = 0; i < 60; i++) {
    const [far, turn, s] = [LODE_WIDE * Math.sqrt(roll(0.05, 0.95)), roll(0, TAU), roll(0.025, 0.085)]; // prettier-ignore
    const [x, z] = [far * Math.cos(turn), far * Math.sin(turn)];
    const rise = rises(lode, x, z);
    c.rock(grit, {
      at: [x, heightAt(x, z) + LODE_HIGH * rise * sunk + s * 0.4, z],
      size: [s * 1.3, s * 0.75, s],
      turn: [0, roll(0, TAU), 0],
      seed: 90 + i,
      detail: 1,
    });
  }
  return c.build(0);
}

export interface Dirt {
  readonly geometry: BufferGeometry;
  /** What is stood and driven on. */
  readonly vertices: Float32Array;
  readonly indices: Uint32Array;
}

/**
 * The dirt between and under the plates, which fades out over the ground, and what the drill has
 * thrown up. `heightAt` is the ground there, from the middle.
 */
export function dirt(lode: Lode, heightAt: Level, hole: Hole | null): Dirt {
  const [soil, seep, dark] = [new Color(lode.ground), new Color(lode.stain), new Color(0x2a221d)];
  const [deep, dust, tint] = [seep.clone().lerp(dark, 0.55), seep.clone().lerp(soil, 0.25), new Color()]; // prettier-ignore
  const sunk = sinks(hole);
  const wide = hole ? 0.15 + 0.12 * Math.min(1, hole.share * 2) : 0;
  const heap = hole ? 0.34 * Math.min(1, 0.4 + hole.share) : 0;
  const at = new Float32Array(SIDE * SIDE * 3);
  const stood = new Float32Array(SIDE * SIDE * 3);
  const tints = new Float32Array(SIDE * SIDE * 4);
  for (let row = 0; row < SIDE; row++)
    for (let column = 0; column < SIDE; column++) {
      const i = row * SIDE + column;
      const [x, z] = [(column - HALF) * STEP, (row - HALF) * STEP];
      const rise = rises(lode, x, z);
      const grit = lumps(x * 7, 5, z * 7);
      const ground = heightAt(x, z);
      const top = LODE_HIGH * rise * sunk;
      let y = Math.max(0.008, top - 0.07 * smooth(rise, 0.05, 0.4)) + 0.015 * grit * rise;
      let solid = smooth(rise + 0.1 * grit, 0.02, 0.2);
      tint.copy(soil).lerp(deep, 0.95 * smooth(rise + 0.12 * grit, 0.04, 0.3));
      let stands = top + 0.03 * smooth(rise, 0.02, 0.2);
      if (hole) {
        const out = Math.hypot(x - hole.x, z - hole.z);
        const rough = out + 0.16 * lumps(x * 3, 9, z * 3);
        const ring =
          smooth(rough, wide * 0.5, wide * 1.5) * (1 - smooth(rough, wide * 1.6, wide * 5));
        y += heap * ring * (1 + 0.35 * grit);
        const pit = 1 - smooth(out, wide * 0.4, wide * 1.1);
        // The ground itself is not cut, so it is only as deep as it has been pushed up.
        y -= pit * Math.max(0, y - 0.015);
        tint.lerp(dust, smooth(ring, 0.04, 0.45)).multiplyScalar(1 + 0.5 * grit * ring);
        tint.lerp(dark, 0.9 * pit).multiplyScalar(1 - 0.7 * pit);
        solid = Math.max(solid, smooth(ring + pit, 0, 0.3));
        stands = Math.max(stands, y * (1 - 0.5 * ring));
      }
      at.set([x, ground + y, z], i * 3);
      stood.set([x, ground + stands, z], i * 3);
      tints.set([tint.r, tint.g, tint.b, solid], i * 4);
    }

  const faces: number[] = [];
  for (let row = 0; row + 1 < SIDE; row++)
    for (let column = 0; column + 1 < SIDE; column++) {
      const a = row * SIDE + column;
      const [b, c, d] = [a + 1, a + SIDE, a + SIDE + 1];
      if (![a, b, c, d].some((corner) => (tints[corner * 4 + 3] ?? 0) > 0.004)) continue;
      if ((row + column) % 2) faces.push(a, c, b, b, c, d);
      else faces.push(a, c, d, a, d, b);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('color', new BufferAttribute(tints, 4));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, vertices: stood, indices: new Uint32Array(faces) };
}

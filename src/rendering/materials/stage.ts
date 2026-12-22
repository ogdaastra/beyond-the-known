import { Group, LOD, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Color } from 'three';
import type { RenderService, Vec3 } from '../../contracts';
import type { Finish } from './coast';
import { cutStone } from './cut-stone';

const shell = 0xc4e3db,
  basalt = 0x25445a,
  bronze = 0xd39669;

// X spans the opening, Z faces the player. Leave the entire centre clear
// below the lintel. The two working surfaces remain in front of the stone.
export function stageCuts(far: boolean) {
  const rock = cutStone(),
    line = cutStone();
  for (const side of [-1, 1]) {
    const fold = (points: [number, number][]): [number, number][] =>
      points.map(([x, y]) => [x * side, y]);
    const crown = side === 1 ? 6.2 : 5.44;
    const bevel = far ? 0 : 0.042;
    rock.plate(
      fold([
        [2.09, -0.5],
        [2.99, -0.5],
        [3.41, crown],
        [2.11, crown - 1.22],
        [0.18, 3.6],
        [0.34, 3.12],
        [2.09, 3.12],
      ]),
      0.74,
      -0.38,
      basalt,
      bevel,
    );
    rock.plate(
      fold([
        [2.21, -0.4],
        [2.74, -0.4],
        [2.96, crown - 0.69],
        [2.27, crown - 1.38],
        [0.46, 3.58],
        [2.24, 3.76],
      ]),
      0.32,
      0.27,
      shell,
      bevel,
    );
    rock.plate(
      fold([
        [0.08, 3.14],
        [1.99, 3.14],
        [2.21, 3.65],
        [0.34, 3.46],
      ]),
      0.21,
      0.34,
      bronze,
    );
    line.plate(
      fold([
        [2.37, 0.05],
        [2.48, 0.05],
        [2.62, 4.21],
        [0.58, 3.69],
        [0.58, 3.56],
        [2.48, 4.04],
      ]),
      0.045,
      0.645,
      0xffefa7,
    );
    if (!far) {
      // A dark reveal under the operating seam. Seat a copper spine along
      // the outer shoulder and stitch the two mouldings together.
      for (let i = 0; i < 6; i++) {
        const u = i * 0.051;
        rock.sweep(
          [
            [side * (2.49 + u), 0.02, 0.593],
            [side * (2.64 + u), 3.64, 0.597],
            [side * (2.68 + u), 4.31 + u, 0.592],
            [side * (0.77 + u), 3.67 + 0.46 * u, 0.588],
          ],
          0.022,
          i % 2 ? basalt : bronze,
          0.5,
        );
      }
      for (let j = 0; j < 22; j++) {
        const y = 0.28 + j * 0.169;
        rock.sweep(
          [
            [side * (2.31 + y * 0.046), y, 0.606],
            [side * (2.68 + y * 0.043), y + 0.071, 0.613],
          ],
          0.013,
          j % 3 ? basalt : bronze,
          0.6,
        );
      }
      for (const y of [0.25, 2.41]) {
        rock.arc(side * 1.72, y, 0.526, 0.132, 0.015, basalt);
        rock.stud(side * 1.72, y, 0.532, 0.091, bronze);
      }
    }
    // Inset matching plates above and below the two handle sweeps.
    for (const y of [0.08, 2.24]) {
      rock.plate(
        fold([
          [1.23, y],
          [1.98, y],
          [2.08, y + 0.63],
          [1.36, y + 0.41],
        ]),
        0.12,
        0.4,
        shell,
        bevel,
      );
      line.plate(
        fold([
          [1.32, y + 0.12],
          [2.01, y + 0.31],
          [2.01, y + 0.4],
          [1.34, y + 0.2],
        ]),
        0.04,
        0.57,
        0xffcd89,
      );
    }
    if (!far)
      for (let i = 0; i < 4; i++) {
        const y = 1.04 + i * 0.44;
        rock.plate(
          fold([
            [2.62, y],
            [3.23, y + 0.16],
            [3.2, y + 0.39],
            [2.6, y + 0.1],
          ]),
          0.19,
          0.4,
          bronze,
        );
      }

    // Three steps of increasing depth. All their inner edges stay beyond
    // the four-metre sightline on each side of the central swim.
    for (let i = 0; i < 3; i++) {
      const z = -5.6 - i * 3.15;
      const top = -0.5 - i * 2.64,
        base = -27.2;
      const x = 4.3 + i * 0.35;
      rock.plate(
        fold([
          [x, base],
          [x + 2.6, base],
          [x + 2.21, top],
          [x + 0.05, top - 1.32],
          [x + 0.6, top - 2.78],
        ]),
        1.17,
        z,
        basalt,
        bevel,
      );
      rock.plate(
        fold([
          [x + 0.13, base],
          [x + 0.64, base],
          [x + 1.21, top - 1.48],
          [x + 0.67, top - 1.95],
        ]),
        1.28,
        z + 0.09,
        shell,
      );
      line.plate(
        fold([
          [x + 0.24, base],
          [x + 0.43, base],
          [x + 1, top - 1.68],
          [x + 0.81, top - 1.85],
        ]),
        0.08,
        z + 1.38,
        0xfffaae,
      );
      // Turn each seam across the top and down the inner face. These returns
      // are what the player sees from above, even in the lowest light.
      rock.bar(side * (x + 0.89), top - 1.56, 1.95, 0.52, 1.94, z - 0.32, shell);
      line.bar(side * (x + 0.82), top - 1.04, 1.68, 0.085, 1.36, z - 0.14, 0xfff5dc);
      rock.bar(side * (x + 0.43), base, 1.08, top - base - 1.15, 0.58, z + 0.41, basalt);
      line.bar(side * (x - 0.12), base, 0.12, top - base - 1.22, 0.27, z + 0.57, 0xfff2e7);
      if (!far)
        for (let step = 0; step < 6; step++) {
          const y = top - 3.24 - step * 3.24;
          rock.bar(side * (x + 0.53), y, 1.42, 0.42, 2.08, z - 0.45, bronze);
          line.bar(side * (x - 0.195), y + 0.14, 0.085, 0.16, 2.11, z - 0.46, 0xf5fdff);
          rock.plate(
            fold([
              [x + 0.34, y],
              [x + 1.94, y + 0.57],
              [x + 1.94, y + 1.13],
              [x + 0.34, y + 0.32],
            ]),
            0.42,
            z + 1.07,
            bronze,
          );
          line.plate(
            fold([
              [x + 0.29, y + 0.05],
              [x + 1.91, y + 0.65],
              [x + 1.91, y + 0.83],
              [x + 0.29, y + 0.18],
            ]),
            0.08,
            z + 1.5,
            0xc2f8ff,
          );
        }
    }
  }
  const seams = line.build();
  const positions = seams.getAttribute('position'),
    colour = seams.getAttribute('color');
  // Compensate the warm metal for the stronger absorption at depth. Leave
  // distance fog intact so the last folds fall away into the water.
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    const energy = y < 0 ? 9 + Math.min(-y, 13) * 3.6 : 1;
    colour.setXYZ(
      i,
      colour.getX(i) * energy * 3,
      colour.getY(i) * energy,
      colour.getZ(i) * energy * 1.5,
    );
  }
  return { stone: rock.build(), seams };
}

export function attachStage(
  render: Pick<RenderService, 'add' | 'remove'>,
  position: Vec3,
  colour: Color,
  finish?: Finish,
) {
  const stone = new MeshLambertMaterial({ vertexColors: true, emissive: 0x193a48 });
  stone.color.setRGB(1.4, 4.2, 4.6);
  finish?.(stone, 'cliff');
  const alloy = new MeshBasicMaterial({ vertexColors: true });
  // One colour reference follows the existing transition, including instant
  // reduced motion, reversal and save restore. No extra light or update loop.
  alloy.color = colour;
  const lod = new LOD();
  lod.position.fromArray(position);
  lod.rotation.y = Math.PI / 2;
  lod.name = 'lower-gallery';
  const levels = [stageCuts(false), stageCuts(true)];
  for (const [i, shape] of levels.entries()) {
    const group = new Group();
    group.visible = false;
    const ribs = new Mesh(shape.stone, stone);
    ribs.name = 'gallery-stone';
    const trim = new Mesh(shape.seams, alloy);
    trim.name = 'gallery-inlay';
    group.add(ribs, trim);
    lod.addLevel(group, i ? 18 : 0, 0.1);
  }
  lod.addLevel(new Group(), 46, 0.1);
  render.add(lod);
  return () => {
    render.remove(lod);
    for (const level of levels) {
      level.stone.dispose();
      level.seams.dispose();
    }
    stone.dispose();
    alloy.dispose();
  };
}

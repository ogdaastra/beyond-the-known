import { Matrix4, type BufferGeometry } from 'three';
import type { SuitLook } from '../contracts';
import { armour } from './armour';
import { apart, bump, Skin, type Hold, type Panel, type Ring } from './skin';
import { clamp } from './springs';

const FRONT = Math.PI / 2;
/** Millimetres from between the eyes, up and back, to the middle of the body. */
const BACK = 150;
const whole: Hold = [[0, 1]];

function flesh(z: number, a: number): number {
  let more = 0;
  for (const side of [-1, 1]) {
    // The chest, the blades of the shoulders and the hips.
    more += 9 * bump(z + 372, 62) * bump(apart(a, FRONT + side * 0.62), 0.5);
    more += 8 * bump(z + 360, 80) * bump(apart(a, -FRONT + side * 0.6), 0.5);
    more += 5 * bump(z + 730, 60) * bump(apart(a, side > 0 ? 0 : Math.PI), 0.7);
  }
  more -= 3 * bump(z + 500, 150) * bump(apart(a, FRONT), 0.16);
  return more;
}

/** The trunk of the suit, for somebody who looks down at themselves. */
export function torso(look: SuitLook): BufferGeometry {
  const { rubber, neoprene, panel, pipe, metal } = look;
  const skin = new Skin(-1);
  const upright = new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0, BACK / 1000);
  const rows = (list: readonly (readonly [z: number, rx: number, ry: number, tint?: number])[]) =>
    list.map(([z, rx, ry, tint = neoprene]): Ring => ({ z, rx, ry, tint, hold: whole }));
  const panels: Panel[] = [
    // Down either side, from under the arm to the hip.
    {
      sides: 6,
      tint: panel,
      pipe,
      at: (z) => [-Math.PI, 0.2 + 0.42 * clamp((-300 - z) / 200, 0, 1)],
      under: (z) => z > -300,
    },
    {
      sides: 6,
      tint: panel,
      pipe,
      at: (z) => [0, 0.2 + 0.42 * clamp((-300 - z) / 200, 0, 1)],
      under: (z) => z > -300,
    },
    // The zip.
    {
      sides: 2,
      tint: rubber,
      lift: 1.6,
      at: () => [FRONT, 0.045],
      under: (z) => z > -240 || z < -690,
    },
    // The straps of the harness come over the shoulders and meet the belt.
    ...[1, -1].map((side): Panel => ({
      sides: 2,
      tint: rubber,
      lift: 4,
      at: (z) => [FRONT - side * (0.42 + 0.16 * clamp((z + 700) / 400, 0, 1)), 0.12],
      under: (z) => z > -272 || z < -690,
    })),
  ];
  const on = skin.loft(
    upright,
    rows([
      [-200, 60, 62, rubber],
      [-236, 64, 66, rubber],
      [-240, 62, 64],
      [-252, 78, 74],
      [-264, 118, 82],
      [-277, 154, 89],
      [-292, 178, 95],
      [-312, 190, 100],
      [-335, 192, 104],
      [-362, 189, 107],
      [-395, 182, 109],
      [-430, 176, 108],
      [-470, 168, 105],
      [-515, 158, 101],
      [-560, 150, 98],
      [-605, 147, 97],
      [-645, 151, 99],
      [-680, 158, 102],
      [-694, 160, 103],
      // A webbing belt, with nothing on it that could catch.
      [-695, 165, 108, rubber],
      [-733, 170, 111, rubber],
      [-734, 165, 106],
      [-770, 166, 107],
      [-805, 160, 104],
      [-836, 138, 94],
      [-858, 90, 70],
      [-868, 10, 10],
    ]),
    {
      sides: 40,
      square: 2.25,
      panels: [...panels].sort((a, b) => a.at(-500)[0] - b.at(-500)[0]),
      swell: flesh,
    },
  );
  // The neck is closed at the top, or whoever looks down between their shoulders sees the ground.
  skin.loft(
    upright,
    rows([
      [-188, 0.2, 0.2, rubber],
      [-189, 24, 25, rubber],
      [-192, 44, 46, rubber],
      [-196, 55, 57, rubber],
      [-201, 60.4, 62.4, rubber],
    ]),
    { sides: 40, square: 2.25 },
  );
  const over = armour(skin, look);
  for (const side of [-1, 1]) {
    // Outside the straps of the harness, on the chest and on the ribs.
    over.cover({ on, from: -302, to: -424, at: () => [FRONT + side * 1.02, 0.3] }, false);
    over.cover({ on, from: -440, to: -664, at: () => [FRONT + side * 0.98, 0.3] }, false);
  }
  const front = (z: number, x: number, y: number) =>
    new Matrix4().makeTranslation(x / 1000, y / 1000, z / 1000);
  // The pull of the zip, and the buckle.
  for (const [y, wide, high, tint] of [
    [-318, 6, 13, pipe],
    [-714, 27, 17, metal],
  ] as const)
    skin.loft(
      front(BACK - 112, 0, y),
      rows([
        [8, wide, high, tint],
        [-3, wide, high, tint],
        [-6, wide * 0.86, high * 0.8, tint],
        [-6.2, 0.2, 0.2, tint],
      ]),
      { sides: 16, square: 4 },
    );
  const geometry = skin.build();
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  return geometry;
}

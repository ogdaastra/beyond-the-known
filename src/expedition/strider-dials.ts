import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Matrix4,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import type { Vec3 } from '../contracts';
import { mount } from './manta-mounts';
import { BIG, BUTTONS, CHART, corner, ROW, SMALL, THROWN, TOGGLES, wing } from './strider-dash';
import { DRAWER, LEVER, ROCKER, type Triple } from './strider-plan';
import { BACK } from './strider-hull';
import { DOORS, drawers, kick, NOTICE, TOP } from './strider-room';
import type { RoverReadings } from './strider-screen';

/** Pixels of the sheet that everything in the cabin is printed on. */
const [WIDE, HIGH] = [1024, 768];
type Box = readonly [x: number, y: number, wide: number, tall: number];
const FACES = {
  speed: [0, 0, 256, 256],
  cell: [256, 0, 256, 256],
  climb: [512, 0, 208, 208],
  lean: [720, 0, 208, 208],
} as const satisfies Record<string, Box>;
type Face = keyof typeof FACES;
const SIDE: Box = [516, 214, 160, 80];
const STERN: Box = [690, 214, 120, 80];
const SHEET: Box = [0, 300, 420, 292];
const LIST: Box = [430, 300, 210, 280];
const TYRES: Box = [650, 300, 220, 164];
const INKS = { seal: '#17222d', accent: '#e06a2c', steel: '#8b9aa2', cream: '#e6dcc3' } as const;
type Ink = keyof typeof INKS;
const swatch = (ink: Ink): Box => [944, 8 + Object.keys(INKS).indexOf(ink) * 36, 24, 24];

/** Words on the panels, where they are, and how tall their letters are in metres. */
interface Label {
  readonly text: string;
  readonly at: Matrix4;
  readonly x: number;
  readonly y: number;
  readonly ink?: Ink;
  readonly tall?: number;
  /** Out of what it is printed on. */
  readonly over?: number;
  readonly hand?: Hand;
}
/** Things that turn or slide, by the number that their corners carry. What stands still has none. */
const HANDS = ['still', 'speed', 'cell', 'climb', 'lean', 'drawer'] as const;
type Hand = (typeof HANDS)[number];
export const HAND_COUNT = HANDS.length;

const above = (at: Vec3) => mount(at, [0, 1, 0], [0, 0, Math.sign(at[2])]);
const [leverX, leverZ] = [-LEVER[2], LEVER[0]];
const KICKS: Readonly<Record<-1 | 1, readonly (readonly string[])[]>> = {
  [-1]: [['Boots', 'Rope'], ['Spare parts'], ['Tools', 'Pumps'], ['Cells 1 to 4']],
  [1]: [['Bedding', 'Dry bags'], ['Food'], ['Water', 'First aid'], ['Cells 5 to 8']],
};
const TABS = ['Samples', 'Lamps', 'Fuses', 'Line'];
const labels: readonly Label[] = [
  ...['Motors', 'Pumps', 'Heat', 'Fan', 'Wipers', 'Winch'].map((text, i) => ({
    ...{ text, at: ROW, x: TOGGLES.first + i * TOGGLES.every, y: -0.037, over: 0.0048 },
  })),
  ...([-1, 1] as const).flatMap((side) => [
    {
      ...{ text: side < 0 ? 'Lamps' : 'Hold course', at: wing(side), over: 0.0068 },
      ...{ x: side * -THROWN.x, y: -0.0982 },
    },
    ...(side < 0 ? ['Horn', 'Wash', 'Dim'] : ['Trip', 'Test', 'Bell']).map((text, i) => ({
      ...{ text, at: wing(side), x: side * (BUTTONS[i] ?? 0), y: -0.074, over: 0.0068 },
    })),
  ]),
  ...['Volume', 'Tune', 'Hush'].map((text, i) => ({
    ...{ text, at: corner(-1), x: [0.022, 0.088, 0.15][i] ?? 0, y: -0.058, over: 0.0068 },
  })),
  { text: 'Breakers', at: corner(1), x: -0.072, y: 0.07, over: 0.0068 },
  { text: 'Fuses', at: corner(1), x: 0.115, y: 0.024, over: 0.0128 },
  ...['Front', 'Middle', 'Rear', 'Cabin', 'Roof'].map((text, i) => ({
    ...{ text, at: mount([1.0, 2.555, 0], [-0.3, -0.95, 0], [1, 0, 0]), over: 0.0088 },
    ...{ x: -0.14 + i * 0.07, y: 0.004 },
  })),
  // Read from the aisle, with the nose of the rover to the left.
  { text: 'Hold', at: above([leverX, TOP + 0.05, leverZ + 0.12]), x: -0.075, y: 0, tall: 0.013 },
  { text: 'By hand', at: above([leverX, TOP + 0.05, leverZ + 0.12]), x: 0.07, y: 0, tall: 0.013 },
  {
    text: 'Cabin lamps',
    at: mount([BACK, ROCKER[1], ROCKER[2]], [1, 0, 0]),
    x: 0,
    y: -0.094,
    over: 0.0228,
  },
  {
    text: 'Skimmer',
    at: mount([BACK, 1.42, -0.86], [1, 0, 0]),
    x: 0,
    y: 0.115,
    over: 0.0475,
    tall: 0.022,
  },
  ...drawers.map(({ x, y, moves }, i) => ({
    ...{ text: TABS[i] ?? '', x: 0, y: -0.03, over: 0.0142, tall: 0.017, ink: 'seal' as const },
    at: mount(moves ? [0, 0, 0] : [x, y, DRAWER[2]], [0, 0, 1]),
    hand: moves ? ('drawer' as const) : ('still' as const),
  })),
  ...([-1, 1] as const).flatMap((side) =>
    DOORS.flatMap(({ x, kind }, i) =>
      (KICKS[side][i] ?? []).map((text, k) => ({
        ...{ text, at: kick(side, x, 0.725), ink: 'seal' as const, tall: 0.022, over: 0.0175 },
        ...(kind === 'door'
          ? { x: k ? 0.24 : -0.24, y: 0.15 }
          : { x: 0, y: kind === 'vent' ? 0.148 : 0.155, over: kind === 'vent' ? 0.0135 : 0.0175 }),
      })),
    ),
  ),
];
const ROW_TALL = 24;
const PER_ROW = 8;
const labelBox = (i: number): Box => [
  (i % PER_ROW) * 128,
  596 + Math.floor(i / PER_ROW) * ROW_TALL,
  128,
  ROW_TALL,
];

const SPAN = 0.75;
/** Turns of a hand from the top, for a share of a dial that is open at its foot. */
const round = (share: number) => (Math.min(1, Math.max(0, share)) - 0.5) * SPAN;
/** Metres a second at the end of the dial, and radians at which a slope is steep. */
const FASTEST = 16;
const STEEP = 0.42;

function print(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const c = canvas.getContext('2d');
  if (!c) return texture;
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    tint: string,
    align: CanvasTextAlign = 'center',
  ) => {
    c.font = `600 ${String(size)}px Saira, sans-serif`;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = tint;
    c.fillText(text, x, y);
  };
  for (const ink of Object.keys(INKS) as Ink[]) {
    const [x, y, wide, tall] = swatch(ink);
    c.fillStyle = INKS[ink];
    c.fillRect(x - 4, y - 4, wide + 8, tall + 8);
  }

  const dial = (face: Face) => {
    const [x, y, wide] = FACES[face];
    const r = wide / 2;
    c.fillStyle = INKS.cream;
    c.fillRect(x, y, wide, wide);
    const at = (turn: number, far: number) =>
      [
        x + r + Math.sin(turn * Math.PI * 2) * far * r,
        y + r - Math.cos(turn * Math.PI * 2) * far * r,
      ] as const;
    return {
      mark(turn: number, from: number, to: number, thick: number) {
        c.strokeStyle = INKS.seal;
        c.lineWidth = thick * r;
        c.beginPath();
        c.moveTo(...at(turn, from));
        c.lineTo(...at(turn, to));
        c.stroke();
      },
      band(from: number, to: number, far: number, thick: number, ink: string) {
        c.strokeStyle = ink;
        c.lineWidth = thick * r;
        c.beginPath();
        c.arc(x + r, y + r, far * r, (from - 0.25) * Math.PI * 2, (to - 0.25) * Math.PI * 2);
        c.stroke();
      },
      say(text: string, turn: number, far: number, size: number) {
        const [u, v] = at(turn, far);
        write(text, u, v, size * r, INKS.seal);
      },
    };
  };
  const speed = dial('speed');
  for (let i = 0; i <= FASTEST; i++)
    speed.mark(round(i / FASTEST), i % 4 ? 0.8 : 0.72, 0.92, i % 4 ? 0.018 : 0.036);
  for (let i = 0; i <= FASTEST; i += 4) speed.say(String(i), round(i / FASTEST), 0.55, 0.21);
  speed.say('m/s', 0.5, 0.56, 0.19);

  const cell = dial('cell');
  cell.band(round(0), round(0.25), 0.84, 0.15, INKS.accent);
  for (let i = 0; i <= 8; i++)
    cell.mark(round(i / 8), i % 2 ? 0.8 : 0.72, 0.92, i % 2 ? 0.018 : 0.036);
  for (const [share, text] of [
    [0, '0'],
    [0.25, '25'],
    [0.5, '50'],
    [0.75, '75'],
    [1, '100'],
  ] as const)
    cell.say(text, round(share), share === 1 ? 0.5 : 0.55, 0.2);
  cell.say('cell', 0.5, 0.56, 0.19);

  // Both of these are read against a little rover that tips as the real one does.
  for (const face of ['climb', 'lean'] as const) {
    const one = dial(face);
    for (const middle of [0.25, 0.75]) {
      for (const way of [-1, 1]) {
        const [from, to] = [STEEP, 0.75].map((angle) => middle + (way * angle) / (Math.PI * 2));
        one.band(
          Math.min(from ?? 0, to ?? 0),
          Math.max(from ?? 0, to ?? 0),
          0.87,
          0.12,
          INKS.accent,
        );
      }
      for (let step = -4; step <= 4; step++)
        one.mark(middle + step / 36, step % 2 ? 0.86 : 0.78, 0.94, step ? 0.022 : 0.045);
    }
    one.say(face, 0.5, 0.64, 0.21);
  }
  rovers(c);
  chart(c, write);

  // Pinned up beside the door.
  {
    const [x, y, wide, tall] = LIST;
    c.fillStyle = '#efe7d2';
    c.fillRect(x, y, wide, tall);
    c.fillStyle = INKS.accent;
    c.fillRect(x, y, wide, 10);
    write('Before you drive off', x + wide / 2, y + 40, 20, INKS.seal);
    const rows = [
      'Door shut',
      'Kettle off',
      'Drawers latched',
      'Load tied down',
      'Nobody behind it',
    ];
    for (const [i, text] of rows.entries()) {
      const at = y + 82 + i * 38;
      c.strokeStyle = INKS.seal;
      c.lineWidth = 2;
      c.strokeRect(x + 16, at - 8, 15, 15);
      write(text, x + 42, at, 18, INKS.seal, 'left');
      // Ticked with a pencil, until somebody lost it.
      if (i > 2) continue;
      c.strokeStyle = '#5a6a74';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x + 18, at - 2);
      c.lineTo(x + 23, at + 5);
      c.lineTo(x + 35, at - 13);
      c.stroke();
    }
  }
  {
    const [x, y, wide, tall] = TYRES;
    c.fillStyle = '#d9e0d4';
    c.fillRect(x, y, wide, tall);
    write('Tyres, bar', x + wide / 2, y + 24, 20, INKS.seal);
    for (const [i, text] of ['Rock 1.6', 'Soil 1.1', 'Sand 0.7'].entries()) {
      write(text, x + 86, y + 62 + i * 34, 19, INKS.seal, 'left');
      c.strokeStyle = INKS.seal;
      c.lineWidth = 8;
      c.beginPath();
      c.ellipse(x + 46, y + 62 + i * 34, 13 + i * 1.6, 13 - i * 1.6, 0, 0, Math.PI * 2);
      c.stroke();
    }
  }
  for (const [i, { text, ink = 'cream' }] of labels.entries()) {
    const [x, y, w, h] = labelBox(i);
    write(text, x + w / 2, y + h / 2, 19, INKS[ink]);
  }
  return texture;
}

/** The rover from its right side and from behind, for the two dials that show how it lies. */
function rovers(c: CanvasRenderingContext2D): void {
  const wheel = (x: number, y: number, r: number) => {
    c.fillStyle = INKS.seal;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = INKS.steel;
    c.beginPath();
    c.arc(x, y, r * 0.4, 0, Math.PI * 2);
    c.fill();
  };
  {
    const [x, y, wide, tall] = SIDE;
    // A line right across, to read the angle by.
    c.fillStyle = INKS.accent;
    c.fillRect(x, y + tall / 2 - 1.5, wide, 3);
    c.fillStyle = '#50646f';
    c.beginPath();
    c.moveTo(x + 40, y + 50);
    c.lineTo(x + 40, y + 20);
    c.quadraticCurveTo(x + 41, y + 14, x + 48, y + 14);
    c.lineTo(x + 92, y + 14);
    c.quadraticCurveTo(x + 100, y + 15, x + 108, y + 28);
    c.lineTo(x + 121, y + 38);
    c.lineTo(x + 121, y + 50);
    c.fill();
    c.fillStyle = INKS.cream;
    c.fillRect(x + 50, y + 21, 16, 11);
    c.fillRect(x + 71, y + 21, 16, 11);
    for (const at of [51, 80, 109]) wheel(x + at, y + 56, 12);
  }
  {
    const [x, y, wide, tall] = STERN;
    c.fillStyle = INKS.accent;
    c.fillRect(x, y + tall / 2 - 1.5, wide, 3);
    c.fillStyle = '#50646f';
    c.beginPath();
    c.roundRect(x + 36, y + 12, 48, 42, 8);
    c.fill();
    c.fillStyle = INKS.cream;
    c.fillRect(x + 53, y + 20, 14, 30);
    c.fillStyle = INKS.seal;
    for (const at of [25, 82]) {
      c.beginPath();
      c.roundRect(x + at, y + 40, 14, 28, 4);
      c.fill();
    }
  }
}

/** A chart of no place in particular: heights, a grid and a line that somebody drew on it. */
function chart(
  c: CanvasRenderingContext2D,
  write: (
    text: string,
    x: number,
    y: number,
    size: number,
    tint: string,
    align?: CanvasTextAlign,
  ) => void,
): void {
  const [x, y, wide, tall] = SHEET;
  c.save();
  c.beginPath();
  c.rect(x, y, wide, tall);
  c.clip();
  c.fillStyle = '#e4dcc4';
  c.fillRect(x, y, wide, tall);
  const [cols, rows] = [84, 58];
  const height = (i: number, j: number) => {
    const [u, v] = [i / cols, j / rows];
    return (
      Math.sin(u * 5.1 + 0.6) * Math.cos(v * 4.3 + u * 1.7) +
      0.45 * Math.sin(u * 11.3 + v * 3.1) +
      0.3 * Math.cos(v * 12.7 - u * 4.9)
    );
  };
  const [w, h] = [wide / cols, tall / rows];
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const z = height(i + 0.5, j + 0.5);
      c.fillStyle = z < -0.75 ? '#a9c4bf' : z < -0.35 ? '#c5d1bf' : z > 0.8 ? '#d8bf98' : '#e4dcc4';
      if (z < -0.35 || z > 0.8) c.fillRect(x + i * w, y + j * h, w + 0.6, h + 0.6);
    }
  // Lines of equal height, a piece for every cell that one goes through.
  for (let level = -6; level <= 6; level++) {
    const at = level * 0.24;
    c.strokeStyle = level % 3 ? '#a38a68' : '#7d6444';
    c.lineWidth = level % 3 ? 1.1 : 2;
    c.beginPath();
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const [a, b, d, e] = [
          height(i, j),
          height(i + 1, j),
          height(i + 1, j + 1),
          height(i, j + 1),
        ];
        const cuts: [number, number][] = [];
        const cut = (from: number, to: number, put: (t: number) => [number, number]) => {
          if (from > at !== to > at) cuts.push(put((at - from) / (to - from)));
        };
        cut(a, b, (t) => [i + t, j]);
        cut(b, d, (t) => [i + 1, j + t]);
        cut(e, d, (t) => [i + t, j + 1]);
        cut(a, e, (t) => [i, j + t]);
        const [p, q] = cuts;
        if (!p || !q) continue;
        c.moveTo(x + p[0] * w, y + p[1] * h);
        c.lineTo(x + q[0] * w, y + q[1] * h);
      }
    c.stroke();
  }
  c.strokeStyle = 'rgba(57, 80, 92, 0.4)';
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 1; i < 7; i++) {
    c.moveTo(x + (i * wide) / 7, y);
    c.lineTo(x + (i * wide) / 7, y + tall);
  }
  for (let j = 1; j < 5; j++) {
    c.moveTo(x, y + (j * tall) / 5);
    c.lineTo(x + wide, y + (j * tall) / 5);
  }
  c.stroke();
  c.strokeStyle = INKS.accent;
  c.lineWidth = 3;
  c.setLineDash([9, 6]);
  c.beginPath();
  c.moveTo(x + 60, y + 240);
  c.bezierCurveTo(x + 130, y + 170, x + 150, y + 250, x + 230, y + 160);
  c.bezierCurveTo(x + 270, y + 110, x + 330, y + 130, x + 352, y + 66);
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(x + 344, y + 58);
  c.lineTo(x + 360, y + 74);
  c.moveTo(x + 360, y + 58);
  c.lineTo(x + 344, y + 74);
  c.stroke();
  c.fillStyle = '#e4dcc4';
  c.fillRect(x + 14, y + 14, 130, 40);
  c.strokeStyle = INKS.seal;
  c.lineWidth = 1.5;
  c.strokeRect(x + 14, y + 14, 130, 40);
  write('Ground sheet', x + 79, y + 35, 18, INKS.seal);
  c.strokeRect(x + 5, y + 5, wide - 10, tall - 10);
  c.restore();
}

/** Everything printed, and the hands of the dials, in one batch. */
function printed(): BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const hands: number[] = [];
  const p = new Vector3();
  const corner_ = (hand: Hand, at: Matrix4, [x, y, z]: Vec3, u: number, v: number) => {
    p.set(x, y, z).applyMatrix4(at);
    positions.push(p.x, p.y, p.z);
    uvs.push(u / WIDE, 1 - v / HIGH);
    hands.push(HANDS.indexOf(hand));
  };
  const plate = (
    hand: Hand,
    at: Matrix4,
    [x, y, z]: Vec3,
    [wide, tall]: readonly [number, number],
    [u, v, w, h]: Box,
    slim = 1,
  ) => {
    for (const [i, j] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const narrow = j > 0 ? slim : 1;
      const spot: Vec3 = [x + (i * wide * narrow) / 2, y + (j * tall) / 2, z];
      corner_(hand, at, spot, u + (w * (i + 1)) / 2, v + (h * (1 - j)) / 2);
    }
  };
  const disc = (hand: Hand, at: Matrix4, [mx, my, z]: Vec3, radius: number, [u, v, w, h]: Box) => {
    const steps = radius > 0.02 ? 32 : 14;
    for (let i = 0; i < steps; i++)
      for (const [far, turn] of [
        [0, 0],
        [1, i],
        [1, i + 1],
      ] as const) {
        const a = (turn / steps) * Math.PI * 2;
        const [x, y] = [Math.cos(a) * far, Math.sin(a) * far];
        corner_(
          hand,
          at,
          [mx + x * radius, my + y * radius, z],
          u + (w * (1 + x)) / 2,
          v + (h * (1 - y)) / 2,
        );
      }
  };
  const here = new Matrix4();
  for (const side of [-1, 1] as const) {
    const on = wing(side);
    disc(
      'still',
      on,
      [side * -BIG.x, BIG.y, 0.0078],
      BIG.radius,
      FACES[side < 0 ? 'speed' : 'cell'],
    );
    disc(
      'still',
      on,
      [side * SMALL.x, SMALL.y, 0.0078],
      SMALL.radius,
      FACES[side < 0 ? 'climb' : 'lean'],
    );
  }
  const r = BIG.radius;
  for (const hand of ['speed', 'cell'] as const) {
    plate(hand, here, [0, r * 0.3, 0.003], [r * 0.1, r * 1.05], swatch('seal'), 0.25);
    disc(hand, here, [0, 0, 0.004], r * 0.12, swatch('accent'));
  }
  const s = SMALL.radius;
  plate('climb', here, [0, 0, 0.003], [s * 1.62, s * 0.81], SIDE);
  plate('lean', here, [0, 0, 0.003], [s * 1.5, s * 1.0], STERN);
  for (const [i, { at, x, y, over = 0.001, tall = 0.0098, hand = 'still' }] of labels.entries()) {
    const [, , w, h] = labelBox(i);
    const high = (tall * h) / 19;
    plate(hand, at, [x, y, over], [(high * w) / h, high], labelBox(i));
  }
  plate('still', CHART, [0, -0.004, 0.0072], [0.338, 0.235], SHEET);
  plate('still', NOTICE, [-0.055, 0.0, 0.0085], [0.16, 0.214], LIST);
  plate('still', NOTICE, [0.083, 0.01, 0.0085], [0.11, 0.082], TYRES);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('hand', new Float32BufferAttribute(hands, 1));
  return geometry;
}

/** The model has its nose along +X. In the game it is along -Z. */
const FACING = new Matrix4().makeRotationY(Math.PI / 2);

/** Dials that move by the same numbers as the screen, and all the lettering in the cabin. */
export class StriderDials {
  readonly geometry = printed();
  readonly sheet = print();
  readonly turned: readonly Matrix4[] = HANDS.map(() => FACING.clone());
  private readonly places = {
    speed: this.middle(-1, -BIG.x, BIG.y),
    cell: this.middle(1, BIG.x * -1, BIG.y),
    climb: this.middle(-1, SMALL.x, SMALL.y),
    lean: this.middle(1, SMALL.x, SMALL.y),
  };
  private readonly now = { speed: round(0), cell: round(0), climb: 0, lean: 0 };
  private readonly spin = new Matrix4();

  private middle(side: -1 | 1, out: number, up: number): Matrix4 {
    return FACING.clone()
      .multiply(wing(side))
      .multiply(new Matrix4().makeTranslation(side * out, up, 0.0085));
  }
  /** `slid` is how far the drawer is open, in metres. */
  update(dt: number, read: RoverReadings, slid: number, still: boolean): void {
    const { now } = this;
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-rate * dt));
    now.speed += (round(read.speed / FASTEST) - now.speed) * ease(6);
    now.cell += (round(read.charge) - now.cell) * ease(3);
    // Their hands turn with the clock, and the little rovers the way that the real one goes.
    now.climb += (-read.pitch / (Math.PI * 2) - now.climb) * ease(7);
    now.lean += (-read.roll / (Math.PI * 2) - now.lean) * ease(7);
    for (const hand of ['speed', 'cell', 'climb', 'lean'] as const)
      this.turned[HANDS.indexOf(hand)]
        ?.copy(this.places[hand])
        .multiply(this.spin.makeRotationZ(-now[hand] * Math.PI * 2));
    this.open(slid);
  }
  open(slid: number): void {
    const [x, y, z]: Triple = DRAWER;
    this.turned[HANDS.indexOf('drawer')]
      ?.copy(FACING)
      .multiply(this.spin.makeTranslation(x, y, z + slid));
  }

  dispose(): void {
    this.geometry.dispose();
    this.sheet.dispose();
  }
}

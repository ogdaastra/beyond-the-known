import {
  BufferGeometry,
  CanvasTexture,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import type { Vec3 } from '../contracts';
import type { Readings } from './helm-screen';
import { COMPASS, DIALS, KEY, KEYS, onShelf, plateOf, TOGGLES, type Dial } from './manta-mounts';

/** Pixels of the sheet that everything in the cabin is printed on. */
const [WIDE, HIGH] = [1024, 512];
type Box = readonly [x: number, y: number, wide: number, tall: number];
const FACES: Readonly<Record<Dial['face'], Box>> = {
  depth: [0, 0, 320, 320],
  swell: [320, 0, 320, 320],
  speed: [640, 0, 192, 192],
  cell: [832, 0, 192, 192],
};
const CARD: Box = [0, 324, 1024, 60];
const INKS = { seal: '#17222d', accent: '#f47736', steel: '#8b9aa2', cream: '#e6dcc3' } as const;
type Ink = keyof typeof INKS;
const swatch = (ink: Ink): Box => [650 + Object.keys(INKS).indexOf(ink) * 32, 204, 24, 24];

/** Words on the panels, where they are, and how tall their letters are in metres. */
interface Label {
  readonly text: string;
  readonly at: Matrix4;
  readonly x: number;
  readonly y: number;
}
const LETTER = 0.0105;
const labels: readonly Label[] = [
  ...['Cabin', 'Pumps', 'Heat', 'Vents', 'Trim', 'Horn'].map((text, i) => ({
    ...{ text, at: onShelf(-1, 0.2), x: -0.165 + i * 0.066, y: 0.058 },
  })),
  { text: 'Wing trim', at: onShelf(-1, 0.415), x: 0, y: 0.066 },
  { text: 'Air mix', at: onShelf(1, 0.2), x: 0.155, y: 0.061 },
  { text: 'Dimmer', at: onShelf(1, 0.2), x: 0.075, y: 0.061 },
  { text: 'Breakers', at: onShelf(1, 0.2), x: -0.09, y: 0.061 },
  { text: 'Flood', at: onShelf(1, 0.415), x: 0, y: 0.066 },
  { text: 'Drop ballast', at: onShelf(1, 0.415), x: 0, y: 0.002 },
  ...['Map', 'Echo', 'Mark', 'Log', 'Up', 'Down', 'Hush'].map((text, i) => ({
    ...{ text, at: KEYS, x: KEY.first + i * KEY.every, y: 0.0165 },
  })),
  { text: 'Lamps', at: plateOf(TOGGLES.lamps), x: 0, y: 0 },
  { text: 'Canopy', at: plateOf(TOGGLES.canopy), x: 0, y: 0 },
];
const ROW = 24;
const PER_ROW = 8;
const labelBox = (i: number): Box => [
  (i % PER_ROW) * 128,
  392 + Math.floor(i / PER_ROW) * ROW,
  128,
  ROW,
];

/** Metres that the depth dial goes to. Its marks stand closer the deeper they are. */
const DEEPEST = 600;
const SPAN = 0.75;
const down = (metres: number) =>
  Math.log1p(Math.min(DEEPEST, Math.max(0, metres)) / 14) / Math.log1p(DEEPEST / 14);
/** Metres a second and share of a full cell, as turns to the right from the foot of a dial. */
const fast = (speed: number) => Math.min(1, Math.max(0, Math.abs(speed) / 16));
/** Turns of a hand from the top, for a share of a dial that is open at its foot. */
const round = (share: number) => (share - 0.5) * SPAN;

function print(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = HIGH;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const c = canvas.getContext('2d');
  if (!c) return texture;
  const write = (text: string, x: number, y: number, size: number, tint: string) => {
    c.font = `600 ${String(size)}px Saira, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = tint;
    c.fillText(text, x, y);
  };
  for (const ink of Object.keys(INKS) as Ink[]) {
    const [x, y, wide, tall] = swatch(ink);
    c.fillStyle = INKS[ink];
    c.fillRect(x - 4, y - 4, wide + 8, tall + 8);
  }

  /** A blank face, and what draws marks on it at a number of turns from the top. */
  const dial = ([x, y, wide]: Box, tint: string) => {
    const r = wide / 2;
    c.fillStyle = tint;
    c.fillRect(x, y, wide, wide);
    const at = (turn: number, far: number) =>
      [
        x + r + Math.sin(turn * Math.PI * 2) * far * r,
        y + r - Math.cos(turn * Math.PI * 2) * far * r,
      ] as const;
    return {
      mark(turn: number, from: number, to: number, thick: number, ink: string = INKS.seal) {
        c.strokeStyle = ink;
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
      say(text: string, turn: number, far: number, size: number, ink: string = INKS.seal) {
        const [u, v] = at(turn, far);
        write(text, u, v, size * r, ink);
      },
    };
  };

  const depth = dial(FACES.depth, INKS.cream);
  const deepest = [0, 10, 25, 50, 100, 200, 400, 600];
  for (const [i, metres] of deepest.entries()) {
    const next = deepest[i + 1];
    depth.mark(round(down(metres)), 0.72, 0.92, 0.035);
    depth.say(String(metres), round(down(metres)), 0.55, 0.19);
    if (next === undefined) continue;
    for (let step = 1; step < 5; step++)
      depth.mark(round(down(metres + ((next - metres) * step) / 5)), 0.82, 0.92, 0.014);
  }
  depth.say('metres', 0.5, 0.56, 0.17);

  // One turn is one beat of the sea. The swell itself comes at the top.
  const swell = dial(FACES.swell, INKS.seal);
  swell.band(0, 3.5 / 12, 0.84, 0.16, '#3d8d92');
  swell.band(-1.7 / 12, 0, 0.84, 0.16, INKS.accent);
  for (let second = 0; second < 12; second++) {
    swell.mark(second / 12, 0.76, 0.92, second % 3 ? 0.02 : 0.045, INKS.cream);
    if (second % 3 === 0) swell.say(String(second), second / 12, 0.58, 0.21, INKS.cream);
  }
  swell.say('swell', 0.5, 0.3, 0.17, INKS.cream);

  const speed = dial(FACES.speed, INKS.cream);
  for (let i = 0; i <= 16; i++) speed.mark(round(i / 16), i % 4 ? 0.8 : 0.68, 0.92, 0.04);
  for (let i = 0; i <= 16; i += 8) speed.say(String(i), round(i / 16), 0.42, 0.3);
  speed.say('m/s', 0.5, 0.6, 0.26);

  const cell = dial(FACES.cell, INKS.cream);
  cell.band(round(0), round(0.25), 0.82, 0.18, INKS.accent);
  for (let i = 0; i <= 8; i++) cell.mark(round(i / 8), i % 4 ? 0.76 : 0.66, 0.92, 0.04);
  cell.say('0', round(0), 0.42, 0.28);
  cell.say('full', round(1), 0.4, 0.26);
  cell.say('cell', 0.5, 0.6, 0.26);

  // The card is read on the side that is turned to the pilot, so it carries what lies opposite.
  const [left, top, wide, tall] = CARD;
  c.fillStyle = INKS.seal;
  c.fillRect(left, top, wide, tall);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let i = 0; i < 24; i++) {
    // Further to the right stands further to the left on it.
    const x = left + ((23.5 - i) / 24) * wide;
    const word = i % 3 === 1 ? points[(i - 1) / 3] : undefined;
    if (word)
      write(
        word,
        x,
        top + tall * 0.44,
        word.length > 1 ? 36 : 48,
        word === 'N' ? INKS.accent : INKS.cream,
      );
    c.fillStyle = INKS.cream;
    c.fillRect(x - 2, top + tall * (word ? 0.82 : 0.6), 4, tall * (word ? 0.18 : 0.4));
  }
  for (const [i, { text }] of labels.entries()) {
    const [x, y, w, h] = labelBox(i);
    write(text, x + w / 2, y + h / 2, 19, INKS.cream);
  }
  return texture;
}

/** Things that turn, by the number that their corners carry. What stands still has none. */
const HANDS = ['still', 'depth', 'limit', 'speed', 'swell', 'cell', 'card'] as const;
type Hand = (typeof HANDS)[number];
export const HAND_COUNT = HANDS.length;

/** Everything printed, and the hands of the dials, in one batch. Its parts turn on the card. */
function printed(): BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const hands: number[] = [];
  const p = new Vector3();
  const corner = (hand: Hand, at: Matrix4, [x, y, z]: Vec3, normal: Vec3, u: number, v: number) => {
    p.set(x, y, z).applyMatrix4(at);
    positions.push(p.x, p.y, p.z);
    p.set(...normal).transformDirection(at);
    normals.push(p.x, p.y, p.z);
    uvs.push(u / WIDE, 1 - v / HIGH);
    hands.push(HANDS.indexOf(hand));
  };
  const up: Vec3 = [0, 0, 1];
  const plate = (
    hand: Hand,
    at: Matrix4,
    [x, y, z]: Vec3,
    [wide, tall]: readonly [number, number],
    [u, v, w, h]: Box,
    slim = 1,
  ) => {
    const ends = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ] as const;
    for (const [i, j] of ends) {
      const narrow = j > 0 ? slim : 1;
      const spot: Vec3 = [x + (i * wide * narrow) / 2, y + (j * tall) / 2, z];
      corner(hand, at, spot, up, u + (w * (i + 1)) / 2, v + (h * (1 - j)) / 2);
    }
  };
  const disc = (hand: Hand, at: Matrix4, radius: number, z: number, [u, v, w, h]: Box) => {
    const steps = 32;
    for (let i = 0; i < steps; i++)
      for (const [far, turn] of [
        [0, 0],
        [1, i],
        [1, i + 1],
      ] as const) {
        const a = (turn / steps) * Math.PI * 2;
        const [x, y] = [Math.cos(a) * far, Math.sin(a) * far];
        corner(
          hand,
          at,
          [x * radius, y * radius, z],
          up,
          u + (w * (1 + x)) / 2,
          v + (h * (1 - y)) / 2,
        );
      }
  };
  const here = new Matrix4();
  for (const { face, at, radius: r } of DIALS) {
    disc('still', at, r, 0, FACES[face]);
    const ink = swatch(face === 'swell' ? 'accent' : 'seal');
    if (face === 'depth')
      plate('limit', here, [0, r * 0.86, 0.0015], [r * 0.13, r * 0.26], swatch('accent'), 0.1);
    plate(face, here, [0, r * 0.3, 0.003], [r * 0.1, r * 1.02], ink, 0.25);
    disc(face, here, r * 0.12, 0.004, ink);
  }
  for (const [i, { at, x, y }] of labels.entries()) {
    const [, , w, h] = labelBox(i);
    const tall = (LETTER * h) / 19;
    plate('still', at, [x, y, 0.0115], [(tall * w) / h, tall], labelBox(i));
  }
  // The card is a ring, with a lid that carries a rose.
  const { card, tall } = COMPASS;
  const [u, v, w, h] = CARD;
  const steps = 24;
  const ring = (i: number): readonly [x: number, z: number, along: number] => {
    // The middle of N comes first, and is read by whoever looks north, from the south of it.
    const a = ((i - 1.5) / steps) * Math.PI * 2;
    return [-Math.sin(a), Math.cos(a), 1 - i / steps];
  };
  for (let i = 0; i < steps; i++) {
    const [a, b] = [ring(i), ring(i + 1)];
    for (const [[x, z, along], high] of [
      [a, 0],
      [b, 1],
      [b, 0],
      [a, 0],
      [a, 1],
      [b, 1],
    ] as const)
      corner(
        'card',
        here,
        [x * card, (high - 0.5) * tall, z * card],
        [x, 0, z],
        u + w * along,
        v + h * (1 - high),
      );
    const [m, n] = [swatch(i % 6 < 3 ? 'cream' : 'steel'), 12];
    for (const [x, z] of [
      [0, 0],
      [b[0], b[1]],
      [a[0], a[1]],
    ] as const)
      corner('card', here, [x * card, tall / 2, z * card], [0, 1, 0], m[0] + n, m[1] + n);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('hand', new Float32BufferAttribute(hands, 1));
  return geometry;
}

/** The model has its nose along +X. In the game it is along -Z. */
const FACING = new Matrix4().makeRotationY(Math.PI / 2);

const aside = new Vector3(0.8, 0, 0.6);

/** Dials that move by the same numbers as the screen, and a compass that stays level. */
export class MantaDials {
  readonly geometry = printed();
  readonly sheet = print();
  readonly turned: readonly Matrix4[] = HANDS.map(() => FACING.clone());
  private readonly places = new Map(
    DIALS.map(({ face, at }) => [face, FACING.clone().multiply(at)]),
  );
  private readonly now = { depth: 0, limit: 0, speed: 0, swell: 0, cell: 0 };
  private readonly spin = new Matrix4();
  private readonly level = new Quaternion();
  private readonly sway = new Quaternion();
  private readonly middle = new Vector3(...COMPASS.at).applyMatrix4(FACING);
  private readonly size = new Vector3(1, 1, 1);

  /** `hull` is how the craft lies in the world, and `shakes` what goes through it, from -1 to 1. */
  update(dt: number, read: Readings, hull: Quaternion, still: boolean, shakes = 0): void {
    const { now } = this;
    const ease = (rate: number) => (still ? 1 : 1 - Math.exp(-rate * dt));
    now.depth += (round(down(read.depth)) - now.depth) * ease(5);
    now.limit += (round(down(read.rated)) - now.limit) * ease(5);
    now.speed += (round(fast(read.speed)) - now.speed) * ease(6);
    now.cell += (round(read.charge) - now.cell) * ease(3);
    // It ticks on from second to second, and always forwards.
    const ahead = (((read.second / 12 - now.swell) % 1) + 1) % 1;
    now.swell = (now.swell + (ahead > 0.98 ? ahead - 1 : ahead) * ease(22)) % 1;
    for (const hand of ['depth', 'limit', 'speed', 'swell', 'cell'] as const) {
      const place = this.places.get(hand === 'limit' ? 'depth' : hand);
      const matrix = this.turned[HANDS.indexOf(hand)];
      if (place && matrix)
        matrix.copy(place).multiply(this.spin.makeRotationZ(-now[hand] * Math.PI * 2));
    }
    this.level.copy(hull).invert();
    if (shakes) this.level.multiply(this.sway.setFromAxisAngle(aside, 0.035 * shakes));
    this.turned[HANDS.indexOf('card')]?.compose(this.middle, this.level, this.size);
  }

  dispose(): void {
    this.geometry.dispose();
    this.sheet.dispose();
  }
}

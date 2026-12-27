import {
  BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  Mesh,
  Quaternion,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import type { Readings } from './helm-screen';
import { BOOST } from './manta';
import { cabinHalf, SEAT } from './manta-model';

/** Degrees from the nose to the sides, the foot and the top of what is thrown on the glass. */
export const [ACROSS, FOOT, TOP] = [20, -9, 14] as const;
/** Pixels of the printed part to a degree. */
const FINE = 18;
/** Seconds between two prints. What has to run smoothly is not printed. */
const EVERY = 0.1;
/**
 * Degrees: how far out both columns stand, and how far up and down from their middle they reach. That
 * lies over the nose, so that a prompt at the foot of the view covers none of it.
 */
const [ASIDE, REACH, RAISED] = [10.4, 5.4, 1.8];
/** Where a throttle at nothing stands on its column, and where full ahead does. */
const onColumn = (asked: number) => ((asked + 1) / (BOOST + 1)) * 2 * REACH - REACH;
const [NOTHING, FULL] = [onColumn(0), onColumn(1)];
/** Metres that it lies in front of the glass. */
const CLEAR = 0.02;

const [ink, warn] = ['#9ff7e4', '#ffb35c'];
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** The compass point and the degrees that a nose lies on, for a `yaw` in radians. */
export function headingOf(yaw: number): string {
  const degrees = ((Math.round((-yaw * 180) / Math.PI) % 360) + 360) % 360;
  return `${points[Math.round(degrees / 45) % 8] ?? ''} ${String(degrees).padStart(3, '0')}`;
}

/** A sheet along the inside of the canopy. Every corner lies where the pilot sees its degrees. */
export function hudShape(): BufferGeometry {
  const [columns, rows] = [16, 10];
  const positions: number[] = [];
  const degrees: number[] = [];
  const index: number[] = [];
  const way = new Vector3();
  for (let row = 0; row <= rows; row++)
    for (let column = 0; column <= columns; column++) {
      const x = ACROSS * ((2 * column) / columns - 1);
      const y = FOOT + ((TOP - FOOT) * row) / rows;
      way.set(Math.tan((x * Math.PI) / 180), Math.tan((y * Math.PI) / 180), -1).normalize();
      let far = 0.3;
      const inside = (metres: number) =>
        cabinHalf(-(SEAT[2] + way.z * metres), SEAT[1] + way.y * metres) > Math.abs(way.x * metres);
      while (far < 1.6 && inside(far + CLEAR)) far += 0.005;
      positions.push(way.x * far, SEAT[1] + way.y * far, SEAT[2] + way.z * far);
      degrees.push(x, y);
      if (row === rows || column === columns) continue;
      const a = row * (columns + 1) + column;
      index.push(a, a + 1, a + columns + 2, a, a + columns + 2, a + columns + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('degrees', new Float32BufferAttribute(degrees, 2));
  geometry.setIndex(index);
  return geometry;
}

/**
 * What a pilot wants to know without looking down, as light on the canopy: speed over the throttle
 * to the left, depth to the right, the heading above, and a horizon that lies where the real one is.
 */
export class MantaHud {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  private readonly now = {
    /** Which way is up, across and up the glass and out of it, and how high the nose points. */
    level: { value: new Vector2(0, 1) },
    nose: { value: 0 },
    /** How far each column is filled: degrees on the glass. */
    lever: { value: NOTHING },
    /** There is a throttle at all. */
    byHand: { value: 1 },
    deep: { value: 0 },
    close: { value: 0 },
    light: { value: 0 },
  };
  private readonly up = new Vector3();
  private readonly back = new Quaternion();
  private wait = 0;
  private last = '';

  constructor() {
    this.canvas.width = 2 * ACROSS * FINE;
    this.canvas.height = (TOP - FOOT) * FINE;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.generateMipmaps = false;
    const material = new ShaderMaterial({
      name: 'manta-hud',
      uniforms: {
        ...this.now,
        print: { value: this.texture },
        ink: { value: new Color(ink) },
        warn: { value: new Color(warn) },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: `
        attribute vec2 degrees;
        varying vec2 vAt;
        void main() {
          vAt = degrees;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D print;
        uniform vec3 ink, warn;
        uniform vec2 level;
        uniform float nose, lever, byHand, deep, close, light;
        varying vec2 vAt;
        const float ASIDE = ${ASIDE.toFixed(3)};
        const float REACH = ${REACH.toFixed(3)};
        const float RAISED = ${RAISED.toFixed(3)};
        const float NOTHING = ${NOTHING.toFixed(3)};
        const float FULL = ${FULL.toFixed(3)};
        // How far outside a box a point is, in degrees. Negative inside it.
        float box(vec2 p, vec2 middle, vec2 half_) {
          vec2 d = abs(p - middle) - half_;
          return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
        }
        void main() {
          float px = max(length(vec2(dFdx(vAt.y), dFdy(vAt.y))), 1e-4);
          // Lines are never thinner than the screen can draw them.
          float thin = max(0.055, 0.6 * px);

          // The two columns: a faint rail, and what fills it.
          vec2 at = vAt - vec2(0.0, RAISED);
          float left = box(at, vec2(-ASIDE, 0.0), vec2(thin, REACH));
          if (byHand < 0.5) left = 99.0;
          float right = box(at, vec2(ASIDE, 0.0), vec2(thin, REACH));
          float rail = min(left, right);
          float ticks = min(box(at, vec2(-ASIDE - 0.3, NOTHING), vec2(0.5, thin)),
            box(at, vec2(-ASIDE - 0.18, FULL), vec2(0.38, thin))) + 99.0 * (1.0 - byHand);
          float asked = box(at, vec2(-ASIDE + 0.36, 0.5 * (lever + NOTHING)),
            vec2(0.2, 0.5 * abs(lever - NOTHING)));
          float down = box(at, vec2(ASIDE - 0.36, REACH - 0.5 * deep), vec2(0.2, 0.5 * deep));

          // The horizon, and a rung for every twenty degrees over and under it.
          float along = abs(dot(vAt, vec2(level.y, -level.x)));
          float high = nose + dot(vAt, level);
          float rung = floor(high / 20.0 + 0.5) * 20.0;
          bool flat_ = abs(rung) < 1.0;
          float line = box(vec2(along, high - rung), flat_ ? vec2(4.4, 0.0) : vec2(3.3, 0.0),
            vec2(flat_ ? 1.9 : 0.8, thin));
          // The ends of a rung point to the horizon, and it is broken when it lies under it.
          if (!flat_) {
            line = min(line, box(vec2(along, high - rung), vec2(4.1, -sign(rung) * 0.25), vec2(thin, 0.25)));
            if (rung < 0.0) line = max(line, 0.1 - abs(along - 3.3));
          }
          float seen = 1.0 - smoothstep(7.2, 8.2, length(vAt));

          float edge = 0.7 * px;
          #define SHOWN(d) (1.0 - smoothstep(-edge, edge, d))
          #define SHADE(d) (1.0 - smoothstep(0.0, 0.45, d))
          float faint = max(0.5 * SHOWN(rail), (flat_ ? 0.6 : 0.42) * seen * SHOWN(line));
          float bright = max(SHOWN(ticks) * 0.9,
            max(SHOWN(asked) * step(0.02, abs(lever - NOTHING)), SHOWN(down) * step(0.02, deep)));
          float lit = max(faint, bright);
          // Past full ahead the motors run hot. Near its limit the hull does.
          float hot = vAt.x < 0.0 ? smoothstep(FULL - edge, FULL + edge, at.y) * SHOWN(asked) : close * SHOWN(down);
          vec3 tint = mix(ink, warn, hot);
          float shade = 0.42 * max(max(SHADE(rail), SHADE(ticks)), seen * SHADE(line));

          vec4 words = texture2D(print, vec2(vAt.x + ${ACROSS.toFixed(1)}, vAt.y - ${FOOT.toFixed(1)}) / vec2(${(2 * ACROSS).toFixed(1)}, ${(TOP - FOOT).toFixed(1)}));
          float under = max(shade, words.a);
          vec3 below = mix(ink * 0.03, words.rgb, words.a);
          float alpha = lit + under * (1.0 - lit);
          gl_FragColor = vec4((tint * lit + below * under * (1.0 - lit)) / max(alpha, 1e-4), alpha * light);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(hudShape(), material);
    this.mesh.name = 'manta-hud';
    this.mesh.renderOrder = 3;
  }

  /** It comes on again with the next pilot. */
  wake(): void {
    this.now.light.value = 0;
  }

  /** `hull` is how the craft lies in the world, and `day` the light around it, from 0 to 1. */
  update(dt: number, read: Readings, hull: Quaternion, powered: boolean, day: number): void {
    const { now, up, back } = this;
    const ease = (rate: number) => 1 - Math.exp(-rate * dt);
    // Turned the other way, the world's own up is where it lies on the glass.
    up.set(0, 1, 0).applyQuaternion(back.copy(hull).invert());
    now.nose.value = (Math.asin(Math.max(-1, Math.min(1, -up.z))) * 180) / Math.PI;
    // Straight up or down there is no level. It stays the way that it was.
    if (Math.hypot(up.x, up.y) > 0.02) now.level.value.set(up.x, up.y).normalize();
    now.byHand.value = typeof read.throttle === 'number' ? 1 : 0;
    now.lever.value += (onColumn(read.throttle ?? 0) - now.lever.value) * ease(14);
    const share = Math.max(0, Math.min(1, read.depth / read.rated));
    now.deep.value += (share * 2 * REACH - now.deep.value) * ease(6);
    now.close.value = read.depth > read.rated - 5 ? 1 : 0;
    // Dimmer in the dark, where it would keep eyes from getting used to it.
    now.light.value += ((0.78 + 0.2 * day) * (powered ? 1 : 0.45) - now.light.value) * ease(3);
    this.print(dt, read);
  }

  private print(dt: number, read: Readings): void {
    this.wait -= dt;
    if (this.wait > 0) return;
    const speed = Math.abs(read.speed) < 0.05 ? '0.0' : read.speed.toFixed(1).replace('-', '−');
    const depth = String(Math.max(0, Math.round(read.depth)));
    const rated = `of ${String(Math.round(read.rated))} m`;
    const cell = `Cell ${String(Math.ceil(read.charge * 100))}%`;
    const hull = read.hull < 0.995 ? `Hull ${String(Math.ceil(read.hull * 100))}%` : '';
    const heading = headingOf(read.yaw);
    const state = read.alarm ? read.state : '';
    const key = [speed, depth, rated, cell, hull, heading, state].join();
    if (key === this.last) return;
    const c = this.canvas.getContext('2d');
    if (!c) return;
    this.last = key;
    this.wait = EVERY;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Dark round the letters, so that they can be read against a bright sky as well.
    c.strokeStyle = 'rgba(2, 26, 31, 0.6)';
    c.lineWidth = 6;
    c.lineJoin = 'round';
    /** Degrees from the middle to the foot of the words, and how tall they are. */
    const say = (
      words: string,
      x: number,
      y: number,
      tall: number,
      tint: string,
      align: CanvasTextAlign,
    ) => {
      c.font = `600 ${String(tall * FINE)}px Saira, sans-serif`;
      c.textAlign = align;
      c.fillStyle = tint;
      const [u, v] = [(ACROSS + x) * FINE, (TOP - y) * FINE];
      c.strokeText(words, u, v);
      c.fillText(words, u, v);
    };
    const beside = ASIDE + 1.1;
    const near = read.depth > read.rated - 5;
    const small = 1.5;
    say(speed, -beside, RAISED - 0.2, 3.2, ink, 'right');
    say('m/s', -beside, RAISED - 1.9, small, ink, 'right');
    say(depth, beside, RAISED - 0.2, 3.2, near ? warn : ink, 'left');
    say(rated, beside, RAISED - 1.9, small, near ? warn : ink, 'left');
    say(cell, -beside, RAISED - REACH, small, read.charge < 0.25 ? warn : ink, 'right');
    if (hull) say(hull, beside, RAISED - REACH, small, read.hull < 0.3 ? warn : ink, 'left');
    say(heading, 0, 9.6, 1.6, ink, 'center');
    if (state) say(state, 0, 12, 1.7, warn, 'center');
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}

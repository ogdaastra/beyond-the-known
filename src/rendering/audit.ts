import type { Paint } from './stand-ins';
import { Mesh, type Camera, type Material, type Object3D, type WebGLRenderer } from 'three';

/** Seconds that each part is watched for, after the frames that still hold something of the last. */
const WATCH = 0.9;
const SETTLE = 12;

/** What is told apart. Everything has one of these. */
type Kind = 'land' | 'plants' | 'sky' | 'seeThrough' | 'rest';

/** What is done differently to the picture while one part is timed. */
export interface Change {
  /** Its share of the full width and height. */
  readonly scale?: number;
  readonly smooth?: boolean;
  /** Everything is still handed over and worked out, but only one point of it is painted. */
  readonly speck?: boolean;
  readonly without?: readonly Kind[];
  /** Everything with its whole shader, also the sums that come to nothing here. */
  readonly whole?: boolean;
  /** Everything solid with another shader than its own. */
  readonly paint?: Paint;
  /** Nothing in the hands or before the face. */
  readonly bareHands?: boolean;
  /** The picture as it was drawn, without the light that is spread over it at the end. */
  readonly raw?: boolean;
  /** No words, panes and menus over the picture. The browser lays those on by itself. */
  readonly bare?: boolean;
}

const PARTS: readonly (readonly [string, Change])[] = [
  ['everything', {}],
  ['a quarter of the pixels', { scale: 0.5 }],
  ['no smooth edges', { smooth: false }],
  ['one pixel', { speck: true }],
  ['no land', { without: ['land'] }],
  ['no plants', { without: ['plants'] }],
  ['no see-through', { without: ['seeThrough'] }],
  ['plants without wind', { paint: 'still' }],
  ['no sky', { without: ['sky'] }],
  ['no other things', { without: ['rest'] }],
  ['nothing', { without: ['land', 'plants', 'sky', 'seeThrough', 'rest'] }],
  [
    'nor hands and mask',
    { without: ['land', 'plants', 'sky', 'seeThrough', 'rest'], bareHands: true },
  ],
  ['no panes over it', { bare: true }],
  ['whole shaders', { whole: true }],
  ['shortest shaders', { paint: 'shortest' }],
  ['  and no smooth edges', { paint: 'shortest', smooth: false }],
  ['one flat colour', { paint: 'flat' }],
  ['  and no smooth edges', { paint: 'flat', smooth: false }],
  ['no soft light', { raw: true }],
  ['everything again', {}],
];

/** The part of the timer extension that is used here. */
interface Timer {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

export function kindOf(object: Object3D, material: Material): Kind {
  if (object.name === 'day-sky') return 'sky';
  if (material.transparent) return 'seeThrough';
  for (let one: Object3D | null = object; one; one = one.parent) {
    if (/^land-/.test(one.name)) return 'land';
    if (/^scenery/.test(one.name)) return 'plants';
  }
  return 'rest';
}

const mean = (list: readonly number[]) => {
  // A load or a pause says nothing about the drawing.
  const middle = [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
  const good = list.filter((value) => value <= 3 * middle);
  return good.reduce((sum, value) => sum + value, 0) / Math.max(1, good.length);
};

/**
 * Finds out on the player's own computer what takes the time: it draws the same view for a moment
 * without one thing after another, and writes down how long each of them took.
 */
export function createAudit(
  renderer: WebGLRenderer,
  camera: Camera,
  apply: (change: Change | null) => void,
) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  let timer: Timer | null = null;
  let part = -1;
  let frames = 0;
  let clock = 0;
  let began = 0;
  let query: WebGLQuery | null = null;
  let waiting: { readonly query: WebGLQuery; readonly tell: (ms: number) => void }[] = [];
  /** How long the card took for each frame of a stretch of play, while somebody asks for it. */
  let times: (number | undefined)[] | null = null;
  let found: { frame: number[]; card: number[]; own: number[]; calls: number; faces: number }[] =
    [];
  let finish: ((report: string) => void) | null = null;
  let promise: Promise<string> | null = null;
  let draw: WebGLRenderer['renderBufferDirect'];
  let count: WebGLRenderer['info']['update'];

  /**
   * Some things draw the rest of themselves right after three has drawn the first piece, straight on
   * the graphics card. When that was left out, so are these.
   */
  function mute(quiet: boolean) {
    const nothing = () => undefined;
    for (const name of ['drawElements', 'drawElementsInstanced'] as const)
      if (quiet) gl[name] = nothing;
      else Reflect.deleteProperty(gl, name);
    renderer.info.update = quiet ? nothing : count;
  }

  function next() {
    part++;
    frames = clock = 0;
    const change = PARTS[part]?.[1] ?? null;
    apply(change);
    const without = change?.without;
    if (without)
      renderer.renderBufferDirect = (...all) => {
        const [eye, , , material, object] = all;
        const left =
          eye === camera && object instanceof Mesh && without.includes(kindOf(object, material));
        mute(left);
        if (!left) draw(...all);
      };
    else renderer.renderBufferDirect = draw;
  }

  function collect(): void {
    if (!timer) return;
    const broken = gl.getParameter(timer.GPU_DISJOINT_EXT) as boolean;
    waiting = waiting.filter((one) => {
      if (!gl.getQueryParameter(one.query, gl.QUERY_RESULT_AVAILABLE)) return true;
      const ms = (gl.getQueryParameter(one.query, gl.QUERY_RESULT) as number) / 1e6;
      if (!broken) one.tell(ms);
      gl.deleteQuery(one.query);
      return false;
    });
  }

  function report(): string {
    const cell = (text: string) => text.padStart(7);
    return [
      `${'measured, in ms'.padEnd(24)}${cell('frame')}${cell('card')}${cell('own')}${cell('draws')}${cell('tris k')}`,
      ...found.map(({ frame, card, own, calls, faces }, i) =>
        [
          (PARTS[i]?.[0] ?? '').padEnd(24),
          cell(mean(frame).toFixed(1)),
          cell(card.length ? mean(card).toFixed(1) : '?'),
          cell(mean(own).toFixed(1)),
          cell(String(calls)),
          cell(String(Math.round(faces / 1000))),
        ].join(''),
      ),
    ].join('\n');
  }

  return {
    get running(): boolean {
      return part >= 0;
    },
    start(): Promise<string> {
      if (promise) return promise;
      timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
      found = PARTS.map(() => ({ frame: [], card: [], own: [], calls: 0, faces: 0 }));
      draw = renderer.renderBufferDirect.bind(renderer);
      count = renderer.info.update.bind(renderer.info);
      part = -1;
      next();
      promise = new Promise((resolve) => (finish = resolve));
      return promise;
    },
    /** Time every frame from now on, as it is drawn in play. */
    time() {
      timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as Timer | null;
      if (!timer) return undefined;
      const ms: (number | undefined)[] = [];
      times = ms;
      return {
        ms,
        stop() {
          if (times === ms) times = null;
        },
      };
    },
    /** Tell it how long the last frame took, before the next one is drawn. */
    feed(seconds: number): void {
      if (part < 0) return;
      collect();
      const own = found[part];
      if (own && ++frames > SETTLE) {
        own.frame.push(seconds * 1000);
        clock += seconds;
      }
      if (clock < WATCH) return;
      next();
      if (part < PARTS.length) return;
      part = -1;
      const done = report();
      waiting.forEach((one) => {
        gl.deleteQuery(one.query);
      });
      waiting = [];
      promise = null;
      finish?.(done);
    },
    before(): void {
      if (times && part < 0) {
        collect();
        query = gl.createQuery();
        if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      }
      if (part < 0) return;
      began = performance.now();
      if (!timer || frames < SETTLE) return;
      query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    },
    after(): void {
      const own = found[part];
      if (query && timer) {
        gl.endQuery(timer.TIME_ELAPSED_EXT);
        const list = times;
        const at = own || !list ? 0 : list.push(undefined) - 1;
        waiting.push({
          query,
          tell(ms) {
            if (own) own.card.push(ms);
            else if (list) list[at] = ms;
          },
        });
        query = null;
      }
      if (part < 0 || !own) return;
      if (frames >= SETTLE) own.own.push(performance.now() - began);
      const { calls, triangles } = renderer.info.render;
      own.calls = calls;
      own.faces = triangles;
      mute(false);
    },
  };
}

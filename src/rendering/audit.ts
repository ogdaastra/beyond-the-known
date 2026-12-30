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

/** What is left out of every other frame. */
export interface Lack {
  /** Whatever has a name like this, or stands under one. */
  readonly named?: RegExp;
  /** The web of sunlight on whatever lies in the water. */
  readonly web?: false;
  /** The light that stands in the water. */
  readonly shafts?: false;
  /** What is solid and has a name like this, or everything, with another shader than its own. */
  readonly painted?: RegExp;
  readonly paint?: Paint;
}
const STONES = /^(basin|fracture|city|brook)-/;
/**
 * How fast the graphics card runs changes from one second to the next, and with it all of the times
 * above. So these are drawn by turns, one frame with and one without, and only the difference counts.
 */
const TURNS: readonly (readonly [string, Lack])[] = [
  ['land', { named: /^land-(squares|marks)/ }],
  ['stones', { named: STONES }],
  ['finds', { named: /^deposit-/ }],
  ['animals', { named: /^(land-(kite|stilt|skirl|burrow)|sea-|veil-|open-|stir-)/ }],
  ['gear lying about', { named: /^(slv_|survey|bell|frg_|charger)/ }],
  ['hands, mask, scanner', { named: /^(held-|scanner|wrist|left-arm|right-arm|mask-|breath)/ }],
  ['plants close by', { named: /^scenery-(?!hollows|halos)(?!.*-far)/ }],
  ['plants far off', { named: /^scenery-(?!hollows|halos).*-far/ }],
  ['long grass far off', { named: /^scenery-mane-far/ }],
  ['pebbles and tufts', { named: /^scree-/ }],
  ['dark and light under plants', { named: /^scenery-(hollows|halos)/ }],
  ['surface of the water', { named: /^(water-surfaces|still-water)/ }],
  ['sky', { named: /^(day-sky|far-world)/ }],
  ['web of sunlight', { web: false }],
  ['light in the water', { shafts: false }],
  // What is saved by painting it in one colour is what its points take, and what corners hand on.
  ['colours of land', { paint: 'flat', painted: /^land-squares/ }],
  ['  but for what corners give', { paint: 'handed', painted: /^land-squares/ }],
  ['colours of stones', { paint: 'flat', painted: STONES }],
  ['  but for what corners give', { paint: 'handed', painted: STONES }],
  ['colours of plants', { paint: 'flat', painted: /^scenery-/ }],
  ['  but for what corners give', { paint: 'handed', painted: /^scenery-/ }],
  ['colours of everything', { paint: 'flat' }],
  ['  but for what corners give', { paint: 'handed' }],
];
/** Seconds that each is watched for, after a few frames that still hold something of the last. */
const TURN = 0.8;
const EASE = 4;

/** Whether something, or what it is a part of, has such a name. */
export function isNamed(object: Object3D, name: RegExp): boolean {
  for (let one: Object3D | null = object; one; one = one.parent)
    if (one.name) return name.test(one.name);
  return false;
}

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
  /** Called right before a frame is drawn, and with null once it has been. */
  spare: (lack: Lack | null) => void = () => undefined,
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
  /** Which of the things that are drawn by turns it is at, and the times with and without each. */
  let turn = -1;
  let turns: { readonly whole: number[]; readonly less: number[] }[] = [];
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

  /** The lack of this frame, if it is one that goes without. */
  const lacking = () => (turn >= 0 && frames % 2 === 1 ? (TURNS[turn]?.[1] ?? null) : null);

  function nextTurn() {
    turn++;
    frames = clock = 0;
    if (turn < TURNS.length) return;
    turn = -1;
    renderer.renderBufferDirect = draw;
    part = -1;
    apply(null);
    const done = report();
    waiting.forEach((one) => {
      gl.deleteQuery(one.query);
    });
    waiting = [];
    promise = null;
    finish?.(done);
  }

  function takeTurns() {
    apply({});
    renderer.renderBufferDirect = (...all) => {
      const [eye, , , , object] = all;
      const name = lacking()?.named;
      const left = !!name && eye === camera && isNamed(object, name);
      mute(left);
      if (!left) draw(...all);
    };
    nextTurn();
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
      `${'by turns, card in ms'.padEnd(30)}${cell('with')}${cell('without')}${cell('takes')}`,
      ...turns.map(({ whole, less }, i) => {
        const [a, b] = [mean(whole), mean(less)];
        const known = whole.length > 0 && less.length > 0;
        return [
          (TURNS[i]?.[0] ?? '').padEnd(30),
          ...[a, b, a - b].map((ms) => cell(known ? ms.toFixed(1) : '?')),
        ].join('');
      }),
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
      turns = TURNS.map(() => ({ whole: [], less: [] }));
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
      if (turn >= 0) {
        if (++frames > EASE) clock += seconds;
        if (clock >= TURN) nextTurn();
        return;
      }
      const own = found[part];
      if (own && ++frames > SETTLE) {
        own.frame.push(seconds * 1000);
        clock += seconds;
      }
      if (clock < WATCH) return;
      next();
      if (part === PARTS.length) takeTurns();
    },
    before(): void {
      if (times && part < 0) {
        collect();
        query = gl.createQuery();
        if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      }
      if (part < 0) return;
      began = performance.now();
      spare(lacking());
      if (!timer || frames < (turn >= 0 ? EASE : SETTLE)) return;
      query = gl.createQuery();
      gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    },
    after(): void {
      const ended = query;
      query = null;
      if (ended && timer) gl.endQuery(timer.TIME_ELAPSED_EXT);
      if (part < 0) {
        if (!ended || !times) return;
        const list = times;
        const at = list.push(undefined) - 1;
        waiting.push({ query: ended, tell: (ms) => (list[at] = ms) });
        return;
      }
      const own = found[part];
      const to = turn >= 0 ? turns[turn]?.[lacking() ? 'less' : 'whole'] : own?.card;
      if (ended && to) waiting.push({ query: ended, tell: (ms) => to.push(ms) });
      spare(null);
      if (!own) {
        mute(false);
        return;
      }
      if (frames >= SETTLE) own.own.push(performance.now() - began);
      const { calls, triangles } = renderer.info.render;
      own.calls = calls;
      own.faces = triangles;
      mute(false);
    },
  };
}

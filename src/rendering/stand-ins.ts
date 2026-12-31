import type { Camera, Material, Object3D, WebGLRenderer } from 'three';
import { FEW_GLOWS, ROOMS_FROM } from './deep-rooms';

/** What a uniform holds, as far as anything here asks. */
interface Vector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}
type Values = Readonly<Record<string, { readonly value: unknown } | undefined>>;

/** Something that is hardly ever going on. While it is not, a shader can do without its sums. */
interface Rest {
  /** Whether it is not going on now, for a surface with these uniforms. */
  holds(values: Values, camera: Camera, fog: number): boolean;
  /** The shader without it, or null if this shader knows nothing of it. */
  without(source: string): string | null;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Make a constant of one uniform, also where it is declared together with others. */
export function settled(source: string, name: string, value: string): string | null {
  const list = new RegExp(
    `^([ \\t]*)uniform ((?:(?:high|medium|low)p )?)(\\w+) ([^;\\n]*\\b${escaped(name)}\\b[^;\\n]*);`,
    'gm',
  );
  const next = source.replace(
    list,
    (all: string, space: string, precision: string, type: string, names: string) => {
      const each = names.split(',').map((one) => one.trim());
      if (!each.includes(name)) return all;
      const others = each.filter((one) => one !== name);
      // The others first, so that they can be found the same way.
      return `${space}${
        others.length ? `uniform ${precision}${type} ${others.join(', ')}; ` : ''
      }const ${precision}${type} ${name} = ${value};`;
    },
  );
  return next === source ? null : next;
}

const uniform = (
  name: string,
  value: string,
  holds: (value: unknown) => boolean = (now) => now === 0,
): Rest => ({
  // One that was never given a value may get it any time.
  holds: (values) => values[name] !== undefined && holds(values[name].value),
  without: (source) => (source.includes(name) ? settled(source, name, value) : null),
});
const part = (name: string, value: string, resting: (now: Vector) => boolean) =>
  uniform(name, value, (now) => resting(now as Vector));
const text = (from: string, to: string, holds: Rest['holds']): Rest => ({
  holds,
  without: (source) => (source.includes(from) ? source.replaceAll(from, to) : null),
});

/** Metres of water, times what each of them takes, after which 1 part in 400 is left. */
const GONE = 6;
/**
 * Whether nothing of the rooms can be made out from here. `fog` is how much of the water in front of
 * it a surface makes up for.
 */
function farFromRooms(values: Values, camera: Camera, fog: number): boolean {
  const { seaEyeDepth, seaEyeLoss, seaTop, skinHide } = values;
  if (!seaEyeDepth) return false;
  const depth = seaEyeDepth.value as number;
  // From the air one looks into water that is as clear as the first metres.
  const { y, z } = (depth > 0 && (seaEyeLoss?.value as Vector | undefined)) || {
    y: 0.033,
    z: 0.033,
  };
  const height = camera.matrixWorld.elements[13];
  const down = Math.max(depth, ((seaTop?.value ?? 0) as number) - height);
  // Kinds of animals that share a shader each have a share of their own.
  const own = skinHide ? (skinHide.value as Vector).z : fog;
  return down + GONE / (own * Math.min(y, z)) < ROOMS_FROM;
}

/** In the shader of everything that stands in water. See `roomWater`. */
export const ROOMS = 'const bool seaRooms = true;';

/**
 * Lamps are not among them: they come and go all the time, and their sums are short enough to stay.
 */
const RARE: readonly Rest[] = [
  // The rooms under the floor of the sea are out of sight.
  text(ROOMS, 'const bool seaRooms = false;', farFromRooms),
  part('seaWell', 'vec4(0.0)', ({ z }) => z === 0),
  part('seaBands', 'vec4(1.0, 0.0, 0.0, 0.0)', ({ z }) => z === 0),
  part('stageLight', 'vec3(0.0)', ({ x, y }) => x === 0 && y === 0),
  text('keyFrom.w > 0.0', 'false', ({ keyFrom }) => !!keyFrom && (keyFrom.value as Vector).w === 0),
  uniform('seaBright', '0.0'),
  // The eye is not in the crack in the west.
  uniform('seaNight', '0.0'),
];
/** No storm, nothing is wet from rain, no big shadow passes, and the water is clean. */
const CALM: readonly Rest[] = [
  uniform('seaRough', '0.0'),
  uniform('wetness', '0.0'),
  part('seaShadeSize', 'vec2(1.0, 0.0)', ({ y }) => y === 0),
  part('seaStain', 'vec4(0.0)', ({ w }) => w === 0),
];
const RESTS: readonly Rest[] = [...RARE, ...CALM];

const NO_GLOWS = uniform('seaGlowCount', '0');
/** No lamp is lit, neither in the hand nor on a craft. */
const NO_LAMPS: readonly Rest[] = [
  uniform('seaGlarePower', '0.0'),
  uniform('seaLampNear', '0.0'),
  uniform('seaLampPower', '0.0'),
  text(
    'spotLight.color != vec3(0.0)',
    'false',
    ({ spotLights }) =>
      !!spotLights &&
      (
        spotLights.value as readonly { readonly color: Vector & Record<'r' | 'g' | 'b', number> }[]
      ).every(({ color: { r, g, b } }) => r === 0 && g === 0 && b === 0),
  ),
];
/** No weather on the horizon, neither coming nor leaving, and no other world before the sun. */
const FAIR: readonly Rest[] = [
  // Mist lies on the side that it says, also while nothing stands there.
  text('front.z > 0.0', 'false', ({ front }) => !!front && (front.value as Vector).z <= 0),
  part('wake', 'vec3(1.0, 0.0, 0.0)', ({ z }) => z <= 0.01),
  part('umbra', 'vec4(1.0, 0.0, 0.0, 0.0)', ({ w }) => w === 0),
  part('bite', 'vec4(0.0, 1.0, 0.0, 1.0)', ({ w }) => w >= 1),
];
/** The sky asks for itself on which side of the surface it is seen from. */
const under = (now: boolean) => uniform('underwater', String(now), (value) => value === now);
const DRY = [uniform('seaEyeDepth', '0.0'), NO_GLOWS, under(false)];
const DAYLIGHT = [
  text(
    'seaEyeDepth > 0.0',
    'true',
    ({ seaEyeDepth }) => !!seaEyeDepth && (seaEyeDepth.value as number) > 0,
  ),
  NO_GLOWS,
  under(true),
  ...NO_LAMPS,
];
/** The eye is in the sea as it nearly always is: one level, a lake above it, and no rain. */
const OPEN_SEA: readonly Rest[] = [
  uniform('seaCount', '2', (now) => now === 2),
  uniform('pelt', '0.0'),
  // No surface is lower than the eye, so all of them show it their underside.
  text('if (gl_FrontFacing) {', 'if (false) {', ({ seaLevel, seaCount }, camera) => {
    const levels = seaLevel?.value as ArrayLike<number> | undefined;
    if (!levels) return false;
    const height = camera.matrixWorld.elements[13];
    for (let i = 0; i < (seaCount?.value as number); i++)
      if ((levels[i] ?? 0) <= height) return false;
    return true;
  }),
];
const FEW = uniform('seaGlowCount', String(FEW_GLOWS), (now) => (now as number) <= FEW_GLOWS);

const isSky = (fragment: string) => fragment.includes('bool underwater');
/** What fills it in any weather: land, stones and plants. */
const grows = (fragment: string) => /\b(wetness|GROW_SKIN)\b/.test(fragment);
/**
 * What fills the view: those, the sky, the open water and its surface. Finds, animals and gear cover
 * a hundredth of it and are most of the shaders there are. One short one each is enough for them.
 */
const fills = (fragment: string) =>
  grows(fragment) || isSky(fragment) || fragment.includes('seaMirror');

/**
 * What each of the short ones takes for granted, the shortest first, and for which shaders it is
 * worth having. Over the water there is no need to know how anything looks through it. In it there is
 * mostly nothing but daylight. With a lamp, or in hot places, there are up to three lights outside
 * the deep, and that one does over the water as well. After rain the land stays wet for minutes, so
 * more than a third of the time it is.
 */
export const SETS: readonly {
  readonly rests: readonly Rest[];
  readonly suits?: (fragment: string) => boolean;
  /** Whether it can wait until what is needed on a fair day has been built. */
  readonly later?: boolean;
}[] = [
  // By day there are no stars either.
  { rests: [...RESTS, ...DRY, ...FAIR, uniform('dark', '0.0')], suits: isSky },
  { rests: [...RESTS, ...DRY, ...FAIR], suits: isSky },
  { rests: [...RESTS, ...DRY], suits: fills },
  { rests: [...RESTS, ...DAYLIGHT, ...OPEN_SEA], suits: fills },
  { rests: [...RARE, ...DRY], suits: grows, later: true },
  { rests: [...RARE, ...DAYLIGHT], suits: grows, later: true },
  { rests: [...RESTS, FEW] },
];

/**
 * More that is often at rest, but comes and goes too much to have shaders of its own. The speed test
 * builds the shortest shaders there could be for one view, to find out what they would be worth.
 */
const FLEETING: readonly Rest[] = [uniform('deepZone', '0.0'), ...NO_LAMPS];
/** What the shader of a plant asks for, see `GROW_STILL` in the scenery. */
const STILL = 'GROW_STILL';
/** What the speed test can draw everything solid with instead of its own shader. */
export type Paint = 'flat' | 'handed' | 'shortest' | 'fresh' | 'still';
const FLAT = `#version 300 es
precision mediump float;
out vec4 colour;
void main() { colour = vec4(0.3, 0.4, 0.4, 1.0); }`;

/**
 * The same colour, but from a shader that is still given everything that the corners of a triangle
 * hand on. The graphics card keeps all of that for each triangle, however small. This tells what it
 * costs apart from what is worked out with it.
 */
export function handed(fragment: string): string | null {
  const main = fragment.search(/\bvoid\s+main\s*\(/);
  if (main < 0) return null;
  const before = fragment.slice(0, main);
  // Each is added up under the same conditions that it is declared under.
  const sums = before.split('\n').flatMap((line) => {
    if (/^\s*#\s*(if|ifdef|ifndef|elif|else|endif)\b/.test(line)) return [line];
    const [, type = '', names = ''] =
      /^\s*(?:varying|in)\s+(?:(?:highp|mediump|lowp)\s+)?(float|vec[234])\s+([\w\s,]+);/.exec(
        line,
      ) ?? [];
    return (
      names
        .split(',')
        .map((name) => name.trim())
        // Many are declared for all kinds of surfaces, and used by none of these.
        .filter((name) => name && fragment.split(new RegExp(`\\b${name}\\b`)).length > 2)
        .map((name) =>
          type === 'float' ? `all += ${name};` : `all += dot(${name}, ${type}(1.0));`,
        )
    );
  });
  return `${before}void main() {
float all = 0.0;
${sums.join('\n')}
gl_FragColor = vec4(0.3 + 0.001 * fract(all), 0.4, 0.4, 1.0);
}`;
}

/** The parts of three's own program that are used here. Its types leave them out. */
interface Program {
  program: WebGLProgram | undefined;
  readonly vertexShader?: WebGLShader;
  readonly fragmentShader?: WebGLShader;
  getUniforms(): object;
  getAttributes(): Readonly<Record<string, { readonly location: number }>>;
}
interface Kept {
  currentProgram?: Program;
  uniformsList: unknown;
  readonly uniforms: Values;
}

/** A shorter program that can stand in for one of three's. */
interface Short {
  /** Which of the sets it belongs to. */
  readonly place: number;
  /** What it takes for granted. */
  readonly rests: readonly Rest[];
  readonly raw: WebGLProgram;
  /** What three is given in place of its own, once the driver has built it. */
  program: Program | null;
  /** Whether anything has been drawn with it, which is when the driver finishes it. */
  used: boolean;
  /** How often it was tried to draw with it, without success. */
  tries: number;
  /** What it was tried with. */
  with?: Last;
}
interface Last {
  readonly object: Object3D;
  readonly scene: unknown;
}
/** One of three's programs, and those that can stand in for it, the shortest first. */
interface Cast {
  readonly general: Program;
  readonly fog: number;
  readonly shorts: Short[];
}

/** Longest wait for the driver, in milliseconds. Whatever is not there by then is never used. */
const PATIENCE = 8_000;
/** Of the time between two looks at how far it is, what counts as waiting. The rest is other work. */
const WAIT = 40;
/** The same for what matters least. Animals are small in most pictures. */
const LEAST = 5_000;
/** Programs that the driver is given at once. What it has once begun it finishes, even during play. */
const AT_ONCE = 24;
/** How often something is drawn at most to get a short one used. */
const TRIES = 3;
/** Pictures after which nobody needs to know any more what was drawn with which shader. */
const LEARNT = 600;
/** Shaders that the speed test has built while the game goes on. */
const FRESH = 3;
/** Milliseconds that one of them is left alone before it is used. */
const REST = 3_000;
/** The same for the speed test, where nobody plays meanwhile. */
const LONGEST = 40_000;

/**
 * How soon a shader gets its short ones. There may not be time for all of them. Land, plants, stones
 * and finds fill the picture, and there are few kinds of them. Those of animals are the longest of all,
 * and fill little of it, so length alone says nothing.
 */
export function turnOf(fragment: string): number {
  if (fragment.includes('skinPoint')) return 2;
  return fragment.includes('#define LAMBERT') ? 0 : 1;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** The longest of the next so many frames, in milliseconds, and of all until something is over. */
async function slowest(count: number, over = () => true): Promise<number> {
  const until = performance.now() + LONGEST;
  let worst = 0;
  let last = await new Promise<number>(requestAnimationFrame);
  for (let i = 0; i < count || (!over() && last < until); i++) {
    const now = await new Promise<number>(requestAnimationFrame);
    worst = Math.max(worst, now - last);
    last = now;
  }
  return worst;
}

/**
 * Every surface can be rained on, passed by a shadow or stand in a room far down, and its shader
 * asks for each point of it whether that is so. Most of the time nothing of the kind is going on, and
 * the answer is the same for the whole picture. Yet the graphics card has to keep room for all of
 * those sums, and then works on far fewer points at once.
 *
 * So there is one more program for whatever is drawn, and several for what fills the view: the same
 * shader, but with what is at rest left out of it. Before every single draw it is made sure that this
 * is still so. The moment that it is not, three's own program is back, which can do everything and is
 * always there.
 *
 * They are only built while somebody waits for the game anyway. Some drivers stop the picture for a
 * tenth of a second for each.
 */
export function createStandIns(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const background = gl.getExtension('KHR_parallel_shader_compile');
  const casts = new Map<Program, Cast | null>();
  /** Which cast the program of a material is from, whichever of the two it has now. */
  const roles = new WeakMap<Material, Cast>();
  let frame = 0;
  let on = !!background;
  /** Nobody sees what is drawn now, and all of the short ones have their turn. */
  let rehearsing: number | null = null;
  /** What was last drawn with each of three's own programs, and in which scene. */
  const last = new Map<Program, Last>();
  let learning = true;
  /** Those that the driver is building. */
  const waiting = new Map<Short, Cast>();
  /** How many there are, of how many that were wanted, and how long that took. */
  const made = { count: 0, of: 0, seconds: 0, duringPlay: '' };

  /** The text of one of its shaders. Three has let go of them, but the program has not. */
  function sourceOf(program: WebGLProgram | undefined, type: number): string {
    const shaders = program ? gl.getAttachedShaders(program) : null;
    const shader = shaders?.find((one) => gl.getShaderParameter(one, gl.SHADER_TYPE) === type);
    return shader ? (gl.getShaderSource(shader) ?? '') : '';
  }

  /**
   * The same for one of three's programs. Which shader is which is not asked, because that waits for
   * everything that the driver still has to do, and with a few hundred programs loading would crawl.
   */
  const textOf = ({ program, vertexShader, fragmentShader }: Program, type: number): string => {
    const shader = type === gl.VERTEX_SHADER ? vertexShader : fragmentShader;
    return program && shader ? (gl.getShaderSource(shader) ?? '') : sourceOf(program, type);
  };

  /** The short ones that are worth building for this program, each with its shader. */
  function wanted(general: Program) {
    const whole = textOf(general, gl.FRAGMENT_SHADER);
    const cast: Cast = {
      general,
      fog: Number(/#define SEA_FOG_SCALE ([\d.]+)/.exec(whole)?.[1] ?? 1),
      shorts: [],
    };
    const known = new Set([whole]);
    return SETS.flatMap(({ rests: all, suits }, place) => {
      if (suits?.(whole) === false) return [];
      let fragment = whole;
      const rests = all.filter((rest) => {
        const without = rest.without(fragment);
        if (without !== null) fragment = without;
        return without !== null;
      });
      if (known.has(fragment)) return [];
      known.add(fragment);
      return [{ cast, place, rests, fragment }];
    });
  }

  /** Plants that no wind bends and nobody treads on. */
  const stilled = (vertex: string) => vertex.replace(/^(#version.*\n)?/, `$1#define ${STILL}\n`);

  /** Have the driver build a program with another fragment shader than it has. */
  function link(general: Program, fragment: string, still = false): WebGLProgram | null {
    const raw = gl.createProgram();
    const vertex = textOf(general, gl.VERTEX_SHADER);
    const sources = [
      [gl.VERTEX_SHADER, still ? stilled(vertex) : vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const;
    for (const [type, source] of sources) {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(raw, shader);
      gl.deleteShader(shader);
    }
    // In the same places, so that whatever has been laid out for the one fits the other.
    for (const [name, { location }] of Object.entries(general.getAttributes()))
      if (location >= 0) gl.bindAttribLocation(raw, location, name);
    gl.linkProgram(raw);
    return raw;
  }

  /** What three is given in place of its own program. */
  function dress(general: Program, raw: WebGLProgram): Program {
    const Uniforms = general.getUniforms().constructor as new (
      gl: WebGL2RenderingContext,
      program: WebGLProgram,
    ) => object;
    const uniforms = new Uniforms(gl, raw);
    return Object.assign(Object.create(general) as Program, {
      program: raw,
      getUniforms: () => uniforms,
    });
  }

  function finish({ general }: Cast, short: Short): void {
    if (!general.program) return;
    if (gl.getProgramParameter(short.raw, gl.LINK_STATUS)) {
      short.program = dress(general, short.raw);
      made.count++;
    } else console.warn('A shorter shader failed', gl.getProgramInfoLog(short.raw));
  }

  /** Have the driver build one of them. */
  function build({ cast, place, rests, fragment }: ReturnType<typeof wanted>[number]): void {
    const raw = link(cast.general, fragment);
    if (!raw) return;
    const short: Short = { place, rests, raw, program: null, used: false, tries: 0 };
    cast.shorts.push(short);
    cast.shorts.sort((a, b) => a.place - b.place);
    waiting.set(short, cast);
  }
  /** Take those that it has finished. */
  function collect(): void {
    for (const [short, cast] of waiting) {
      if (!gl.getProgramParameter(short.raw, background?.COMPLETION_STATUS_KHR ?? 0)) continue;
      waiting.delete(short);
      finish(cast, short);
    }
  }
  /** What three has a program for by now, and nobody has thought of a shorter one yet. */
  function enlist(general: Program) {
    const all = wanted(general);
    casts.set(general, all[0]?.cast ?? null);
    return all;
  }
  /** What nothing has been drawn with yet, though it could be, by the number that it has there. */
  const fresh = (i: number) =>
    [...casts.values()].flatMap((cast) => {
      const short = cast?.shorts[i];
      const known = cast && last.get(cast.general);
      if (short && known && short.with !== known) Object.assign(short, { with: known, tries: 0 });
      return short?.program && !short.used && short.tries < TRIES && known
        ? [{ short, ...known }]
        : [];
    });
  const most = () => Math.max(0, ...[...casts.values()].map((cast) => cast?.shorts.length ?? 0));

  // Nothing here is drawn with those that not even three's own was needed for.
  const unused = () =>
    [...casts.values()].some(
      (cast) =>
        cast && last.has(cast.general) && cast.shorts.some(({ program, used }) => program && !used),
    );

  /** What is in view, for the speed test, with the values that its shader has there. */
  let noted: Map<Program, { readonly values: Values; readonly camera: Camera }> | null = null;
  const trials = new Map<Program, Partial<Record<Paint, Program>>>();
  /** Three's own program, by one that the speed test has put in its place. */
  const owners = new Map<Program, Program>();
  let paint: Paint | null = null;
  /** What that is for, or everything. */
  let painted: ((object: Object3D) => boolean) | null = null;

  /** Whether the speed test has something of its own to draw this with. */
  function tried(material: Material, camera: Camera, object: Object3D): boolean {
    const kept = renderer.properties.get(material) as Kept;
    const now = kept.currentProgram;
    if (!now) return false;
    const general = owners.get(now) ?? roles.get(material)?.general ?? now;
    if (!material.transparent) noted?.set(general, { values: kept.uniforms, camera });
    const other = paint && !material.transparent && (painted?.(object) ?? true) ? paint : null;
    const next = (other && trials.get(general)?.[other]) || null;
    const back = owners.has(now) ? general : now;
    if ((next ?? back) !== now) {
      kept.currentProgram = next ?? back;
      kept.uniformsList = null;
    }
    return !!next;
  }

  function choose(material: Material, camera: Camera): void {
    const kept = renderer.properties.get(material) as Kept;
    const current = kept.currentProgram;
    if (!current) return;
    let cast = roles.get(material);
    const mine = ({ general, shorts }: Cast) =>
      current === general || shorts.some(({ program }) => program === current);
    if (!cast || !mine(cast)) {
      // Three has found it another program of its own, or its first.
      cast = casts.get(current) ?? undefined;
      if (cast) roles.set(material, cast);
      else roles.delete(material);
    }
    if (!cast) return;
    const { general, shorts, fog } = cast;
    let next = general;
    if (rehearsing !== null) next = shorts[rehearsing]?.program ?? general;
    else if (on)
      next =
        shorts.find(
          ({ program, rests }) =>
            program && rests.every((rest) => rest.holds(kept.uniforms, camera, fog)),
        )?.program ?? general;
    if (next === current) return;
    kept.currentProgram = next;
    // Three finds the uniforms of it again, and sends them all.
    kept.uniformsList = null;
  }

  const draw = renderer.renderBufferDirect.bind(renderer);
  const drawn: typeof draw = (camera, scene, geometry, material, object, group) => {
    if (!(noted || trials.size) || !tried(material, camera, object)) choose(material, camera);
    draw(camera, scene, geometry, material, object, group);
    if (rehearsing === null && !learning) return;
    const { currentProgram } = renderer.properties.get(material) as Kept;
    const cast = roles.get(material);
    const short = cast?.shorts.find(({ program }) => program && program === currentProgram);
    if (short) short.used = true;
    else if (learning && currentProgram && last.get(currentProgram)?.object !== object)
      last.set(currentProgram, { object, scene });
  };
  if (background) renderer.renderBufferDirect = drawn;

  return {
    /**
     * Build one for everything that three has a program for. Call while somebody waits anyway.
     * Returns whether there are any new ones. The driver works on them by itself, so if there is
     * something else to do meanwhile, it can be given all of them `atOnce`.
     */
    async prepare(atOnce = AT_ONCE): Promise<boolean> {
      if (!background) return false;
      const began = performance.now();
      let waited = 0;
      const next = (renderer.info.programs ?? [])
        .map((program) => program as unknown as Program & { isReady(): boolean })
        // One that is still being built would keep everybody waiting.
        .filter((general) => !casts.has(general) && general.isReady())
        .flatMap(enlist)
        .map((one) => ({
          ...one,
          turn: Math.max(turnOf(one.fragment), SETS[one.place]?.later ? 1 : 0),
        }))
        // The dearest of each turn first. They are taken from the end.
        .sort((a, b) => b.turn - a.turn || a.fragment.length - b.fragment.length);
      const any = next.length > 0 || waiting.size > 0;
      made.of += next.length;
      while ((next.length || waiting.size) && waited < PATIENCE && !gl.isContextLost()) {
        while (waiting.size < atOnce) {
          const one = next.at(-1);
          if (!one) break;
          if (one.turn === 2 && waited > LEAST) {
            next.length = 0;
            break;
          }
          next.pop();
          build(one);
        }
        const from = performance.now();
        await pause(5);
        waited += Math.min(WAIT, performance.now() - from);
        collect();
      }
      made.seconds += (performance.now() - began) / 1000;
      return any;
    },
    /** The same for what has been drawn by now, without waiting for any of it. */
    begin(): void {
      if (!background) return;
      for (const general of last.keys()) {
        if (casts.has(general)) continue;
        const all = enlist(general);
        made.of += all.length;
        all.forEach(build);
      }
    },
    /**
     * Draw one thing with each of those that are there and have not been used. `show` draws these
     * things of one scene by themselves. Returns how many it were, and stops at `limit`.
     */
    exercise(
      show: (objects: readonly Object3D[], scene: unknown) => void,
      limit = Infinity,
    ): number {
      const kinds = () => Array.from({ length: most() }, (_, i) => i);
      // Asking for each of them again and again would take longer than to draw with one.
      if (limit === Infinity || !kinds().some((i) => fresh(i).length)) collect();
      let count = 0;
      try {
        for (let i = 0; i < most() && count < limit; i++) {
          let left = fresh(i).slice(0, limit - count);
          count += left.length;
          // Three may first have to find out that nothing about it has changed, and then takes its own.
          while (left.length) {
            rehearsing = i;
            for (const scene of new Set(left.map((one) => one.scene)))
              show(
                left.filter((one) => one.scene === scene).map(({ object }) => object),
                scene,
              );
            left = left.filter(({ short }) => !short.used && ++short.tries < TRIES);
          }
        }
      } finally {
        rehearsing = null;
      }
      return count;
    },
    /** Whether there is a short one that has never been used, for something that has been drawn. */
    unused,
    /** Draw something that nobody sees with every short one that it has, if any has never been used. */
    rehearse(show: () => void): void {
      if (!unused()) return;
      const count = most();
      try {
        for (rehearsing = 0; rehearsing < count; rehearsing++) show();
      } finally {
        rehearsing = null;
      }
    },
    made,
    /**
     * Only for the speed test: build, for all that is solid in this view, two shaders that paint it in
     * one colour and the shortest one that would still do. `show` draws the view.
     */
    async audition(show: () => void): Promise<void> {
      if (!background) return;
      noted = new Map();
      show();
      const seen = noted;
      noted = null;
      const building: [Program, Paint, WebGLProgram][] = [];
      for (const [general, { values, camera }] of seen) {
        if (trials.has(general)) continue;
        trials.set(general, {});
        const flat = link(general, FLAT);
        if (flat) building.push([general, 'flat', flat]);
        let fragment = textOf(general, gl.FRAGMENT_SHADER);
        const given = handed(fragment);
        const holding = given === null ? null : link(general, given);
        if (holding) building.push([general, 'handed', holding]);
        const fog = Number(/#define SEA_FOG_SCALE ([\d.]+)/.exec(fragment)?.[1] ?? 1);
        const before = fragment;
        for (const rest of [...RESTS, uniform('seaEyeDepth', '0.0'), NO_GLOWS, ...FLEETING])
          if (rest.holds(values, camera, fog)) fragment = rest.without(fragment) ?? fragment;
        const shortest = fragment === before ? null : link(general, fragment);
        if (shortest) building.push([general, 'shortest', shortest]);
        if (textOf(general, gl.VERTEX_SHADER).includes(STILL)) {
          const short = casts
            .get(general)
            ?.shorts.find(({ rests }) => rests.every((rest) => rest.holds(values, camera, fog)));
          const still = link(
            general,
            short ? sourceOf(short.raw, gl.FRAGMENT_SHADER) : textOf(general, gl.FRAGMENT_SHADER),
            true,
          );
          if (still) building.push([general, 'still', still]);
        }
      }
      const until = performance.now() + LONGEST;
      for (const [general, kind, raw] of building) {
        while (
          !gl.getProgramParameter(raw, background.COMPLETION_STATUS_KHR) &&
          performance.now() < until
        )
          await pause(20);
        if (!gl.getProgramParameter(raw, gl.LINK_STATUS)) continue;
        const trial = dress(general, raw);
        owners.set(trial, general);
        trials.set(general, { ...trials.get(general), [kind]: trial });
      }
    },
    /**
     * What it would do to the picture if shaders were built during play, one after the other. For
     * each of the longest in view: the slowest frame before, while the driver builds a new one, when
     * it is handed over, and when it is first drawn with. One of them is left alone for a while in
     * between, in case the driver goes on working on it by itself.
     */
    async buildDuringPlay(): Promise<string> {
      if (!background || made.duringPlay) return made.duringPlay;
      const longest = [...trials.keys()]
        .filter(({ program }) => program)
        .map((general) => ({ general, whole: textOf(general, gl.FRAGMENT_SHADER) }))
        .sort((a, b) => b.whole.length - a.whole.length)
        .slice(0, FRESH);
      const results: string[] = [];
      for (const [i, { general, whole }] of longest.entries()) {
        const before = await slowest(30);
        const began = performance.now();
        // It does the same as the one there is, but no driver has seen it before.
        const never = `if (gl_FragCoord.x < -${began.toFixed(3)}) gl_FragColor.r = 0.0; }`;
        const raw = link(general, whole.slice(0, whole.lastIndexOf('}')) + never);
        if (!raw) continue;
        const building = await slowest(3, () =>
          Boolean(gl.getProgramParameter(raw, background.COMPLETION_STATUS_KHR)),
        );
        const took = performance.now() - began;
        if (!gl.getProgramParameter(raw, gl.LINK_STATUS)) continue;
        const fresh = dress(general, raw);
        fresh.getUniforms();
        owners.set(fresh, general);
        trials.set(general, { ...trials.get(general), fresh });
        const ready = performance.now();
        const rest = i === 1 ? REST : 0;
        const taken = await slowest(4, () => performance.now() >= ready + rest);
        paint = 'fresh';
        const drawnWith = await slowest(4);
        paint = null;
        results.push(
          `${[before, building, taken, drawnWith].map((ms) => ms.toFixed(0)).join(' / ')} in ${(took / 1000).toFixed(1)} s${rest ? ', rested' : ''}`,
        );
      }
      return (made.duringPlay = results.join(', '));
    },
    /** Draw with those, or with `null` as always. `whom` says which things, if not all of them. */
    wear(next: Paint | null, whom: ((object: Object3D) => boolean) | null = null): void {
      paint = next;
      painted = whom;
    },
    /** Loading is over. From now on it does not matter what is drawn first with which shader. */
    settle(): void {
      learning = false;
      last.clear();
    },
    /** Call once a frame. */
    advance(): void {
      if (++frame % 120) return;
      if (frame >= LEARNT) this.settle();
      for (const [general, cast] of casts) {
        if (general.program) continue;
        casts.delete(general);
        for (const { raw } of cast?.shorts ?? []) gl.deleteProgram(raw);
      }
    },
    /** With `false` everything is drawn with three's own programs. */
    use(next: boolean): void {
      on = next;
    },
    dispose(): void {
      if (renderer.renderBufferDirect === drawn) renderer.renderBufferDirect = draw;
      for (const cast of casts.values())
        for (const { raw } of cast?.shorts ?? []) gl.deleteProgram(raw);
      for (const { program } of owners.keys()) gl.deleteProgram(program ?? null);
      owners.clear();
      trials.clear();
      casts.clear();
    },
  };
}

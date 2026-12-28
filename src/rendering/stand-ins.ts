import type { Camera, Material, WebGLRenderer } from 'three';
import { ROOMS_FROM } from './deep-rooms';

/** What a uniform holds, as far as anything here asks. */
interface Vector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}
type Lamps = readonly { readonly color: Readonly<Record<'r' | 'g' | 'b', number>> }[];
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
      return `${space}const ${precision}${type} ${name} = ${value};${
        others.length ? ` uniform ${precision}${type} ${others.join(', ')};` : ''
      }`;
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
  const { seaEyeDepth, seaEyeLoss, seaTop } = values;
  if (!seaEyeDepth) return false;
  const depth = seaEyeDepth.value as number;
  // From the air one looks into water that is as clear as the first metres.
  const { y, z } = (depth > 0 && (seaEyeLoss?.value as Vector | undefined)) || {
    y: 0.033,
    z: 0.033,
  };
  const height = camera.matrixWorld.elements[13];
  const down = Math.max(depth, ((seaTop?.value ?? 0) as number) - height);
  return down + GONE / (fog * Math.min(y, z)) < ROOMS_FROM;
}

/** What the shader has for "the light of this lamp counts". See `skipDarkLamps`. */
export const LAMP_LIT = 'spotLight.color != vec3(0.0)';
/** In the shader of everything that stands in water. See `roomWater`. */
export const ROOMS = 'const bool seaRooms = true;';

export const RESTS: readonly Rest[] = [
  // The eye is in the air.
  uniform('seaEyeDepth', '0.0'),
  // The rooms under the floor of the sea are out of sight.
  text(ROOMS, 'const bool seaRooms = false;', farFromRooms),
  // Every lamp is off.
  text(
    LAMP_LIT,
    'false',
    ({ spotLights }) =>
      !!spotLights &&
      (spotLights.value as Lamps).every(({ color: { r, g, b } }) => r === 0 && g === 0 && b === 0),
  ),
  uniform('seaRough', '0.0'),
  uniform('wetness', '0.0'),
  part('seaBands', 'vec4(1.0, 0.0, 0.0, 0.0)', ({ z }) => z === 0),
  part('seaShadeSize', 'vec2(1.0, 0.0)', ({ y }) => y === 0),
  part('seaStain', 'vec4(0.0)', ({ w }) => w === 0),
  part('stageLight', 'vec3(0.0)', ({ x, y }) => x === 0 && y === 0),
  text('keyFrom.w > 0.0', 'false', ({ keyFrom }) => !!keyFrom && (keyFrom.value as Vector).w === 0),
  uniform('seaBright', '0.0'),
  // The eye is not in the crack in the west.
  uniform('seaNight', '0.0'),
  uniform('seaGlarePower', '0.0'),
  uniform('seaLampNear', '0.0'),
  // So many lights hang in the water. Mostly there are none, or one or two.
  ...[0, 1, 2, 3].map((count) =>
    uniform('seaGlowCount', String(count), (value) => value === count),
  ),
];

/** The parts of three's own program that are used here. Its types leave them out. */
interface Program {
  program: WebGLProgram | undefined;
  getUniforms(): object;
  getAttributes(): Readonly<Record<string, { readonly location: number }>>;
}
interface Kept {
  currentProgram?: Program;
  uniformsList: unknown;
  readonly uniforms: Values;
}

interface StandIn {
  /** Which rests it takes for granted, one bit for each. */
  readonly rests: number;
  readonly raw: WebGLProgram;
  /** What three is given in place of its own, once the driver has built it. */
  program: Program | null;
  gone: boolean;
  used: number;
}
/** One of three's programs, and those that can stand in for it. */
interface Cast {
  readonly general: Program;
  readonly fog: number;
  readonly rests: readonly { readonly bit: number; readonly rest: Rest }[];
  readonly made: Map<number, StandIn>;
  shader: WebGLShader | null;
  /** Triangles that were drawn with it lately. The busiest gets its stand-in first. */
  weight: number;
  wanted: number;
}
/** What one material is drawn with. */
interface Role {
  readonly cast: Cast;
  now: StandIn | null;
  rests: number;
  /** What has rested all the time since `began`, and what did all through the time before. */
  steady: number;
  began: number;
  lasting: number;
}

/** Milliseconds that something has to have rested for before anything is built without it. */
const SETTLES = 900;
/** Stand-ins that one program can have, and how long the least used is safe from a new one. */
const MOST = 6;
const IDLE = 20_000;
/** Programs that the driver builds at once. */
const AT_ONCE = 2;
/** How often three may take its own program back within this many frames, before it keeps it. */
const [TURNS, SPAN] = [8, 240];

const ready = (made: StandIn | null | undefined) => !!made?.program && !made.gone;
const covers = (rests: number, needed: number) => (rests & needed) === needed;
/** How many things rest. */
function countOf(rests: number): number {
  let count = 0;
  for (let left = rests; left !== 0; left &= left - 1) count++;
  return count;
}

/**
 * Every surface can be rained on, lit by a lamp, passed by a shadow or stand in a room far down, and
 * its shader asks for each point of it whether that is so. Most of the time nothing of the kind is
 * going on, and the answer is the same for the whole picture. Yet the graphics card has to keep room
 * for all of those sums, and then works on far fewer points at once.
 *
 * So for whatever is drawn a second program is built in the background: the same shader, but with
 * what is at rest left out of it. Before every single draw it is made sure that this is still so. The
 * moment that it is not, three's own program is back, which can do everything and is always there.
 */
export function createStandIns(renderer: WebGLRenderer) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const background = gl.getExtension('KHR_parallel_shader_compile');
  const casts = new Map<Program, Cast | null>();
  const roles = new WeakMap<Material, Role>();
  /** Materials that three often changes the program of, by itself. */
  const restless = new WeakMap<Material, { turns: number; since: number }>();
  let building: { readonly cast: Cast; readonly made: StandIn }[] = [];
  let frame = 0;
  let on = !!background;
  let failed = 0;
  /** The last frame in which a shader was read. */
  let read = -1;

  /** The text of one of its shaders. Three has let go of them, but the program has not. */
  function sourceOf(program: WebGLProgram | undefined, type: number): string {
    const shaders = program ? gl.getAttachedShaders(program) : null;
    const shader = shaders?.find((one) => gl.getShaderParameter(one, gl.SHADER_TYPE) === type);
    return shader ? (gl.getShaderSource(shader) ?? '') : '';
  }

  function castFor(general: Program): Cast | null {
    const known = casts.get(general);
    // Reading through a shader takes a moment, and at first there are a hundred of them.
    if (known !== undefined || read === frame) return known ?? null;
    read = frame;
    const fragment = sourceOf(general.program, gl.FRAGMENT_SHADER);
    const rests = RESTS.flatMap((rest, i) =>
      rest.without(fragment) === null ? [] : [{ bit: 1 << i, rest }],
    );
    const fog = Number(/#define SEA_FOG_SCALE ([\d.]+)/.exec(fragment)?.[1] ?? 1);
    const cast = rests.length
      ? { general, fog, rests, made: new Map(), shader: null, weight: 0, wanted: 0 }
      : null;
    casts.set(general, cast);
    return cast;
  }

  function begin(cast: Cast, rests: number): void {
    const { program } = cast.general;
    let source = sourceOf(program, gl.FRAGMENT_SHADER);
    for (const { bit, rest } of cast.rests)
      if (rests & bit) source = rest.without(source) ?? source;
    const raw = gl.createProgram();
    const shaderOf = (type: number, code: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      return shader;
    };
    cast.shader ??= shaderOf(gl.VERTEX_SHADER, sourceOf(program, gl.VERTEX_SHADER));
    const fragment = shaderOf(gl.FRAGMENT_SHADER, source);
    if (cast.shader) gl.attachShader(raw, cast.shader);
    if (fragment) gl.attachShader(raw, fragment);
    // In the same places, so that whatever has been laid out for the one fits the other.
    for (const [name, { location }] of Object.entries(cast.general.getAttributes()))
      if (location >= 0) gl.bindAttribLocation(raw, location, name);
    gl.linkProgram(raw);
    gl.deleteShader(fragment);
    const made: StandIn = { rests, raw, program: null, gone: false, used: performance.now() };
    cast.made.set(rests, made);
    building.push({ cast, made });
  }

  /** Whether there is room for one more, if need be in place of one that nobody has used for long. */
  function room(cast: Cast, now: number): boolean {
    if (cast.made.size < MOST) return true;
    let oldest: StandIn | null = null;
    for (const made of cast.made.values())
      if (ready(made) && made.used < (oldest?.used ?? now - IDLE)) oldest = made;
    if (!oldest) return false;
    cast.made.delete(oldest.rests);
    drop(oldest);
    return true;
  }
  function drop(made: StandIn): void {
    gl.deleteProgram(made.raw);
    made.gone = true;
  }

  function finish({ cast: { general }, made }: (typeof building)[number]): void {
    if (!gl.getProgramParameter(made.raw, gl.LINK_STATUS)) {
      // It stays on the list, so that nobody tries again, and three's own goes on being used.
      if (!failed++) console.warn('A shorter shader failed', gl.getProgramInfoLog(made.raw));
      return;
    }
    const Uniforms = general.getUniforms().constructor as new (
      gl: WebGL2RenderingContext,
      program: WebGLProgram,
    ) => object;
    const uniforms = new Uniforms(gl, made.raw);
    made.program = Object.assign(Object.create(general) as Program, {
      program: made.raw,
      getUniforms: () => uniforms,
    });
  }

  function put(role: Role, kept: Kept, next: StandIn | null): void {
    if (role.now === next) return;
    role.now = next;
    kept.currentProgram = next?.program ?? role.cast.general;
    // Three finds the uniforms of it again, and sends them all.
    kept.uniformsList = null;
  }

  /** Whether three keeps going back to its own program for this, so that ours is only in the way. */
  function tires(material: Material): boolean {
    let own = restless.get(material);
    if (!own) restless.set(material, (own = { turns: 0, since: frame }));
    if (frame - own.since > SPAN) Object.assign(own, { turns: 0, since: frame });
    if (own.turns >= TURNS) return true;
    own.turns++;
    return false;
  }

  function choose(material: Material, camera: Camera): Role | null {
    const kept = renderer.properties.get(material) as Kept;
    const current = kept.currentProgram;
    if (!current) return null;
    let role = roles.get(material);
    if (role?.now?.gone && current === role.now.program) {
      put(role, kept, null);
      return null;
    }
    if (!role || current !== (role.now?.program ?? role.cast.general)) {
      // Three has found it a program of its own since the last time, the first one or another.
      const cast = castFor(current);
      if (!cast || tires(material)) return null;
      role = { cast, now: null, rests: 0, steady: ~0, began: performance.now(), lasting: 0 };
      roles.set(material, role);
    }
    const { cast } = role;
    let rests = 0;
    for (const { bit, rest } of cast.rests)
      if (rest.holds(kept.uniforms, camera, cast.fog)) rests |= bit;
    const now = performance.now();
    role.steady &= rests;
    if (now - role.began > SETTLES) {
      role.lasting = role.steady;
      role.steady = rests;
      role.began = now;
    }
    const wanted = role.lasting & rests;
    if (rests === role.rests && role.now?.rests === wanted) {
      role.now.used = now;
      return role;
    }
    role.rests = rests;
    const perfect = cast.made.get(wanted);
    let best: StandIn | null = perfect && ready(perfect) ? perfect : null;
    if (!best)
      for (const made of cast.made.values())
        if (ready(made) && covers(rests, made.rests))
          if (countOf(made.rests) > countOf(best?.rests ?? 0)) best = made;
    if (best) best.used = now;
    put(role, kept, best);
    // Only once it has lasted: what comes and goes is not worth a program of its own.
    if (wanted && !perfect) cast.wanted = wanted;
    return role;
  }

  /** Back to three's own. */
  function leave(material: Material): null {
    const role = roles.get(material);
    if (!role?.now) return null;
    const kept = renderer.properties.get(material) as Kept;
    if (kept.currentProgram === role.now.program) put(role, kept, null);
    roles.delete(material);
    return null;
  }

  const draw = renderer.renderBufferDirect.bind(renderer);
  const { render } = renderer.info;
  const drawn: typeof draw = (camera, scene, geometry, material, object, group) => {
    const role = on ? choose(material, camera) : leave(material);
    const before = render.triangles;
    draw(camera, scene, geometry, material, object, group);
    if (role) role.cast.weight += render.triangles - before;
  };
  if (background) renderer.renderBufferDirect = drawn;

  return {
    /** Call once a frame. */
    advance(): void {
      frame++;
      if (!on || !background || gl.isContextLost()) return;
      const done = building.find(({ made }) =>
        gl.getProgramParameter(made.raw, background.COMPLETION_STATUS_KHR),
      );
      if (done) {
        building = building.filter((one) => one !== done);
        // A program can be gone before what stands in for it is there.
        if (done.cast.general.program) finish(done);
      } else if (building.length < AT_ONCE) {
        let next: Cast | null = null;
        for (const cast of casts.values())
          if (cast?.wanted && (!next || cast.weight > next.weight)) next = cast;
        if (next?.general.program && room(next, performance.now())) begin(next, next.wanted);
        if (next) next.wanted = 0;
      }
      if (frame % 120) return;
      for (const [general, cast] of casts) {
        if (cast) cast.weight /= 2;
        if (general.program) continue;
        casts.delete(general);
        if (!cast) continue;
        cast.made.forEach(drop);
        gl.deleteShader(cast.shader);
      }
    },
    /** How many programs are being built or waited for. */
    get pending(): number {
      let count = building.length;
      for (const cast of casts.values()) if (cast?.wanted) count++;
      return count;
    },
    /** With `false` everything is drawn with three's own programs. */
    use(next: boolean): void {
      on = next && !!background;
    },
    dispose(): void {
      on = false;
      if (renderer.renderBufferDirect === drawn) renderer.renderBufferDirect = draw;
      for (const cast of casts.values()) {
        cast?.made.forEach(drop);
        if (cast) gl.deleteShader(cast.shader);
      }
      casts.clear();
      building = [];
    },
  };
}

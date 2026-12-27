import {
  AdditiveBlending,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Texture,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../contracts';
import { bedAt, bedRoom, bedWide, dockAt, railAt } from './fabricator-shape';
import { Forge } from './forge';
import type { Frame } from './moving-room';
import { unpack } from './packed';
import type { Loan } from './darkroom';
import { PHOTO } from './printed/photo';
import { laying, printSkins } from './printed/print-skin';
import type { PrintReply, PrintRequest } from './printed/printing.worker';

/** Where things are made: a plate, and which way whoever stands before it is. */
export interface Plate {
  /** What it stands in, which may be under way. */
  readonly frame: Frame;
  /** The middle of its top, in there. */
  readonly at: Vec3;
  /** Radians about the upright from +X to where its front looks, in there. */
  readonly angle: number;
  /** What lays things down on it: a head on rails, or nobody, where they are only served. */
  readonly head: 'rails' | 'served';
}
/** Told by a bench about what it is making. */
export interface Prints {
  begin(item: string, plate: Plate | null, seconds: number): void;
  /** How far it is, from 0 to 1. */
  reach(done: number): void;
  end(made: boolean): void;
  /** Whether there is something to be seen on this plate, by whoever stands before it. */
  shows(plate: Plate): boolean;
  /** They have seen enough of it. What is done is handed over now. */
  hand(): void;
}

/** Times that the head goes across, for a job of so many seconds. */
const passesIn = (seconds: number) => MathUtils.clamp(Math.round(2.4 + seconds * 2.5), 4, 24);
/** Seconds for the head to come from its dock, and at most this part of the job. */
const COMING = { seconds: 0.4, part: 0.16 };
/** Seconds for it to go back there. */
const GOING = 0.5;
/** Seconds in which the last layer goes cold, and that a dish is looked at before it is picked up. */
const [COOLS, STANDS] = [0.8, 1.5];
/** What was printed stands for so many seconds, turns round once in so many, and stands again. */
const [BEFORE, TURNS, AFTER] = [0.12, 1.5, 0.12];
/** Seconds for it to be picked up, and to fall apart when the job is stopped. */
const [TAKEN, LOST] = [0.55, 0.4];
/** Seconds for a dish to be there. */
const SERVED = 0.45;
/**
 * Metres from which it is picked up. It waits for somebody who went away or still has their eyes on
 * the hologram over it, but not for ever.
 */
const [WITHIN, WAITS] = [3, 40];
/** Seconds after which nobody is kept waiting by one that is out of their view, or on its way to them. */
const [UNSEEN, GONE] = [1.2, 0.3];
/** Seconds that a finished thing is waited for whose shape has not come yet, on a slow machine. */
const LATE = 3;
/** How far from the middle of the view it still is looked at, where 1 is the edge. */
const SEEN = 0.9;
/** What is printed is shown up to this much larger than it was drawn, as far as there is room. */
const SIZE = 1.7;
/** How far the head runs on past both sides of the thing. */
const PAST = 1.05;
/** Seconds after the game began at which what draws all this is fetched. */
const SETTLED = 6;

const Y = new Vector3(0, 1, 0);
const smooth = (t: number) => t * t * (3 - 2 * t);
const part = (t: number, from: number, to: number) =>
  MathUtils.clamp((t - from) / (to - from), 0, 1);

/** Nothing, but with everything in it that the material asks for, so that it can be got ready. */
function blank(): BufferGeometry {
  const geometry = new BufferGeometry();
  for (const [name, each] of Object.entries({ position: 3, normal: 3, color: 3, finish: 4 }))
    geometry.setAttribute(name, new Float32BufferAttribute(new Float32Array(each * 3), each));
  geometry.setIndex([0, 1, 2]);
  return geometry;
}

/** One thing on the plate. */
class Print {
  readonly root = new Group();
  readonly laid = laying();
  /** Gives back the picture that is on it. */
  give: (() => void) | null = null;
  height = 0.3;
  half: readonly [number, number] = [0.15, 0.1];
  passes = 8;
  stage: 'none' | 'laid' | 'stands' | 'taken' | 'lost' = 'none';
  /** Seconds in that stage. */
  since = 0;
  /** Seconds that it was looked at, once it was done, and since then. */
  seen = 0;
  unseen = 0;
  /** How much larger it is than it was drawn. */
  size = SIZE;
  /** Its shape has come. */
  ready = false;
  private readonly solid: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly clear: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    const [solid, clear] = printSkins(this.laid);
    this.solid = new Mesh(blank(), solid);
    this.clear = new Mesh(blank(), clear);
    this.root.add(this.solid, this.clear);
    this.face(0);
    this.root.visible = false;
    this.root.name = 'printed-item';
  }

  to(stage: Print['stage']): void {
    this.stage = stage;
    this.since = this.seen = this.unseen = 0;
  }

  /** Turned so far from looking straight out. Its front is +Z, and that of the machine +X. */
  face(turned: number): void {
    this.root.rotation.y = Math.PI / 2 + turned;
  }

  /** What is on a photo. It may come a little after the card. */
  show(picture: Texture | null): void {
    this.laid.picture.value = picture;
    const { defines, material } = {
      material: this.solid.material,
      defines: this.solid.material.defines,
    };
    if ('PICTURED' in defines === !!picture) return;
    if (picture) defines['PICTURED'] = 1;
    else delete defines['PICTURED'];
    material.needsUpdate = true;
  }

  empty(passes: number, item: string): void {
    this.to('laid');
    this.give?.();
    this.give = null;
    this.show(null);
    this.ready = false;
    this.passes = passes;
    const { root, laid } = this;
    root.name = `printed-${item}`;
    root.visible = false;
    root.position.set(0, 0, 0);
    this.face(0);
    laid.heat.value = 1;
    laid.lost.value = laid.passes.value = 0;
  }

  fill(piece: NonNullable<PrintReply['piece']>, still: boolean): void {
    this.clean();
    this.solid.geometry = unpack(piece.solid);
    this.clear.visible = !!piece.clear;
    if (piece.clear) this.clear.geometry = unpack(piece.clear);
    const round = Math.hypot(...piece.half) * 0.92;
    this.size = Math.min(SIZE, bedRoom.high / piece.height, bedRoom.round / round);
    this.root.scale.setScalar(this.size);
    this.height = piece.height * this.size;
    this.half = [piece.half[0] * this.size, piece.half[1] * this.size];
    if (still) this.passes = 240;
    const wide = piece.half[0] * PAST;
    // The head has gone over the top of it once by the end, so that no corner is left out.
    this.laid.rise.value = (piece.height * 1.002) / (this.passes - 1);
    this.laid.span.value.set(-wide, wide).multiplyScalar(still ? 1e4 : 1);
    this.ready = true;
    // Only from now on is there anything to look at.
    if (this.stage === 'stands') this.since = 0;
  }

  private clean(): void {
    this.solid.geometry.dispose();
    this.clear.geometry.dispose();
  }
  dispose(): void {
    this.clean();
    this.give?.();
    this.solid.material.dispose();
    this.clear.material.dispose();
  }
}

/** Light from the nozzle to the layer that is being laid. One metre long, hanging down from 0. */
function fan() {
  const at: number[] = [];
  const share: number[] = [];
  // One pane along the depth of the thing, and a slim one across, which is what is seen from in front.
  for (const [x, z] of [
    [1, 0],
    [0, 1],
  ] as const)
    for (const [side, down] of [
      [-0.06, 0],
      [0.06, 0],
      [-1, 1],
      [0.06, 0],
      [1, 1],
      [-1, 1],
    ] as const) {
      at.push(side * x, -down, side * z);
      share.push(down ? side : side / 0.06, down, z);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  geometry.setAttribute('share', new Float32BufferAttribute(share, 3));
  const uniforms = { power: { value: 0 }, seconds: { value: 0 } };
  const material = new ShaderMaterial({
    name: 'print-light',
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 share;
      varying vec3 at;
      void main() {
        at = share;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float power, seconds;
      varying vec3 at;
      void main() {
        float edge = 1.0 - smoothstep(0.35, 1.0, abs(at.x));
        float beat = 0.86 + 0.14 * sin(seconds * 61.0 + at.y * 9.0);
        vec3 tint = mix(vec3(0.42, 0.93, 1.0), vec3(1.0, 0.62, 0.26), smoothstep(0.8, 1.0, at.y));
        float light = mix(0.5, 0.26, at.y) + 0.5 * smoothstep(0.86, 1.0, at.y);
        gl_FragColor = vec4(tint, light * edge * beat * power * mix(0.55, 1.0, at.z));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'print-light';
  return { mesh, uniforms };
}

/** Marks round the edge of the plate. They come on while something is on it, and turn with it. */
function marks() {
  const f = new Forge(0);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const main = i % 6 === 0;
    f.box(main ? 0xffb27a : 0xbfeaf2, [main ? 0.042 : 0.018, 0.002, main ? 0.007 : 0.004], {
      at: [Math.cos(a) * (bedWide - 0.03), 0.001, -Math.sin(a) * (bedWide - 0.03)],
      turn: [0, a, 0],
      grain: 0,
    });
  }
  const material = new MeshBasicMaterial({
    vertexColors: true,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    opacity: 0,
  });
  const mesh = new Mesh(f.build(0.001), material);
  mesh.name = 'print-marks';
  return mesh;
}

/** What lies on the plate round the thing: its shadow, and the shine of whatever is still hot. */
function pool() {
  const uniforms = {
    dark: { value: 0 },
    hot: { value: 0 },
    /** Where the head is, and how far round it the shine goes. */
    spot: { value: new Vector3() },
  };
  const material = new ShaderMaterial({
    name: 'print-pool',
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec2 at;
      void main() {
        at = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float dark, hot;
      uniform vec3 spot;
      varying vec2 at;
      void main() {
        float shade = dark * 0.62 * (1.0 - smoothstep(0.45, 1.0, length(at)));
        vec2 off = (at - spot.xy) / spot.z;
        float shine = hot * exp(-3.4 * dot(off, off)) * (1.0 - smoothstep(0.8, 1.0, length(at)));
        gl_FragColor = vec4(vec3(1.0, 0.42, 0.13) * 0.34 * shine, shade * (1.0 - 0.5 * shine));
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material);
  mesh.name = 'print-pool';
  mesh.position.y = 0.0015;
  mesh.renderOrder = -1;
  return { mesh, uniforms };
}

/**
 * Lets whatever a fabricator makes be seen as it is made. A head slides out of its dock and goes to
 * and fro over the plate. Each time it lays down a little more of the very thing that was asked
 * for, which is hot where it is fresh and hollow where it has not been closed yet. Once done it
 * cools, and is handed over.
 */
export class Printer implements GameSystem, Prints {
  readonly id = 'printer';
  // After the bench has counted on, and before the picture is drawn.
  readonly order = SYSTEM_ORDER.render - 1.4;
  private services: GameServices | null = null;
  private worker: Worker | null = null;
  private asked = 0;
  private age = 0;
  private seconds = 0;
  private plate: Plate | null = null;
  /** The thing that is being made or was last, and the one before, on its way out. */
  private now = new Print();
  private last = new Print();
  /** What it does, how long the job is, and how far it is. */
  private job: { readonly seconds: number; done: number } | null = null;
  /** How far the head is out of its dock, from 0 to 1, and how bright its light is. */
  private out = 0;
  private power = 0;
  /** Where it was last over the thing, from there it goes home. */
  private along = 0;

  private readonly root = new Group();
  private readonly sled = new Group();
  private readonly light = fan();
  private readonly pool = pool();
  private readonly marks = marks();
  private readonly paint = new MeshBasicMaterial({ vertexColors: true });
  private readonly glow = new MeshBasicMaterial({ color: 0xbffff4, toneMapped: false });
  private readonly eye = new Vector3();
  private readonly spot = new Vector3();
  private readonly turn = new Quaternion();

  constructor(
    private readonly still: () => boolean,
    /** What is on a card, by the name that a bench has for it. Null if it is no photo. */
    private readonly photo: (item: string) => Loan | null = () => null,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { root, sled, light, now, last, paint, glow } = this;
    root.name = 'printer';
    root.visible = false;
    sled.name = 'print-head';
    sled.add(
      new Mesh(
        new Forge(0)
          .panel(0xc6c2ac, [0.36, 0.055, 0.13], { at: [0, 0, 0], grain: 0 }, 0.016)
          .panel(0xe8703a, [0.012, 0.058, 0.05], { at: [0.176, 0, 0], grain: 0 }, 0.003)
          .panel(0x39474f, [0.15, 0.05, 0.1], { at: [0, -0.045, 0], grain: 0 }, 0.012)
          .tube(0x1c2731, 0.034, 0.02, 0.05, 20, { at: [0, -0.092, 0], grain: 0 })
          .box(0x8b979c, [0.3, 0.012, 0.012], { at: [0, 0.03, 0.05], grain: 0 })
          .box(0x8b979c, [0.3, 0.012, 0.012], { at: [0, 0.03, -0.05], grain: 0 })
          .build(0.001),
        paint,
      ),
      new Mesh(
        new Forge(0)
          .tube(0xffffff, 0.014, 0.011, 0.012, 16, { at: [0, -0.12, 0], grain: 0 })
          .build(0.001),
        glow,
      ),
    );
    root.add(this.pool.mesh, this.marks, now.root, last.root, sled, light.mesh);
    services.render.add(root, 'world');
  }

  private fetch(): Worker | null {
    // Nothing is printed where there is none, and everything else goes on.
    if (this.worker || typeof Worker === 'undefined') return this.worker;
    const worker = new Worker(new URL('./printed/printing.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = ({ data: { id, piece } }: MessageEvent<PrintReply>) => {
      if (id === this.asked && piece) this.now.fill(piece, this.still());
    };
    return (this.worker = worker);
  }

  begin(item: string, plate: Plate | null, seconds: number): void {
    const { last } = this;
    // Whatever lies there still is put away while the head comes out.
    if (this.now.stage !== 'none') {
      last.to('none');
      this.last = this.now;
      this.now = last;
      if (this.last.stage !== 'lost') this.last.to(this.last.stage === 'taken' ? 'none' : 'taken');
      if (this.plate && plate && !alike(this.plate, plate)) this.last.to('none');
    }
    this.job = null;
    this.now.to('none');
    this.plate = plate;
    if (!plate) return;
    this.now.empty(passesIn(seconds), item);
    this.job = { seconds, done: 0 };
    const { now } = this;
    const loan = this.photo(item);
    const id = ++this.asked;
    now.give = loan?.give ?? null;
    void loan?.texture.then((texture) => {
      if (id === this.asked && this.now === now) now.show(texture);
    });
    this.fetch()?.postMessage({ id, item: loan ? PHOTO : item } satisfies PrintRequest);
  }

  reach(done: number): void {
    if (this.job) this.job.done = done;
  }

  end(made: boolean): void {
    const { now, job } = this;
    if (!job) return;
    this.job = null;
    now.to(made ? 'stands' : 'lost');
  }

  shows(plate: Plate): boolean {
    const { stage, since, unseen } = this.now;
    if (!this.plate || !alike(this.plate, plate)) return false;
    if (stage === 'stands') return unseen < UNSEEN;
    return stage === 'laid' || (stage === 'taken' && since < GONE);
  }

  hand(): void {
    if (this.now.stage === 'stands') this.now.to('taken');
  }

  update(dt: number): void {
    const { services, plate, root } = this;
    if (!services) return;
    this.age += dt;
    // Late enough that nobody waits for it while the world comes in.
    if (this.age > SETTLED) this.fetch();
    if (!plate) {
      root.visible = false;
      return;
    }
    if (!services.clock.paused) this.go(dt, plate);
    root.visible = this.now.stage !== 'none' || this.last.stage !== 'none' || this.out > 0;
    if (!root.visible) this.plate = null;
  }

  private go(dt: number, plate: Plate): void {
    const { root, now, last, turn, eye, services, light, pool } = this;
    this.seconds += dt;
    root.position
      .set(...plate.at)
      .applyQuaternion(plate.frame.turn)
      .add(plate.frame.position);
    root.quaternion.copy(plate.frame.turn).multiply(turn.setFromAxisAngle(Y, plate.angle));
    root.updateMatrixWorld();
    if (services) root.worldToLocal(eye.copy(services.render.camera.position));
    this.print(dt, plate);
    this.leave(now, dt);
    this.leave(last, dt);
    light.uniforms.seconds.value = this.seconds;
    // Both of the two that may be there lie in the same place, and only one of them stands on it.
    const { dark, hot, spot } = pool.uniforms;
    const on = now.ready && (now.stage === 'laid' || now.stage === 'stands');
    const goal = on ? part(now.laid.passes.value, 0, 2) : 0;
    dark.value += (goal - dark.value) * (1 - Math.exp(-9 * dt));
    hot.value = on ? now.laid.heat.value * Math.max(0.25, this.power) : 0;
    const [wide, deep] = now.half;
    pool.mesh.scale.set(deep * 1.25 + 0.05, 1, wide * 1.25 + 0.05);
    const { marks } = this;
    const lit = plate.head === 'rails' && (now.stage === 'laid' || now.stage === 'stands');
    marks.material.opacity += (Number(lit) - marks.material.opacity) * (1 - Math.exp(-8 * dt));
    marks.visible = marks.material.opacity > 0.01;
    // The shadow keeps to the thing, and that to the plate.
    const turned = now.root.rotation.y - Math.PI / 2;
    marks.rotation.y = pool.mesh.rotation.y = turned;
    spot.value.set(0, this.along / pool.mesh.scale.z, 0.5);
  }

  /** The head, its light, and as much of the thing as there is by now. */
  private print(dt: number, plate: Plate): void {
    const { now, job, sled, light, services } = this;
    const { head } = plate;
    const still = this.still() || head === 'served';
    let busy = 0;
    if (job && head !== 'served') {
      const { seconds, done } = job;
      const lead = Math.min(COMING.part, COMING.seconds / seconds);
      const laid = part(done, lead, 1 - lead * 0.4);
      const { passes } = now;
      const at = laid * passes;
      now.laid.passes.value = Math.min(at, passes - 0.001);
      now.root.visible = now.ready && laid > 0;
      const turns = Math.floor(at);
      const over = turns % 2 ? 1 - (at - turns) : at - turns;
      const side = MathUtils.lerp(-1, 1, laid === 1 ? Math.round(over) : over);
      // Across the machine is the other way round than across the thing.
      this.along = still ? 0 : -side * now.half[0] * PAST;
      this.out = still ? 0 : Math.max(this.out, smooth(part(done, 0, lead)));
      busy = still || laid === 0 || laid === 1 ? 0 : 1;
    } else this.out = Math.max(0, this.out - dt / GOING);
    this.power += (busy - this.power) * (1 - Math.exp(-(busy ? 26 : 12) * dt));

    const nozzle = railAt - 0.126 - bedAt[1];
    sled.visible = head === 'rails' && this.out > 0;
    const home = dockAt - bedAt[2];
    sled.position.set(0, railAt - bedAt[1], MathUtils.lerp(home, this.along, smooth(this.out)));
    const high = Math.min(now.height, now.size * now.laid.rise.value * now.laid.passes.value);
    light.mesh.visible = this.power > 0.02 && now.ready && !!services;
    light.uniforms.power.value = this.power;
    light.mesh.position.set(0, nozzle, this.along);
    light.mesh.scale.set(now.half[1] * 0.8, Math.max(0.02, nozzle - high), 0.013);
  }

  /** What becomes of a thing once nothing more is laid on it. */
  private leave(print: Print, dt: number): void {
    const { eye } = this;
    const { root, laid } = print;
    if (print.stage === 'none' || !print.ready) {
      root.visible = false;
      // Its shape is still on the way. Without this wait nobody would ever see it.
      if (print.stage === 'stands' && print.since < LATE) print.since += dt;
      else if (print.stage !== 'laid') print.to('none');
      return;
    }
    if (print.stage === 'laid') return;
    print.since += dt;
    const { since } = print;
    root.visible = true;
    laid.heat.value = Math.max(0, laid.heat.value - dt / COOLS);
    if (print.stage === 'lost') {
      laid.lost.value = since / LOST;
      if (since >= LOST) print.to('none');
      return;
    }
    // What nobody was seen to make comes up all at once.
    const served = this.plate?.head === 'served';
    laid.passes.value = print.passes * (served ? Math.min(1, since / SERVED) : 1);
    if (print.stage === 'stands') {
      if (this.looked(print)) {
        print.seen += dt;
        print.unseen = 0;
      } else print.unseen += dt;
      const turns = !served && !this.still();
      if (turns) print.face(2 * Math.PI * smooth(part(print.seen, BEFORE, BEFORE + TURNS)));
      const enough = turns ? BEFORE + TURNS + AFTER : STANDS;
      if (print.seen > enough || since > WAITS) print.to('taken');
      return;
    }
    if (since >= TAKEN) {
      print.to('none');
      root.visible = false;
      return;
    }
    if (this.still()) {
      laid.lost.value = since / TAKEN;
      return;
    }
    // Up from the plate, and into the hands of whoever stands there.
    const t = since / TAKEN;
    const go = t * t * (0.4 + 0.6 * t);
    root.position.set(eye.x * go, (eye.y - 0.45) * go + 0.08 * Math.sin(Math.PI * t), eye.z * go);
    root.scale.setScalar(print.size * (1 - 0.75 * go));
    if (Math.hypot(eye.x, eye.z) * (1 - go) < 0.45) print.to('none');
  }

  /** Whoever made it stands close by, and has it in view. */
  private looked({ height }: Print): boolean {
    const { root, eye, services, spot } = this;
    if (!services || Math.hypot(eye.x, eye.z) > WITHIN) return false;
    const { x, y, z } = root
      .localToWorld(spot.set(0, height / 2, 0))
      .project(services.render.camera);
    return z < 1 && Math.abs(x) < SEEN && Math.abs(y) < SEEN;
  }

  dispose(): void {
    const { services, root, now, last, light, pool, paint, glow, sled } = this;
    this.worker?.terminate();
    this.worker = null;
    services?.render.remove(root);
    now.dispose();
    last.dispose();
    for (const mesh of [light.mesh, pool.mesh, this.marks]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for (const part of sled.children)
      if (part instanceof Mesh) (part.geometry as BufferGeometry).dispose();
    paint.dispose();
    glow.dispose();
    this.services = null;
  }
}

/** The same place, for whoever describes it anew each time. */
const alike = (a: Plate, b: Plate) =>
  a.frame.position.distanceTo(b.frame.position) < 0.01 && a.at.join() === b.at.join();

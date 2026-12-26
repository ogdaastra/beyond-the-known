import {
  Color,
  DataTexture,
  LinearFilter,
  RedFormat,
  ShaderMaterial,
  type Mesh,
  type Texture,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Unsubscribe,
  type Vec2,
} from '../contracts';
import { film } from './visor-film-shader';

/** What the glass needs to know about the face behind it. */
export interface Wearer {
  readonly mode: MovementMode;
  readonly effort: number;
  readonly out: number;
  /** Where a glove lies on the glass, from its heel to its fingertips, from -1 to 1 each way. */
  readonly wipe: readonly [Vec2, Vec2] | null;
}

/** The window of the mask. It is as wide as `aspect` for a height of 1. */
export interface Pane {
  readonly mesh: Mesh;
  readonly aspect: number;
  /** How much of the mask is still over the eyes, from 0 to 1. */
  readonly worn: number;
}

/** The wiped patches are kept on a grid this fine, and blur into each other. */
const ACROSS = 96;
const DOWN = 54;
/** Half of the width of a glove, for a glass that is 2 high. */
const GLOVE = 0.4;
/** Seconds that the sea takes to run off, and until few of the drops are left. */
const RUN_OFF = 1.7;
const DRIES = 16;
/** What stays on the glass until somebody wipes it. */
const LEFT = 0.5;
/** Seconds after a swim in which being out of breath still comes from the swim. */
const RINSED = 30;
const COLD = 9;
const STEAM = 33;

const NIGHT = new Color(0.035, 0.05, 0.075);
const DAY = new Color(0.66, 0.73, 0.78);
const ROOM = new Color(0.42, 0.38, 0.32);

const approach = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/**
 * What is on the glass of the mask: the sea that runs off it on the way up, the drops that are left
 * until a glove takes them away, and the breath that mists it from the inside. All of it goes where
 * the mask goes. Under water there is nothing to be seen on it.
 */
export class VisorFilm implements GameSystem {
  readonly id = 'visor-film';
  readonly order = SYSTEM_ORDER.render - 2;
  private services: Pick<GameServices, 'render' | 'clock' | 'sky' | 'survival'> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly clear = new Uint8Array(ACROSS * DOWN);
  private readonly wiped = new DataTexture(this.clear, ACROSS, DOWN, RedFormat);
  private readonly uniforms = {
    /** What is behind the glass, or nothing on a machine that cannot make a copy of it. */
    behind: { value: null as Texture | null },
    bends: { value: 0 },
    fog: { value: 0 },
    sheet: { value: 0 },
    wet: { value: 0 },
    smear: { value: 0 },
    near: { value: 1 },
    seconds: { value: 0 },
    aspect: { value: 16 / 9 },
    breath: { value: 0 },
    tint: { value: new Color() },
    wiped: { value: this.wiped },
  };
  private readonly material = new ShaderMaterial({
    ...film,
    uniforms: this.uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  private fog = 0;
  private burst = 0;
  private sheet = 0;
  private drops = 0;
  private smear = 0;
  private chilled = 0;
  /** How hard they were breathing from swimming. That much brings no mist ashore either. */
  private swum = 0;
  private wet = false;
  private indoors = false;
  private powered = false;
  private last: readonly [Vec2, Vec2] | null = null;

  constructor(
    private readonly wearer: () => Wearer | null,
    private readonly pane: () => Pane | null,
    private readonly still: () => boolean,
  ) {
    this.wiped.minFilter = this.wiped.magFilter = LinearFilter;
    this.wiped.needsUpdate = true;
  }

  init(services: GameServices): void {
    this.services = services;
    // On the glass from the start, so that its shader is ready before anybody comes up.
    const pane = this.pane();
    if (pane) {
      pane.mesh.material = this.material;
      pane.mesh.onBeforeRender = this.look;
    }
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium }) => {
        // A lock that is full of it counts. It runs off as the water in there sinks past their eyes.
        const wet = medium === 'water';
        if (this.wet && !wet && this.wearer()?.mode !== 'piloting') {
          this.sheet = this.still() ? 0 : 1;
          this.drops = 1;
        }
        if (wet) this.rinse();
        this.wet = wet;
      }),
      services.bus.on('shelter:changed', ({ inside, powered }) => {
        const warmer = inside && powered && !(this.indoors && this.powered);
        if (warmer) this.burst = Math.max(this.burst, 0.4 + 0.6 * this.chilled);
        this.indoors = inside;
        this.powered = powered;
      }),
      services.bus.on('save:loaded', () => {
        this.chilled = this.swum = 0;
        this.rinse();
      }),
    );
  }

  /** The sea takes everything off it. */
  private rinse(): void {
    this.fog = this.burst = this.sheet = this.drops = this.smear = 0;
    this.last = null;
    this.clear.fill(0);
    this.wiped.needsUpdate = true;
  }

  private get chill(): number {
    return this.services?.survival?.temperature ?? 14;
  }

  update(dt: number): void {
    const { services, uniforms } = this;
    const pane = this.pane();
    if (!services || !pane) return;
    const { mesh, worn, aspect } = pane;
    const face = this.wearer();
    // Nobody breathes on a glass that they do not wear.
    if (!face || face.mode === 'piloting') {
      mesh.visible = false;
      this.sheet = this.drops = this.fog = 0;
      return;
    }
    const still = this.still();
    if (!services.clock.paused && dt > 0) {
      const { chill } = this;
      const cold = Math.max(0, Math.min(1, (COLD - chill) / 12));
      // How cold the glass itself has got. It takes a while either way.
      this.chilled = approach(this.chilled, this.indoors && this.powered ? 0 : cold, dt / 25);
      this.burst = Math.max(0, this.burst - dt / 20);
      const steam = Math.max(0, Math.min(1, (chill - STEAM) / 10));
      const swims = this.wet || face.mode === 'swimming' || face.mode === 'diving';
      this.swum = swims ? face.effort : Math.max(0, this.swum - dt / RINSED);
      const work = Math.max(0, face.effort - Math.max(0.45, this.swum)) * (0.75 + 0.7 * cold);
      const damp = this.indoors ? 0 : 0.22 * (services.sky?.mist ?? 0);
      const mists = Math.min(1, Math.max(this.burst, 0.62 * steam, work, damp));
      const target = swims || worn < 0.5 ? 0 : mists;
      this.fog = approach(this.fog, target, dt / (target > this.fog ? 3.5 : 9));
      this.sheet = Math.max(0, this.sheet - dt / RUN_OFF);
      this.drops = Math.max(Math.min(this.drops, LEFT), this.drops - dt / DRIES);
      this.smear = Math.max(0, this.smear - dt / 1.6);
      if (!still) uniforms.seconds.value += dt;
      uniforms.aspect.value = aspect;
      this.polish(face.wipe);
    }
    mesh.visible = !this.wet && (this.fog > 0.02 || this.drops > 0.01 || worn < 0.98);
    if (!mesh.visible) return;
    uniforms.fog.value = this.fog;
    uniforms.sheet.value = still ? 0 : this.sheet;
    uniforms.wet.value = this.drops;
    uniforms.smear.value = this.smear;
    uniforms.near.value = worn;
    uniforms.breath.value = still ? 0.5 : face.out;
    const light = services.sky?.daylight ?? 1;
    const { value: tint } = uniforms.tint;
    if (this.indoors && this.powered) tint.copy(ROOM);
    else tint.copy(NIGHT).lerp(DAY, light);
    tint.convertLinearToSRGB();
  }

  /** What is behind the glass when it is drawn, their own hands included. */
  private readonly look = (): void => {
    const { behind, bends } = this.uniforms;
    behind.value = this.drops > 0.01 ? (this.services?.render.behindGlass?.() ?? null) : null;
    bends.value = Number(!!behind.value);
  };

  /** Clear the glass under the glove. */
  private polish(wipe: Wearer['wipe']): void {
    const { clear } = this;
    const from = this.last ?? wipe;
    this.last = wipe;
    if (!wipe || !from) return;
    const { value: aspect } = this.uniforms.aspect;
    this.smear = 1;
    const far = Math.hypot((wipe[0][0] - from[0][0]) * aspect, wipe[0][1] - from[0][1]);
    const steps = Math.min(8, Math.ceil(far / 0.15) + 1);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const along = (end: 0 | 1, axis: 0 | 1) =>
        from[end][axis] + (wipe[end][axis] - from[end][axis]) * t;
      const [ax, ay] = [along(0, 0) * aspect, along(0, 1)];
      const [bx, by] = [along(1, 0) * aspect - ax, along(1, 1) - ay];
      const long = bx * bx + by * by || 1;
      for (let row = 0; row < DOWN; row++)
        for (let column = 0; column < ACROSS; column++) {
          const x = (((column + 0.5) / ACROSS) * 2 - 1) * aspect - ax;
          const y = ((row + 0.5) / DOWN) * 2 - 1 - ay;
          const u = Math.max(0, Math.min(1, (x * bx + y * by) / long));
          const off = Math.hypot(x - bx * u, y - by * u);
          const rub = Math.max(0, Math.min(1, (GLOVE - off) * 5));
          const at = row * ACROSS + column;
          clear[at] = Math.max(clear[at] ?? 0, Math.round(rub * 255));
        }
    }
    this.wiped.needsUpdate = true;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.material.dispose();
    this.wiped.dispose();
    this.services = null;
  }
}

import { Vector3, type Object3D } from 'three';
import {
  audioCueId,
  CLAM,
  FIXED_TIMESTEP_SECONDS as STEP,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type InputAction,
  type MovementMode,
  type Striker,
  type Unsubscribe,
  type Vec3,
  type WaryClam,
} from '../contracts';
import type { Held } from './first-person-controller';
import { drawnTo, LETS, Snared } from './snared';

const { abs, atan2, cos, exp, hypot, max, min, sin } = Math;

/** Seconds for which it stays shut once it has had a hand in it. */
const SULKS = 180;
/** A part of their health for the bite, and for all that they pull at it. */
const BITE = 0.14;
const TUGS = 0.05;
/** Seconds that the voice in `trap_scream` lasts. */
const SCREAMS = 1.5;
/** Seconds from one grunt or groan to the next. They hit it faster than a throat can follow. */
const BREATHES = 0.36;
/** Metres a second at which they come closer while they reach into one that knows them. */
const CREEP = 1.1;
/** Radians a second at which its mouth comes round to them, before and as it strikes. */
const TURNS = 1.2;
const WHIPS = 5;
/** Further than this from where they should be by now, in metres, and something is in the way. */
const SHORT = 0.4;
/** Nobody reaches into it from further off. Whoever is, has been put down somewhere else. */
const REACH = 5;
/** Seconds in which they are quite their own again. */
const LOOSENS = 0.35;
/** Steps without word from whatever moves them, before it lets go of them. */
const LOST = 4;
/** Of a stick, how far it has to be pushed to count. */
const PUSH = 0.3;
/** The part of all that red that the worst of it brings. */
const REDDENS = 0.6;

const ways: readonly InputAction[] = [
  'move_forward',
  'move_back',
  'move_left',
  'move_right',
  'swim_up',
  'swim_down',
];

const smooth = (n: number): number => {
  const t = max(0, min(1, n));
  return t * t * (3 - 2 * t);
};
/** Radians from one bearing to another, the short way round. */
const between = (from: number, to: number): number => atan2(sin(to - from), cos(to - from));

/** What the hands need to know of it while it lasts. */
export interface Snare {
  readonly snared: Snared;
  readonly clam: WaryClam;
  /** What they hit it with, or null for the scanner. */
  readonly tool: Object3D | null;
}
interface Caught extends Snare {
  /** How far the clam was open when it began, and how long they take to get there. */
  readonly gaping: number;
  readonly lunge: number;
  /** Where they looked from when it began. */
  from: Held | null;
  phase: 'lunges' | 'held' | 'free';
}

export interface TrapOptions {
  readonly deposits: {
    onBite: ((clam: WaryClam) => boolean) | null;
    readonly tempting: WaryClam | null;
  };
  readonly movement: () => MovementMode;
  readonly still: () => boolean;
  /** How much the view may move by itself, from 0 to 1. */
  readonly share: () => number;
  readonly striker: () => { readonly what: Striker; readonly tool: Object3D | null };
  readonly knock: (harm: number) => void;
  /** All of their breath comes out, for as many seconds as they scream. */
  readonly shout: (seconds: number) => void;
}

type TrapServices = Pick<GameServices, 'bus' | 'clock'> & {
  readonly input: Pick<GameServices['input'], 'amount'>;
  readonly render: Pick<GameServices['render'], 'camera'>;
};

/**
 * A fingertrap clam that has shut on nothing once does not miss the next hand. It holds on to it
 * until they have beaten it open, and then nothing gets it to open for some minutes.
 */
export class Fingertrap implements GameSystem {
  readonly id = 'fingertrap';
  /** Before the player moves. */
  readonly order = SYSTEM_ORDER.player - 1;
  private services: TrapServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private caught: Caught | null = null;
  /** Seconds since it snapped shut, by the steps that move the player. */
  private time = 0;
  private lost = 0;
  /** When they were last heard. */
  private voiced = -1;
  private gasping = false;
  /** How firmly it has them, from 0 to 1. */
  private holds = 0;
  private pain = 0;
  /** The same, as they see it. */
  private aches = 0;
  private readonly strikes = new Vector3();

  constructor(private readonly options: TrapOptions) {}

  /** What has them now, for the hands. */
  get snare(): Snare | null {
    return this.caught;
  }
  /** How little they can do about anything else, from 0 to 1. */
  get hold(): number {
    return smooth(this.holds);
  }

  /** How red it makes the view, from 0 to 1. */
  get red(): number {
    return REDDENS * this.aches;
  }

  init(services: TrapServices): void {
    this.services = services;
    const { deposits } = this.options;
    deposits.onBite = (clam) => this.bite(clam);
    this.off.push(
      () => {
        deposits.onBite = null;
      },
      services.bus.on('player:dive-changed', ({ phase }) => {
        this.gasping = phase === 'low' || phase === 'ascending';
        // Nothing may keep them down there without air.
        if (phase === 'ascending') this.release();
      }),
      services.bus.on('save:loaded', () => {
        this.caught = null;
        this.holds = this.pain = this.aches = 0;
        this.gasping = false;
      }),
    );
  }

  private get swims(): boolean {
    const mode = this.options.movement();
    return mode === 'swimming' || mode === 'diving';
  }

  /** It shuts, and they still have a hand in it. */
  private bite(clam: WaryClam): boolean {
    const { services, options } = this;
    if (!services || this.caught || this.gasping || !this.swims) return false;
    if (options.still()) {
      // The same, without anything that moves them.
      clam.shut(SULKS);
      this.hurt(clam, BITE + TUGS);
      return true;
    }
    const { what, tool } = options.striker();
    const { position } = services.render.camera;
    const { eye } = drawnTo(clam.pose, clam.size, CLAM.bitten(clam.size));
    const far = hypot(eye[0] - position.x, eye[1] - position.y, eye[2] - position.z);
    if (far > REACH) return false;
    const lunge = max(0.3, min(0.62, 0.28 + 0.16 * far));
    const gaping = clam.open;
    clam.gape(gaping);
    const snared = new Snared(what);
    snared.time = this.time = -lunge;
    this.lost = 0;
    this.voiced = -1;
    this.caught = { snared, clam, tool, gaping, lunge, from: null, phase: 'lunges' };
    this.holds = 1;
    return true;
  }

  /** It has them, and it hurts. */
  private hurt(clam: WaryClam, harm: number): void {
    this.cue('trap_bite', clam);
    this.cue('trap_scream');
    this.options.knock(harm);
    this.options.shout(SCREAMS);
    this.pain = 1;
  }

  /** With the one throat that they have. */
  private groan(name: string): void {
    if (this.time - this.voiced < BREATHES) return;
    this.voiced = this.time;
    this.cue(name);
  }
  private cue(name: string, at?: WaryClam): void {
    const position: Vec3 | null = at ? this.strikes.setFromMatrixPosition(at.pose).toArray() : null;
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }

  /** Whatever happens to them on the way, it does not go on without them. */
  private release(): void {
    const { caught } = this;
    if (!caught) return;
    this.caught = null;
    if (caught.phase === 'lunges') this.miss(caught.clam);
    else if (this.time < caught.snared.ordeal.opens + LETS) caught.clam.shut(SULKS);
  }
  private miss(clam: WaryClam): void {
    clam.gape(null);
    this.cue('shell_clap', clam);
  }

  fixedUpdate(dt: number): void {
    const { caught, services } = this;
    if (!caught || !services) return;
    const { snared, clam } = caught;
    const { blows, tugs, opens } = snared.ordeal;
    const before = this.time;
    const now = (this.time += dt);
    snared.time = now;
    if (caught.phase !== 'free' && ++this.lost > LOST) {
      this.release();
      return;
    }
    if (caught.phase === 'lunges') {
      const { x, z } = services.render.camera.position;
      if (now < -0.1) clam.face(x, z, WHIPS * dt);
      return;
    }
    const passes = (time: number) => before < time && now >= time;
    if (tugs.some((tug) => passes(tug - 0.07))) this.groan('trap_strain');
    if (tugs.some(passes)) {
      this.options.knock(TUGS / tugs.length);
      this.pain = max(this.pain, 0.8);
    }
    for (const { time, hard, with: what } of blows) {
      // One throat can't grunt and scream at once.
      if (passes(time - 0.1) && hard > 0.45 && now > SCREAMS) this.groan('trap_grunt');
      if (!passes(time)) continue;
      if (what !== 'point') clam.strike(hard, services.render.camera.position);
      this.cue(what === 'tool' ? 'trap_blow' : what === 'fist' ? 'trap_slap' : 'trap_pry', clam);
    }
    if (passes(opens)) this.cue('trap_open', clam);
    if (passes(opens + LETS)) {
      clam.shut(SULKS);
      this.cue('shell_clap', clam);
    }
    if (now >= snared.frees) caught.phase = 'free';
    if (snared.over) this.caught = null;
  }

  /** Where it wants their eyes next, or null for somebody who goes where they like. */
  readonly drawn = (now: Held): Held | null => {
    const { caught, options } = this;
    if (!caught) return this.creep(now);
    if (caught.phase === 'free') return null;
    this.lost = 0;
    const { clam, snared, lunge } = caught;
    const to = drawnTo(clam.pose, clam.size, CLAM.bitten(clam.size));
    const from = (caught.from ??= now);
    const off = hypot(...now.eye.map((n, i) => n - (to.eye[i] ?? 0)));
    if (off > REACH) {
      this.release();
      return null;
    }
    if (caught.phase === 'lunges' && this.time < 0) {
      const share = smooth(1 + this.time / lunge);
      const along = (i: 0 | 1 | 2) => from.eye[i] + (to.eye[i] - from.eye[i]) * share;
      return {
        eye: [along(0), along(1), along(2)],
        yaw: from.yaw + between(from.yaw, to.yaw) * share,
        pitch: from.pitch + (to.pitch - from.pitch) * share,
        roll: from.roll * (1 - share),
      };
    }
    if (caught.phase === 'lunges') {
      if (off > SHORT) {
        this.release();
        return null;
      }
      caught.phase = 'held';
      this.hurt(clam, BITE);
    }
    const { back, yaw, pitch, roll } = snared.heave();
    const much = options.share();
    // Back from it is up as well.
    const [s, c] = [sin(to.yaw), cos(to.yaw)];
    const away = 0.8 * back * much;
    return {
      eye: [to.eye[0] + away * s, to.eye[1] + 0.6 * back * much, to.eye[2] + away * c],
      yaw: to.yaw + yaw * much,
      pitch: to.pitch + pitch * much,
      roll: roll * much,
    };
  };

  /** Whoever reaches into one that knows them gets drawn in, unless they swim against it. */
  private creep(now: Held): Held | null {
    const { services, options } = this;
    const clam = options.deposits.tempting;
    if (!clam || !services || this.gasping || options.still() || !this.swims) return null;
    if (ways.some((way) => abs(services.input.amount(way)) > PUSH)) return null;
    const [x, y, z] = now.eye;
    clam.face(x, z, TURNS * STEP);
    const { eye } = drawnTo(clam.pose, clam.size, CLAM.bitten(clam.size));
    const way = eye.map((n, i) => n - (now.eye[i] ?? 0));
    const far = hypot(...way);
    if (far < 0.02) return null;
    const step = min(CREEP * STEP, far * 4 * STEP) / far;
    const next: Vec3 = [
      x + (way[0] ?? 0) * step,
      y + (way[1] ?? 0) * step,
      z + (way[2] ?? 0) * step,
    ];
    // Whatever they look at stays where it is in their view.
    const { x: cx, y: cy, z: cz } = this.strikes.setFromMatrixPosition(clam.pose);
    const seen = ([px, py, pz]: Vec3) => {
      const [dx, dy, dz] = [cx - px, cy - py, cz - pz];
      return [atan2(-dx, -dz), atan2(dy, hypot(dx, dz))] as const;
    };
    const [was, will] = [seen(now.eye), seen(next)];
    return {
      eye: next,
      yaw: now.yaw + between(was[0], will[0]),
      pitch: now.pitch + will[1] - was[1],
      roll: 0,
    };
  }

  update(dt: number, alpha: number): void {
    const { services, caught, options } = this;
    if (!services || services.clock.paused) return;
    if (caught) {
      const { snared, clam, gaping } = caught;
      // As far on as what is shown of the player.
      snared.time = this.time - (1 - alpha) * STEP;
      if (this.time < snared.ordeal.opens + LETS) clam.gape(snared.open(clam.size, gaping));
    }
    const has = !!caught && caught.phase !== 'free';
    this.holds = has ? 1 : max(0, this.holds - dt / LOOSENS);
    // It throbs for as long as the clam has them, and then it goes away by itself.
    const rests = has && caught.phase === 'held' ? 0.5 : 0;
    if (this.pain > rests) this.pain = max(rests, this.pain - dt * (rests ? 0.75 : 0.45));
    const eager = options.still() ? 5 : 16;
    this.aches += (this.pain - this.aches) * (1 - exp(-eager * dt));
    // Whatever they hold is made ready before it is needed.
    if (options.deposits.tempting) options.striker();
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.caught = null;
    this.services = null;
  }
}

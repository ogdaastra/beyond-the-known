import type { Vector3 } from 'three';
import { z } from 'zod';
import type {
  Blow,
  BodyWork,
  GameServices,
  GroundSample,
  RaycastHit,
  SaveSectionProvider,
  Vec3,
  WorldService,
} from '../contracts';
import type { BodyMotion } from './body';
import { chance, clamp, mix, ramp } from './springs';
import {
  charts,
  CUT_LONG,
  drowned,
  LIMBS,
  PACKED,
  SuitMarks,
  type Air,
  type Cut,
  type Limb,
  type MarksSave,
} from './suit-marks';

const { abs, cos, hypot, max, min, sin } = Math;

/** Seconds between two looks at what the suit is in. */
const TICK = 0.2;
/** How much of itself each ground leaves on whoever kneels in it, and in what colour. */
const grounds: Readonly<Record<GroundSample['kind'], readonly [loose: number, tint: number]>> = {
  rock: [0, 0x8a857b],
  sand: [0.55, 0xb39b72],
  gravel: [0.2, 0x8f8879],
  soil: [0.75, 0x6b5138],
  moss: [0.3, 0x56603a],
  salt: [0.45, 0xb9bcb4],
  ash: [0.9, 0x55514f],
  mud: [1, 0x5a4a3a],
  cave: [0.1, 0x7c776f],
  cut: [0.05, 0x8d8a82],
};
/** The same for what they dig out with their own hands and boots. */
const works: Readonly<Record<BodyWork, { readonly tint: number; readonly sticks: number }>> = {
  scoop: { tint: 0xc4a468, sticks: 0.7 },
  smash: { tint: 0xd9dad4, sticks: 0.55 },
  stomp: { tint: 0x8c4630, sticks: 0.75 },
};
/** What grubscrews make of rock dust. */
const GUM = 0x8f8752;
/** Metres from between the eyes of somebody who stands to the ground, and from there to the hip. */
const STANDS = 1.62;
const SOLE = -charts['left-leg'].from - 0.01;
/** Metres to rock that goes past so close that the arm drags along it. */
const BRUSH = 0.44;
/** Metres a second from which that leaves something. */
const DRAGS = 1.7;
/** Seconds between two marks of the same kind at least. Nobody comes home in rags. */
const RESTS = { palm: 14, side: 22, climb: 40, fall: 4 } as const;
/** So many shells have shut on that hand, and more of them would only be a blot. */
const RINGS = 2;

/** A palm on something, and what it does there. */
export interface Laid {
  readonly kind: 'lies' | 'trails' | 'stops';
  readonly held: boolean;
  readonly landed: boolean;
  /** It is rock, and nothing that somebody built. */
  readonly rough: boolean;
}

/** All that their body knows about this moment. */
export interface Moment {
  readonly dt: number;
  readonly motion: BodyMotion;
  readonly eye: Vector3;
  readonly yaw: number;
  /** The way that they go, in metres a second. */
  readonly course: Vector3;
  /** Null at the controls, and in a room that carries them. */
  readonly feet: Vec3 | null;
  /** Their head is under water. */
  readonly under: boolean;
  readonly palms: readonly [Laid, Laid];
}
type Around = Partial<Pick<GameServices, 'physics'>> & {
  readonly world?: Pick<WorldService, 'sampleWater' | 'groundAt'>;
};

const packed = z.string().regex(new RegExp(`^[0-9a-f]{${String(PACKED)}}$`));
const small = z.number().int().min(0).max(255);
const shown = z.object({
  earth: z.number().int().min(0).max(0xffffff),
  film: z.partialRecord(z.enum(LIMBS), packed),
  cuts: z.array(z.array(small).length(CUT_LONG)).max(60),
});
const section = z.object({ suits: z.record(z.string().max(80), shown) });
/** The suit that they came in has no name of its own. */
const OWN = 'own';

/**
 * What their suits go through. Every mark comes from something that they really did, sits where that
 * happened, and stays on that one suit until somebody washes it, or for good.
 */
export class SuitWear {
  /** What the suit that they have on shows. */
  readonly marks = new SuitMarks();
  /** What the others showed when they were taken off. */
  private readonly put: Map<string, MarksSave> = new Map();
  private worn: string | null = null;
  /** It goes up whenever they have another one on, or the same one as it was at another time. */
  dons = 0;

  private clock = 0;
  private due = 0;
  private turn = 0;
  private side: -1 | 1 = 1;
  private steps = 0;
  private holds = 0;
  private kneels = 0;
  private readonly rested = { palm: -99, side: -99, climb: -99, fall: -99 };
  /** Metres that each palm has gone along rock since it last came down on some. */
  private readonly drawn = [0, 0];
  private readonly met = [false, false];
  private readonly eye: [number, number, number] = [0, 0, 0];
  private yaw = 0;

  constructor(private readonly air: () => Air & { readonly indoors: boolean }) {}

  /** They have that suit on now, by the name of the item. */
  don(name: string | null): void {
    const suit = name ?? OWN;
    if (suit === this.worn) return;
    // What they have on when they turn up is there at once.
    const all = this.worn === null;
    this.stash();
    this.worn = suit;
    this.dons++;
    const before = this.put.get(suit);
    if (before) this.marks.restore(before);
    else this.marks.clear();
    if (all) this.marks.draw(true);
  }
  private stash(): void {
    if (this.worn === null) return;
    const now = this.marks.capture();
    if (now) this.put.set(this.worn, now);
    else this.put.delete(this.worn);
  }

  private luck(): number {
    return chance(++this.turn, 41);
  }
  private between(low: number, high: number): number {
    return mix(low, high, this.luck());
  }
  private ready(what: keyof typeof RESTS): boolean {
    if (this.clock - this.rested[what] < RESTS[what]) return false;
    this.rested[what] = this.clock;
    return true;
  }
  private cut(one: Omit<Cut, 'seed'>): void {
    this.marks.cut({ ...one, seed: this.luck() });
  }

  update(now: Moment, { world, physics }: Around): void {
    const { dt, eye, motion } = now;
    if (dt <= 0) return;
    this.clock += dt;
    this.marks.draw();
    eye.toArray(this.eye);
    this.yaw = now.yaw;
    const { feet } = now;
    if (feet && !this.air().indoors) {
      const floor = world?.groundAt?.(feet[0], feet[2], feet[1] + 0.4);
      const ground = floor && feet[1] - floor.y < 0.3 ? floor : null;
      this.tread(now, ground);
      this.fall(now, ground);
      this.hold(now);
      this.feel(now);
    } else {
      this.steps = motion.steps;
      this.holds = motion.holds;
    }
    this.due += dt;
    if (this.due < TICK) return;
    const step = min(this.due, 1);
    this.due = 0;
    this.water(now, step, world);
    if (!feet || this.air().indoors) return;
    this.lie(now, step, world);
    if (physics) this.brush(now, physics);
  }

  /** The sea gets into it, and leaves again without its salt. */
  private water({ feet, eye, under, motion }: Moment, dt: number, world: Around['world']): void {
    const { marks } = this;
    if (under) {
      marks.soak(dt, () => 1, clamp(motion.speed / 5, 0, 1));
      return;
    }
    const surface = feet && world ? world.sampleWater([feet[0], feet[1] + 0.02, feet[2]]) : null;
    const level =
      feet && surface?.submerged && surface.around === undefined
        ? (surface.surfaceY ?? feet[1]) - feet[1]
        : 0;
    // However deep they stand in it, the rest of them has begun to dry.
    marks.dry(dt, this.air());
    if (!feet || level < 0.03) return;
    const tall = (eye.y - feet[1]) / STANDS;
    marks.soak(
      dt,
      (limb, along) => {
        if (limb.endsWith('arm')) return 0;
        const high = limb === 'trunk' ? STANDS + along : SOLE + along;
        return drowned(level, max(0, high) * tall);
      },
      clamp(motion.speed / 5, 0, 1),
    );
  }

  /** Something of the ground that is under them stays on that part of them. */
  private soil(
    ground: Readonly<GroundSample>,
    limb: Limb,
    turn: number,
    along: number,
    wide: number,
    much: number,
    most = 0.9,
  ): void {
    const [loose, tint] = grounds[ground.kind];
    const sticks = loose * (0.8 + 0.5 * ground.damp);
    if (sticks < 0.05) return;
    this.marks.stain(tint, min(1, much * 0.6));
    const sheet = this.marks.sheets[limb];
    sheet.smear({ turn, along }, wide, much * sticks, most * min(1, 0.4 + sticks));
  }

  private tread({ motion, under }: Moment, ground: Readonly<GroundSample> | null): void {
    const stepped = motion.steps > this.steps;
    this.steps = motion.steps;
    if (!stepped || !ground || under) return;
    // The boot that has just come down, and what the other one throws up at a run.
    const right = abs(motion.gait - Math.round(motion.gait)) < 0.25;
    const boot = right ? 'right-leg' : 'left-leg';
    this.soil(ground, boot, this.luck(), this.between(-0.86, -0.76), 0.13, 0.05, 0.6);
    if (motion.run > 0.3 && ground.damp > 0.3)
      this.soil(ground, boot, this.between(0.6, 0.9), this.between(-0.7, -0.5), 0.09, 0.05, 0.5);
  }

  private fall({ motion, under }: Moment, ground: Readonly<GroundSample> | null): void {
    if (motion.landed < 6.5 || under || !ground || !this.ready('fall')) return;
    const hard = ramp(motion.landed, 6.5, 14);
    const knee: Limb = this.luck() < 0.5 ? 'left-leg' : 'right-leg';
    this.soil(ground, knee, 0.25, -0.41, 0.11, 0.35 + 0.4 * hard);
    this.soil(ground, 'right-arm', 0.02, -0.03, 0.09, 0.3 + 0.4 * hard);
    if (grounds[ground.kind][0] > 0.4) return;
    this.cut({
      ...{ kind: hard > 0.6 ? 'scrape' : 'scuff', limb: knee, lean: this.between(-0.4, 0.4) },
      ...{ turn: this.between(0.2, 0.3), along: this.between(-0.44, -0.37) },
      ...{ long: this.between(0.04, 0.07), deep: 0.25 + 0.45 * hard },
    });
  }

  /** Rock under their fingers on the way up. */
  private hold({ motion }: Moment): void {
    const { holds } = this;
    this.holds = motion.holds;
    if (motion.holds <= holds || motion.holds % 3 || !this.ready('climb')) return;
    const knee = this.luck() < 0.35;
    const left = this.luck() < 0.5;
    this.cut({
      ...{
        kind: 'scuff',
        limb: knee ? (left ? 'left-leg' : 'right-leg') : left ? 'left-arm' : 'right-arm',
      },
      ...{ turn: knee ? this.between(0.2, 0.3) : this.between(-0.03, 0.05) },
      ...{ along: knee ? this.between(-0.46, -0.36) : this.between(-0.14, -0.08) },
      ...{ lean: this.between(-0.3, 0.3), long: 0.045, deep: this.between(0.15, 0.32) },
    });
  }

  /** A hand that is drawn over rock, or put out to stop them. */
  private feel({ palms, course, dt }: Moment): void {
    const pace = hypot(course.x, course.z);
    for (const i of [0, 1] as const) {
      const { kind, held, landed, rough } = palms[i];
      const there = held && landed && rough;
      const fresh = there && !this.met[i];
      this.met[i] = there;
      if (!there) {
        this.drawn[i] = 0;
        continue;
      }
      const limb = i ? 'right-arm' : 'left-arm';
      if (fresh && kind === 'stops' && pace > 1.4 && this.ready('palm'))
        this.cut({
          ...{
            kind: 'scuff',
            limb,
            turn: this.between(-0.04, 0.03),
            along: this.between(-0.02, 0.025),
          },
          ...{ lean: this.between(-0.5, 0.5), long: this.between(0.035, 0.055) },
          deep: this.between(0.22, 0.4),
        });
      if (kind !== 'trails') continue;
      const far = (this.drawn[i] = (this.drawn[i] ?? 0) + pace * dt);
      if (far < 1.6 || !this.ready('palm')) continue;
      this.drawn[i] = 0;
      // The fingertips get the most of it.
      this.cut({
        ...{
          kind: 'scuff',
          limb,
          turn: this.between(-0.05, 0.05),
          along: this.between(-0.165, -0.1),
        },
        ...{ lean: this.between(0.1, 0.7), long: this.between(0.03, 0.055) },
        deep: this.between(0.12, 0.3),
      });
    }
  }

  /** On their knees, or flat over the sea bed. */
  private lie({ motion, eye, under, feet }: Moment, dt: number, world: Around['world']): void {
    const kneels = motion.mode === 'crouching' && !under && motion.wet < 0.3;
    this.kneels = kneels ? this.kneels + dt : 0;
    if (!kneels && !under) return;
    const ground = world?.groundAt?.(eye.x, eye.z, eye.y);
    if (!ground) return;
    const goes = min(1, motion.speed / 1.2);
    if (kneels) {
      if (!feet || eye.y - ground.y > 1.4 || this.kneels < 0.5) return;
      const much = dt * (this.kneels < 1.4 ? 0.5 : 0.04 + 0.22 * goes);
      this.soil(ground, 'left-leg', 0.25, -0.42, 0.1, much, 0.95);
      this.soil(ground, 'right-leg', 0.27, -0.44, 0.085, 0.7 * much, 0.8);
      return;
    }
    const near = 1 - (eye.y - ground.y - 0.3) / 0.45;
    if (near <= 0 || motion.speed < 0.15) return;
    const much = dt * 0.2 * min(1, near) * (0.4 + 0.6 * goes);
    this.soil(
      ground,
      'trunk',
      this.between(0.17, 0.33),
      this.between(-0.6, -0.32),
      0.12,
      much,
      0.6,
    );
    for (const arm of ['left-arm', 'right-arm'] as const)
      this.soil(ground, arm, this.between(0.85, 1.05), this.between(0.06, 0.28), 0.08, much, 0.7);
    for (const leg of ['left-leg', 'right-leg'] as const)
      this.soil(ground, leg, 0.25, this.between(-0.5, -0.36), 0.09, much, 0.6);
  }

  /** Rock that goes past so close that an arm is dragged along it. One side at a time is looked at. */
  private brush(
    { eye, course, yaw, feet, motion }: Moment,
    physics: NonNullable<Around['physics']>,
  ): void {
    const pace = hypot(course.x, motion.rise, course.z);
    if (pace < DRAGS || !feet) return;
    if (this.clock - this.rested.side < RESTS.side) return;
    const side = (this.side = this.side > 0 ? -1 : 1);
    const way: Vec3 = [cos(yaw) * side, 0, -sin(yaw) * side];
    const from: Vec3 = [eye.x, eye.y - 0.3, eye.z];
    const hit: RaycastHit | null = physics.raycast(from, way, BRUSH, ['terrain']);
    if (!hit) return;
    // It goes past them, and they do not run into it.
    const [x, y, z] = hit.normal;
    if (abs(course.x * x + motion.rise * y + course.z * z) > 0.6 * pace) return;
    this.rested.side = this.clock;
    const fast = ramp(pace, DRAGS, 6.5);
    this.cut({
      ...{ kind: 'scrape', limb: side < 0 ? 'left-arm' : 'right-arm' },
      ...{ turn: this.between(0.4, 0.62), along: this.between(0.13, 0.42) },
      ...{ lean: this.between(-0.35, 0.35), long: this.between(0.05, 0.09) + 0.06 * fast },
      deep: this.between(0.18, 0.34) + 0.34 * fast,
    });
  }

  /** They have taken something from there, with their left hand. */
  took(at: Vec3 | null, world: Around['world']): void {
    const ground = at && !this.air().indoors ? world?.groundAt?.(at[0], at[2], at[1] + 0.35) : null;
    if (!at || !ground || abs(ground.y - at[1]) > 0.6) return;
    this.soil(
      ground,
      'left-arm',
      this.between(-0.06, 0.1),
      -0.12,
      0.085,
      this.between(0.2, 0.4),
      0.8,
    );
    this.soil(ground, 'left-arm', 0.5, -0.13, 0.05, 0.12, 0.5);
  }

  /** They have pulled something sticky off with their right hand. */
  gummed(): void {
    this.marks.stain(GUM, 0.35);
    const hand = this.marks.sheets['right-arm'];
    hand.smear({ turn: this.between(0.3, 0.7), along: -0.12 }, 0.07, 0.4, 0.75);
    hand.smear({ turn: this.between(-0.1, 0.2), along: -0.14 }, 0.05, 0.3, 0.6);
  }

  /** They work the ground with nothing but themselves, and some of it stays where it got them. */
  worked(by: BodyWork, side: -1 | 0 | 1, hard: number): void {
    const { tint, sticks } = works[by];
    const much = hard * sticks * this.between(0.8, 1.2);
    this.marks.stain(tint, 0.5 * hard);
    const on = (
      limb: Limb,
      turn: number,
      along: number,
      wide: number,
      share: number,
      most: number,
    ) => {
      this.marks.sheets[limb].smear({ turn, along }, wide, much * share, most);
    };
    const sides = side ? [side] : ([-1, 1] as const);
    for (const each of sides) {
      const [arm, leg]: [Limb, Limb] =
        each < 0 ? ['left-arm', 'left-leg'] : ['right-arm', 'right-leg'];
      if (by === 'scoop') {
        // Over the fingers and the palm, and less of it up to the wrist.
        on(arm, 0.5, -0.12, 0.1, 1, 0.8);
        on(arm, this.between(-0.05, 0.05), -0.14, 0.085, 0.8, 0.7);
        on(arm, this.between(0.2, 0.8), -0.01, 0.07, 0.35, 0.4);
      } else if (by === 'smash') {
        // White over the knuckles, and dust on the wrist.
        on(arm, this.between(-0.04, 0.04), -0.09, 0.06, 1, 0.85);
        on(arm, this.between(-0.2, 0.2), 0.02, 0.09, 0.3, 0.35);
      } else {
        // All round the sole, and splashes up the shin.
        for (const turn of [0, 0.25, 0.5, 0.75]) on(leg, turn, -0.84, 0.1, 1, 0.9);
        on(leg, this.between(0.1, 0.4), this.between(-0.72, -0.6), 0.07, 0.6, 0.6);
        on(leg, this.between(0.1, 0.4), this.between(-0.6, -0.5), 0.04, 0.5, 0.45);
      }
    }
  }

  /** Something has had a go at them from there. It leaves its mark on that side of them. */
  hurt(from: Vec3, how: Blow): void {
    if (how === 'numb') return;
    const { eye, yaw } = this;
    const [x, y, z] = [from[0] - eye[0], from[1] - eye[1], from[2] - eye[2]];
    const [aside, ahead] = [x * cos(yaw) - z * sin(yaw), -x * sin(yaw) - z * cos(yaw)];
    const left = aside < 0;
    const far = hypot(aside, ahead);
    // What comes from below has a leg, and what comes from behind an arm above the elbow.
    const low = y < -0.7 && -y > far * 0.8;
    const limb: Limb = low ? (left ? 'left-leg' : 'right-leg') : left ? 'left-arm' : 'right-arm';
    const behind = !low && ahead < -0.4 * far;
    const along = low
      ? this.between(-0.62, -0.5)
      : behind
        ? this.between(0.36, 0.44)
        : this.between(0.17, 0.25);
    // Seen from the side of the thumb, a little of it always shows.
    const turn = low ? 0.42 : this.between(0.36, 0.5);
    if (how === 'bite') {
      const deep = this.between(0.72, 0.95);
      this.cut({
        kind: 'bite',
        limb,
        turn,
        along,
        lean: this.between(-0.5, 0.5),
        long: 0.09,
        deep,
      });
      return;
    }
    if (how === 'knock') {
      const deep = this.between(0.3, 0.45);
      this.cut({
        kind: 'scrape',
        limb,
        turn,
        along,
        lean: this.between(-0.4, 0.4),
        long: 0.11,
        deep,
      });
      return;
    }
    for (const n of [-1, 0, 1])
      this.cut({
        ...{ kind: 'scrape', limb, turn: turn + n * 0.09, along: along + n * 0.018 },
        ...{ lean: 0.5 + 0.12 * n, long: 0.17 - 0.03 * abs(n), deep: this.between(0.6, 0.85) },
      });
  }

  /** A shell has shut on their left hand. */
  shutOn(): void {
    const { cuts } = this.marks.sheets['left-arm'];
    if (cuts.filter(({ kind }) => kind === 'clamp').length >= RINGS) return;
    const along = this.between(0.012, 0.044);
    this.cut({ kind: 'clamp', limb: 'left-arm', turn: 0, along, lean: 0, long: 0.05, deep: 0.8 });
  }

  /**
   * Fresh water runs over that part of it, from the side at `turn`, or from all round. Returns how
   * much silt it has taken along.
   */
  rinse(limb: Limb, along: number, wide: number, much: number, turn: number | null = null): number {
    const { marks } = this;
    // What dries on it after this leaves nothing.
    marks.brine *= 1 - 0.5 * much;
    marks.wet = 1;
    return marks.sheets[limb].rinse(along, wide, much, turn);
  }

  saveProvider(): SaveSectionProvider<z.infer<typeof section>> {
    return {
      key: 'suits',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => {
        this.stash();
        return {
          suits: Object.fromEntries(
            [...this.put].map(([suit, { earth, film, cuts }]) => [
              suit,
              { earth, film: { ...film }, cuts: cuts.map((cut) => [...cut]) },
            ]),
          ),
        };
      },
      restore: ({ suits }) => {
        this.forget();
        for (const [suit, marks] of Object.entries(suits)) this.put.set(suit, marks);
      },
      reset: () => {
        this.forget();
      },
    };
  }
  private forget(): void {
    this.put.clear();
    this.worn = null;
    this.marks.clear();
    this.met.fill(false);
    this.drawn.fill(0);
    this.kneels = 0;
  }
}

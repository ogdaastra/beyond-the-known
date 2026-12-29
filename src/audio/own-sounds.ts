import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type GameEventMap,
  type GameServices,
  type GameSystem,
  type GroundSample,
  type MovementMode,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { BodyVoice } from './body-voice';
import type { FlowVoice } from './flow-voice';

/** What a boot can meet, and what a hand can hold on to. */
export type Surface =
  'stone' | 'grit' | 'sand' | 'wet' | 'shallows' | 'deck' | 'plate' | 'rung' | 'hold';

/** What only the composition root can say about the explorer. */
export interface Explorer {
  mode(): MovementMode;
  /** A floor that a ray cannot put a name to: a room's deck, or the bare plates of a hull. */
  floor(feet: Vec3): 'deck' | 'plate' | null;
  onLadder(feet: Vec3): boolean;
  /** At the controls of a vehicle. */
  aboard(): boolean;
  /** Their mask is over their face. */
  masked(): boolean;
  /**
   * Feet that have come down so far, hands on a new hold, strokes that caught the water, and palms laid
   * on a wall. The last one came down that hard, from 0 to 1.
   */
  moves(): {
    readonly steps: number;
    readonly holds: number;
    readonly pulls: number;
    /** The arm that caught it last, if they swim with one after the other: -1 is the left one. */
    readonly arm?: -1 | 0 | 1;
    readonly touches?: number;
    readonly touch?: number;
    /** Something heavy on their arms, the sea in their suit, and how much of it still runs off. */
    readonly load?: number;
    readonly sodden?: number;
    readonly runs?: number;
  } | null;
  /** The lamp in use is burning. */
  lamp(): boolean;
  /** Metres of running water over the ground there. */
  wading?(feet: Vec3): number;
  /** How well trodden the ground under them is, from 0 to 1. */
  trodden?(): number;
  /** A scan under way, from 0 to 1. */
  scan(): number;
  /** How far everything else has gone quiet, from 0 to 1. */
  fear?(): number;
  /** What their body makes of whatever is near, from 0 to 1, and seconds since it roared. */
  nerves?(): { readonly fear: number; readonly struck: number };
  /**
   * Their breath: whether it is held now, how silent that has made everything, how much of their heart
   * they hear for it, and how much it hurts. The last three from 0 to 1.
   */
  chest?(): {
    readonly holding: boolean;
    readonly hush: number;
    readonly pulse: number;
    readonly strain: number;
    /** How far gone they are without any air, from 0 to 1, or null. */
    readonly gone?: number | null;
  };
  /** Sudden sounds are to come more gently. */
  gentle?(): boolean;
  /** Water that has stayed in their ears, from 0 to 1. */
  plugged?(): number;
  /** Where their eyes are in a room that is carrying them, as if it stood still, or null. */
  within?(): Vec3 | null;
}

/** Metres a second upwards that only a jump gives. */
const LIFT = 1.2;

/** Seconds after the key in which leaving the ground still counts as their own jump. */
const LEAP = 0.25;

/** How far round they have come in about a third of a second before the suit is heard, in radians. */
const TURN = 1.25;
const TURNING = 0.35;

/** How much of the sea they carry when it is heard to pour off them, and how short of breath it leaves them. */
const POURS = 0.45;
const WINDED = [0.36, 0.56] as const;

/** Fear that makes them swallow. */
const DRY = 0.42;
/** How loud somebody breathes for themselves who has water in their ears. */
const PLUGGED = 0.6;

/** How bad the bends are before they can no longer speak straight. */
const DAZED = 0.42;

/** Seconds between two reminders that the air is running out. */
const TONE = 8;

/**
 * Where a foot comes down: to its side, low, and as far ahead. Right under the head it would be heard
 * from behind as soon as they look up a little.
 */
const STEP: Vec3 = [0.8, -0.65, 0.8];

const EYE = 1.62;
const STOOP = 1.05;
const down: Vec3 = [0, -1, 0];
const ground = ['static', 'terrain'] as const;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** Metres above the sea that waves still wet, and that sand still gathers. */
const WET = 0.75;
const STRAND = 3.4;

/** What a boot meets on each kind of ground. */
const grounds: Readonly<Record<GroundSample['kind'], Surface>> = {
  rock: 'stone',
  cave: 'stone',
  cut: 'stone',
  sand: 'sand',
  ash: 'sand',
  gravel: 'grit',
  soil: 'grit',
  salt: 'grit',
  moss: 'wet',
  mud: 'wet',
};

/** What the ground is made of, from the same rules that colour it. */
export function surfaceAt(
  height: number,
  up: number,
  water: number,
  footing: 'terrain' | 'static' | null,
  kind?: GroundSample['kind'],
): Surface {
  if (water > 0.06) return 'shallows';
  if (height < WET) return 'wet';
  if (kind && footing !== 'static') return grounds[kind];
  if (footing === 'static' || up < 0.8) return 'stone';
  return height < STRAND ? 'sand' : 'grit';
}

/**
 * The explorer, heard from inside the suit: feet, hands, cloth, breath and whatever they are
 * holding. It listens to how they actually move, so it needs nothing from the controller, and it
 * is quiet whenever they are.
 */
export class OwnSounds implements GameSystem {
  readonly id = 'own-sounds';
  readonly order = SYSTEM_ORDER.audio + 3;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly last = new Vector3();
  private readonly speed = new Vector3();
  private readonly look = new Vector3();
  private readonly carried = new Vector3();
  private readonly feet: [number, number, number] = [0, 0, 0];
  private known = false;
  private mode: MovementMode = 'walking';
  /** Steps, holds, strokes and palms that have been heard. */
  private readonly heard = { steps: 0, holds: 0, pulls: 0, touches: 0 };
  private falling = 0;
  /** Which way they look, how far they have just turned, and seconds until cloth is heard again. */
  private facing: number | null = null;
  private turned = 0;
  /** They have come out of the sea, and it has been heard. */
  private poured = false;
  private clothIn = 0;
  private leaping = 0;
  private wet = false;
  private dripIn = 0;
  private dripping = 0;
  private effort = 0;
  private breathIn = 0;
  private drawing = false;
  private cold = false;
  private hurt = false;
  private short = false;
  private swallowIn = 1.5;
  private exhaled = Infinity;
  private gulped = Infinity;
  /** Seconds out there, since they were last afraid, and until they let out a breath at home. */
  private abroad = 0;
  private shaken = Infinity;
  private sighIn = 0;
  private toneIn = TONE;
  private dazeIn = 0;
  private dazed = false;
  private lamp = false;
  private scan: { stop(fade?: number): void } | null = null;
  private scanned = false;
  private load = 0;
  private flowIn = 0;
  private dived = false;
  private inside = false;

  constructor(
    private readonly explorer: Explorer,
    private readonly flow: FlowVoice,
    private readonly body?: Pick<BodyVoice, 'set' | 'stop'>,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('player:medium-changed', (change) => {
        this.crossed(change);
      }),
      bus.on('player:dive-changed', ({ phase }) => {
        this.short = phase === 'low';
      }),
      bus.on('survival:changed', ({ warmth, condition }) => {
        this.cold = warmth < 0.4;
        this.hurt = condition < 0.3;
      }),
      bus.on('vehicle:instruments', (panel) => {
        this.load = panel ? clamp(panel.depth / Math.max(1, panel.rated)) : 0;
      }),
      bus.on('shelter:changed', ({ inside }) => {
        // A canopy has a sound of its own. A room only has the change in the air.
        if (inside !== this.inside && this.known && !this.explorer.aboard())
          this.play(inside ? 'ears_in' : 'ears_out');
        this.inside = inside;
        if (inside && (this.abroad > 120 || this.shaken < 90)) this.sighIn = 2.4;
        this.abroad = 0;
      }),
      bus.on('player:breath-held', ({ held, lost, used }) => {
        // Out in the air, what it cost is heard for a while. Under water the bubbles tell of it.
        if (!held) this.effort = Math.max(this.effort, lost ? 1 : 0.7 * used);
      }),
      bus.on('scanner:scan-completed', () => {
        this.scanned = true;
        this.play('scan_done');
      }),
      // The sites that a survey turned up answer it with a sound of their own.
      bus.on('site:surveyed', () => {
        this.scanned = true;
      }),
      bus.on('engine:paused', ({ paused }) => {
        if (!paused) return;
        this.endScan();
        this.body?.stop();
        this.flow.set({ water: 0, air: 0, weight: 0, hull: false }, 0);
      }),
      bus.on('save:loaded', () => {
        this.known = false;
        this.facing = null;
        this.wet = this.short = this.dived = false;
        this.abroad = this.sighIn = 0;
        this.poured = false;
        this.shaken = Infinity;
        this.effort = this.dripping = this.falling = this.leaping = 0;
        this.endScan();
      }),
    );
  }

  /** Without a direction it is inside the helmet. */
  private play(name: string, volume = 1, toward?: readonly Vec3[]): void {
    this.services?.audio.play(audioCueId(name), { volume, ...(toward && { toward }) });
  }

  /** A direction from the head: to the right, up, and ahead. Up is always up, wherever they look. */
  private way(right: number, up: number, ahead: number): Vec3 {
    const camera = this.services?.render.camera;
    if (!camera) return [right, up, -ahead];
    camera.getWorldDirection(this.look);
    const flat = Math.hypot(this.look.x, this.look.z) || 1;
    const [x, z] = [this.look.x / flat, this.look.z / flat];
    return [-z * right + x * ahead, up, x * right + z * ahead];
  }

  private sides(right: number, up: number, ahead: number): readonly Vec3[] {
    return [this.way(-right, up, ahead), this.way(right, up, ahead)];
  }

  private anywhere(): readonly Vec3[] {
    const turn = Math.random() * 2 * Math.PI;
    return [[Math.sin(turn), 1.2 * Math.random() - 0.5, Math.cos(turn)]];
  }

  private crossed({ medium, around }: GameEventMap['player:medium-changed']): void {
    const wet = medium === 'water';
    if (wet === this.wet) return;
    this.wet = wet;
    if (wet) {
      this.dripping = 0;
      return;
    }
    if (!this.known || this.explorer.aboard()) return;
    // Out in the air, or into a lock that has drained: either way it all runs off.
    this.play('suit_run_off', around === undefined ? 1 : 0.7, this.sides(0.7, -0.7, 0.2));
    this.dripping = 1;
    this.dripIn = 1.1;
  }

  /** The bubbles keep time. This only gives each breath its sound. */
  readonly breathe = (out: boolean, effort: number): void => {
    const hard = effort > 0.5 || this.short || this.bends > DAZED;
    const volume =
      0.55 + 0.45 * Math.max(this.short ? 0.3 : effort, 0.6 * (this.explorer.fear?.() ?? 0));
    // It leaves the mask in front, and climbs past both ears.
    const up = this.sides(0.7, 0.8, 0.25);
    if (!out) {
      this.play(hard ? 'dive_in_hard' : 'dive_in', volume);
      return;
    }
    this.exhaled = 0;
    this.play(hard ? 'dive_out_hard' : this.dived ? 'dive_out_on' : 'dive_out', volume, up);
    this.dived = true;
  };

  private surface({ world, physics }: GameServices): Surface {
    const { explorer, feet } = this;
    if (explorer.onLadder(feet) && this.mode === 'climbing') return 'rung';
    const water = Math.max(
      world.sampleWater([feet[0], feet[1] + 0.02, feet[2]]).depth,
      explorer.wading?.(feet) ?? 0,
    );
    const floor = explorer.floor(feet);
    // A lock that is still draining is a floor with water on it.
    if (floor) return water > 0.06 ? 'shallows' : floor;
    const hit = physics.raycast([feet[0], feet[1] + 0.5, feet[2]], down, 1.4, ground);
    const footing = hit?.group === 'static' ? 'static' : hit ? 'terrain' : null;
    const land = world.groundAt?.(feet[0], feet[2], feet[1] + 0.4);
    const kind = land && feet[1] - land.y < 0.5 ? land.kind : undefined;
    const surface = surfaceAt(feet[1], hit?.normal[1] ?? 1, water, footing, kind);
    // There is no moss left on a path.
    const bare = kind === 'moss' && surface === 'wet' && (explorer.trodden?.() ?? 0) > 0.6;
    return bare ? 'grit' : surface;
  }

  private step(services: GameServices, volume: number): void {
    const [side, up, ahead] = STEP;
    // Hard earth with nothing loose on it is softer to the ear.
    const surface = this.surface(services);
    if (surface === 'grit' || surface === 'sand')
      volume *= 1 - 0.35 * (this.explorer.trodden?.() ?? 0);
    this.play(`step_${surface}`, volume * (0.82 + 0.18 * Math.random()), [
      this.way(this.heard.steps % 2 ? side : -side, up, ahead),
    ]);
  }

  /** A sound for each foot, hand or arm that comes down, in time with what they see. */
  private travel(services: GameServices, audible: boolean): void {
    const { mode, speed, heard, explorer } = this;
    const moves = explorer.moves();
    if (!moves) return;
    const { steps, holds, pulls, touches = 0, touch = 0, arm = 0 } = moves;
    const touched = touches > heard.touches;
    const [stepped, held, pulled] = [steps > heard.steps, holds > heard.holds, pulls > heard.pulls];
    Object.assign(heard, { steps, holds, pulls, touches });
    const { load = 0, sodden = 0, runs = 0 } = moves;
    if (sodden < 0.05) this.poured = false;
    if (!audible) return;
    if (sodden > POURS && !this.poured) {
      this.poured = true;
      this.play('suit_pour', 0.5 + 0.5 * sodden, this.sides(0.6, -1, 0.2));
      // Nobody climbs out of the sea and is not out of breath. It passes by itself.
      const [least, most] = WINDED;
      this.effort = Math.max(this.effort, least + (most - least) * sodden);
      this.dripping = 1;
    }
    if (stepped) {
      const level = Math.hypot(speed.x, speed.z);
      const force = mode === 'crouching' ? 0.3 : clamp(0.36 + level / 9.5);
      this.step(services, force);
      const under: readonly Vec3[] = [
        this.way(heard.steps % 2 ? STEP[0] : -STEP[0], STEP[1], STEP[2]),
      ];
      const weight = Math.max(load, 0.8 * sodden);
      if (weight > 0.1) this.play('step_heavy', weight * (0.5 + 0.5 * force), under);
      if (runs > 0.08) this.play('step_squelch', clamp(1.3 * runs) * (0.45 + 0.55 * force), under);
      if (mode === 'running' && Math.random() < 0.5) this.play('suit_rustle', 0.7);
    }
    if (held) {
      if (explorer.onLadder(this.feet)) this.step(services, 0.9);
      else {
        this.play('step_hold', 0.9, [this.way(this.heard.holds % 2 ? 0.7 : -0.7, 0.4, 1)]);
        if (Math.random() < 0.6) this.play('suit_rustle', 0.8);
      }
    }
    if (touched) this.play('step_hold', 0.2 + 0.6 * touch, [this.way(-0.6, 0.1, 1)]);
    if (pulled)
      this.play(
        mode === 'swimming' ? 'stroke_surface' : 'stroke_under',
        clamp(0.45 + speed.length() / 6) * (0.8 + 0.2 * Math.random()),
        // A hand that goes in ahead of them is on its own side.
        arm ? [this.way(0.6 * arm, -0.35, 0.8)] : this.sides(1, -0.15, 0.1),
      );
  }

  /** Somebody who whips round takes the whole suit round with them. Looking about does not move it. */
  private turn({ render }: GameServices, dt: number, free: boolean): void {
    render.camera.getWorldDirection(this.look);
    const facing = Math.atan2(this.look.x, this.look.z);
    const by = facing - (this.facing ?? facing);
    this.facing = facing;
    this.turned += Math.atan2(Math.sin(by), Math.cos(by));
    this.turned *= Math.exp(-dt / TURNING);
    this.clothIn -= dt;
    // Straight up or down there is no way round.
    if (!free || Math.hypot(this.look.x, this.look.z) < 0.3) this.turned = 0;
    const far = Math.abs(this.turned);
    if (far < TURN || this.clothIn > 0) return;
    this.turned = 0;
    this.clothIn = 8 + 12 * Math.random();
    this.play('suit_shift', clamp(0.4 + 0.3 * far));
  }

  private changed(services: GameServices, mode: MovementMode): void {
    const before = this.mode;
    this.mode = mode;
    const onFoot = mode === 'walking' || mode === 'running' || mode === 'crouching';
    if (before === 'airborne' && onFoot) {
      const fall = this.falling;
      if (fall > 2.4) {
        this.step(services, clamp(0.45 + fall / 9));
        this.play(
          fall > 7.5 ? 'land_hard' : 'land_soft',
          clamp(0.25 + fall / 11),
          this.sides(0.4, -1, 0.1),
        );
      }
    } else if (mode === 'airborne' && this.speed.y > LIFT) {
      this.step(services, 0.7);
      this.play('suit_rustle');
    } else if (mode === 'climbing' || before === 'climbing') {
      this.play('suit_rustle', 0.9);
    } else if (mode === 'crouching' || before === 'crouching') this.play('suit_rustle', 0.6);
    if (mode !== 'airborne') this.falling = 0;
  }

  /**
   * A "hup" as they push off. It takes both the key and the rise, so walking off a ledge, being
   * thrown up or climbing says nothing. A room that moves has no airborne mode, so it goes by speed.
   */
  private leap({ input }: GameServices, dt: number, was: number, free: boolean): void {
    // The key pressed again on the way up is not another jump.
    if (this.explorer.chest?.().holding) return;
    if (free && was <= LIFT && input.wasPressed('jump')) this.leaping = LEAP;
    if (this.leaping <= 0) return;
    this.leaping -= dt;
    if (!free || this.speed.y <= LIFT) return;
    this.leaping = 0;
    this.play(this.explorer.masked() ? 'jump_hup_mask' : 'jump_hup', 0.85 + 0.15 * Math.random());
  }

  /** In the quiet before something, there is nothing left to hear but their own body. */
  private dread(dt: number): number {
    const { fear, struck } = this.explorer.nerves?.() ?? { fear: 0, struck: Infinity };
    const gentle = this.explorer.gentle?.() ?? false;
    const chest = this.explorer.chest?.();
    const { holding = false, pulse: held = 0, strain = 0, gone = null } = chest ?? {};
    // Whoever has no air hears their own heart, however badly hurt they are.
    const hurt = this.hurt && gone === null;
    const plugged = this.explorer.plugged?.() ?? 0;
    this.body?.set({ fear, struck, hurt, gentle, held, strain, plugged, gone }, dt);
    this.exhaled += dt;
    this.gulped += dt;
    // Their mouth goes dry while they wait. Nobody swallows while they swim for their life.
    if (fear < DRY || struck < 12 || holding) {
      if (this.gulped > 60) this.swallowIn = 1.5;
      return fear;
    }
    this.swallowIn -= dt;
    // Between two breaths, because nobody can do both.
    const between = this.exhaled > 1 && this.exhaled < 1.6;
    if (this.swallowIn > 0 || (!between && this.swallowIn > -6)) return fear;
    this.swallowIn = (32 - 14 * fear) * (0.75 + 0.5 * Math.random());
    // In words now and then, and not each time.
    const told = this.gulped < 100;
    this.play(told ? 'swallow_on' : 'swallow', (0.6 + 0.4 * fear) * (gentle ? 0.6 : 1));
    this.gulped = 0;
    return fear;
  }

  /** The door is shut behind them. It takes a moment before that is true. */
  private settle(dt: number, fear: number, aboard: boolean): void {
    this.shaken = fear > 0.5 ? 0 : this.shaken + dt;
    if (!this.inside) this.abroad += dt;
    if (this.sighIn <= 0 || this.wet) return;
    this.sighIn -= dt;
    if (this.sighIn > 0 || !this.inside || aboard || this.hurt) return;
    this.play('sigh_out', 0.8);
    this.shaken = Infinity;
  }

  /** They have air again. The gasp comes first, and then they pant for as long as it takes. */
  winded(strength: number): void {
    this.effort = Math.max(this.effort, strength);
    this.breathIn = 1.35;
    this.drawing = false;
  }

  /** Out of breath, or cold enough to hear it. At rest and warm, nobody listens to themselves. */
  private pant(dt: number): void {
    if (this.explorer.chest?.().holding) return;
    const running = this.mode === 'running' && Math.hypot(this.speed.x, this.speed.z) > 3.8;
    const working = running ? 1 / 16 : this.mode === 'climbing' ? 1 / 22 : -1 / 11;
    const before = this.effort;
    this.effort = clamp(this.effort + working * dt);
    if (this.wet || this.explorer.aboard()) return;
    // One long breath out marks the end of it.
    if (before > 0.32 && this.effort <= 0.32 && !running) {
      this.play('sigh_out', 0.7);
      this.breathIn = 2;
      this.drawing = true;
      return;
    }
    const worn = Math.max(this.effort > 0.32 ? this.effort : 0, this.cold ? 0.34 : 0);
    // With water in both ears even a quiet breath is all that there is to hear.
    const level = Math.max(worn, PLUGGED * (this.explorer.plugged?.() ?? 0));
    if (level < 0.1) return;
    this.breathIn -= dt;
    if (this.breathIn > 0) return;
    this.play(this.drawing ? 'pant_in' : 'pant_out', 0.2 + 0.8 * level);
    this.breathIn = (this.drawing ? 0.62 : 0.8) * (1.75 - level);
    this.drawing = !this.drawing;
  }

  private drip(dt: number): void {
    if (this.dripping <= 0) return;
    this.dripping -= dt / 14;
    this.dripIn -= dt;
    if (this.dripIn > 0) return;
    this.play('suit_drip', 0.35 + 0.65 * this.dripping, this.anywhere());
    this.dripIn = 0.18 + Math.random() * (0.5 + 1.8 * (1 - this.dripping));
  }

  private get bends(): number {
    return this.services?.survival?.bends.level ?? 0;
  }

  /** They try to say something, and it comes out as anything but words. */
  private mumble(dt: number): void {
    const { bends } = this;
    if (bends < DAZED) {
      this.dazeIn = 0;
      if (bends < DAZED / 2) this.dazed = false;
      return;
    }
    this.dazeIn -= dt;
    if (this.dazeIn > 0 || this.explorer.chest?.().holding) return;
    this.play(this.dazed ? 'daze_on' : 'daze', 0.6 + 0.4 * bends);
    this.dazed = true;
    this.dazeIn = (6.5 - 3 * bends) * (0.85 + 0.3 * Math.random());
  }

  private endScan(fade = 0.08): void {
    this.scan?.stop(fade);
    this.scan = null;
  }

  private hold(services: GameServices): void {
    const progress = this.explorer.scan();
    if (progress > 0 && progress < 1) {
      this.scan ??= services.audio.play(audioCueId('scan_run'), { loop: true });
      return;
    }
    if (this.scan) {
      this.endScan();
      if (!this.scanned) this.play('scan_drop');
    }
    this.scanned = false;
  }

  /** Water, wind and weight, a few times a second. */
  private stream({ world, survival }: GameServices, dt: number, fear: number): void {
    this.flowIn -= dt;
    if (this.flowIn > 0) return;
    this.flowIn = 0.1;
    const pace = this.speed.length();
    // Even the water past their own suit draws back, and leaves them alone with it.
    const still = 1 - Math.max(0.6 * fear, 0.85 * (this.explorer.chest?.().hush ?? 0));
    if (this.explorer.aboard()) {
      this.flow.set(
        {
          water: still * clamp((pace - 0.6) / 9),
          air: 0,
          // Nothing until the hull has something to complain about.
          weight: still * clamp((this.load - 0.35) / 0.65),
          hull: true,
        },
        0.1,
      );
      return;
    }
    let weight = 0;
    if (this.wet) {
      const rated = survival?.rated ?? 40;
      this.last.toArray(this.feet);
      weight = clamp((world.sampleWater(this.feet).depth / Math.max(1, rated) - 0.3) / 0.8);
    }
    this.flow.set(
      {
        water: this.wet ? still * clamp((pace - 1.1) / 5.5) : 0,
        air: this.wet || this.inside ? 0 : clamp((pace - 5.4) / 13),
        weight: still * weight,
        hull: false,
      },
      0.1,
    );
  }

  update(dt: number): void {
    const { services, last, speed, feet } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const within = this.explorer.within?.();
    const position = within ? this.carried.fromArray(within) : services.render.camera.position;
    const rose = speed.y;
    if (this.known) speed.subVectors(position, last).divideScalar(dt);
    // Put down somewhere else is not a movement.
    const moved = this.known && speed.lengthSq() < 2500;
    if (!moved) speed.set(0, 0, 0);
    last.copy(position);
    this.known = true;
    const mode = this.explorer.mode();
    position.toArray(feet);
    feet[1] -= mode === 'crouching' ? STOOP : EYE;
    if (mode !== this.mode) this.changed(services, mode);
    if (mode === 'airborne') this.falling = Math.max(this.falling, -speed.y);
    const aboard = this.explorer.aboard();
    this.travel(services, moved && !aboard);
    const free = moved && !aboard && !this.wet && mode !== 'climbing' && mode !== 'swimming';
    this.leap(services, dt, rose, free);
    this.turn(services, dt, free);
    this.pant(dt);
    this.drip(dt);
    this.mumble(dt);
    this.hold(services);
    const lamp = this.explorer.lamp();
    if (lamp !== this.lamp) {
      // Boarding and leaving a craft change it as well. Only a hand on the switch clicks.
      if (!aboard && services.input.wasPressed('lamp')) this.play(lamp ? 'lamp_on' : 'lamp_off');
      this.lamp = lamp;
    }
    // Nearly out of air. It has a tone of its own, because a loud heart is for being hurt.
    if (!this.short || !this.wet) this.toneIn = TONE;
    else if ((this.toneIn -= dt) <= 0) {
      this.toneIn = TONE;
      this.play('breath_low_on');
    }
    const fear = this.dread(dt);
    this.settle(dt, fear, aboard);
    this.stream(services, dt, fear);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.endScan(0);
    this.services = null;
  }
}

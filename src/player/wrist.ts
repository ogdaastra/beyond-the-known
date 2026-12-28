import type { MeshLambertMaterial, Object3D } from 'three';
import { Color } from 'three';
import {
  audioCueId,
  type GameEventMap,
  type GameServices,
  type Strain,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { keyName } from '../core';
import { Bracelet, Fall, type BraceletView, type Picture, type Way } from './bracelet';
import { housing } from './instruments';
import { clamp } from './springs';
import { degrees } from './tool-screens';

export type WristServices = {
  render: Pick<GameServices['render'], 'camera' | 'setScreen'>;
  clock: Pick<GameServices['clock'], 'paused' | 'elapsed'>;
  input: Pick<GameServices['input'], 'isDown'> &
    Partial<Pick<GameServices['input'], 'bindings' | 'device' | 'inUse' | 'once'>>;
} & Partial<Pick<GameServices, 'bus' | 'survival'>>;

const strains: Record<Strain, string> = {
  cold: 'TOO COLD',
  heat: 'TOO HOT',
  pressure: 'TOO DEEP',
  air: 'NO AIR',
  bends: 'KEEP STILL',
  hunger: 'NO FOOD',
  thirst: 'NO WATER',
};
/** It is about to hurt them, and only they can do something about it. */
const rushes = { up: 'ASCENDING TOO FAST', down: 'SINKING TOO FAST' } as const;
/** Seconds that the wrist takes to come up, and that it stays up for by itself. */
const TURN = 0.24;
const LOOK = 2.4;
/** Seconds that it says what is below them. */
const COLD = 12;
/** Metres short of the suit's limit at which the depth reading starts to show it. */
const LIMIT_SHOWN = 6;
const fronts = { overcast: 'CLOUD', rain: 'RAIN', storm: 'STORM', mist: 'MIST', clear: 'CLEAR' };
const own = { dust: 'DUST', swell: 'SWELL', breath: 'MIST' };
const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

const compass = (x: number, z: number) =>
  points[Math.round((Math.atan2(x, -z) / (2 * Math.PI)) * 8 + 8) % 8] ?? 'N';

/** Nearer than this they see it for themselves. */
const HERE = 8;
/** The way to something from where they are and how they face. `yaw` is that of the camera. */
export function wayTo(
  { name, at }: { readonly name: string; readonly at: Vec3 },
  eye: { readonly x: number; readonly y: number; readonly z: number },
  yaw: number,
): Way | null {
  const [x, y, z] = [at[0] - eye.x, at[1] - eye.y, at[2] - eye.z];
  const level = Math.hypot(x, z);
  const metres = Math.hypot(level, y);
  if (metres < HERE) return null;
  const turn = Math.round(((Math.atan2(x, -z) + yaw) * 8) / Math.PI);
  return {
    name,
    metres: metres < 100 ? Math.round(metres) : Math.round(metres / 10) * 10,
    turn: Math.abs(y) > 2 * level ? (y > 0 ? 'above' : 'below') : ((turn % 16) + 16) % 16,
  };
}

/** Hurt, heat and air each have a sound of their own. The rest of it only buzzes. */
const warnings = {
  low: audioCueId('wrist_low'),
  body: audioCueId('wrist_body'),
  heat: audioCueId('wrist_heat'),
} as const;
type Warning = keyof typeof warnings;
/** What the light of the picture does to the glove under it. */
const GLOW = new Color('#8fcdee');

/** What the bracelet knows, when it comes up to be read, and what it says then. */
export class Wrist {
  private readonly unit: Bracelet;
  private readonly off: Unsubscribe[] = [];
  private wet = false;
  private depth = 0;
  private air = 1;
  private gasping = false;
  private news: { text: string; until: number } | null = null;
  /** Until when it says that they could dive out of hearing. */
  private cold = -Infinity;
  private strain: Strain | null = null;
  private hurried = 0;
  private vessel: GameEventMap['vehicle:instruments'] = null;
  private motor: number | null = null;
  /** How far the wrist is up, from 0 to 1, and how flat it lies there. */
  raise = 0;
  level = 0;
  /** Somebody wants to look at it. */
  called = false;
  /** Seconds that the wrist still stays up by itself, and until when it may start to. */
  private looking = 0;
  private wanted = -Infinity;
  private buzzing: Warning | null = null;
  /** They have found the key for it. Until then it says which one that is. */
  private practised = false;
  private polled = -1;
  private loaded = -Infinity;
  private readonly falls = {
    condition: new Fall([0.5, 0.25]),
    warmth: new Fall([0.35]),
    food: new Fall([0.2]),
    water: new Fall([0.2]),
    hull: new Fall([0.3]),
    charge: new Fall([0.2]),
  };

  constructor(
    cuff: Object3D,
    private readonly services: WristServices,
    private readonly picture: () => Picture | null,
    private readonly clockFace: () => string | null,
    /** What the unit is made of, and the arm that it is on. */
    private readonly material: MeshLambertMaterial,
    private readonly sleeve: MeshLambertMaterial,
    /** What they have left somewhere and may want to go back to. */
    private readonly left: () => { readonly name: string; readonly at: Vec3 } | null = () => null,
  ) {
    this.unit = new Bracelet(housing(), material);
    cuff.add(this.unit.root);
    services.render.setScreen?.(this.unit.screen);
    this.listen();
  }

  private listen(): void {
    const { bus, clock } = this.services;
    if (!bus) return;
    this.off.push(
      bus.on('player:medium-changed', ({ medium, depth, around }) => {
        this.wet = medium === 'water' && around === undefined;
        this.depth = this.wet ? depth : 0;
      }),
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        this.depth = depth;
        this.air = breath;
        const gasping = phase === 'low' || phase === 'ascending';
        // The breath itself has a tone for this.
        if (gasping && !this.gasping) this.warn(null);
        this.gasping = gasping;
      }),
      bus.on('vehicle:instruments', (now) => {
        // Getting into something that is worn already is no news.
        const before = this.vessel;
        this.vessel = now;
        for (const kind of ['hull', 'charge'] as const) {
          const level = now?.[kind] ?? 1;
          if (!before || !now) this.falls[kind].settle(level);
          else if (this.falls[kind].passed(level)) this.warn();
        }
      }),
      bus.on('drive:changed', ({ charge, state }) => {
        this.motor = state === 'stowed' ? null : charge;
      }),
      bus.on('survival:changed', (now) => {
        const { strain } = now;
        let kind: Warning | null =
          strain && strain !== this.strain ? (strain === 'heat' ? 'heat' : 'low') : null;
        this.strain = strain;
        for (const need of ['warmth', 'food', 'water'] as const)
          if (this.falls[need].passed(now[need])) kind ??= 'low';
        // Being hurt is worse than whatever hurts.
        if (this.falls.condition.passed(now.condition)) kind = 'body';
        if (kind) this.warn(kind);
      }),
      bus.on('weather:changed', ({ weather, stage, from: [x, z] }) => {
        if (stage === 'arrived') {
          this.news = null;
          return;
        }
        this.forecast(`${fronts[weather]} ${compass(x, z)}`);
      }),
      bus.on('weather:local', ({ kind, from }) => {
        this.forecast(from ? `${own[kind]} ${compass(...from)}` : own[kind]);
      }),
      bus.on('water:cold-layer', () => {
        this.warn();
        this.cold = clock.elapsed + COLD;
      }),
      bus.on('save:loaded', () => {
        this.cold = -Infinity;
        this.loaded = clock.elapsed;
        this.news = null;
        this.looking = this.raise = 0;
        this.wanted = -Infinity;
        this.buzzing = null;
      }),
    );
  }

  private forecast(text: string): void {
    this.news = { text, until: this.services.clock.elapsed + 160 };
    this.glance();
  }

  /** Bring the wrist up to be read for a moment, once the hand is free. */
  glance(): void {
    this.wanted = this.services.clock.elapsed + 6;
  }
  /** Something is running low. It says so, and it comes up by itself. */
  private warn(kind: Warning | null = 'low'): void {
    // A save can be loaded with little left of everything, and that is no news.
    if (this.services.clock.elapsed - this.loaded < 1.5) return;
    this.buzzing = kind;
    this.glance();
  }

  /**
   * Turn the wrist to the face, or lay it out under a picture. That can be up while the world stands
   * still, so this runs on `real` seconds. `free` is for the times that it comes up by itself, and
   * `landed` is how hard they have just come down.
   */
  /** While the hand is `full`, the wrist waits until it has put down what it holds. */
  update(real: number, free: boolean, still: boolean, landed?: number, full = false): void {
    const { bus, clock, input, survival } = this.services;
    const { warnings: told = 0, rush = null } = survival?.bends ?? {};
    if (told > this.hurried) this.warn();
    this.hurried = told;
    // It stays up for as long as they go on.
    if (rush && this.looking > 0) this.looking = Math.max(this.looking, 0.6);
    if (this.buzzing) bus?.emit('audio:cue', { cue: warnings[this.buzzing], position: null });
    this.buzzing = null;
    const picture = this.picture();
    const held = !clock.paused && input.isDown('glance');
    if (held) this.practised = true;
    if (!clock.paused) {
      if (this.wanted > clock.elapsed && free) {
        this.looking = LOOK;
        this.wanted = -Infinity;
      }
      this.looking = Math.max(0, this.looking - real);
    }
    this.called = !!picture || held || this.looking > 0;
    const up = this.called && !full;
    // What is only worked out for somebody who looks has to be there when they do.
    if (up && this.raise === 0) this.polled = -1;
    const step = still ? 1 : real / TURN;
    // It goes down the way that it is, and not by way of the other pose.
    if (up) {
      const flat = Number(!!picture);
      if (this.raise === 0) this.level = flat;
      else this.level += clamp(flat - this.level, -step, step);
    }
    this.raise = clamp(this.raise + (up ? step : -step), 0, 1);
    this.unit.update(real, picture, still, landed, this.raise);
    this.sleeve.emissive.copy(this.material.emissive).lerp(GLOW, 0.08 * this.unit.glow);

    // Four pictures a second.
    const now = clock.elapsed;
    if (now < this.polled + 0.25 && this.polled <= now && this.polled >= 0) return;
    this.polled = now;
    if (this.news && now > this.news.until) this.news = null;
    this.unit.show(
      this.reading(survival ? Math.round(survival.temperature) : null, this.clockFace()),
    );
  }

  /** For whatever else shows their air and how deep they are. */
  get lungs() {
    const { air, gasping, depth } = this;
    return { air, gasping, depth };
  }

  private get lesson(): string | null {
    const { input } = this.services;
    const { device = 'keys', once } = input;
    const bound = this.practised ? undefined : (input.inUse?.() ?? input.bindings?.());
    const key = bound && keyName({ bindings: () => bound, device }, 'glance');
    return key ? `${once ? 'PRESS' : 'HOLD'} ${key.toUpperCase()} TO LOOK` : null;
  }

  /** What the bracelet has to say. Aboard, the vessel comes before whoever is in it. */
  private reading(temperature: number | null, hour: string | null): BraceletView {
    const { strain, vessel, motor, news } = this;
    const { survival, render } = this.services;
    const { condition = 1, warmth = 1, food = 1, water = 1, rated = Infinity } = survival ?? {};
    const percent = (level: number) => `${String(Math.ceil(level * 100))}%`;
    const turn = Math.round((-render.camera.rotation.y * 4) / Math.PI) + 16;
    const heading = points[turn % 8] ?? 'N';
    const needs: readonly (readonly [string, number, number])[] = [
      ['HEALTH', condition, 0.4],
      ['COLD', warmth, 0.35],
      ['WATER', water, 0.2],
      ['FOOD', food, 0.2],
    ];
    const worst = needs
      .filter(([, level, least]) => level <= least)
      .sort((a, b) => a[1] - b[1])
      .map(([name, level]) => `${name} ${percent(level)}`)[0];
    const rush = survival?.bends.rush;
    const failing = rush
      ? rushes[rush]
      : strain
        ? strains[strain]
        : this.gasping
          ? 'LOW AIR'
          : this.cold > this.services.clock.elapsed
            ? 'COLD LAYER BELOW'
            : worst;
    const health = { name: 'HEALTH', level: condition, low: !!strain || condition <= 0.4 };
    if (vessel) {
      const { hull, charge, state, depth, speed } = vessel;
      const body = vessel.body ?? (speed === undefined ? 'Hull' : 'Frame');
      const strained = state === 'pressure' || state === 'disabled' || hull < 0.3;
      const trouble =
        state === 'pressure'
          ? 'TOO DEEP'
          : state === 'disabled'
            ? `NO ${body.toUpperCase()}`
            : null;
      return {
        dials: [
          { name: body.toUpperCase(), level: hull, low: strained },
          { name: 'CHARGE', level: charge, low: charge < 0.2 },
        ],
        foot: [
          speed === undefined
            ? `${String(depth)}/${String(vessel.rated)}m`
            : `${String(speed)} m/s`,
          heading,
          `YOU ${percent(condition)}`,
        ],
        alert: trouble ?? failing ?? news?.text ?? null,
        low: strained || charge < 0.2 || !!failing,
      };
    }
    const { position, rotation } = render.camera;
    const thing = this.raise > 0 ? this.left() : null;
    const way = thing && wayTo(thing, position, rotation.y);
    // Who looks for themselves has been shown the news when it came.
    const asked = way && this.services.input.isDown('glance');
    const deep = Math.max(0, Math.floor(this.depth));
    return {
      dials: [{ name: 'OXYGEN', level: this.air, low: this.gasping || strain === 'air' }, health],
      foot: [
        !this.wet
          ? (hour ?? '')
          : deep > rated - LIMIT_SHOWN
            ? `${String(deep)}/${String(Math.round(rated))}m`
            : `${String(deep)} m`,
        motor === null ? heading : `DRIVE ${percent(motor)}`,
        temperature === null ? '' : degrees(temperature),
      ],
      alert: failing ?? (asked ? null : (news?.text ?? this.lesson)),
      way,
      low: !!failing,
    };
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services.render.setScreen?.(null);
    this.unit.dispose();
  }
}

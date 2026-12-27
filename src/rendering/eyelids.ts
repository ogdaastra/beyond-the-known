import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type SkyService,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

const { exp, max, min } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

type Moments = readonly (readonly [seconds: number, value: number])[];
/** Smoothly from one moment to the next, and the last one for ever. */
function along(moments: Moments, time: number): number {
  let before = moments[0] ?? [0, 0];
  for (const next of moments) {
    if (time < next[0]) return before[1] + (next[1] - before[1]) * ramp(time, before[0], next[0]);
    before = next;
  }
  return before[1];
}

/** How far the eyes are open so many seconds after somebody comes to. They try it twice. */
const waking: Moments = [
  [0, 0],
  [0.35, 0],
  [0.85, 0.42],
  [1.15, 0.36],
  [1.42, 0.05],
  [1.95, 0.72],
  [2.3, 0.7],
  [2.42, 0.3],
  [2.75, 1],
];
/** The same for somebody whom a bad dream threw out of their sleep. */
const starting: Moments = [
  [0, 0],
  [0.12, 0],
  [0.24, 1],
  [0.9, 1],
  [0.98, 0.1],
  [1.12, 0.9],
  [1.3, 0.25],
  [1.5, 1],
];
/** Seconds of a blink, and the part of it in which the lids come down. */
const BLINK = 0.26;
const DOWN = 0.34;
/** How far the lids are shut so long after a wince. They are pressed together, and trust the light slowly. */
const wincing: Moments = [
  [0, 0],
  [0.13, 0.94],
  [0.36, 0.97],
  [0.62, 0.55],
  [0.78, 0.66],
  [1.5, 0],
];
/** Seconds that the eyes take to fall shut. */
const FALLS = 0.45;
/** How far the lids come down against the sun. */
const SQUINT = 0.3;
/** The part of the glare that a hand before the sun takes away. Some light comes in past it. */
const COVERED = 0.88;
/** How much of a squint it is to come out of the dark. */
const DAZED = 0.7;
/** Metres in which something can stand before the sun, and seconds between two looks. */
const SHADE = 260;
const LOOKS = 0.2;

/** How far open the eyes are, that long after they began to wake. */
export const wakes = (time: number, startled = false): number =>
  along(startled ? starting : waking, time);

/** How far shut they are, that long after they winced. */
export const winces = (time: number): number => along(wincing, time);

/** How much the sun stands in the air at all, whichever way anybody looks. */
const sunGlare = ({
  sun,
  daylight,
  cloud,
}: Pick<SkyService, 'sun' | 'daylight' | 'cloud'>): number =>
  ramp(sun[1], 0.02, 0.16) * ramp(daylight, 0.25, 0.8) * (1 - ramp(cloud, 0.45, 0.85));

/** How much the sun dazzles somebody who looks that way, from 0 to 1, with nothing in between. */
export function glareOf(look: Vec3, sky: Pick<SkyService, 'sun' | 'daylight' | 'cloud'>): number {
  const { sun } = sky;
  const towards = look[0] * sun[0] + look[1] * sun[1] + look[2] * sun[2];
  return ramp(towards, 0.86, 0.99) * sunGlare(sky);
}

const lids = {
  vertexShader: `
    varying vec2 at;
    void main() {
      at = position.xy;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  // Too close to the eye to be sharp. The upper lid does most of the way, and both are arcs.
  fragmentShader: `
    uniform float shut, even;
    varying vec2 at;
    void main() {
      float x = at.x * at.x;
      float soft = mix(0.5, 0.12, shut);
      float upper = mix(1.92, -0.3, shut) - 0.4 * x * (1.0 - shut);
      float lower = mix(-1.8, -0.26, shut) + 0.28 * x * (1.0 - shut);
      float open = smoothstep(upper + soft * 0.35, upper - soft, at.y) *
        smoothstep(lower - soft * 0.35, lower + soft, at.y);
      float a = 1.0 - open * (1.0 - smoothstep(0.93, 1.0, shut));
      a = mix(a, smoothstep(0.0, 1.0, shut), even);
      if (a < 0.004) discard;
      gl_FragColor = vec4(0.004, 0.0016, 0.0013, a);
      #include <colorspace_fragment>
    }`,
};

/**
 * The lids of their own eyes. They are only there when something moves them: waking up, a shock, or the
 * sun, or because they want to listen. Nothing is drawn while they are open. With reduced motion only the
 * last of these is left, and it gets dark without anything that moves.
 */
export class Eyelids implements GameSystem {
  readonly id = 'eyelids';
  readonly order = SYSTEM_ORDER.render - 2;
  /** How far they are shut now, from 0 to 1. */
  shut = 0;
  /** With `even` it only gets dark, and nothing moves. */
  private readonly uniforms = { shut: { value: 0 }, even: { value: 0 } };
  private readonly geometry = new BufferGeometry();
  private readonly material = new ShaderMaterial({
    ...lids,
    uniforms: this.uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  private readonly mesh = new Mesh(this.geometry, this.material);
  /** They have fallen shut, and stay like that until the game goes on. */
  private asleep = false;
  private over = false;
  private fallen = 0;
  private woke = Infinity;
  /** Set before they wake: something tears them out of it. */
  startled = false;
  private blinked = Infinity;
  private blinks = 0;
  private winced = Infinity;
  private squint = 0;
  /** How much the sun dazzles them with nothing before it but the world, from 0 to 1. */
  dazzled = 0;
  private lookIn = 0;
  /** Drawn a few times at the start, open, so that the first blink costs nothing. */
  private warm = 3;
  private readonly look = new Vector3();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly still: () => boolean,
    /** They see the world through something else than their own eyes, or from under a roof. */
    private readonly shaded: () => boolean,
    /** How much of the sun they keep off with their own hand, from 0 to 1. */
    private readonly covered: () => number = () => 0,
    /** How far they shut them by themselves, from 0 to 1. */
    private readonly closed: () => number = () => 0,
  ) {
    this.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.mesh.name = 'eyelids';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 60;
  }

  init(services: GameServices): void {
    this.services = services;
    services.render.add(this.mesh, 'viewmodel');
    this.off.push(
      services.bus.on('survival:collapsed', () => {
        this.sleep();
      }),
      services.bus.on('survival:ended', () => {
        this.over = true;
      }),
      services.bus.on('audio:cue', ({ cue }) => {
        if (cue === 'rest_down') this.sleep();
      }),
      services.bus.on('engine:paused', ({ paused }) => {
        if (paused || !this.asleep || this.over) return;
        this.asleep = false;
        this.woke = 0;
      }),
      services.bus.on('save:loaded', () => {
        this.over = this.asleep = false;
        this.fallen = this.squint = this.dazzled = 0;
        this.woke = this.blinked = this.winced = Infinity;
      }),
    );
  }

  /** Let them fall shut. They open again when the game goes on. */
  sleep(): void {
    if (this.still()) return;
    this.asleep = true;
    this.startled = false;
    this.woke = Infinity;
  }

  /** Once, and as far as something went through them, from 0 to 1. */
  blink(strength = 1): void {
    if (this.still() || this.blinked < BLINK) return;
    this.blinked = 0;
    this.blinks = strength;
  }

  /** Press them shut against the light, and open them again with care. */
  wince(): void {
    if (!this.still()) this.winced = 0;
  }

  /** Into the sun, with nothing before it. */
  private glare({ render, sky, physics, world }: GameServices): number {
    if (!sky || this.shaded()) return 0;
    const { camera } = render;
    const { x, y, z } = camera.position;
    const glare = glareOf(camera.getWorldDirection(this.look).toArray(), sky);
    if (glare < 0.02 || world.sampleWater([x, y, z]).submerged) return 0;
    return physics.raycast([x, y, z], sky.sun, SHADE, ['terrain', 'static', 'built']) ? 0 : glare;
  }

  update(dt: number): void {
    const { services } = this;
    if (!services) return;
    const { clock, render } = services;
    this.uniforms.even.value = Number(this.still());
    if (this.still()) {
      this.asleep = false;
      this.woke = this.blinked = this.winced = Infinity;
      this.squint = this.dazzled = 0;
      render.dazzle?.(0);
      this.show(this.closed());
      return;
    }
    // They fall shut while everything else has stopped already.
    this.fallen = this.asleep ? min(1, this.fallen + dt / FALLS) : 0;
    if (!clock.paused) {
      this.woke += dt;
      this.blinked += dt;
      this.winced += dt;
      this.lookIn -= dt;
      if (this.lookIn <= 0) {
        this.lookIn = LOOKS;
        this.dazzled = this.glare(services);
      }
      // Lids are quick to come down against the sun, and slow to trust it.
      // Coming out of a cave into the day does the same to them.
      const dazed = this.shaded() ? 0 : DAZED * (render.dazed ?? 0);
      const dazzled = Math.max(dazed, this.dazzled * (1 - COVERED * this.covered()));
      const rate = dazzled > this.squint ? 7 : 2.2;
      this.squint += (dazzled - this.squint) * (1 - exp(-rate * dt));
      render.dazzle?.(this.squint < 0.01 ? 0 : this.squint);
    }
    const t = this.blinked / BLINK;
    const blink = t < DOWN ? ramp(t, 0, DOWN) : 1 - ramp(t, DOWN, 1);
    this.show(
      max(
        ramp(this.fallen, 0, 1),
        1 - wakes(this.woke, this.startled),
        blink * this.blinks,
        winces(this.winced),
        SQUINT * this.squint,
        ramp(this.closed(), 0, 1),
      ),
    );
  }

  private show(shut: number): void {
    this.shut = shut < 0.004 ? 0 : shut;
    this.uniforms.shut.value = this.shut;
    if (this.warm > 0) this.warm--;
    this.mesh.visible = this.shut > 0 || this.warm > 0;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services?.render.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
    this.services = null;
  }
}

import { Color, DirectionalLight, HemisphereLight, MathUtils, Vector3 } from 'three';
import type { SkyService } from '../contracts';

const { clamp, lerp, smoothstep } = MathUtils;

/** Everything the hour decides, at one height of the sun. Heights are sines. */
interface Stop {
  readonly at: number;
  readonly horizon: Color;
  readonly zenith: Color;
  readonly sun: Color;
  readonly key: Color;
  readonly keyPower: number;
  readonly sky: Color;
  readonly ground: Color;
  readonly fillPower: number;
  /** Daylight that enters the water. */
  readonly sea: number;
}
type Row = readonly [
  at: number,
  horizon: number,
  zenith: number,
  sun: number,
  key: number,
  keyPower: number,
  sky: number,
  ground: number,
  fillPower: number,
  sea: number,
];
const stop = ([at, horizon, zenith, sun, key, keyPower, sky, ground, fillPower, sea]: Row) => ({
  at,
  horizon: new Color(horizon),
  zenith: new Color(zenith),
  sun: new Color(sun),
  key: new Color(key),
  keyPower,
  sky: new Color(sky),
  ground: new Color(ground),
  fillPower,
  sea,
});

// The sky studies, joined up. Both lists run from the dark to the light.
const night: Row = [
  -0.14, 0x2f3c55, 0x0b1026, 0x000000, 0xa8c0db, 0.62, 0x7385bd, 0x2b2f4c, 0.92, 0.3,
];
const day: Row = [
  0.44, 0xdfe8dd, 0x396884, 0xffe1b2, 0xffe2b6, 3.5, 0xe4f0ff, 0x837a76, 1.36, 1.06,
];
const noon: Row = [
  0.86, 0xdcebe8, 0x2f5f85, 0xfff0d2, 0xfff0d6, 3.45, 0xe6f3ff, 0x8a857c, 1.38, 1.12,
];
/** The light the landing was composed in, kept exactly: the dusk study, just under half way. */
const landing: Stop = {
  ...stop([0.184, 0, 0, 0, 0xffc088, 3.7, 0xe2edff, 0x796781, 1.34, 1]),
  horizon: new Color(0xdfe8dd).lerp(new Color(0xdc8779), 0.45),
  zenith: new Color(0x396884).lerp(new Color(0x393554), 0.45),
  sun: new Color(0xffe1b2).lerp(new Color(0xffa064), 0.45),
};
const morning: readonly Stop[] = [
  stop(night),
  stop([-0.055, 0x7a6884, 0x1c2852, 0xff9a70, 0xf2a88c, 0, 0x8790c4, 0x3b3a58, 0.92, 0.5]),
  stop([0.02, 0xf2b29b, 0x435078, 0xffc08c, 0xffb088, 1.5, 0xb9bbe0, 0x625672, 1.1, 0.8]),
  landing,
  stop(day),
  stop(noon),
];
const evening: readonly Stop[] = [
  stop(night),
  stop([-0.06, 0x7d506e, 0x1b2048, 0xff8a58, 0xf0977c, 0, 0x8686ba, 0x3a3352, 0.9, 0.46]),
  stop([0.025, 0xdc8d7c, 0x393a5c, 0xffa064, 0xffa470, 1.7, 0xb0abd6, 0x62526c, 1.08, 0.74]),
  stop([0.17, 0xe6b795, 0x3c5674, 0xffbd78, 0xffae6e, 3.4, 0xd9dcf6, 0x80667a, 1.26, 0.95]),
  stop(day),
  stop(noon),
];

/** At night, what light there is comes down from the thick of the stars. */
const STARLIGHT = new Vector3(-0.42, 0.86, 0.3).normalize();
/** Where the sun stands in the panorama. */
const DAWN = new Vector3(0.48, 0.2075, -1).normalize();
const SLATE = new Color(0.8, 0.94, 1.08);
/** What is left of a day with something in front of the sun: the light of the sky a long way off. */
const eclipsed = {
  horizon: new Color(0x4a4358),
  zenith: new Color(0x0d1330),
  key: new Color(0xaeb9dc),
  sky: new Color(0x66719f),
  ground: new Color(0x4a3a42),
};
/** With only a splinter of the sun left everything has the colour of tin. */
const TIN = new Color(0.93, 0.98, 1.05);
const luma = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Both ends of the day pass through the same heights. The sky turns one way about its pole. */
function climbing({ sun, pole }: SkyService): boolean {
  return pole[2] * sun[0] - pole[0] * sun[2] < 0;
}

/** What the renderer needs to know about the sky this frame. One object, rewritten in place. */
export class SkyLook {
  readonly horizon = new Color();
  readonly zenith = new Color();
  readonly sun = new Color();
  readonly sunDirection = new Vector3();
  readonly key = new Color();
  readonly keyDirection = new Vector3();
  keyPower = 0;
  readonly sky = new Color();
  readonly ground = new Color();
  fillPower = 0;
  sea = 1;
  /** How much of the sunlight comes as a beam: none at night or through thick cloud. */
  beam = 1;
  fog = 1;
  /** 0 by day, 1 when the stars are out. */
  dark = 0;
  /** How much of the panorama still fits the hour. */
  painted = 1;
  /** 1 with the sun on the horizon, when the two sides of the sky differ most. */
  low = 0;
  /** How much of the disc comes through the cloud. */
  disc = 1;
  /** 0 with the sun where it belongs, and 1 with another world right in front of it. */
  eclipse = 0;
  readonly cloudLit = new Color();
  readonly cloudShade = new Color();
  private readonly grey = new Color();

  /** `lift` from 0 to 1 is for players who want to see more in the dark than there is. */
  read(sky: SkyService, lift = 0): this {
    const [x, height, z] = sky.sun;
    const { cloud, front, gloom, mist, rain } = sky;
    this.sunDirection.set(x, height, z);
    const stops = climbing(sky) ? morning : evening;
    let index = 0;
    while (index < stops.length - 2 && height > (stops[index + 1]?.at ?? 1)) index++;
    const from = stops[index] ?? landing;
    const to = stops[index + 1] ?? from;
    const t = clamp((height - from.at) / Math.max(1e-6, to.at - from.at), 0, 1);
    this.horizon.lerpColors(from.horizon, to.horizon, t);
    this.zenith.lerpColors(from.zenith, to.zenith, t);
    this.sun.lerpColors(from.sun, to.sun, t);
    this.key.lerpColors(from.key, to.key, t);
    this.sky.lerpColors(from.sky, to.sky, t);
    this.ground.lerpColors(from.ground, to.ground, t);
    this.sea = lerp(from.sea, to.sea, t) * (1 - 0.42 * gloom);
    this.dark = 1 - smoothstep(height, -0.15, -0.045);
    this.low =
      smoothstep(height, -0.17, -0.05) * (1 - smoothstep(height, 0.03, 0.17)) * (1 - cloud * 0.7);

    // A low sun still has to reach over the terrain, so light a little steeper than the disc.
    if (height > -0.055) this.keyDirection.set(x, height + 0.361 * (1 - height), z).normalize();
    else this.keyDirection.copy(STARLIGHT);
    this.keyPower = lerp(from.keyPower, to.keyPower, t) * (1 - 0.2 * cloud * gloom - 0.72 * gloom);
    this.fillPower = lerp(from.fillPower, to.fillPower, t) * (1 - 0.42 * gloom + 0.12 * mist);

    // Cloud takes the colour out of the day before it takes the light.
    const cover = Math.max(smoothstep(cloud, 0.5, 1), gloom);
    for (const [colour, dim] of [
      [this.horizon, 0.74],
      [this.zenith, 0.74],
    ] as const) {
      const level = luma(colour);
      this.grey.copy(SLATE).multiplyScalar(level * (1 - dim * gloom));
      colour.lerp(this.grey, cover * (0.42 + 0.5 * gloom));
    }
    this.grey.copy(SLATE).multiplyScalar(luma(this.sky));
    this.sky.lerp(this.grey, 0.7 * gloom);
    this.zenith.lerp(this.horizon, 0.72 * mist + 0.24 * cover * (1 - mist));
    this.disc = (1 - smoothstep(cloud, 0.55, 0.95)) * (1 - 0.8 * mist);
    this.beam = this.disc * smoothstep(height, -0.01, 0.16) * (1 - 0.8 * gloom);
    // Mist is pale whatever the sun is doing, and a front darkens the air under it early.
    this.grey.copy(SLATE).multiplyScalar(luma(this.horizon));
    this.horizon.lerp(this.grey, 0.45 * mist).multiplyScalar(1 - 0.42 * front * (1 - gloom ** 3));
    this.fog = 1.08 * (1 + 0.08 * this.dark + 1.25 * mist + 0.85 * rain);

    this.cloudLit.copy(this.horizon).multiplyScalar(0.72);
    this.grey.copy(this.sun).multiplyScalar(0.42 * this.disc * smoothstep(height, -0.12, 0.2));
    this.cloudLit.add(this.grey);
    this.cloudShade
      .copy(this.zenith)
      .lerp(this.horizon, 0.5)
      .multiplyScalar(0.86 - 0.34 * gloom);
    this.eclipse = sky.eclipse ?? 0;
    if (this.eclipse > 0) this.dim(this.eclipse);
    if (lift > 0) {
      const dim = lift * Math.max(this.dark, 0.6 * gloom, 0.8 * this.eclipse);
      this.fillPower *= 1 + 1.1 * dim;
      for (const colour of [this.horizon, this.zenith]) colour.multiplyScalar(1 + 0.8 * dim);
    }
    this.painted =
      smoothstep(this.sunDirection.dot(DAWN), 0.8, 0.985) * (1 - gloom) * (1 - this.eclipse);
    return this;
  }

  /** Take away the light of a sun that is `gone`, from 0 to 1. First the colour goes, then the rest. */
  private dim(gone: number): void {
    const left = 1 - gone;
    const pale = smoothstep(gone, 0.12, 0.6);
    // The last of it goes much faster than all before it.
    const night = smoothstep(gone, 0.45, 1);
    for (const colour of [this.horizon, this.zenith, this.key, this.sky, this.ground]) {
      this.grey.copy(TIN).multiplyScalar(luma(colour));
      colour.lerp(this.grey, 0.42 * pale);
    }
    this.horizon.multiplyScalar(1 - 0.35 * gone).lerp(eclipsed.horizon, night);
    this.zenith.multiplyScalar(1 - 0.55 * gone).lerp(eclipsed.zenith, night);
    this.key.lerp(eclipsed.key, night);
    this.sky.lerp(eclipsed.sky, night);
    this.ground.lerp(eclipsed.ground, night);
    this.keyPower *= lerp(0.15, 1, left);
    this.fillPower *= lerp(0.82, 1, left);
    this.sea *= lerp(0.3, 1, left);
    this.beam *= left;
    this.cloudLit.lerp(eclipsed.horizon, night).multiplyScalar(1 - 0.3 * gone);
    this.cloudShade.lerp(eclipsed.zenith, 0.8 * night).multiplyScalar(1 - 0.3 * gone);
  }
}

/** The two lights of the open world. Rooms and cabins are lit by themselves. */
export function createDaylight() {
  const fill = new HemisphereLight(0xe2edff, 0x796781, 1.34);
  const key = new DirectionalLight(0xffc088, 3.7);
  key.position.set(0.48, 0.54, -1);
  return {
    fill,
    key,
    apply(look: SkyLook, flash: number) {
      fill.color.copy(look.sky);
      fill.groundColor.copy(look.ground);
      fill.intensity = look.fillPower * (1 + 1.1 * flash);
      key.color.copy(look.key);
      key.intensity = look.keyPower;
      key.position.copy(look.keyDirection);
    },
    dispose() {
      fill.dispose();
      key.dispose();
    },
  };
}

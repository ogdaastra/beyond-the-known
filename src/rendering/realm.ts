import { Color, MathUtils, Vector3, type Vector4 } from 'three';
import type { Realm, Vec3 } from '../contracts';
import type { SkyLook } from './daylight';
import { breathLight } from './local-weather';

const mist = new Color(0x66694f),
  high = new Color(0x25272f),
  gold = new Color(0xffe2a0),
  sage = new Color(0xa3b48c),
  floor = new Color(0x4c4236);
/** Metres at which the light from the middle has fallen to about three quarters. */
const REACH = 96;

/**
 * The light of a place that has never had a sky. It comes from one thing in the middle, whatever
 * the hour is outside, and swells and sinks with it.
 */
export class RealmLight {
  private readonly from = new Vector3();
  private age = 0;

  /** Hangs the light up where it is, for everything that is lit by it. */
  hang(from: Vector4, realm: Realm | null): void {
    if (realm) from.set(...realm.light.at, REACH);
    else from.set(0, 0, 0, 0);
  }

  apply(look: SkyLook, { light }: Realm, eye: Vec3, dt: number, still: boolean, breath = 0): void {
    this.age += dt;
    const swell = still
      ? 0
      : Math.max(0, Math.sin((this.age / light.beat) * Math.PI * 2)) ** 3 * light.swing;
    this.from.set(light.at[0] - eye[0], light.at[1] - eye[1], light.at[2] - eye[2]);
    const far = this.from.length();
    this.from.divideScalar(far || 1);
    // From close underneath it is overhead. Further off it still has to reach over the terraces.
    this.from.y = Math.max(this.from.y, 0.62);
    look.keyDirection.copy(this.from).normalize();
    look.sunDirection.copy(look.keyDirection);
    const near = 1 - MathUtils.smoothstep(far, 40, 230);
    const strength = light.power * (1 + 0.16 * swell);
    look.key.copy(gold);
    look.keyPower = strength * 1.9;
    look.sky.copy(sage);
    look.ground.copy(floor);
    look.fillPower = strength * (2.3 + 0.2 * swell);
    look.horizon.copy(mist).multiplyScalar(strength * (0.5 + 0.42 * near + 0.05 * swell));
    look.zenith.copy(high).multiplyScalar(strength);
    look.sun.copy(gold);
    look.cloudLit.copy(look.horizon);
    look.cloudShade.copy(look.zenith);
    look.sea = 0.85 * strength;
    // The air low down is the thickest, and this is a long way down. Mist, and still a far wall.
    look.fog = 0.42;
    look.beam = 0;
    look.disc = 0;
    look.dark = 0;
    look.low = 0;
    look.painted = 0;
    breathLight(look, breath);
  }
}

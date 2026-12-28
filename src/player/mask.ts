import {
  Group,
  Matrix4,
  Mesh,
  MeshPhongMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Color,
} from 'three';
import type { Vec3, WorldService } from '../contracts';
import { GLASS, maskHose, maskLens, maskShell, PORT, RIM } from './mask-model';
import { DOFF, doff, DON, don, type MaskJob } from './mask-moves';
import { Vapour } from './mask-vapour';
import { blank, readTrack, TURN, type Pose } from './pose';
import { clamp, hump, ramp, smooth } from './springs';

/** What decides whether somebody wants their mask on. */
export interface Shore {
  /** Their eyes are under water. */
  readonly under: boolean;
  readonly swims: boolean;
  /** Metres of water over their feet. */
  readonly depth: number;
  /** They are about to go under, by the way that they fall. */
  readonly soon: boolean;
  /** At the controls of something, where there is nothing over their eyes. */
  readonly aboard: boolean;
  /** Both hands have nothing to do. */
  readonly free: boolean;
  /** The hands are wanted for something else, and what they do has to be over soon. */
  readonly pressed: boolean;
  /** They want to look at their wrist, for which the left hand has to be empty. */
  readonly called: boolean;
  readonly still: boolean;
}

export type MaskCue =
  'mask_wipe' | 'mask_unlock' | 'mask_clips' | 'mask_off' | 'mask_on' | 'mask_lock';
export type MaskPhase = 'off' | 'don' | 'on' | 'wipe' | 'doff';

/** Metres of water that somebody can swim in, and in which it may come off again. */
const DEEP = 0.85;
const SHOAL = 0.4;
/** Seconds out of the water before a hand goes to the glass, and from then on to the hose. */
const STREAMS = 1.5;
const LOOKS = 0.55;
/** Seconds for which it is only there and then not, for those who want nothing to move. */
const FADES = 0.6;
const REST = 2.6;
/** How much faster it goes when a hand is wanted elsewhere, or the left one is. */
const HURRY = 1.7;
const HASTE = 3.4;
/** Seconds into taking it off at which the left hand comes to it. */
const WAITS = 1.3;

/** Seconds ahead at which a fall is looked at. */
const AHEAD = 0.45;

/**
 * Whether a fall or a jump is about to take their eyes into water that is deep enough to swim in.
 * A hop on the shore or into the shallows is not that.
 */
export function diving(
  eye: Vec3,
  speed: Vec3,
  world: Pick<WorldService, 'sampleWater' | 'heightAt'>,
): boolean {
  const [x, y, z] = eye;
  const [vx, vy, vz] = speed;
  if (vy >= -1) return false;
  const there: Vec3 = [x + vx * AHEAD, y + vy * AHEAD - 4.9 * AHEAD * AHEAD, z + vz * AHEAD];
  const water = world.sampleWater(there);
  if (water.depth <= 0) return false;
  const surface = water.surfaceY ?? there[1] + water.depth;
  // Water that stands higher than their eyes is on the other side of a floor or of a wall. They
  // hop about in a dry room under the sea.
  if (surface > y) return false;
  const ground = world.heightAt(there[0], there[2], y);
  return ground === null || surface - ground >= DEEP;
}

/** When the mask goes on, when it is wiped, and when it comes off. */
export class Wearing {
  phase: MaskPhase = 'off';
  /** Seconds since that began. It begins a little below 0 if a hand has to be emptied first. */
  time = 0;
  /** How much of it is there to be seen, from 0 to 1. */
  shown = 0;
  private ashore = 0;
  private wiped = false;
  private rested = 0;

  constructor(private readonly say: (cue: MaskCue) => void = () => undefined) {}

  /** Wherever they are now, they have been there for a while. */
  settle(on: boolean): void {
    this.go(on ? 'on' : 'off');
    this.shown = Number(on);
    this.wiped = false;
  }

  /** The hand cannot come. It is wiped another time. */
  skip(): void {
    this.go('on');
    this.wiped = false;
  }
  private go(phase: MaskPhase, time = 0): void {
    this.phase = phase;
    this.time = time;
    this.ashore = this.rested = 0;
  }
  private passes(moment: number, before: number): boolean {
    return before < moment && this.time >= moment;
  }

  update(dt: number, shore: Shore): void {
    if (dt <= 0) return;
    const { under, swims, depth, soon, aboard, free, pressed, called, still } = shore;
    if (aboard) {
      this.shown = Math.max(0, this.shown - dt / 0.25);
      if (this.phase !== 'off' && this.shown <= 0) this.settle(false);
      return;
    }
    const wanted = under || swims || soon;
    if (still) {
      this.plain(dt, wanted, depth);
      return;
    }
    if (this.phase !== 'off') this.shown = Math.min(1, this.shown + dt / 0.12);
    const before = this.time;
    switch (this.phase) {
      case 'off':
        this.shown = 0;
        if (!wanted) return;
        if (called) {
          this.go('on');
          return;
        }
        // Nobody opens their eyes under water first, and looks for their mask then.
        this.go('don', under ? DON.near : 0);
        this.shown = under ? 0 : 1;
        return;
      case 'don':
        this.time += dt * (called ? HASTE : under ? HURRY : 1);
        if (this.passes(DON.seals, before)) this.say('mask_on');
        if (this.time >= don.long) this.go('on');
        this.wiped = false;
        return;
      case 'on': {
        if (wanted || depth > SHOAL) {
          this.ashore = 0;
          if (under) this.wiped = false;
          return;
        }
        this.ashore += dt;
        this.rested = free ? this.rested + dt : 0;
        if (this.ashore < (this.wiped ? LOOKS : STREAMS) || this.rested < 0.15) return;
        if (this.wiped) this.go('doff', -0.2);
        else {
          this.wiped = true;
          this.go('wipe');
        }
        return;
      }
      case 'wipe':
        this.time += dt;
        if (this.passes(0.2, before)) this.say('mask_wipe');
        if (under) this.wiped = false;
        if (this.time >= 1.75 || wanted) this.go('on');
        return;
      case 'doff': {
        const loose = this.time >= DOFF.breaks;
        if (wanted) {
          // Back over the eyes from wherever it has got to.
          if (loose) this.go('don', this.time < 2.6 ? DON.near : 0.1);
          else {
            if (this.time >= DOFF.click) this.say('mask_lock');
            this.go('on');
          }
          this.wiped = false;
          return;
        }
        if ((pressed || called) && this.time < DOFF.click) {
          this.go('on');
          return;
        }
        this.time += dt * (called ? HASTE : pressed ? HURRY : 1);
        // The hose is off. The rest takes both hands, and one of them is not here yet.
        if (called && before < WAITS + 0.2)
          this.time = Math.min(this.time, Math.max(before, WAITS));
        if (this.passes(DOFF.click, before)) this.say('mask_unlock');
        if (this.passes(DOFF.clips, before)) this.say('mask_clips');
        if (this.passes(DOFF.breaks, before)) this.say('mask_off');
        if (this.time >= doff.long) this.go('off');
      }
    }
  }

  /** The same without anything that moves. */
  private plain(dt: number, wanted: boolean, depth: number): void {
    if (this.phase === 'don' || this.phase === 'wipe' || this.phase === 'doff') this.go('on');
    if (wanted) {
      this.phase = 'on';
      this.ashore = 0;
    } else if (this.phase === 'on' && depth <= SHOAL) {
      const before = this.ashore;
      this.ashore += dt;
      if (before < REST && this.ashore >= REST) this.say('mask_unlock');
    }
    const on = this.phase === 'on' && this.ashore < REST;
    this.shown = clamp(this.shown + (on ? dt / 0.3 : -dt / FADES), 0, 1);
    if (this.shown <= 0 && !on) this.phase = 'off';
  }
}

/** What the hands have to know while they are at work on it. */
export interface MaskHandling {
  /** The jobs of both hands, left first, or null for one that has none. */
  readonly job: MaskJob | null;
  readonly time: number;
  /** From the mask to what the eyes see, and the way back. */
  readonly there: Matrix4;
  readonly turn: Quaternion;
  readonly back: Matrix4;
  readonly home: Quaternion;
}

/** Between the eyes and the glass, where it turns about. */
const MIDDLE = new Vector3(0, 0, -GLASS.away);
/** Shape of the picture that the window is made for. Others stretch it. */
const WIDE = 16 / 9;
const LENS = Math.tan((29 * Math.PI) / 180);

/** The mask that they wear under water, from behind it. */
export class Mask {
  readonly root = new Group();
  readonly lens: Mesh;
  readonly wearing: Wearing;
  private readonly body = new Group();
  private readonly shell: Mesh<BufferGeometry, MeshPhongMaterial>;
  private readonly hose: Mesh<BufferGeometry, MeshPhongMaterial>;
  private readonly near = { value: 1 };
  /** The same for the hose, which comes into focus as soon as it is off. */
  private readonly held = { value: 1 };
  private readonly shade = { value: 1 };
  /** From what the eyes see to the space of the mask. */
  private readonly inwards = { value: new Matrix4() };
  private readonly now = blank();
  private readonly hung = blank();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  /** What is left of a jump from one movement into another. */
  private readonly slip = { at: new Vector3(), turn: new Quaternion(), from: blank(), left: 0 };
  private last: MaskPhase = 'off';
  private readonly handling = {
    job: null as MaskJob | null,
    time: 0,
    there: new Matrix4(),
    turn: this.turn,
    back: new Matrix4(),
    home: new Quaternion(),
  } satisfies MaskHandling;
  /** How much of it is still over their eyes, from 0 to 1. */
  worn = 0;
  /** How far they bow their head out of it, from 0 to 1. */
  bow = 0;
  /** The picture is from their own eyes. */
  seen = true;

  private readonly vapour = new Vapour();

  constructor(
    say: (cue: MaskCue) => void,
    /** What falls on it from above. */
    light: () => Color | undefined = () => undefined,
  ) {
    this.wearing = new Wearing((cue) => {
      if (cue === 'mask_unlock' && this.wearing.phase === 'doff') this.vapour.burst(light());
      say(cue);
    });
    this.shell = new Mesh(maskShell(), this.material(this.near));
    this.shell.name = 'mask-shell';
    this.hose = new Mesh(maskHose(), this.material(this.held));
    this.hose.name = 'mask-hose';
    this.lens = new Mesh(maskLens(), this.shell.material);
    this.lens.name = 'mask-lens';
    this.lens.visible = false;
    this.shell.renderOrder = this.hose.renderOrder = 40;
    // The rim lies nearer to the eyes than the glass, and its soft edge goes over what is on that.
    this.lens.renderOrder = 39;
    this.body.add(this.shell, this.lens, this.hose);
    for (const one of this.body.children) one.frustumCulled = false;
    this.root.name = 'dive-mask';
    this.root.add(this.body, this.vapour.points);
    this.root.visible = false;
  }

  /** Close to the eyes nothing has a sharp edge. The rim comes into focus on its way out. */
  private material(near: { value: number }): MeshPhongMaterial {
    const material = new MeshPhongMaterial({
      vertexColors: true,
      // What comes in through the window lights up the inside a little.
      emissive: 0x0c1318,
      specular: 0x3c4a50,
      shininess: 34,
      transparent: true,
    });
    const half = GLASS.half.map((n) => n.toFixed(5)).join(', ');
    material.onBeforeCompile = (shader) => {
      const { shade, inwards } = this;
      Object.assign(shader.uniforms, { near, shade, inwards });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform mat4 inwards;
          varying vec3 inMask;`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          inMask = (inwards * mvPosition).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float near, shade;
          uniform mat4 inwards;
          varying vec3 inMask;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Where on the pane it is seen, and how many millimetres outside the window that is.
          vec3 eye = inwards[3].xyz;
          vec3 way = inMask - eye;
          vec2 off = abs(eye.xy + way.xy * (${(-GLASS.away).toFixed(4)} - eye.z) / way.z) / vec2(${half});
          float rim = (pow(pow(off.x, 4.4) + pow(off.y, 4.4), 1.0 / 4.4) - 1.0) * ${RIM.size.toFixed(1)};
          float blur = smoothstep(${RIM.soft.map((n) => n.toFixed(1)).join(', ')}, rim);
          diffuseColor.a = shade * mix(1.0, blur * blur, near);
          diffuseColor.rgb *= mix(1.0, 0.5, near);`,
        );
    };
    return material;
  }

  /** The window, for whatever is on the glass. */
  get pane(): { readonly mesh: Mesh; readonly aspect: number; readonly worn: number } {
    const { lens, worn, body } = this;
    return { mesh: lens, aspect: (body.scale.x * GLASS.half[0]) / GLASS.half[1], worn };
  }
  /** What the hands do about it now, or null while they have nothing to do with it. */
  get work(): MaskHandling | null {
    return this.handling.job ? this.handling : null;
  }
  get phase(): MaskPhase {
    return this.wearing.phase;
  }

  update(dt: number, shore: Shore, aspect: number): void {
    const { wearing, handling, now, hung, slip, at, turn, body, root } = this;
    wearing.update(dt, shore);
    const { phase, shown } = wearing;
    this.vapour.update(dt);
    const time = Math.max(0, wearing.time);
    const job = phase === 'don' ? don : phase === 'doff' ? doff : null;
    handling.job = job;
    handling.time = wearing.time;
    root.visible = this.seen && phase !== 'off' && shown > 0;
    this.bow = phase === 'doff' ? hump(time, 1.66, 1.98, 2.7) : 0;

    slip.from.set(now);
    if (job) {
      readTrack(job.mask, time, now, now);
      readTrack(job.hose, time, hung, hung);
    } else {
      now.fill(0);
      now[TURN + 3] = 1;
      hung.set(now);
    }
    if (phase !== this.last) {
      // Going on from where it was, and not from where the new movement begins.
      if (this.last !== 'off' && root.visible && !shore.still) this.keep(slip.from);
      else slip.left = 0;
      this.last = phase;
    }
    slip.left = Math.max(0, slip.left - dt / 0.34);
    const left = smooth(slip.left);
    at.fromArray(now).addScaledVector(slip.at, left);
    turn.fromArray(now, TURN).premultiply(TURNED.identity().slerp(slip.turn, left));
    // Close to the eyes it is as wide as the picture, and further out it is as wide as a mask.
    this.worn = shown * (1 - ramp(-at.z, 0.004, 0.075));
    const high = GLASS.away * LENS;
    const fit = clamp((high * aspect) / (high * WIDE), 0.5, 1.9);
    const wide = 1 + (fit - 1) * (1 - ramp(-at.z, 0, 0.12));
    this.near.value = 1 - ramp(-at.z, 0.01, 0.12);
    this.held.value = this.near.value * (1 - ramp(HUNG.fromArray(hung).length(), 0.005, 0.05));
    this.shade.value = shown;
    // It turns about its own middle, and not about the eyes.
    body.position.copy(MIDDLE).add(at);
    body.quaternion.copy(turn);
    body.scale.set(wide, 1, 1);
    for (const one of body.children) one.position.set(0, 0, GLASS.away);
    // The hose turns about the end that goes into the mask.
    const { quaternion, position } = this.hose;
    quaternion.fromArray(hung, TURN);
    position.add(HUNG.fromArray(hung)).add(HUNG.fromArray(PORT.at));
    position.sub(HUNG.fromArray(PORT.at).applyQuaternion(quaternion));
    this.hose.visible = !(phase === 'doff' && time > 1.36);
    body.updateMatrix();
    handling.there.copy(body.matrix).multiply(MIDDLE_BACK);
    handling.back.copy(handling.there).invert();
    this.inwards.value.copy(handling.back);
    handling.home.copy(turn).invert();
  }

  private keep(from: Pose): void {
    const { slip, now } = this;
    slip.left = 1;
    slip.at.set(
      (from[0] ?? 0) - (now[0] ?? 0),
      (from[1] ?? 0) - (now[1] ?? 0),
      (from[2] ?? 0) - (now[2] ?? 0),
    );
    slip.turn.fromArray(now, TURN).invert().premultiply(this.turn.fromArray(from, TURN));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const one of [this.shell, this.hose, this.lens]) one.geometry.dispose();
    this.shell.material.dispose();
    this.hose.material.dispose();
    this.vapour.dispose();
  }
}
const TURNED = new Quaternion();
const HUNG = new Vector3();
const MIDDLE_BACK = new Matrix4().makeTranslation(0, 0, GLASS.away);

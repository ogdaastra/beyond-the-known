import { Group, Matrix4, Mesh, Quaternion, Vector3, type Color, type Material } from 'three';
import type { Shower, ShowerHead } from '../contracts';
import type { Arm } from './arm';
import { CUFF, ELBOW, FORE, HAND, PALM } from './arm-model';
import type { Hands } from './hands';
import { Hose } from './hose';
import { rinsing, type Rinsing } from './rinse-moves';
import { RinseWater } from './rinse-water';
import { clamp, mix, ramp } from './springs';
import { charts, turnOf, type Limb } from './suit-marks';
import type { SuitWear } from './suit-wear';

/** Metres from the hook at which they let go of it. */
const LETS_GO = 1.9;
/** Metres beside an arm where the water goes past it. */
const MISSES = 0.12;
/** Seconds between two looks at what has come off. */
const TICK = 0.1;
/** Seconds for somebody who sees no movements. */
const AT_ONCE = 1;

/** What the hands can do just now. */
export interface Bath {
  readonly dt: number;
  readonly still: boolean;
  /** Neither hand is needed for anything else. */
  readonly free: boolean;
  readonly eye: Vector3;
  /** Straight up, as they see it. */
  readonly up: Vector3;
  readonly light: Color | undefined;
  /** From a point in the world to where it shows beside the hands. */
  readonly toView: (point: Vector3, out: Vector3) => Vector3;
}

/**
 * A suit is rinsed at home, by hand: the shower comes off its hook, goes along one arm and then the
 * other, and hangs there again. Only where the water hits does anything come off.
 */
export class Rinse {
  private readonly moves: Rinsing;
  private readonly head = new Group();
  private readonly hose: Hose;
  private readonly water = new RinseWater();
  /** What belongs among the hands. */
  readonly among = new Group();
  private at: Shower | null = null;
  private holder: 0 | 1 | null = null;
  private cues = 0;
  private due = 0;
  private quick = 0;
  /** How much silt runs off with the water. */
  private dirt = 0;
  private readonly nozzle = new Vector3();
  private readonly way = new Vector3();
  private readonly hit = new Vector3();
  private readonly before = new Vector3();
  private readonly drift = new Vector3();
  private readonly spot = new Vector3();
  private readonly butt = new Vector3();
  private readonly out = new Vector3();
  private readonly outlet = new Vector3();
  private readonly home = new Vector3();
  private readonly joint = new Matrix4();
  private readonly turn = new Quaternion();

  constructor(
    private readonly hands: Hands,
    private readonly wears: SuitWear,
    private readonly shower: ShowerHead,
    material: Material,
    private readonly sound: (cue: string) => void,
  ) {
    this.moves = rinsing(shower);
    this.head.name = 'rinse-head';
    this.head.add(new Mesh(shower.shape, material));
    this.hose = new Hose(material);
    this.among.name = 'rinse';
    this.among.add(this.hose.mesh, this.water.mesh);
    // It is there from the start, so that what it is made of gets ready with everything else.
    this.head.visible = false;
    this.among.add(this.head);
  }

  /** They have the shower in their hands, or are about to. */
  get busy(): boolean {
    return !!this.at;
  }
  /** Which one is off its hook, or null. */
  get off(): Shower | null {
    return this.holder === null ? null : this.at;
  }
  /** How far the head goes down to look at what is being rinsed, in radians. */
  tilt = 0;

  /** Take that one off its hook. Says whether they do. */
  take(at: Shower, still: boolean, free: boolean): boolean {
    if (this.at || (!still && !free)) return false;
    this.at = at;
    this.cues = this.due = this.dirt = 0;
    this.holder = null;
    if (still) {
      this.quick = AT_ONCE;
      this.sound('rinse_on');
    } else {
      this.quick = 0;
      this.hands.perform(this.moves.gesture, 1);
    }
    return true;
  }

  forget(): void {
    this.at = this.holder = null;
    this.quick = this.tilt = 0;
    this.head.visible = this.hose.mesh.visible = false;
    this.water.off();
  }

  update(bath: Bath): void {
    const { at, hands, moves, water, wears } = this;
    const { dt, eye, light } = bath;
    if (!at) {
      this.tilt *= Math.exp(-6 * dt);
      water.update(dt, null);
      return;
    }
    if (this.quick > 0) {
      this.quick -= dt;
      for (const [limb, { from, to }] of Object.entries(charts))
        wears.rinse(limb as Limb, (from + to) / 2, to - from, Math.min(1, dt * 4));
      if (this.quick <= 0) this.at = null;
      return;
    }
    const doing = hands.does(moves.gesture) && bath.free && at.works();
    const far = this.home.fromArray(at.hook).distanceTo(eye);
    const time = hands.job?.time ?? Infinity;
    if (!doing || far > LETS_GO || time >= moves.long) {
      // Whoever goes away with it has it pulled out of their hand, and it swings back to its hook.
      if (doing) hands.drop();
      if (this.holder !== null) this.sound('rinse_take');
      if (water.running) this.sound('rinse_off');
      this.forget();
      return;
    }
    for (let next = moves.cues[this.cues]; next && next[0] <= time;) {
      this.sound(next[1]);
      next = moves.cues[++this.cues];
    }
    const [right, left, gone] = moves.has;
    this.give(time < right || time >= gone ? null : time < left ? 1 : 0);
    this.tilt +=
      (-0.42 * ramp(time, 5.9, 6.5) * (1 - ramp(time, 6.9, 7.6)) - this.tilt) * Math.min(1, 6 * dt);
    if (this.holder === null) {
      water.update(dt, null);
      return;
    }
    this.hang(at, bath);
    const [begins, ends] = moves.runs;
    if (time >= begins && time < ends) {
      if (!water.running) water.on();
    } else if (water.running) water.off();
    this.pour(time, dt, light);
  }

  /** It goes into that hand, the way that it is held, or is gone. */
  private give(hand: 0 | 1 | null): void {
    if (hand === this.holder) return;
    this.holder = hand;
    const { head, moves, hands, hose, among } = this;
    head.visible = hose.mesh.visible = hand !== null;
    if (hand === null) {
      among.add(head);
      return;
    }
    const { at, turn, base } = moves.grip;
    head.position.copy(at);
    head.quaternion.copy(turn).multiply(base);
    if (hand) {
      head.position.x *= -1;
      const { x, y, z, w } = head.quaternion;
      head.quaternion.set(x, -y, -z, w);
    }
    hands.arms[hand].model.palm.add(head);
  }

  /** From something on the head to where that is among the hands. */
  private among_(point: Vector3): Vector3 {
    return this.among.worldToLocal(this.head.localToWorld(point));
  }

  /** The hose, from the hand to the wall. */
  private hang(at: Shower, { up, toView }: Bath): void {
    const { head, among, hose, butt, out, outlet, nozzle, way, shower, spot } = this;
    head.updateWorldMatrix(true, false);
    among.updateWorldMatrix(true, false);
    this.among_(butt.set(0, 0.004, 0));
    this.among_(out.set(0, -1, 0))
      .sub(butt)
      .normalize();
    toView(spot.fromArray(at.outlet), outlet);
    hose.hang(butt, out, outlet, up);
    this.among_(nozzle.fromArray(shower.nozzle));
    this.among_(way.fromArray(shower.jet).add(spot.fromArray(shower.nozzle)))
      .sub(nozzle)
      .normalize();
  }

  /** A place in the middle of that arm, `along` it, as the hands see it. */
  private inside({ model }: Arm, along: number, out: Vector3): Vector3 {
    const hand = along < PALM;
    const bone = model.bones[hand ? HAND : along < PALM + FORE ? CUFF : ELBOW];
    out.set(0, 0, along - PALM - (along < PALM + FORE ? 0 : FORE));
    return bone ? this.among.worldToLocal(bone.localToWorld(out)) : out;
  }

  /** Where the water goes, and what it takes along. */
  private pour(time: number, dt: number, light: Color | undefined): void {
    const { moves, hands, wears, nozzle, way, hit, before, drift, spot, water, joint, turn } = this;
    const spell = moves.spells.find(({ from, to }) => time >= from && time < to);
    const arm =
      spell && spell.part !== 'body' ? hands.arms[spell.part === 'left-arm' ? 0 : 1] : null;
    let [far, along, off] = [0.34, 0, MISSES];
    if (arm) {
      arm.root.updateWorldMatrix(true, true);
      for (let z = -0.17; z < 0.4; z += 0.015) {
        this.inside(arm, z, spot).sub(nozzle);
        const ahead = spot.dot(way);
        const aside = spot.addScaledVector(way, -ahead).length();
        if (ahead < 0.02 || aside >= off) continue;
        [far, along, off] = [ahead, z, aside];
      }
      // It is stopped by the sleeve, and not by the bone.
      if (off < MISSES) far = Math.max(0.03, far - (along < 0.03 ? 0.02 : 0.036));
    }
    hit.copy(nozzle).addScaledVector(way, far);
    drift.subVectors(hit, before).divideScalar(Math.max(1e-3, dt));
    if (drift.length() > 3) drift.set(0, 0, 0);
    before.copy(hit);
    this.dirt *= Math.exp(-2.2 * dt);
    this.due += dt;
    if (water.running && this.due >= TICK) {
      const step = this.due;
      this.due = 0;
      let much = 0;
      if (arm && spell && off < MISSES) {
        const limb = spell.part as Limb;
        // The side of it that the water comes from.
        const bone = arm.model.bones[along < PALM ? HAND : CUFF];
        if (bone) {
          joint.multiplyMatrices(joint.copy(this.among.matrixWorld).invert(), bone.matrixWorld);
          turn.setFromRotationMatrix(joint).invert();
        }
        spot.copy(way).negate().applyQuaternion(turn);
        const side = turnOf(spot.x * -arm.side, spot.y);
        much = wears.rinse(limb, along, 0.085, Math.min(1, step * 6.5), side);
        // What runs along it takes the rest, and most of that towards the end.
        const late = ramp(time, mix(spell.from, spell.to, 0.55), spell.to);
        much += 0.6 * wears.rinse(limb, along + 0.12, 0.4, Math.min(1, step * (0.35 + 3 * late)));
      } else if (spell?.part === 'body') {
        const down = clamp((time - spell.from) / (spell.to - spell.from), 0, 1);
        much = wears.rinse('trunk', mix(-0.25, -0.9, down), 0.3, Math.min(1, step * 9));
        for (const limb of ['left-leg', 'right-leg'] as const)
          much += 0.5 * wears.rinse(limb, mix(0, -0.9, down), 0.42, Math.min(1, step * 9));
        // It runs down from their shoulders as well.
        for (const limb of ['left-arm', 'right-arm'] as const)
          much += 0.3 * wears.rinse(limb, mix(0.8, 0.4, down), 0.3, Math.min(1, step * 9));
      }
      this.dirt = Math.min(1, Math.max(this.dirt, much * 9));
    }
    const { earth } = wears.marks;
    water.update(dt, { nozzle, way, far, drift, light, mud: earth, dirt: this.dirt });
  }

  dispose(): void {
    this.forget();
    this.head.removeFromParent();
    this.among.removeFromParent();
    this.hose.dispose();
    this.water.dispose();
  }
}

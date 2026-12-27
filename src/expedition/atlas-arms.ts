import {
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import type { Atlas, Limb } from './atlas';
import type { Vessel } from './fleet';
import { blockOf } from './great-seams';
import type { Prize } from './prize';
import { crack, cracksAt, rockRing } from './rock-rings';

type Triple = [number, number, number];
type Finder = (eye: Vector3, look: Vector3, metres: number) => (Prize & { off: number }) | null;

/** What the arms need from the suit that they hang on. */
interface Shoulders {
  cue(name: string, at: Vec3 | null): void;
  /** Whatever the claw has let go of over the basket is in the hold from now on. */
  stow(vessel: Vessel): void;
}
interface Load {
  /** On its way to it, over the shoulder with it, and falling into the basket. */
  phase: 'reach' | 'swing' | 'drop';
  /** Something that lies loose. A block that was cut free has no prize any more. */
  readonly prize: Prize | null;
  readonly big: boolean;
  /** Seconds in this phase. */
  age: number;
  /** Where it lies in the world. */
  readonly at: Vector3;
  /** Where the claw took it, in the suit's own frame. */
  readonly from: Vector3;
}

/** Metres from the pilot's eye at which something can still be asked for. */
const SIGHT = 6;
/**
 * Metres over the ground from its middle to its work: where it stops, the least that it comes down
 * to for something that lies low, and how much further off it has to be before it walks again.
 */
const [NEAR, NEAREST, SLACK] = [2.45, 1.6, 0.5];
/** A pilot who looks for ten seconds at what cannot be reached is not kept there for ever. */
const PATIENCE = 6;
/** How long one piece takes, next to somebody with the right tool in their hands. In seconds. */
const HASTE = 0.4;
const LEAST = 0.7;
/** The cutter leans in once for as long as its sound lasts. */
const TURN = 1.2;
/** Seconds from the rock over the shoulder: a small thing, and a great block. */
const [QUICK, HEAVY] = [1.25, 1.9];
const FALL = 0.32;
/** Seconds after which the claw closes on a block even if it does not lie quite within reach. */
const SNATCH = 1.7;
/** The way of the claw in the suit's own frame: out past the shoulder, over it, and the basket. */
const OVER = new Vector3(-2.25, 5.1, -0.9);
const INTO = new Vector3(-1.02, 3.72, 1.3);
const IN = new Vector3(-0.35, 2.85, 1.42);

const smooth = (t: number) => t * t * (3 - 2 * t);
const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
const q = new Quaternion();

/**
 * What the pilot does with the arms of an Atlas. The right one cuts whatever is looked at, and the
 * left one takes what comes loose, swings it over its shoulder and lets it fall into the basket.
 */
export class AtlasArms {
  /** The points in the world that both arms are sent to, or null. */
  work: Triple | null = null;
  grasp: Triple | null = null;
  /** How hard the cutter runs, from 0 to 1. */
  working = 0;
  /** The way to go to get within reach, in the world and no longer than 1, or null. */
  readonly lead = new Vector3();
  leads = false;
  /** How near it wants to be to its work, and the seconds for which that was not near enough. */
  private near = NEAR;
  private short = 0;

  private target: Prize | null = null;
  /** Pieces left in it, and the share of the next one that is cut. */
  private left = 0;
  private share = 0;
  private bitten = '';
  /** It stays on what it began, wherever the pilot's eye goes as the suit bends down to it. */
  private kept = false;
  private load: Load | null = null;
  private heard = 0;
  private readonly tool: Triple = [0, 0, 0];
  private readonly hand: Triple = [0, 0, 0];
  private readonly point = new Vector3();
  private readonly block: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly shapes = new Map<string, BufferGeometry>();

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly finders: readonly Finder[],
    private readonly suit: Shoulders,
  ) {
    this.block = new Mesh(
      this.shape('rock'),
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }),
    );
    this.block.name = 'atlas-block';
    this.block.visible = false;
    render.add(this.block, 'world');
  }

  /** Something is in the claw. */
  get holding(): boolean {
    return !!this.load && this.load.phase !== 'reach';
  }
  /** What the pilot's eyes should stay on, or null. */
  get gaze(): Vector3 | null {
    return this.kept ? this.point : null;
  }

  // -------------------------------------------------------------------------- What is in front

  /** Finds what the pilot looks at. `clear` says whether nothing stands between two points. */
  look(
    eye: Vector3,
    way: Vector3,
    suit: Atlas,
    clear: (from: Vector3, to: Vector3, slack: number) => boolean,
  ): void {
    if (this.kept) return;
    this.target = null;
    if (suit.mode !== 'stand' && suit.mode !== 'walk') return;
    let best = Infinity;
    for (const find of this.finders) {
      const found = find(eye, way, SIGHT);
      if (!found || found.off >= best) continue;
      found.at(0, suit.shoulder(1, a), b);
      if (!clear(eye, b, found.size + 0.7)) continue;
      best = found.off;
      this.target = found;
      this.point.copy(b);
    }
    if (!this.target) return;
    this.left = this.target.left;
    if (this.bitten === this.target.key) return;
    this.bitten = this.target.key;
    this.share = 0;
  }

  /** Why what is in front cannot be had, or null. */
  private blocked({ shut, yields }: Prize, vessel: Vessel, powered: boolean): string | null {
    if (shut) return shut;
    if (!powered) return 'the cell is flat';
    return vessel.cargo.fits([...vessel.claw, ...yields]) ? null : 'the hold is full';
  }
  /** What the arms would do now, for the line under the view. */
  job(vessel: Vessel, powered: boolean): { text: string; blocked: boolean } | null {
    const { target, left } = this;
    if (!target || (this.load?.prize && this.kept)) return null;
    const why = this.blocked(target, vessel, powered);
    if (why) return { text: `${target.name} · ${why}`, blocked: true };
    const more = left > 1 ? ` · ${String(left)} left` : '';
    return { text: `${target.loose ? 'Lift' : 'Cut'} ${target.name}${more}`, blocked: false };
  }

  // -------------------------------------------------------------------------------- The work

  /** The key was pressed. A loose thing needs no more than that. */
  tap(vessel: Vessel, powered: boolean): void {
    const { target } = this;
    if (!target?.loose || this.load) {
      if (target && this.blocked(target, vessel, powered)) this.suit.cue('denied', null);
      return;
    }
    if (this.blocked(target, vessel, powered)) {
      this.suit.cue('denied', null);
      return;
    }
    this.load = {
      ...{ phase: 'reach', prize: target, big: false, age: 0 },
      ...{ at: this.point.clone(), from: new Vector3() },
    };
    this.kept = true;
    this.suit.cue('atlas_servo', null);
  }

  /** One step with somebody in the seat. `held` is the key, for as long as it is down. */
  step(dt: number, vessel: Vessel, suit: Atlas, held: boolean, powered: boolean): void {
    this.work = this.grasp = null;
    this.working = 0;
    this.heard -= dt;
    const grounded = suit.mode === 'stand' || suit.mode === 'walk';
    const { target } = this;
    const cuts =
      held && grounded && !!target && !target.loose && !this.blocked(target, vessel, powered);
    if (cuts) this.cut(dt, vessel, suit, target);
    else if (!this.load?.prize) this.idle();
    if (this.load) this.carry(dt, vessel, suit, this.load, grounded && powered);
  }

  /** The key is up again. */
  private idle(): void {
    this.kept = this.leads = false;
    this.near = NEAR;
    this.short = 0;
  }

  private cut(dt: number, vessel: Vessel, suit: Atlas, target: Prize): void {
    if (!this.kept) this.suit.cue('atlas_servo', null);
    this.kept = true;
    target.at(this.share, suit.shoulder(1, a), this.point);
    this.point.toArray(this.tool);
    this.work = this.tool;
    const arm = suit.arms[1];
    this.approach(dt, suit, arm);
    const bites = arm.task === 'work' && arm.press > 0.5;
    this.working = 0.35;
    if (this.share < 1 && bites) {
      const seconds = target.great ? target.seconds : Math.max(LEAST, target.seconds * HASTE);
      const before = this.share;
      this.share = Math.min(1, before + (dt * vessel.traits.cutting) / seconds);
      const cracks = cracksAt(seconds / vessel.traits.cutting);
      const ring = rockRing(target.model);
      const breaks = ring && before < cracks && this.share >= cracks && crack(ring);
      if (breaks) this.suit.cue(breaks.cue, [...this.tool]);
      this.working = 1;
      if (this.heard <= 0) {
        this.heard = TURN;
        this.suit.cue('atlas_cut', [...this.tool]);
      }
    }
    // It waits for the claw to come back before it lets the next one fall.
    if (this.share >= 1 && !this.load) this.part(vessel, target);
  }

  /** A piece comes loose, and the claw goes for it. */
  private part(vessel: Vessel, target: Prize): void {
    this.share = 0;
    if (!target.take(vessel.cargo)) {
      this.forget();
      return;
    }
    vessel.claw = [...target.yields];
    this.suit.cue('atlas_break', [...this.tool]);
    this.show(target);
    this.block.position.copy(this.point);
    this.load = {
      ...{ phase: 'reach', prize: null, big: target.great, age: 0 },
      ...{ at: this.point.clone(), from: new Vector3() },
    };
    this.left--;
    if (this.left <= 0) this.forget();
  }
  private forget(): void {
    this.target = null;
    this.bitten = '';
    this.idle();
  }

  /** It takes the last steps by itself, and one more for as long as its hand does not get there. */
  private approach(dt: number, { hip, speed }: Atlas, hand: Limb): void {
    const way = this.lead.subVectors(this.point, hip).setY(0);
    const far = way.length();
    const short = hand.press < 0.4 && far < this.near + SLACK && speed < 0.5;
    this.short = short ? this.short + dt : 0;
    if (this.short > 0.6) this.near = Math.max(NEAREST, Math.min(this.near, far) - 0.3 * dt);
    this.leads = far > this.near + (this.leads || this.short > 0.6 ? 0 : SLACK);
    way.multiplyScalar(Math.min(1, Math.max(0.4, far - this.near)) / (far || 1));
  }

  private carry(dt: number, vessel: Vessel, suit: Atlas, load: Load, able: boolean): void {
    load.age += dt;
    // Anything that needs its hands for something else first lets go over the basket.
    if (!able) {
      if (load.phase !== 'reach' || !load.prize) this.suit.stow(vessel);
      this.drop(load.prize);
      return;
    }
    const arm = suit.arms[0];
    if (load.phase === 'reach') {
      const { prize, at } = load;
      if (prize) {
        prize.at(0, suit.shoulder(-1, a), this.point);
        at.copy(this.point);
        this.approach(dt, suit, arm);
        if (this.leads && load.age < PATIENCE) load.age = Math.max(0, load.age - dt * 0.5);
      }
      at.toArray(this.hand);
      this.grasp = this.hand;
      const there = arm.task === 'grasp' && arm.press > 0.75 && load.age > 0.3;
      if (!there && load.age < (prize ? PATIENCE : SNATCH)) return;
      if (prize) {
        if (!there || !vessel.cargo.fits(prize.yields) || !prize.take(vessel.cargo)) {
          this.suit.cue('denied', null);
          this.drop(prize);
          return;
        }
        vessel.claw = [...prize.yields];
        this.show(prize);
        this.forget();
      }
      this.suit.cue('atlas_claw', [...this.hand]);
      load.from.copy(arm.at).sub(suit.position).applyQuaternion(q.copy(suit.turn).invert());
      load.phase = 'swing';
      load.age = 0;
    }
    const t = load.phase === 'swing' ? Math.min(1, load.age / (load.big ? HEAVY : QUICK)) : 1;
    this.swing(load.from, smooth(t), a);
    a.applyQuaternion(suit.turn).add(suit.position).toArray(this.hand);
    this.grasp = this.hand;
    if (load.phase === 'swing' && t >= 1) {
      load.phase = 'drop';
      load.age = 0;
      this.suit.stow(vessel);
    }
    if (load.phase === 'drop' && load.age > FALL) this.drop(null);
  }
  /** From where it was taken, up past the shoulder and down behind it. */
  private swing(from: Vector3, t: number, into: Vector3): Vector3 {
    const s = 1 - t;
    into.copy(from).multiplyScalar(s * s * s);
    // First up along the way that it came, so that it clears the rock.
    into.addScaledVector(b.set(from.x - 0.35, from.y + 1.5, from.z - 0.1), 3 * s * s * t);
    return into.addScaledVector(OVER, 3 * s * t * t).addScaledVector(INTO, t * t * t);
  }
  private drop(prize: Prize | null): void {
    this.load = null;
    this.block.visible = false;
    if (prize) this.idle();
  }

  /** Whatever it was at, it is not at it any more. Nothing that was in the claw is lost. */
  release(vessel: Vessel | null): void {
    if (vessel) this.suit.stow(vessel);
    this.forget();
    this.load = this.work = this.grasp = null;
    this.working = this.share = 0;
    this.block.visible = false;
  }

  // --------------------------------------------------------------------------------- The block

  private shape(model: string): BufferGeometry {
    let shape = this.shapes.get(model);
    if (!shape) this.shapes.set(model, (shape = blockOf(model)));
    return shape;
  }
  private show({ model, tint, great }: Prize): void {
    const { block } = this;
    const known = great || model === 'part' ? model : 'rock';
    block.geometry = this.shape(known);
    block.material.color.set(known === 'rock' ? tint : 0xffffff);
    block.scale.setScalar(great ? 1 : 0.72);
    block.visible = true;
  }

  /** The block where this picture has it: between two steps, with the suit drawn at this place. */
  draw(suit: Atlas, alpha: number, at: Vector3, lie: Quaternion): void {
    const { load, block } = this;
    if (!load || !block.visible) return;
    if (load.phase === 'reach') {
      // It has come away from the rest, and settles a little.
      block.position.copy(load.at).y -= 0.12 * smooth(Math.min(1, load.age * 4));
      block.quaternion.copy(lie);
      return;
    }
    const hand = suit.arms[0];
    a.lerpVectors(hand.was, hand.at, alpha).addScaledVector(hand.along, 0.04);
    block.quaternion.copy(lie).multiply(q.setFromAxisAngle(b.set(1, 0, 0), 0.5 * load.age));
    if (load.phase === 'drop') {
      const t = Math.min(1, load.age / FALL);
      c.copy(IN).applyQuaternion(lie).add(at);
      a.lerp(c, t * t);
    }
    block.position.copy(a);
  }

  dispose(): void {
    this.render.remove(this.block);
    for (const shape of this.shapes.values()) shape.dispose();
    this.shapes.clear();
    (this.block.material as Material).dispose();
  }
}

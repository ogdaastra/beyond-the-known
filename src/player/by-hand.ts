import type { Vector3 } from 'three';
import { Group, Quaternion } from 'three';
import type { Handled, HandledSupplies, ItemId } from '../contracts';
import { deedOf, isDeed, needsBoth, type Deed } from './deeds';
import type { Hands } from './hands';
import type { Marks } from './marks';

/** Seconds that somebody may be busy with something else before it does them good all the same. */
const PATIENCE = 1.2;
/** How much faster everything goes in danger, and with one after the other. */
const HASTE = 1.6;

/** Something that they have decided to use. */
interface Asked {
  readonly item: ItemId;
  /** It takes one out of the pack, and does them good. */
  readonly land: () => void;
  readonly pace: number;
  waited: number;
}
/** What the hands can do just now. */
export interface Chances {
  readonly dt: number;
  /** Nothing moves by itself. */
  readonly still: boolean;
  /** Neither hand is needed for anything else. */
  readonly free: boolean;
  /** A picture is held up on the left arm. */
  readonly reads: boolean;
  /** They steer something, and need a hand for that. */
  readonly steers: boolean;
  /** A mask is before their mouth. */
  readonly masked: boolean;
  /** Straight up, as they see it. */
  readonly up: Vector3;
}

/**
 * Whatever they eat, drink, breathe or put on a wound goes through their hands. It never makes
 * anybody wait who needs it: whatever cuts it short, it has done them good by then.
 */
export class ByHand {
  private asked: Asked | null = null;
  private doing: {
    readonly asked: Asked;
    readonly deed: Deed;
    readonly thing: Handled;
    landed: boolean;
    cues: number;
  } | null = null;
  /** Where the thing is in the hand. */
  private readonly grip = new Group();
  private readonly turn = new Quaternion();
  private recent = 0;
  /** How far their head goes back for it, in radians. */
  tilt = 0;

  constructor(
    private readonly hands: Hands,
    private readonly supplies: HandledSupplies,
    private readonly marks: Marks,
    private readonly sound: (cue: string) => void,
  ) {
    this.grip.name = 'by-hand';
  }

  /** They are at something, or about to be. */
  get busy(): boolean {
    return !!this.asked || !!this.doing;
  }
  /** It takes both hands, and they still hold a picture up with one of them. */
  get wantsBoth(): boolean {
    const item = this.asked?.item;
    return !!item && isDeed(item) && needsBoth(item);
  }

  /** Both hands are at it, or about to be. */
  get both(): boolean {
    return this.wantsBoth || !!this.doing?.deed.leaves;
  }

  /**
   * Use one of those. `now` is for somebody who may not live to see it: it does them good at once,
   * and the hands come after.
   */
  use(item: ItemId, land: () => void, { now = false, danger = false } = {}): void {
    this.settle();
    const pace = danger || this.recent > 0 ? HASTE : 1;
    this.asked = { item, land: once(land), pace, waited: 0 };
    if (now) this.asked.land();
  }

  /** Whatever they have started on does them good now. */
  settle(): void {
    this.asked?.land();
    this.doing?.asked.land();
    this.asked = null;
  }
  /** As if they had never begun: nothing is taken, and nothing done. */
  forget(): void {
    this.asked = this.doing = null;
    this.tilt = 0;
    this.grip.removeFromParent();
    this.marks.clear();
  }

  update(chances: Chances): void {
    const { asked, hands } = this;
    const { dt, still, free, reads, steers } = chances;
    this.recent = Math.max(0, this.recent - dt);
    this.follow(chances);
    if (!asked) return;
    const { item } = asked;
    const thing = isDeed(item) ? this.supplies.get(item) : null;
    const both = isDeed(item) && needsBoth(item);
    const never = still || !thing || (steers && (reads || both));
    if (!never && (!free || (both && reads)) && asked.waited < PATIENCE) {
      asked.waited += dt;
      return;
    }
    this.asked = null;
    if (never || !free || (both && reads) || !isDeed(item)) {
      asked.land();
      if (isDeed(item)) {
        const { cues, lands, leaves } = deedOf(item, chances.masked, false);
        // What is heard of it is what it does, without the rest.
        const [, main] = cues.reduce((a, b) =>
          Math.abs(b[0] - lands) < Math.abs(a[0] - lands) ? b : a,
        );
        this.sound(main);
        if (leaves) this.marks.lay(leaves.mark, 1);
      }
      return;
    }
    const deed = deedOf(item, chances.masked, reads);
    this.put(thing, deed);
    this.doing = { asked, deed, thing, landed: false, cues: 0 };
    hands.perform(deed.gesture, asked.pace);
  }

  /** The thing goes into the hand, the way that it is held. */
  private put(thing: Handled, { grip, main }: Deed): void {
    const { grip: held, hands, turn } = this;
    held.clear();
    held.add(thing.root);
    held.position.copy(grip.at);
    held.quaternion.copy(grip.turn);
    thing.root.quaternion.copy(grip.base);
    thing.root.scale.x = main && grip.mirrors ? -1 : 1;
    if (main) {
      held.position.x *= -1;
      mirrored(held.quaternion);
      if (grip.mirrors) mirrored(thing.root.quaternion);
      if (grip.flips) thing.root.quaternion.premultiply(turn.set(0, 1, 0, 0));
    }
    held.visible = false;
    hands.arms[main].model.palm.add(held);
  }

  /** Go on with what they are at. */
  private follow({ dt, up }: Chances): void {
    const { doing, hands, grip, marks } = this;
    if (!doing) {
      this.tilt *= Math.exp(-8 * dt);
      return;
    }
    const { deed, thing, asked } = doing;
    const { job } = hands;
    const time = job?.name === 'deed' && hands.does(deed.gesture) ? job.time : Infinity;
    if (time >= deed.lands && !doing.landed) {
      doing.landed = true;
      asked.land();
      this.recent = 2.5;
    }
    const { leaves } = deed;
    if (leaves) {
      const much = leaves.much(Math.min(time, deed.long));
      if (much > 0) marks.lay(leaves.mark, much);
    }
    if (time === Infinity) {
      // Cut short, or done with. A sound that has not come yet does not come any more.
      this.doing = null;
      grip.removeFromParent();
      return;
    }
    for (let next = deed.cues[doing.cues]; next && next[0] <= time;) {
      this.sound(next[1]);
      next = deed.cues[++doing.cues];
    }
    const [from, to] = deed.holds;
    grip.visible = time > from && time < to && !deed.gone?.(time);
    this.tilt += (deed.tilt(time) - this.tilt) * (1 - Math.exp(-14 * dt));
    if (grip.visible) thing.show(deed.used(time), dt, up);
  }

  dispose(): void {
    this.forget();
  }
}

function once(what: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    what();
  };
}

const mirrored = (turn: Quaternion) => turn.set(turn.x, -turn.y, -turn.z, turn.w);

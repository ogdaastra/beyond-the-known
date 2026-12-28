import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type CollisionGroup,
  type EntityId,
  type Grasp,
  type Vec3,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
} from '../contracts';
import { facing } from '../core/grasps';
import { SCAN_REACH } from '../core/scan-reach';

/** Something solid that is looked at is met this far short of its middle. */
const THICK = 0.5;

export { SCAN_REACH };

/** What comes before the thing that it is on may lie this far behind the shape of that. */
const BEHIND = 0.3;

/** This close to the middle of a body, the look is on the body and not just beside it. */
const DEAD_ON = 0.05;
const UP: Vec3 = [0, 1, 0];

interface InteractionServices {
  clock: Pick<GameServices['clock'], 'paused' | 'frame' | 'elapsed'>;
  render: Pick<GameServices['render'], 'camera'>;
  physics: Pick<GameServices['physics'], 'raycast'>;
  input: Pick<GameServices['input'], 'wasPressed' | 'isDown'>;
  bus: Pick<GameServices['bus'], 'emit'>;
}

interface Site {
  readonly position: Vec3;
  readonly radius: number;
  /** Aim point above the pivot, in metres. */
  readonly aim?: number;
  /** Half as wide as its body is. Aiming anywhere at the body counts. */
  readonly girth?: number;
  /** How far away its shape can be scanned, where that is further than usual. */
  readonly sight?: number;
  /** The body itself, for something whose `position` is only the part of it nearest to the look. */
  readonly body?: { readonly at: Vec3; readonly radius: number };
  /** Something that moves about, and takes the focus from a place only by passing in front. */
  readonly yields?: boolean;
  /** One of many that stand all over the place. Anything else near the look comes before it. */
  readonly common?: boolean;
  /** It is on something else that can be used, such as a door, and comes before that. */
  readonly first?: boolean;
  /** Lit up only while it is scanned, because one of its kind is nearly always in the look. */
  readonly plain?: boolean;
}

/** Of two places near the look, the one of the lower rank is meant. */
const rankOf = (site: Site | undefined) =>
  site?.common ? 2 : site?.yields ? 1 : site?.first ? -1 : 0;

/** Replaces the bare verb in the prompt. A blocked label names what is missing. */
export interface PromptLabel {
  readonly text: string;
  readonly blocked?: boolean;
  /** What it is called, for something that has been scanned. It can be a part of `text`. */
  readonly name?: string | undefined;
  /** Offers the scan key as well. */
  readonly scan?: string | undefined;
}

const wordsOf = (label?: PromptLabel | null) =>
  label ? [label.text, label.name, label.scan, label.blocked].join('|') : '';

/** Null for something that does its work by itself. It is looked at like the rest, but has no key. */
type Label = () => PromptLabel | null;

/**
 * The part of it that a hand goes to, for whoever looks at that point of it. It is null for what no
 * hand is sent to, and undefined for a hand that is only laid where they look.
 */
export type Handling = (spot: Vec3, eye: Vec3) => Grasp | null | undefined;

interface Target {
  readonly id: EntityId;
  readonly verb: InteractionVerb;
  readonly site?: Site;
  readonly label?: Label;
  readonly handling?: Handling;
}

// Solid scenery must occlude targets. The player's capsule and trigger volumes must not.
const solids: readonly CollisionGroup[] = ['terrain', 'static', 'dynamic', 'creature'];

/** From a seat, which can stand in a room or a hull that is a dynamic body round the camera. */
const scenery: readonly CollisionGroup[] = ['terrain', 'static', 'creature'];

/** Shapes that nobody can touch, round things to scan that are not solid. See `hitbox`. */
const volumes: readonly CollisionGroup[] = ['trigger'];

export class InteractionSystem implements GameSystem {
  readonly id = 'interaction';
  readonly order = SYSTEM_ORDER.gameplay;
  private services: InteractionServices | null = null;
  private readonly targets = new Map<string, Target>();
  private readonly sites: Target[] = [];
  private siteDistance = Infinity;
  /** The look goes through the body of the aimed site, not only close by it. */
  private siteStruck = false;
  /** How far away the shape of anything near here can be scanned. */
  private farthest = 0;
  /** Metres along the look to what it is on. */
  private far = 0;
  /** They sit, and can do nothing but scan. */
  private seated = false;
  private scanned = 0;
  private focused: Target | null = null;
  /** The words that are up now. */
  private said = '';
  private readonly vector = new Vector3();
  private readonly origin: [number, number, number] = [0, 0, 0];
  private readonly direction: [number, number, number] = [0, 0, 0];
  private lastPerformedFrame = -1;
  /** What a scan of this would tell is in the journal already. It is then not offered at all. */
  known: (id: EntityId) => boolean = () => false;
  /**
   * Send a hand there, or to whatever is in the middle of the view. It says in how many seconds the
   * hand arrives, and 0 if there is none to wait for.
   */
  hand: (grasp?: Grasp) => number = () => 0;
  /** What happens as soon as the hand is there. */
  private due: { readonly target: Target; readonly at: number } | null = null;

  constructor(
    private readonly reach = 3,
    /**
     * The player's hands are busy with something that uses the same key. `scan` still lets them
     * scan from a chair, or from a vehicle with a scanner of its own. `use` is for a room of a
     * vehicle, from inside which nothing is scanned.
     */
    private readonly suspended: () => boolean | 'scan' | 'use' = () => false,
    /** In a room that moves, the look is turned into one at the room as it stands still. */
    private readonly within: () =>
      | ((origin: [number, number, number], direction: [number, number, number]) => void)
      | null = () => null,
  ) {
    if (!(reach > 0 && Number.isFinite(reach)))
      throw new RangeError('Expected a positive finite interaction range');
  }

  init(services: InteractionServices): void {
    this.services = services;
    this.lastPerformedFrame = -1;
  }

  /**
   * Match the userData of its colliders: solid ones, or a `hitbox`. Something to scan is then found
   * by looking at any part of it, from as far off as the scanner works. A site's position is only
   * needed for what has no shape. With `handling` it is only used once a hand has got to that part of
   * it. Keep the returned cleanup with its owner.
   */
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: Site,
    label?: Label,
    handling?: Handling,
  ): Unsubscribe {
    if (this.targets.has(id)) throw new Error(`Duplicate interactable: ${id}`);
    const target: Target = {
      ...{ id, verb },
      ...(site && { site }),
      ...(label && { label }),
      ...(handling && { handling }),
    };
    if (site) this.sites.push(target);
    this.targets.set(id, target);
    if (verb === 'scan') this.scanned++;
    return () => {
      if (this.targets.get(id) !== target) return;
      this.targets.delete(id);
      if (this.due?.target === target) this.due = null;
      if (site) this.sites.splice(this.sites.indexOf(target), 1);
      if (verb === 'scan') this.scanned--;
      if (this.focused === target) this.focus(null);
    };
  }

  private read({ id, verb }: Target): boolean {
    return verb === 'scan' && this.known(id);
  }

  /** There is something about it for the scanner, which may be all that anybody can do from here. */
  private scans({ verb, label }: Target): boolean {
    return verb === 'scan' || (this.seated && !!label?.()?.scan);
  }

  /** How far off the shape of this target can be. */
  private range({ verb, site }: Target): number {
    if (verb !== 'scan' && !this.seated) return this.reach;
    return Math.max(SCAN_REACH, this.reach, site?.radius ?? 0, site?.sight ?? 0);
  }

  /** Where the middle of this is, and half as wide as it is, for something that has no shape. */
  bodyOf(id: EntityId): { readonly at: Vec3; readonly radius: number } | null {
    const site = this.targets.get(id)?.site;
    if (!site) return null;
    if (site.body) return site.body;
    const [x, y, z] = site.position;
    return { at: [x, y + (site.aim ?? 0.9), z], radius: site.girth ?? 0.6 };
  }

  /** Only being scanned lights this up, and never a look at it. */
  isPlain(id: EntityId): boolean {
    return !!this.targets.get(id)?.site?.plain;
  }

  /** Something is there to be scanned that hands should make ready for. A plant by the way is not. */
  get scanInFocus(): boolean {
    return this.focused?.verb === 'scan' && !this.focused.site?.common;
  }

  /** The point that the look is on, for as long as there is something there. */
  get spot(): Vec3 | null {
    if (!this.focused) return null;
    const [x, y, z] = this.origin;
    const [dx, dy, dz] = this.direction;
    return [x + dx * this.far, y + dy * this.far, z + dz * this.far];
  }

  /** What the look is on: something to use, only a find to scan, or nothing. A plant is nothing. */
  get kind(): 'use' | 'scan' | null {
    if (!this.focused || this.focused.site?.common) return null;
    return this.focused.verb === 'scan' ? 'scan' : 'use';
  }

  private focus(target: Target | null): void {
    if (this.focused === target) return;
    this.focused = target;
    this.announce();
  }

  private announce(): void {
    const target = this.focused;
    const label = target?.label?.();
    this.said = wordsOf(label);
    if (target && target.verb !== 'scan' && this.seated) {
      const words = label?.scan;
      const event = { target: target.id, verb: words ? ('scan' as const) : null };
      this.services?.bus.emit('interaction:focus-changed', {
        ...event,
        ...(words && { label: words }),
      });
      return;
    }
    this.services?.bus.emit('interaction:focus-changed', {
      target: target?.id ?? null,
      verb: label === null ? null : (target?.verb ?? null),
      ...(label && { label: label.text }),
      ...(label?.name && { name: label.name }),
      ...(label?.blocked && { blocked: true }),
      ...(label?.scan && { scan: label.scan }),
    });
  }

  /** The focused target's label depends on something that just changed. */
  relabel(): void {
    if (this.focused?.label) this.announce();
  }

  /** What a label tells can change while it is looked at, such as a cell that fills up. */
  private refresh(frame: number): void {
    const label = this.focused?.label;
    if (label && frame % 30 === 0 && wordsOf(label()) !== this.said) this.announce();
  }

  // Landmarks without a shape have ground pivots. Aim at the first metre above the pivot with some
  // tolerance for large silhouettes. `held` is being scanned, and keeps the focus while it can.
  private aimedSite(held: Target | null): Target | null {
    const [ox, oy, oz] = this.origin;
    const [dx, dy, dz] = this.direction;
    let best: Target | null = null;
    let nearest = Infinity;
    this.siteStruck = false;
    this.farthest = this.scanned || this.seated ? Math.max(SCAN_REACH, this.reach) : 0;
    for (let i = 0; i < this.sites.length; i++) {
      const target = this.sites[i];
      const site = target?.site;
      if (!target || !site) continue;
      const x = site.position[0] - ox;
      const y = site.position[1] + (site.aim ?? 0.9) - oy;
      const z = site.position[2] - oz;
      const girth = site.girth ?? 0;
      const lengthSq = x * x + y * y + z * z;
      const range = this.range(target);
      if (range > this.farthest && lengthSq <= range * range) this.farthest = range;
      const near = target.verb !== 'scan' && this.seated ? range : site.radius;
      if (lengthSq > (near + girth) ** 2 || this.read(target)) continue;
      const along = x * dx + y * dy + z * dz;
      const offSq = lengthSq - along * along;
      if (target !== held) {
        const [rank, least] = [rankOf(site), rankOf(best?.site)];
        if (best && (best === held || rank > least)) continue;
        if (along >= nearest && rank === least) continue;
      }
      if (along <= 0 || offSq > Math.max(girth * girth, Math.min(1.21, lengthSq * 0.2))) continue;
      // Last, because it has to ask for the words of what has any.
      if (!this.scans(target) && this.seated) continue;
      best = target;
      nearest = along;
      this.siteStruck = offSq <= Math.max(girth, DEAD_ON) ** 2;
    }
    this.siteDistance = nearest;
    return best;
  }

  /** What the look is on. */
  private aimed(
    { physics, input }: InteractionServices,
    groups: readonly CollisionGroup[],
  ): Target | null {
    const focused = this.focused;
    const held =
      focused && this.scans(focused) && input.isDown('scan') && !this.read(focused)
        ? focused
        : null;
    let site = this.aimedSite(held);
    const range = Math.max(this.reach, this.farthest, site ? this.siteDistance : 0);
    const hit = physics.raycast(this.origin, this.direction, range, groups);
    const clear = hit?.distance ?? Infinity;
    if (site && clear < this.siteDistance - Math.max(THICK, site.site?.girth ?? 0)) site = null;

    const at = (id: string | null | undefined, distance: number) => {
      const target = id ? this.targets.get(id) : undefined;
      if (!target || this.read(target) || (this.seated && !this.scans(target))) return null;
      return target === held || distance <= this.range(target) ? target : null;
    };
    const solid = at(hit?.userData, clear);
    const seen = this.farthest
      ? physics.raycast(this.origin, this.direction, Math.min(clear, this.farthest), volumes)
      : null;
    const volume = at(seen?.userData, seen?.distance ?? Infinity);
    const met = (target: Target | null) => {
      if (target === solid) this.far = clear;
      else if (target === volume) this.far = seen?.distance ?? 0;
      else this.far = this.siteDistance;
      return target;
    };

    // An animal that swims past does not stop a scan, and nor does a rail in front of a find.
    // A place that is only near the look does stop, for a find that the look is right on.
    if (
      held &&
      (held === solid ||
        held === volume ||
        (held === site && (this.siteStruck || held.site?.yields || !(volume ?? solid))))
    )
      return met(held);
    if (site?.site?.first && this.siteStruck && this.siteDistance - BEHIND <= clear)
      return met(site);
    // A lever within reach is to be pulled, even where it is part of something to scan.
    if (solid && solid.verb !== 'scan') return met(solid);
    // From inside a shape there is always more of it. Anything else that is looked at comes first.
    const inside = !!volume && (seen?.distance ?? 0) < 0.01;
    const find = inside && solid ? solid : (volume ?? solid);
    if (find && site?.site?.common) return met(find);
    const depth = inside || !volume ? clear : (seen?.distance ?? 0);
    return met(
      site && (!find || (this.siteStruck && this.siteDistance - (site.site?.girth ?? 0) < depth))
        ? site
        : find,
    );
  }

  update(): void {
    const services = this.services;
    if (!services) return;
    const { clock, render } = services;
    const suspended = this.suspended();
    if (suspended === true || suspended === 'scan') this.due = null;
    if (!clock.paused) this.arrive(services, false);
    if (clock.paused || !this.targets.size || suspended === true) {
      this.focus(null);
      return;
    }

    const seated = suspended === 'scan';
    // The same thing has other words for somebody who sits.
    if (seated !== this.seated) this.focus(null);
    this.seated = seated;
    // Use this frame's interpolated camera, including parent transforms.
    render.camera.getWorldPosition(this.vector).toArray(this.origin);
    render.camera.getWorldDirection(this.vector).toArray(this.direction);
    this.within()?.(this.origin, this.direction);
    const aimed = this.aimed(services, seated ? scenery : solids);
    const target = suspended === 'use' && aimed?.verb === 'scan' ? null : aimed;
    this.focus(target);
    this.refresh(clock.frame);
    if (target && target.verb !== 'scan' && !seated) this.perform(services, target);
  }

  /** The hand is there. `now` is for somebody who cannot wait for it. */
  private arrive({ clock, bus }: InteractionServices, now: boolean): void {
    const { due } = this;
    if (!due || (!now && clock.elapsed < due.at)) return;
    this.due = null;
    bus.emit('interaction:performed', { target: due.target.id, verb: due.target.verb });
  }

  /** What has a place but no shape of its own is small enough to take between two fingers. */
  private picked({ site }: Target): Grasp | undefined {
    if (!site) return undefined;
    const [x, y, z] = this.origin;
    return {
      way: 'pinch',
      at: (out) => {
        const [px, py, pz] = site.position;
        facing(site.position, [x - px, Math.max(0.2, y - py), z - pz], UP, out);
        return true;
      },
    };
  }

  private perform(services: InteractionServices, target: Target): void {
    const { clock, input, bus } = services;
    // Synchronous focus listeners can unload the target or pause play.
    if (
      this.focused !== target ||
      clock.paused ||
      this.lastPerformedFrame === clock.frame ||
      !input.wasPressed('interact') ||
      target.label?.() === null
    )
      return;
    this.lastPerformedFrame = clock.frame;
    // Whoever is quicker than their own hand gets both.
    this.arrive(services, true);
    if (this.focused !== target) return;
    const grasp = target.handling
      ? target.handling(this.spot ?? this.origin, this.origin)
      : this.picked(target);
    const wait = target.verb === 'use' && grasp !== null ? this.hand(grasp) : 0;
    if (wait > 0) {
      this.due = { target, at: clock.elapsed + wait };
      return;
    }
    bus.emit('interaction:performed', { target: target.id, verb: target.verb });
  }

  dispose(): void {
    this.targets.clear();
    this.sites.length = 0;
    this.due = null;
    this.focus(null);
    this.services = null;
  }
}

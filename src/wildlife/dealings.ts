import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Cast, type Part } from './cast';
import type { GiantLife } from './giant-life';
import type { Herd } from './herd';
import type { Kite } from './kite';
import { chance, flat, settle } from './land';
import type { LivingLand } from './living-land';
import { NEAR, type LivingSea, type Senses } from './living-sea';
import { openLooks } from './open-bodies';
import type { OpenLife } from './open-life';
import { felt } from './neighbours';
import type { Pasture } from './pasture';
import { bonesLook } from './remains-body';
import { Remains } from './remains';
import type { Point } from './round';
import { apart, type Sea } from './sea';
import type { Shoal } from './shoal';
import type { Sidler } from './sidler';
import type { SlopeLife } from './slope-life';
import type { Stoop } from './stoop';
import { Traces } from './traces';
import { passable, SPELL, Trip, type Leg, type Stop } from './trips';
import type { Turncoat } from './turncoat';
import type { Warden } from './warden';

const { abs, cos, exp, floor, hypot, max, min, sin } = Math;
/** Metres that a shoal goes from home, for each sort of place. */
const ROAMS = 95;
const POST = 72;
/** Metres a second that a shoal follows its leader at, and when it swims for its life. */
const LEADS = 2.1;
const FLEES = 3.6;
/** Metres to a herd that a hunted shoal will try for, and seconds that it will stay in there. */
const REFUGE = 30;
const STAYS = 42;
/** How many of a shoal pick one back clean at a time, and for how long. */
const PICKERS = 14;
const SITS = 26;
/** Metres that one goes for a deeper bed before a storm, how much deeper it is, and how fast. */
const SHELTERS = [16, 28, 42] as const;
const DEEPER = 3;
const HURRIES = 3;
/** A shoal goes after a walker that passes this close to its home, and this far along with it. */
const PASSES = 42;
/** Metres from which something with a mouth to fill goes after a school. */
const FALLS = 78;
/** Somebody this close to its line, and it does not come down at all. */
const CLEAR = 13;
/** A kite can see a shoal that is this near the surface. */
const SHOWS = -7.2;
/** Seconds that two of a kind spend round each other, and how often they have the time for it. */
const DANCE = 48;
const DANCES = 0.45;
/** Metres from which what lies on the bed is drawn, and from which a pack comes to it. */
const LIES = 62;
const TABLE = 84;

/** Balls that cover one that lies on its side, and what is left of it. */
const lying: readonly Part[] = [
  [0.9, 0.35, 0.45],
  [0, 0.4, 0.65],
  [-0.9, 0.3, 0.4],
];

/** A shoal that goes places, and what it is doing about whatever is after it. */
export interface Band {
  readonly shoal: Shoal;
  readonly trip: Trip;
  /** How far it strays at home. */
  readonly wide: number;
  leg: Leg;
  /** The hour until which it has had enough of going anywhere. */
  shy: number;
  /** Where they are out of the waves in a storm. Null until somebody has looked. */
  lee: Vec3 | null;
  refuge: Pasture | null;
  /** Seconds that it has been in there, and until it would try that again. */
  hidden: number;
  rests: number;
  near: boolean;
}

interface Fall {
  readonly stoop: Stoop;
  readonly coat: Turncoat | null;
  took: boolean;
}

/**
 * Whatever goes on between one kind of animal and another, and between animals and the place they
 * live in. Every one of them looks after itself. This only leads them to each other: a shoal to the
 * backs of a herd, a hunter to a shoal, everybody to something dead. It goes by the planet's hour,
 * so all of it has been going on for as long as nobody was looking.
 */
export class Dealings implements GameSystem {
  readonly id = 'dealings';
  /** After all of those whose business this is. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly bands: Band[] = [];
  readonly remains: Remains[] = [];
  readonly falling: Fall[] = [];
  private traces: Traces | null = null;
  private services: GameServices | null = null;
  private cast: Cast<'mows_beds'> | null = null;
  private whole: Herd | null = null;
  private bones: Herd | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly aim: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  /** Which of the ways that shoals might go have turned out to be open. */
  private readonly ways = new Map<Stop, boolean>();
  private readonly hosts = new Map<Pasture, { one: number; left: number }>();
  private readonly due = new Map<unknown, number>();
  private readonly pairs: (readonly [Sidler, Sidler])[] = [];

  constructor(
    private readonly senses: Pick<Senses, 'watch'>,
    private readonly living: LivingSea,
    private readonly open: OpenLife,
    private readonly giants: GiantLife,
    private readonly slopes: SlopeLife,
    private readonly shore: Pick<LivingLand, 'flock'> | null = null,
  ) {
    this.sea = living.sea;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('They know each other already');
    this.services = services;
    const { living, open } = this;
    const cast = (this.cast = new Cast(services, this.senses));
    this.traces = new Traces(services.render);
    open.pastures.forEach(({ ground }, i) => this.remains.push(new Remains(ground, i * 1.7 + 0.4)));
    if (this.remains.length) {
      this.whole = cast.crowd({ ...openLooks.mows_beds, name: 'sea-remains' }, 2);
      this.bones = cast.crowd(bonesLook, 2);
      cast.offer('mows_beds', { id: 'thatchback_remains', scanDiscovery: 'ruins_leftovers' });
    }
    living.shoals.forEach((shoal, i) => {
      const home: Vec3 = [...shoal.home];
      const trip = new Trip(home, this.stops(home, i), i * 1.31 + 0.2, (stop, at) =>
        this.way(stop, home, at),
      );
      const leg: Leg = { stop: null, there: true };
      this.bands.push({
        ...{ shoal, trip, wide: shoal.range, leg, shy: 0, lee: null },
        refuge: null,
        ...{ hidden: 0, rests: 0, near: false },
      });
    });
    const { sidlers } = living;
    sidlers.forEach((one, i) => {
      const next = sidlers[i + 1];
      if (next && next.home === one.home && this.pairs.at(-1)?.[1] !== one)
        this.pairs.push([one, next]);
    });
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.falling.length = 0;
        this.due.clear();
        this.traces?.forget();
        for (const band of this.bands) {
          band.near = false;
          band.refuge = null;
          band.shy = band.hidden = band.rests = 0;
        }
      }),
    );
  }

  /** Everywhere that a shoal from `home` might go. */
  private stops(home: Vec3, index: number): Stop[] {
    const { open, giants, living, remains, sea } = this;
    const all: Stop[] = [];
    const above = ([x, y, z]: Vec3, metres: number): Vec3 => [
      x,
      (sea.floor(x, z, y + 4) ?? y - 1) + metres,
      z,
    ];
    for (const one of open.pastures)
      if (flat(one.ground.at, home) < ROAMS)
        all.push({
          ...{ kind: 'herd', range: 2.4, when: 'day' },
          at: () => {
            if (one.mood === 'leaving') return null;
            const host = one.each[this.hosts.get(one)?.one ?? -1];
            return above(host?.rover.position ?? one.middle, 2.7);
          },
        });
    for (const { home: hole } of giants.cleftjaws)
      if (flat(hole, home) < ROAMS - 15)
        all.push({ kind: 'hole', range: 2.2, when: 'day', at: () => above(hole, 2.6) });
    for (const { home: post } of living.wardens)
      if (flat(post, home) < POST) {
        const turn = index * 2.1;
        const by: Vec3 = [post[0] + 5 * sin(turn), post[1], post[2] + 5 * cos(turn)];
        all.push({ kind: 'post', range: 2.2, at: () => above(by, 2.4) });
      }
    for (const { at } of open.bloom?.grounds ?? [])
      if (flat(at, home) < ROAMS)
        all.push({ kind: 'bloom', range: 5, when: 'night', at: () => at });
    for (const one of remains)
      if (flat(one.herd.at, home) < ROAMS)
        all.push({
          ...{ kind: 'remains', range: 2.4, when: 'day' },
          at: () => one.feast && above(one.feast, 2.3),
        });
    for (let i = 0; i < 3; i++) {
      const turn = index * 1.3 + i * 2.2;
      const out = 24 + 20 * chance(index * 3.1 + i);
      // Two of them are up in the light, where there is most to eat, and where they can be seen.
      const y = i < 2 ? -4.6 : home[1];
      const at: Vec3 = [home[0] + sin(turn) * out, y, home[2] + cos(turn) * out];
      all.push({ kind: 'water', range: 5, at: () => at, ...(i < 2 ? { when: 'day' } : {}) });
    }
    // There is water everywhere. The rest is worth going to more often.
    return all.flatMap((one) => (one.kind === 'water' ? [one] : [one, one]));
  }

  /** Whether there is water all the way to it, and nothing built in between. */
  private way(stop: Stop, home: Vec3, at: Vec3): boolean {
    const known = this.ways.get(stop);
    if (known !== undefined) return known;
    const open = passable((x, z) => this.sea.floor(x, z), home, at);
    // Ask again once all of the bed is there.
    if (open === null) return false;
    const far = max(1, apart(home, at));
    const to: Vec3 = [(at[0] - home[0]) / far, (at[1] - home[1]) / far, (at[2] - home[2]) / far];
    const clear = open && !this.services?.physics.raycast(home, to, far, ['built']);
    this.ways.set(stop, clear);
    return clear;
  }

  /** True once in every so many seconds, the first time a while after it is asked. */
  private turn(what: unknown, every: number): boolean {
    const now = this.sea.time;
    const next = this.due.get(what);
    if (next !== undefined && now < next && next - now <= every) return false;
    this.due.set(what, now + every);
    return next !== undefined;
  }

  update(dt: number): void {
    const { services, cast, sea } = this;
    if (!services || !cast || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const hour = services.sky?.seconds ?? services.clock.elapsed;
    for (const band of this.bands) this.lead(band, dt, hour, cast.eye);
    this.hide(dt);
    this.tend(dt);
    this.crowd();
    this.follow();
    this.fall(cast);
    this.plunge(cast);
    this.dance();
    this.lie(cast, hour);
    const deep = max(0, -cast.eye[1]);
    this.traces?.update(
      ...([sea, dt, hour, cast.eye] as const),
      (0.12 + 0.88 * (1 - sea.dark)) * exp(-0.045 * deep),
      this.giants.hoopbacks,
      this.open.pastures,
      this.living.hollows,
    );
    cast.end();
  }

  /** The nearest bed that is a good deal deeper than the one at home, or home if there is none. */
  private lee(band: Band): Vec3 {
    if (band.lee) return band.lee;
    const { sea } = this;
    const { home } = band.trip;
    const floorAt = (x: number, z: number) => sea.floor(x, z);
    const bed = floorAt(home[0], home[2]);
    if (bed === null) return home;
    let best = home;
    let least = bed - DEEPER;
    for (const out of SHELTERS) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const [x, z] = [home[0] + out * sin(a), home[2] + out * cos(a)];
        const y = floorAt(x, z);
        // Ask again once all of the bed is there.
        if (y === null) return home;
        if (y >= least || !passable(floorAt, home, [x, y, z])) continue;
        [best, least] = [[x, max(y + 2.5, min(home[1], y + home[1] - bed)), z], y];
      }
      if (best !== home) break;
    }
    return (band.lee = best);
  }

  /** Take one shoal to where it belongs now. */
  private lead(band: Band, dt: number, hour: number, eye: Vec3): void {
    const { shoal, trip } = band;
    const { aim, sea } = this;
    if (flat(trip.home, eye) > NEAR + ROAMS + 20) {
      band.near = false;
      return;
    }
    const { home } = shoal;
    band.rests = max(0, band.rests - dt);
    band.leg = trip.where(hour, sea.night > 0.5, aim);
    // Frightened off, they go home and stay there for a while.
    if (band.near && band.leg.stop && shoal.fear > 0.8 && !band.refuge) band.shy = hour + SPELL / 2;
    const { omen } = sea.around;
    const storm = omen > 0.3 && felt(trip.home[1]) > 0.3;
    if (storm) {
      band.leg = { stop: null, there: true };
      const lee = this.lee(band);
      for (const k of [0, 1, 2] as const) aim[k] = lee[k];
    } else if (hour < band.shy && band.shy - hour <= SPELL) {
      band.leg = { stop: null, there: true };
      for (const k of [0, 1, 2] as const) aim[k] = trip.home[k];
    } else if (this.walker(band, aim)) band.leg = { stop: null, there: false };
    const { stop, there } = band.leg;
    const near = apart(shoal.middle, eye) < NEAR;
    if (!near || !band.near) {
      band.near = near;
      band.refuge = null;
      for (const k of [0, 1, 2] as const) home[k] = aim[k];
      shoal.range = stop && there ? stop.range : band.wide;
      shoal.forget();
      return;
    }
    let pace = storm ? HURRIES : LEADS;
    if (band.refuge) {
      const [x, y, z] = band.refuge.middle;
      aim[0] = x;
      aim[1] = (sea.floor(x, z, y + 6) ?? y) + 2.3;
      aim[2] = z;
      pace = FLEES;
    }
    const far = max(1e-3, apart(home, aim));
    const step = min(1, (pace * dt) / far);
    for (const k of [0, 1, 2] as const) home[k] += (aim[k] - home[k]) * step;
    const settled = there ? (stop?.range ?? band.wide) : 3.5;
    const range = band.refuge ? 0.7 : settled;
    shoal.range = settle(shoal.range, range, 0.4, dt);
  }

  /** One of the largest is going by, and stirs up more than a shoal could in a day. */
  private walker({ trip: { home } }: Band, out: Point): boolean {
    if (this.sea.night > 0.5) return false;
    for (const { position: p, nose, far } of this.giants.hoopbacks) {
      if (far === Infinity || flat(p, home) > PASSES) continue;
      const [x, z] = [p[0] - nose[0] * 10, p[2] - nose[2] * 10];
      const bed = this.sea.floor(x, z, p[1] + 2);
      if (bed === null || bed > -7) continue;
      [out[0], out[1], out[2]] = [x, bed + 3, z];
      return true;
    }
    return false;
  }

  /** A shoal with something after it makes for the nearest herd, and gets in among them. */
  private hide(dt: number): void {
    const { open, living, bands } = this;
    for (const band of bands) {
      if (!band.near) continue;
      const { shoal } = band;
      const pack = open.packs.find(({ mood, prey }) => mood === 'driving' && prey === shoal);
      const lancer = living.lancers.find(
        ({ mood, rover }) =>
          (mood === 'stalking' || mood === 'dashing' || (band.refuge && mood === 'circling')) &&
          apart(rover.position, shoal.middle) < 16,
      );
      const hunter = pack?.middle ?? lancer?.rover.position;
      if (!band.refuge) {
        if (!hunter || band.rests > 0) continue;
        const herd = open.pastures.find(
          ({ middle, ground }) =>
            flat(middle, shoal.middle) < REFUGE && abs(ground.at[1] - shoal.middle[1]) < REFUGE,
        );
        if (!herd) continue;
        band.refuge = herd;
        band.hidden = 0;
      }
      const { refuge } = band;
      band.hidden += dt;
      if (band.hidden > STAYS || (!hunter && band.hidden > 9)) {
        band.refuge = null;
        band.rests = 45;
        continue;
      }
      const off = flat(refuge.middle, shoal.middle);
      if (off < 13) {
        const p = lancer?.rover.position ?? pack?.each[0]?.rover.position;
        if (p) refuge.threat = p;
      }
      if (off > 5) continue;
      shoal.driven = 0.8;
      if (pack) pack.barred = true;
      if (lancer) lancer.barred = true;
    }
  }

  /** Those at a herd pick one back after another clean, and it holds still for them. */
  private tend(dt: number): void {
    const { open, hosts, bands, sea, spot } = this;
    for (const herd of open.pastures) {
      const visit = bands.find(
        ({ near, leg, refuge, shoal }) =>
          near &&
          leg.stop?.kind === 'herd' &&
          !refuge &&
          shoal.fear < 0.4 &&
          flat(shoal.middle, herd.middle) < herd.ground.radius,
      );
      if (!visit || herd.mood !== 'grazing') {
        hosts.delete(herd);
        continue;
      }
      let host = hosts.get(herd);
      if (!host) hosts.set(herd, (host = { one: 0, left: SITS }));
      host.left -= dt;
      if (host.left <= 0) {
        // Whoever has waited longest is next. The young don't have anything on them yet.
        do host.one = (host.one + 1) % herd.each.length;
        while (herd.each[host.one]?.young);
        host.left = SITS * (0.8 + 0.4 * chance(sea.time));
      }
      const one = herd.each[host.one];
      const { shoal } = visit;
      if (!one) continue;
      const { position: p } = one.rover;
      if (flat(shoal.middle, p) > 5) continue;
      herd.host = host.one;
      shoal.host = { at: p, wide: 0.35 + 0.6 * one.size, count: min(PICKERS, shoal.count >> 2) };
      if (this.turn(herd, 0.45)) {
        const a = sea.time * 5.3;
        spot[0] = p[0] + 0.5 * sin(a);
        spot[1] = p[1] + 0.6 * one.size;
        spot[2] = p[2] + 0.5 * cos(a * 1.3);
        sea.stir('pale', spot, [0.12 * sin(a), 0.1, 0.12 * cos(a)], 0.016, 2.4);
      }
      if (this.turn(host, 13)) open.falls.drop(spot, [0.2, 0.1, 0.2]);
    }
  }

  /** One that has settled on somebody's ground is told so. */
  private crowd(): void {
    const { living, bands } = this;
    for (const { near, leg, shoal } of bands) {
      if (!near || leg.stop?.kind !== 'post') continue;
      const keeper = living.wardens.find(
        ({ seated, home }: Warden) => seated && apart(home, shoal.middle) < 9,
      );
      if (keeper) keeper.trespass = shoal.middle;
    }
  }

  /** Every step of the largest shakes something loose, and those that clear up know it. */
  private follow(): void {
    const { giants, open } = this;
    for (const one of giants.hoopbacks) {
      const [foot] = one.treads;
      if (!foot || one.far > 75 || !this.turn(one, 9)) continue;
      if (!open.pickers.some(({ ground, seated }) => seated && flat(ground.at, foot) < 40))
        continue;
      const [x, y, z] = foot;
      for (const side of [-1, 1])
        open.falls.drop([x + 0.8 * side, y + 0.5, z], [0.7 * side, 1.2, 0.5 * sin(x)]);
    }
  }

  /** What the hunter of the walls eats. */
  private fall(cast: Cast<'mows_beds'>): void {
    const { giants, sea, falling } = this;
    for (const stoop of giants.stoops) {
      if (stoop.far > 140 || !stoop.idle) continue;
      if (this.turn(stoop, 85 + 70 * chance(stoop.index + floor(sea.time / 300)))) this.send(stoop);
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const one = falling[i];
      if (!one) continue;
      const { stoop, coat } = one;
      const { position: p } = stoop.rover;
      if (!stoop.quarry) {
        falling.splice(i, 1);
        continue;
      }
      if (stoop.past) continue;
      if (coat) {
        if (stoop.gap < 26 && coat.temper.mood === 'calm') coat.foe = p;
        if (stoop.gap < 26 && !one.took) {
          one.took = true;
          cast.sing('turncoat_turn', coat.rover.position, 40, {
            who: this.slopes.turncoats.indexOf(coat),
          });
        }
        // All it finds behind the light is water.
        if (coat.bursts) stoop.sheer();
        continue;
      }
      if (one.took || stoop.gap > 4.2) continue;
      let eaten = 0;
      for (const school of this.living.schools) while (eaten < 4 && school.lose(p, 3.4)) eaten++;
      if (!eaten) continue;
      one.took = true;
      this.living.scales(p, 14);
      if (apart(p, cast.eye) < 70) cast.sing('drover_take', p, 40);
      for (const side of [-1, 1]) this.open.falls.drop(p, [side, 0.2, sin(p[0])]);
    }
  }

  /** Pick something for it, as long as nobody is in the way. */
  private send(stoop: Stoop): void {
    const { living, slopes, sea, falling } = this;
    const from = stoop.rover.position;
    const { visitor } = sea;
    const clear = (at: Vec3): boolean => {
      if (!visitor.under) return true;
      // How close its way in and out again comes to them.
      const v = visitor.position;
      const far = max(1, apart(from, at));
      const long = far + 24;
      const along = [0, 1, 2].reduce(
        (sum, k) => sum + ((v[k] ?? 0) - (from[k] ?? 0)) * ((at[k] ?? 0) - (from[k] ?? 0)),
        0,
      );
      const t = min(long, max(0, along / far)) / far;
      return (
        hypot(
          ...[0, 1, 2].map(
            (k) => (from[k] ?? 0) + ((at[k] ?? 0) - (from[k] ?? 0)) * t - (v[k] ?? 0),
          ),
        ) > CLEAR
      );
    };
    const deep = (at: Vec3) =>
      at[1] < -11 && (sea.floor(at[0], at[2], at[1] + 2) ?? 0) < at[1] - 3.4;
    const coats = slopes.turncoats.filter(
      ({ temper, rover: { position } }) =>
        temper.mood === 'calm' &&
        apart(position, from) < FALLS &&
        deep(position) &&
        clear(position),
    );
    const schools = living.schools.filter(
      ({ middle }) => apart(middle, from) < FALLS && deep(middle) && clear(middle),
    );
    const n = floor(chance(sea.time) * (coats.length + schools.length));
    const coat = coats[n] ?? null;
    const school = schools[n - coats.length];
    if (coat) stoop.fall(() => coat.rover.position);
    else if (school) stoop.fall(() => school.middle);
    else return;
    falling.push({ stoop, coat, took: false });
  }

  /** From the air, a shoal that is up in the light is hard to miss. */
  private plunge(cast: Cast<'mows_beds'>): void {
    const flock = this.shore?.flock;
    if (!flock) return;
    const { living, sea } = this;
    const { eye } = cast;
    // The best fishing there is comes after a storm.
    const often = (24 + 24 * chance(floor(sea.time / 60))) * (1 - 0.55 * sea.around.stirred);
    if (flock.fit && this.turn('plunge', often)) {
      const shoal = living.shoals.find(
        ({ middle: m }) =>
          m[1] > SHOWS &&
          flat(m, eye) < NEAR &&
          (sea.floor(m[0], m[2]) ?? 0) < m[1] - 1.6 &&
          !sea.walls.holds(m, 8),
      );
      let best: Kite | null = null;
      let least = 170;
      if (shoal)
        for (const one of flock.each) {
          const off = flat(one.position, shoal.middle);
          if (one.mood !== 'soaring' || off < 14 || off > least) continue;
          [least, best] = [off, one];
        }
      if (shoal) best?.plunge(() => shoal.middle);
    }
    for (const one of flock.each) {
      if (one.mood !== 'plunging') continue;
      const { position: p, velocity: v } = one;
      if (p[1] < 0) {
        living.others.push({ position: p, reach: 3.2, hunts: true });
        for (const back of [0, 0.5]) {
          const at: Vec3 = [p[0] - v[0] * 0.02 * back, p[1] + 0.2, p[2] - v[2] * 0.02 * back];
          sea.stir('pale', at, [0.25 * sin(p[1] * 9), 0.7, 0.25 * cos(p[1] * 7)], 0.05, 1.8);
        }
      }
      if (one.grabs) {
        for (const school of living.schools)
          if (school.lose(p, 3)) {
            living.scales(p, 7);
            break;
          }
      }
      if (!one.breaks) continue;
      const hard = one.breaks === 'in' ? 1 : 0.55;
      if (flat(p, eye) < 90) cast.cue('stroke_surface', p);
      for (let i = 0; i < 26 * hard; i++) {
        const a = i * 2.4;
        const out = 0.4 + 1.3 * chance(i + p[0]);
        const push: Vec3 = [
          sin(a) * out + v[0] * 0.05,
          (1.4 + 3.4 * chance(i * 1.7)) * hard,
          cos(a) * out + v[2] * 0.05,
        ];
        sea.stir('spray', [p[0], 0.06, p[2]], push, 0.05 + 0.09 * chance(i * 2.3), 1.2);
      }
    }
  }

  /** Two that live side by side have time for each other now and then. */
  private dance(): void {
    this.pairs.forEach(([a, b], i) => {
      const slot = floor(this.sea.time / DANCE + i * 0.37);
      const now =
        chance(slot * 1.7 + i * 3.1) < DANCES && apart(a.rover.position, b.rover.position) < 26;
      a.partner = now ? { with: b, first: true } : null;
      b.partner = now ? { with: a, first: false } : null;
    });
  }

  /** Something dead, and who lives off it. */
  private lie(cast: Cast<'mows_beds'>, hour: number): void {
    const { remains, open, sea, whole, bones, spot } = this;
    for (const pack of open.packs) pack.table = null;
    let [flesh, frames] = [0, 0];
    for (const one of remains) {
      const far = flat(one.herd.at, cast.eye);
      if (far > 190) continue;
      // Nothing changes while there is somebody to see it change.
      if (far > 105 || !one.at) one.settle(sea, hour);
      const { at, now, sunk, turn, feast } = one;
      if (!at || now === 'none' || sea.walls.holds(at, 0.8)) continue;
      if (feast) {
        for (const pack of open.packs) if (flat(pack.ground.at, feast) < TABLE) pack.table = feast;
        if (far < 90 && this.turn(one, 21)) {
          const a = sea.time;
          open.falls.drop([at[0] + sin(a), at[1] + 0.8, at[2] + cos(a)], [0.3 * sin(a), 0.4, 0]);
        }
      }
      if (apart(at, cast.eye) > LIES) continue;
      const [s, c] = [sin(turn), cos(turn)];
      const slope = (dx: number, dz: number) =>
        ((sea.floor(at[0] + dx, at[2] + dz, at[1] + 3) ?? at[1]) -
          (sea.floor(at[0] - dx, at[2] - dz, at[1] + 3) ?? at[1])) /
        (2 * hypot(dx, dz));
      const climb = slope(s, c);
      const level = 1 / hypot(1, climb);
      const lean = Math.atan(slope(c, -s));
      const nose: Vec3 = [s * level, climb * level, c * level];
      for (const k of [0, 1, 2] as const) spot[k] = at[k];
      const drawn = { position: spot, nose, beat: 0.6, bend: 0.35, rise: -0.1, push: 0 };
      if (now === 'whole' && whole && flesh < whole.most) {
        spot[1] += 0.36 - 0.6 * sunk;
        whole.put(flesh++, { ...drawn, roll: 1.38 - lean }, 0, 0);
      }
      if (now === 'bones' && bones && frames < bones.most) {
        spot[1] -= 0.02 + 0.42 * sunk;
        bones.put(frames++, { ...drawn, roll: -lean }, 0, 0);
      }
      cast.trace('mows_beds', at, nose, lying, now === 'whole' ? 1 : 0.9 - 0.3 * sunk);
    }
    whole?.show(flesh);
    bones?.show(frames);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.traces?.dispose();
    this.cast?.dispose();
    this.bands.length = this.remains.length = this.falling.length = this.pairs.length = 0;
    this.hosts.clear();
    this.ways.clear();
    this.due.clear();
    this.traces = this.cast = this.services = this.whole = this.bones = null;
  }
}

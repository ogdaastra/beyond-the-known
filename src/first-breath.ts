import { Vector3 } from 'three';
import { z } from 'zod';
import {
  audioCueId,
  type AudioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type LargeBody,
  type Looming,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec3,
} from './contracts';
import { FirstLine, type Say } from './ui/first-line';
import type { Shoal } from './wildlife';
import { Familiar } from './wildlife/familiar';
import type { Neighbour } from './wildlife/living-sea';
import { laneBy, PasserBy, type Bed } from './wildlife/passer-by';
import { PasserSkin } from './wildlife/passer-skin';

const { cos, exp, hypot, max, min, random, sin } = Math;
const clamp = (n: number) => max(0, min(1, n));
const ease = (n: number, from: number, to: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/**
 * What the first minutes of a new game are doing. It begins on their back in the cabin, and only the
 * sea can take it further.
 */
export type Act =
  | 'off'
  /** They wake up, and find their way out and down to the water. */
  | 'wakes'
  /** Calm water, and fish. */
  | 'calm'
  /** Nothing is left but their heart, and something comes. */
  | 'comes'
  /** It is beside them. */
  | 'listens'
  /** It goes on its way. */
  | 'passes'
  /** They came up, or got out. It has gone, and will be back. */
  | 'broken'
  /** Everything is as it was, but for them. */
  | 'after';

/** Seconds in the water before anything happens, and seconds after which any depth will do. */
const [CALM, ANYWHERE] = [13, 50];
/** How much the way past them may be short of water, in metres. */
const [ROOMY, TIGHT] = [0.95, 1.7];
/** Metres under a swimmer, of all the water that there is. */
const [LEAST, MOST] = [5.2, 24];
/** Less air than this is no time to begin. */
const AIR = 0.35;
/** Metres to it at which the line comes up, and seconds that somebody has to read it. */
const [SAYS, READS] = [15, 3.2];
/** Seconds with their head out of the water before it is over for now, and how often it comes again. */
const [UP, TRIES] = [2.5, 3];
/** Metres to the nearest part of it from which the sea opens again. */
const CLEAR = 8;
/** Seconds after the gasp until the name of the game, and until everything is theirs. */
const [NAMED, THEIRS] = [3, 9.5];
/** Seconds in which the way past the opening is on offer, and that somebody lies still or treads water. */
const [OFFERED, STUCK] = [16, 6];
/** Seconds on dry land until they are told of the keys for that after all. */
const ASHORE = 75;
/** Where the shoal waits, and where it leads them, on XZ. It keeps a few metres ahead of them. */
const [WAITS, LEADS] = [
  [-1, -3],
  [-6, -25],
] as const;
const AHEAD = 5;
/** Metres that anything else so large has to be away. There is only ever one. */
const ALONE = 45;
/** Metres from their ear to the breath that they hear before all else. It is far off, but it feels that near. */
const EAR = 0.3;
const BREATHES = 0.17;
/** All that is left of the sound of the world while it is there. */
const LEFT: ReadonlySet<AudioCueId> = new Set(
  ['under_breath', 'giant_heart', 'giant_heart_on'].map(audioCueId),
);

const section = z.object({ due: z.boolean() });

/** What only the composition root can say. */
export interface FirstTime {
  /** Puts them on their back in the cabin. Resolves once they are on their feet. */
  wake(): Promise<void>;
  /** Out in the open, where every game used to begin. */
  stepOut(): void;
  /** How much of the light in the cabin is on, from 0 to 1, and whether they are still in there. */
  cabin(share: number): void;
  readonly inside: () => boolean;
  /** They swim, and nothing carries them or keeps them dry. */
  readonly swims: () => boolean;
  /** Their own air, from 0 to 1, and a chest full of it. */
  readonly air: () => number;
  fill(): void;
  /** They hold their breath, and how plainly they gave themselves away, from 0 to 1. */
  readonly holds: () => boolean;
  readonly noise: () => number;
  /** Metres a second. */
  readonly pace: () => number;
  gasp(): void;
  /** The one shoal that shows them the way, and what all the small ones are afraid of. */
  readonly shoal: () => Shoal | undefined;
  readonly frights: () => Neighbour[] | undefined;
  /** Metres to anything else as large as that. */
  readonly crowd: () => number;
  /** The game is theirs from here on. */
  over(): void;
  /** Another page has the keys. */
  readonly busy: () => boolean;
}

/**
 * The first minutes of every new game: waking up, the sea, and what is in it. It teaches one thing,
 * and it can harm nobody. A save from before this has never heard of it.
 */
export class FirstBreath implements GameSystem {
  readonly id = 'first-breath';
  /** After the animals, and before what the sea sounds like. */
  readonly order = SYSTEM_ORDER.gameplay + 6;
  readonly passer = new PasserBy();
  readonly body: LargeBody = this.passer.body();
  act: Act = 'off';
  /** How far the sea has closed in, from 0 to 1. */
  gloom = 0;
  private due = false;
  private since = 0;
  private wet = 0;
  private dry = 0;
  private out = 0;
  private tries = 0;
  private asks = 0;
  private still = 0;
  private lit = 1;
  private drip = 0.8;
  private breath = 0.4;
  private draws = true;
  private up = false;
  private told = 0;
  private warned = false;
  private gasped = false;
  private held = false;
  private sighed = false;
  private named = false;
  private lessons = false;
  private skin: PasserSkin | null = null;
  private line: FirstLine | null = null;
  private services: GameServices | null = null;
  private readonly time = { value: 0 };
  /** For now that shoal is afraid of nobody. What it really knows of them is kept meanwhile. */
  private readonly tame = new Familiar();
  private knew: Familiar | null = null;
  private readonly eye: [number, number, number] = [0, 0, 0];
  private readonly look = new Vector3();
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly they: FirstTime,
  ) {}

  /** It is about, and they are to have no other worry: their air does not run down. */
  get airless(): boolean {
    return this.act === 'comes' || this.act === 'listens' || this.act === 'passes';
  }
  /** What they let go of now is relief. */
  get relieved(): boolean {
    return this.act === 'passes';
  }
  /** Nothing else large has any part in this. Somebody who stays in the shallows for long is on their own. */
  get alone(): boolean {
    return this.running ? this.act !== 'wakes' && (this.act !== 'calm' || this.wet < 60) : false;
  }
  /** For whatever makes the sea go quiet. */
  get looming(): readonly Looming[] {
    return this.passer.about && this.act !== 'after' ? [this.passer.looming()] : [];
  }

  init(services: GameServices): void {
    this.services = services;
    const enter = (event: KeyboardEvent) => {
      if (event.repeat || !/^(Numpad)?Enter$/.test(event.code) || !this.offered()) return;
      event.preventDefault();
      this.skip();
    };
    window.addEventListener('keydown', enter);
    this.off.push(
      () => {
        window.removeEventListener('keydown', enter);
      },
      services.bus.on('survival:collapsed', () => {
        if (this.act !== 'off') this.end();
      }),
    );
  }

  /** A new game, and nobody has seen any of it yet. Before anything is drawn. */
  arm(): void {
    const { services } = this;
    if (!services) return;
    this.due = true;
    this.skin ??= new PasserSkin(services.render, this.time);
    this.line ??= new FirstLine(this.root, services.input, () => {
      this.skip();
    });
    this.to('wakes');
    this.up = this.lessons = false;
    this.lit = 0.12;
    this.they.cabin(this.lit);
  }

  /** They open their eyes. */
  begin(): void {
    if (this.act !== 'wakes') return;
    void this.they.wake().then(() => {
      this.up = true;
      this.still = 0;
    });
  }

  private offered(): boolean {
    return this.act === 'wakes' && this.since < OFFERED && !this.they.busy();
  }
  /** Whether there is anything left to skip. */
  get running(): boolean {
    return this.act !== 'off' && this.act !== 'after';
  }
  /** Straight to the game, wherever they are. */
  skip(): void {
    if (!this.running) return;
    const { they } = this;
    if (they.inside()) they.stepOut();
    this.end();
  }

  private end(): void {
    this.due = false;
    this.act = 'off';
    this.gloom = 0;
    this.passer.vanish();
    this.befriend(false);
    this.root.removeAttribute('data-hushed');
    this.they.cabin(1);
    this.services?.render.setGloom?.(0);
    this.services?.audio.only?.(null);
    this.services?.render.setSeaShade?.(null);
    this.skin?.dispose();
    this.line?.dispose();
    this.skin = this.line = null;
    this.teach();
  }
  private teach(): void {
    if (this.lessons) return;
    this.lessons = true;
    this.they.over();
  }

  private to(act: Act): void {
    this.act = act;
    this.since = 0;
  }
  private say(what: Say): void {
    this.line?.say(this.they.busy() ? null : what);
  }
  private play(cue: string, position?: Vec3, volume = 1): void {
    this.services?.audio.play(audioCueId(cue), { volume, ...(position && { position }) });
  }

  private readonly bed: Bed = (x, z) =>
    this.services?.world.heightAt(x, z, min(-1, this.eye[1] + 4)) ?? null;

  update(dt: number): void {
    const { services, they, eye } = this;
    if (!services || this.act === 'off') return;
    const { audio, clock, render } = services;
    this.line?.offer(this.offered());
    if (clock.paused || dt <= 0) return;
    this.since += dt;
    this.time.value += dt;
    render.camera.position.toArray(eye);
    const under = eye[1] < -0.15;
    const swims = they.swims();
    this.wet = swims ? this.wet + dt : 0;
    // Nothing on the screen has anything to say while it is there, but for the one line.
    this.root.toggleAttribute('data-hushed', this.airless && !this.gasped);
    this.out = swims && under ? 0 : this.out + dt;
    if (this.act === 'wakes') this.waken(dt, swims);
    else if (this.act === 'calm') this.wait(dt, under, services);
    else if (this.act === 'comes' || this.act === 'listens') this.meet(dt);
    else if (this.act === 'passes') this.pass();
    else if (this.act === 'broken') this.recover();
    else this.settle();
    // It is quick to close in, and takes its time to open.
    const shut = this.airless && !this.gasped;
    this.gloom += (Number(shut) - this.gloom) * (1 - exp(-dt * (shut ? 0.8 : 0.4)));
    if (this.gloom < 0.004) this.gloom = 0;
    render.setGloom?.(this.gloom);
    audio.only?.(shut && this.gloom > 0.5 ? LEFT : null);
    if (this.passer.about) this.move(dt, services);
    this.lead(dt);
  }

  /** The cabin, the way down, and the first of the water. */
  private waken(dt: number, swims: boolean): void {
    const { they } = this;
    const inside = they.inside();
    // Whatever is wrong with the light in there is no better by the time that they leave.
    const goal = inside ? 0.3 + 0.05 * sin(this.since * 2.1) : 1;
    this.lit += (goal - this.lit) * (1 - exp(-dt * (inside ? 0.3 : 0.6)));
    they.cabin(this.lit);
    if (inside) {
      this.drip -= dt;
      if (this.drip <= 0) {
        this.drip = 1.3 + 2 * random();
        const [x, y, z] = this.eye;
        this.play('suit_drip', [x - 1.4, y - 0.9, z + 1.1], 0.8);
      }
      this.breath -= dt;
      if (this.breath <= 0) {
        this.breath = this.draws ? 1.7 : 2.9;
        this.play(this.draws ? 'bell_breath_in' : 'bell_breath_out', undefined, 1.2);
        this.draws = !this.draws;
      }
    }
    this.still = !this.up || they.pace() > 0.4 ? 0 : this.still + dt;
    this.say(this.still > STUCK ? 'move' : null);
    if (swims) {
      this.say(null);
      this.still = 0;
      this.to('calm');
      return;
    }
    if (this.up) this.dry += dt;
    if (this.dry > ASHORE) this.teach();
  }

  /** Nothing happens for a while, and that is the point of it. */
  private wait(dt: number, under: boolean, { render }: GameServices): void {
    const { they, eye } = this;
    // Whoever is only on top of it does not know yet that there is a way down.
    this.still = this.wet && !under ? this.still + dt : 0;
    this.say(this.still > STUCK ? 'dive' : null);
    this.asks -= dt;
    if (!under || this.wet < CALM || this.asks > 0 || they.air() < AIR || they.busy()) return;
    this.asks = 0.5;
    if (they.crowd() < ALONE) return;
    const floor = this.bed(eye[0], eye[2]);
    if (floor === null || -floor < LEAST || -floor > MOST) return;
    render.camera.getWorldDirection(this.look);
    const flat = hypot(this.look.x, this.look.z) || 1;
    const lane = laneBy(eye, [this.look.x / flat, this.look.z / flat], this.bed);
    if (lane.tight > (this.wet > ANYWHERE ? TIGHT : ROOMY)) return;
    this.passer.comes(eye, lane, this.bed);
    this.told = 0;
    this.warned = this.gasped = this.held = this.sighed = false;
    this.say(null);
    this.to('comes');
    this.services?.bus.emit('wildlife:alarm', { position: this.behind(9), metres: 40 });
  }

  /** A place so many metres from them, on the side that it comes from. */
  private behind(metres: number): Vec3 {
    const [x, y, z] = this.eye;
    const nose = this.passer.spine[0] ?? this.eye;
    const [dx, dz] = [nose[0] - x, nose[2] - z];
    const far = max(0.1, hypot(dx, dz));
    return [x + (dx / far) * metres, y, z + (dz / far) * metres];
  }

  private meet(dt: number): void {
    const { passer, they } = this;
    if (this.out > UP) {
      passer.goes();
      this.say(null);
      this.to('broken');
      return;
    }
    if (!this.warned && passer.far < 22) {
      this.warned = true;
      const cue = audioCueId('under_breath');
      const near = () => this.behind(EAR);
      this.services?.audio.play(cue, { position: near(), along: near, volume: BREATHES });
    }
    const near = passer.far < SAYS || this.act === 'listens';
    if (near) this.told += dt;
    this.say(near && !they.holds() ? 'hold' : null);
    if (passer.mood === 'listens' && this.act === 'comes') this.to('listens');
    if (this.act === 'listens' && (passer.mood === 'turns' || passer.mood === 'goes')) {
      this.say(null);
      this.to('passes');
    }
  }

  /** How plainly it hears them, from 0 to 1. */
  private heard(): number {
    const { they } = this;
    const given = they.noise();
    if (given > 0.15) return max(0.5, given);
    if (they.holds() || this.told < READS) return 0;
    return min(1, 0.55 + 0.3 * they.pace());
  }

  private pass(): void {
    const { passer, they } = this;
    // Some let go of it sooner than that, and gasp then.
    if (!this.held && they.holds()) this.held = true;
    else if (this.held && !they.holds()) this.sighed = true;
    const gone = passer.mood === 'away' || (passer.mood === 'goes' && this.gone() > CLEAR);
    if (!gone || this.gasped) {
      if (this.gasped && this.since > 0.2) this.to('after');
      return;
    }
    this.gasped = true;
    if (!this.sighed) they.gasp();
    they.fill();
    const shoal = they.shoal();
    if (shoal) {
      const [x, y, z] = this.eye;
      const { x: ax, z: az } = this.look;
      this.services?.render.camera.getWorldDirection(this.look);
      shoal.home[0] = x + ax * 15;
      shoal.home[1] = y;
      shoal.home[2] = z + az * 15;
      shoal.forget();
    }
  }
  /** Metres to the end of its tail, once that has gone by them. */
  private gone(): number {
    const { spine, far } = this.passer;
    const [end, before] = [spine[spine.length - 1], spine[spine.length - 3]];
    if (!end || !before) return Infinity;
    const [x, , zed] = this.eye;
    const [away, back] = [end, before].map((at) => hypot(at[0] - x, at[2] - zed));
    return (back ?? 0) > (away ?? 0) ? far : 0;
  }

  /** They are out of it for now. It comes back for whoever goes down again, but not for ever. */
  private recover(): void {
    const { passer } = this;
    if (passer.about && (passer.far < 45 || this.since < 9) && this.since < 45) return;
    this.passer.vanish();
    this.tries++;
    this.wet = 0;
    if (this.tries >= TRIES) this.end();
    else this.to('calm');
  }

  /** The fish are back. */
  private settle(): void {
    if (!this.named && this.since > NAMED) {
      this.named = true;
      this.line?.title();
    }
    if (this.since > THEIRS && !this.passer.about) this.end();
  }

  private move(dt: number, { render }: GameServices): void {
    const { passer, eye } = this;
    passer.update(dt, eye, this.bed, this.act === 'listens' ? this.heard() : 0);
    this.skin?.follow(passer);
    const [a, , , , b, , , , , c] = passer.spine;
    render.setSeaShade?.(passer.about && a && b && c ? [a, b, c] : null, 2.4, 0.5);
    const nose = passer.spine[0];
    // Nothing small is anywhere near it.
    if (nose && passer.about && !this.gasped)
      this.they.frights()?.push({ position: [nose[0], nose[1], nose[2]], reach: 34, hunts: true });
  }

  private befriend(on: boolean): void {
    const shoal = this.they.shoal();
    if (!shoal || on === !!this.knew) return;
    if (this.knew) {
      shoal.familiar = this.knew;
      this.knew = null;
      return;
    }
    this.knew = shoal.familiar;
    this.tame.known = 1;
    shoal.familiar = this.tame;
  }

  /** The shoal lets nobody catch up, and nobody fall behind. It goes round whoever is among it. */
  private lead(dt: number): void {
    const shoal = this.they.shoal();
    if (!shoal) return;
    const { home } = shoal;
    this.befriend(!this.airless || this.gasped);
    if (this.act === 'wakes' || this.act === 'calm') {
      const [x, , z] = this.eye;
      const [wx, wz] = [LEADS[0] - WAITS[0], LEADS[1] - WAITS[1]];
      const long = hypot(wx, wz);
      const along = ((x - WAITS[0]) * wx + (z - WAITS[1]) * wz) / long + AHEAD;
      const t = clamp(along / long);
      const [gx, gz] = [WAITS[0] + wx * t, WAITS[1] + wz * t];
      const floor = this.bed(gx, gz) ?? -8;
      home[0] = gx;
      home[1] = max(floor + 1.6, -3.4 - 1.4 * t);
      home[2] = gz;
      shoal.range = 1.4;
      // Until they are in there with it, nobody sees how it got to where it is.
      const strays = this.act === 'wakes' ? 6 : 30;
      if (hypot(shoal.middle[0] - gx, shoal.middle[2] - gz) > strays) shoal.forget();
      const close = hypot(shoal.middle[0] - x, shoal.middle[2] - z);
      if (this.act === 'calm' && close < 7 && this.wet > 6)
        shoal.company = min(0.75, shoal.company + dt * 0.55);
    } else if (this.airless && !this.gasped) {
      // As far from it as they can get.
      const [x, y, z] = this.eye;
      const way = this.behind(-70);
      [home[0], home[1], home[2]] = [way[0], y, way[2]];
      if (this.since > 4 && this.act === 'comes' && hypot(home[0] - x, home[2] - z) > 40)
        shoal.fear = 1;
    } else if (this.act === 'after' || this.gasped) {
      const [x, y, z] = this.eye;
      const { x: ax, z: az } =
        this.services?.render.camera.getWorldDirection(this.look) ?? this.look;
      const near = 4 + 9 * (1 - ease(this.since, 0, 5));
      home[0] = x + ax * near + cos(this.since) * 0.5;
      home[1] = max((this.bed(home[0], home[2]) ?? -99) + 1.6, min(-2, y));
      home[2] = z + az * near;
      shoal.company = min(0.6, shoal.company + dt * 0.5);
    }
  }

  saveProvider(): SaveSectionProvider<z.infer<typeof section>> {
    return {
      key: 'first_breath',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({ due: this.due && this.act !== 'after' }),
      restore: ({ due }) => {
        this.reset();
        // Wherever they are, it goes on with the water.
        if (!due) return;
        this.arm();
        this.up = true;
        this.lit = 1;
        this.they.cabin(1);
        this.since = OFFERED;
      },
      reset: () => {
        this.reset();
      },
    };
  }
  private reset(): void {
    this.lessons = true;
    this.end();
    this.wet = this.dry = this.tries = this.still = 0;
    this.named = this.gasped = false;
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.reset();
    this.services = null;
  }
}

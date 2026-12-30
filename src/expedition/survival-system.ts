import {
  audioCueId,
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Strain,
  type SurvivalMode,
  type Unsubscribe,
  type Vec2,
  type Vec3,
} from '../contracts';
import type { Expedition } from './expedition';
import { FieldBags } from './field-bags';
import { inCabin } from './survey-craft';
import { SUIT_METRES, type Surroundings } from './survival';
import { afterMenu } from './after-menu';
import { craftFloor, floorOf, type Floor } from './home-floors';

const ROOF_SECONDS = 0.5;
const ROOF_METRES = 24;
/** Seconds for the wet to leave a suit in open air. */
const DRY_SECONDS = 80;
const VEIL_MS = 1300;
const HELD_MS = 1500;
const up: Vec3 = [0, 1, 0];
/** Below this the only air is gas under a roof of rock, and the sea presses on it as hard as ever. */
const PRESSED = -335;

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}

/** What the rest of the game does for somebody who cannot go on. */
export interface Rescue {
  /** At the controls of a vehicle, which looks after whoever is in it. */
  aboard(): boolean;
  /** Metres a second that the explorer swims upwards, or down below 0. */
  climb(): number;
  /** Set the explorer down on this floor, once the ground and the walls there are ready. */
  bring(feet: Vec3, yaw: number, call: AbortSignal): Promise<void>;
  still(): boolean;
  /** The home that they are in is on its way somewhere else. */
  adrift(): boolean;
}

const falls: Record<Strain, string> = {
  cold: 'The cold has you.',
  heat: 'The heat is too much.',
  pressure: 'The sea closes in.',
  air: 'There is no more air.',
  bends: 'Everything goes black.',
  hunger: 'You have nothing left.',
  thirst: 'You have nothing left.',
};

/** Reads the world into the survival rules, and says what they mean before it is too late. */
export class SurvivalSystem implements GameSystem {
  readonly id = 'survival';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly veil = document.createElement('div');
  private readonly bags: FieldBags;
  private vents: readonly (readonly [x: number, z: number, reach: number])[] = [];
  private inside: Surroundings['inside'] = null;
  private airless = false;
  private thawed = false;
  private roof = false;
  private roofIn = 0;
  private wet = 0;
  private timer = 0;
  /** A rescue on its way. Loading another save calls it off. */
  private rescuing: AbortController | null = null;
  private told = '';
  private last: Strain | null = null;
  private warned = { cold: 1, body: 1, food: 1, water: 1, depth: false };
  /** Warnings of going too fast that have been said. */
  private hurried = 0;
  private readonly timers = new Map<string, number>();

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    interactions: Registrar,
    private readonly rescue: Rescue,
  ) {
    this.bags = new FieldBags(kit, interactions, () => rescue.still());
    this.veil.className = 'rest-veil';
    this.veil.hidden = true;
    this.veil.setAttribute('role', 'status');
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Survival already active');
    this.services = services;
    const { bus, content } = services;
    this.root.append(this.veil);
    this.vents = (content.bundle.deposits ?? []).flatMap(({ heatMetres, sites }) =>
      heatMetres ? sites.map(([x, z]) => [x, z, heatMetres] as const) : [],
    );
    this.bags.init(services);
    this.off.push(
      bus.on('shelter:changed', ({ inside, powered }) => {
        this.inside = inside ? (powered ? 'warm' : 'stale') : null;
      }),
      bus.on('player:dive-changed', ({ breath, phase }) => {
        this.airless = phase === 'ascending' && breath <= 0.02;
      }),
      bus.on('save:loaded', () => {
        this.rescuing?.abort();
        this.settle();
      }),
      bus.on('engine:ready', () => {
        this.settle();
      }),
    );
  }

  /** An animal has pushed the explorer off its ground. */
  shoved(): void {
    if (this.rescuing) return;
    this.kit.survival.knock(0.16);
    this.say('It shoved you out. Leave it some room.');
  }

  /** Take the loaded levels as they are, without announcing them again. */
  private settle(): void {
    const { warmth, condition, food, water } = this.kit.survival;
    this.warned = { cold: warmth, body: condition, food, water, depth: false };
    this.hurried = this.kit.survival.bends.warnings;
    this.wet = 0;
    this.airless = false;
    this.last = null;
    this.told = '';
    this.timers.clear();
    this.bags.refresh();
    this.report();
  }

  update(dt: number): void {
    const { services, kit } = this;
    if (!services || services.clock.paused || this.rescuing) return;
    const { sky } = services;
    if (!sky) return;
    const { survival } = kit;
    const { x, y, z } = services.render.camera.position;
    const eye: Vec3 = [x, y, z];
    const sample = services.world.sampleWater(eye);
    const aboard = this.rescue.aboard();
    const inside = aboard || inCabin(eye) ? 'warm' : this.inside;
    const pressed = y < PRESSED && sample.around;
    const depth = inside ? 0 : pressed ? pressed : sample.submerged ? sample.depth : 0;
    this.wet = depth > 0 ? 1 : Math.max(0, this.wet - (dt / DRY_SECONDS) * (inside ? 6 : 1));
    this.roofIn -= dt;
    if (this.roofIn <= 0) {
      this.roofIn = ROOF_SECONDS;
      this.roof =
        !depth && services.physics.raycast(eye, up, ROOF_METRES, ['built', 'terrain']) !== null;
    }
    let vent = Infinity;
    let ventReach = 1;
    if (depth > 0)
      for (const [vx, vz, reach] of this.vents) {
        const flat = Math.hypot(vx - x, vz - z);
        if (flat > reach) continue;
        const bed = services.world.heightAt(vx, vz);
        // It warms the sea over it, and not whatever there is under that.
        if (bed !== null && y < bed - 4) continue;
        // The plume rises, so being above it counts for less than being beside it.
        const metres = bed === null ? Infinity : Math.hypot(flat, Math.max(0, y - bed - 1) * 0.6);
        if (metres < vent) {
          vent = metres;
          ventReach = reach;
        }
      }
    survival.step(dt, {
      depth,
      height: y,
      inside,
      roof: this.roof,
      vent,
      ventReach,
      airless: this.airless && !aboard,
      wet: this.wet,
      climb: depth > 0 ? this.rescue.climb() : 0,
      sky,
    });
    this.warn(depth, dt);
    this.report();
    this.bags.update(services);
    // A vehicle looks after whoever is in it, even somebody who is starving.
    if (survival.condition > 0) return;
    if (aboard) survival.condition = 0.02;
    else if (survival.oneLife) this.end(services, survival.strain ?? 'cold');
    else void this.collapse(services, survival.strain ?? 'cold');
  }

  private report(): void {
    const { warmth, condition, food, water, temperature, strain } = this.kit.survival;
    const degrees = Math.round(temperature);
    const now = [warmth, condition, food, water].map((level) => Math.ceil(level * 100));
    const key = `${now.join()} ${String(degrees)} ${strain ?? ''}`;
    if (key === this.told) return;
    this.told = key;
    this.services?.bus.emit('survival:changed', {
      warmth,
      condition,
      food,
      water,
      temperature: degrees,
      strain,
    });
  }

  // ----------------------------------------------------------------------------- Warnings

  private say(text: string): void {
    this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }

  /** A sound that comes back for as long as something goes on. Only the first has a caption. */
  private sound(name: string, on: boolean, every: number, dt: number): void {
    const left = this.timers.get(name);
    if (!on) {
      // Forget it only after a pause, so a level that hovers does not repeat its caption.
      if (left !== undefined) {
        if (left < -8) this.timers.delete(name);
        else this.timers.set(name, Math.min(0, left) - dt);
      }
      return;
    }
    if (left !== undefined && left - dt > 0) {
      this.timers.set(name, left - dt);
      return;
    }
    this.timers.set(name, every);
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(left === undefined ? name : `${name}_on`),
      position: null,
    });
  }

  /** Said once on the way down, and again only after a real recovery. */
  private crossed(key: 'cold' | 'body' | 'food' | 'water', level: number, at: readonly number[]) {
    const before = this.warned[key];
    if (level > before + 0.25 || level === 1) this.warned[key] = level;
    const passed = at.filter((mark) => before > mark && level <= mark);
    if (!passed.length) return null;
    this.warned[key] = level;
    return Math.min(...passed);
  }

  private warn(depth: number, dt: number): void {
    const { survival } = this.kit;
    const { rated, strain, warmth, condition, rules } = survival;

    // Said to somebody who was getting cold, once for each time that they were.
    if (warmth > 0.8 || (depth > 0 && warmth < 0.5)) this.thawed = false;
    else if (this.roof && !this.inside && !depth && !this.thawed && warmth < 0.6) {
      this.thawed = true;
      this.say('Out of the weather. You are getting warmer.');
    }

    const cold = this.crossed('cold', warmth, [0.5, 0.2, 0]);
    if (cold === 0.5)
      this.say(
        depth
          ? 'The cold of the water is getting through the suit.'
          : 'The cold is getting through. Find a roof, a warm room or the sun.',
      );
    if (cold === 0.2) this.say('Very cold. Your hands are slow. Get warm soon.');
    if (cold === 0) this.say('Too cold to go on for long.');

    const body = this.crossed('body', condition, [0.5, 0.2]);
    if (body === 0.5) this.say('You are hurt. Rest somewhere warm, or use a gum dressing.');
    if (body === 0.2) this.say('You cannot take much more of this.');

    if (rules.needs) {
      const food = this.crossed('food', survival.food, [0.3, 0]);
      if (food !== null) this.say(food ? 'You are hungry.' : 'You are starving.');
      const water = this.crossed('water', survival.water, [0.3, 0]);
      if (water !== null) this.say(water ? 'You are thirsty.' : 'You have to find water.');
    }

    const near = depth > rated - 3;
    if (near && !this.warned.depth)
      this.say(`This suit is made for ${String(Math.round(rated))} metres of water.`);
    if (near || depth < rated - 8) this.warned.depth = near;
    if (strain !== this.last) {
      if (strain === 'pressure') this.say('Too deep. The suit is giving way.');
      const { scald, brine } = survival.bath;
      if (strain === 'heat')
        this.say(
          brine > scald
            ? 'The brine burns through every seam. Get up out of it.'
            : scald
              ? 'The water scalds. Get out of it.'
              : 'The water scalds. Back away from the vent.',
        );
      this.last = strain;
    }

    const { bends } = survival;
    if (bends.warnings !== this.hurried) {
      this.hurried = bends.warnings;
      const way = bends.way === 'up' ? 'coming up' : 'going down';
      this.say(
        bends.worse
          ? 'Your sight is going. Stop where you are until it clears.'
          : `You are ${way} too fast. Slow down.`,
      );
    }

    this.sound('suit_creak', near, strain === 'pressure' ? 2.1 : 6, dt);
    this.sound('shiver', warmth < 0.3 && depth === 0, warmth < 0.1 ? 5 : 8, dt);
    this.sound('wrist_heat', strain === 'heat', 4.5, dt);
    // Without any air their own heart is so loud already (last-air.ts).
    this.sound('pulse', condition < 0.3 && !this.airless, 0.95 + 1.6 * condition, dt);
  }

  // ----------------------------------------------------------------------------- Rescue

  /** The nearest floor that is the explorer's own: a warm room, or the survey craft. */
  private haven([x, , z]: Vec3): Floor {
    let best: Floor = craftFloor;
    const far = (feet: Vec3) => Math.hypot(feet[0] - x, feet[2] - z);
    const { habitats } = this.kit;
    for (const home of habitats.homes) {
      const { power } = home;
      if (power.charge <= 0.01 && power.perSecond <= 0) continue;
      const floor = floorOf(habitats, home);
      if (floor && far(floor.feet) < far(best.feet)) best = floor;
    }
    return best;
  }

  /** Stop everything where the explorer is, and let the dark come down on it. */
  private fall({ bus, clock, render }: GameServices, strain: Strain) {
    const { veil } = this;
    const { x, y, z } = render.camera.position;
    const at: Vec3 = [x, y, z];
    const { signal } = (this.rescuing = new AbortController());
    clock.setPaused(true);
    bus.emit('engine:paused', { paused: true });
    bus.emit('survival:collapsed', { strain, position: at });
    const { scald, brine } = this.kit.survival.bath;
    const words = strain === 'heat' && brine > scald ? 'The brine has you.' : falls[strain];
    veil.hidden = false;
    veil.textContent = words;
    veil.dataset['still'] = String(this.rescue.still());
    requestAnimationFrame(() => veil.toggleAttribute('data-down', true));
    return { at, signal, words };
  }

  /** Permanent death. The game stays as it is, in the dark, until it is left. */
  private end(services: GameServices, strain: Strain): void {
    const { words } = this.fall(services, strain);
    services.bus.emit('survival:ended', { words });
  }

  /** The suit walks home on its own. Nothing worn is ever lost, and nobody dies. */
  private async collapse(services: GameServices, strain: Strain): Promise<void> {
    const { kit, veil, rescue } = this;
    const { bus, clock, sky } = services;
    const { survival } = kit;
    const { at, signal } = this.fall(services, strain);
    const wanted = () => !signal.aborted;
    const wait = (ms: number) =>
      new Promise<void>((done) => {
        this.timer = window.setTimeout(done, ms);
      });
    await wait(VEIL_MS);

    let words = '';
    if (wanted()) {
      const { lost, drops } = survival.rules;
      const left = drops ? this.bags.drop(this.resting(services, at)) : 0;
      const haven = this.haven(at);
      veil.textContent = `The suit is bringing you to ${haven.name}.`;
      const [arrived] = await Promise.allSettled([
        rescue.bring(haven.feet, haven.yaw, signal),
        wait(HELD_MS),
      ]);
      if (wanted()) {
        if (lost) {
          kit.pass(lost, sky?.ahead(lost));
          sky?.pass(lost);
          if (sky) kit.habitats.shine(sky.daylight);
        }
        survival.wake();
        this.settle();
        // A failed journey leaves them where they fell, but well enough to walk.
        words =
          arrived.status === 'fulfilled'
            ? `You come round in ${haven.name}.`
            : 'You come round where you fell.';
        if (left) words += ' Your materials are in a field bag, where you fell.';
        bus.emit('audio:cue', { cue: audioCueId('suit_vent'), position: null });
      }
    }
    veil.toggleAttribute('data-down', false);
    await wait(VEIL_MS / 2);
    veil.hidden = true;
    this.rescuing = null;
    afterMenu(this.root, () => {
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
    });
    if (!words) return;
    this.say(words);
    bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /** Where a bag ends up: on the ground, or hanging in water a bare suit can go back to. */
  private resting({ world, physics }: GameServices, [x, y, z]: Vec3): Vec3 {
    const feet = Math.max(y - 1.6, world.heightAt(x, z, y) ?? -Infinity);
    const rise = 3 - SUIT_METRES - feet;
    if (rise > 0 && !physics.raycast([x, y, z], up, rise + 1, ['terrain', 'static']))
      return [x, feet + rise, z];
    return [x, feet, z];
  }

  /** The wind of a storm, for anybody moving about in the open. Metres a second, XZ. */
  get gust(): Vec2 | null {
    const sky = this.services?.sky;
    if (!sky || sky.wind < 0.6 || this.roof || this.inside || this.rescue.aboard()) return null;
    const push = 1.1 * (sky.wind - 0.5) * 2;
    this.push[0] = sky.drift[0] * push;
    this.push[1] = sky.drift[1] * push;
    return this.push;
  }
  private readonly push: [number, number] = [0, 0];

  /** Change the rules in the middle of a game, from the settings. */
  choose(mode: SurvivalMode): void {
    this.kit.survival.choose(mode);
    this.settle();
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.rescuing?.abort();
    for (const off of this.off.splice(0)) off();
    this.bags.dispose();
    this.veil.remove();
    this.services = null;
  }
}

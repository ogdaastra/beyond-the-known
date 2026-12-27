import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import type { Expedition } from './expedition';
import type { Outing } from './outing';
import { craftOrigin, inCabin } from './survey-craft';

/** Seconds between looks at the parts of the world that change slowly. */
const LOOK = 0.25;
/** Further than this in one frame was not travel. */
const LEAP = 6;
/** Seconds out after which coming home has music of its own. */
const LONG = 600;

/** Keeps the logbook while the explorer is out. It says nothing about it. */
export class OutingSystem implements GameSystem {
  readonly id = 'outing';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private last: readonly [number, number, number] | null = null;
  private lookIn = 0;
  private walked = 0;
  private depth = 0;
  private skimming = false;
  private piloting = false;
  private inside = true;
  private live = false;
  private since = 0;

  constructor(
    private readonly kit: Expedition,
    private readonly outing: Outing,
    private readonly options: {
      /** At the controls of a vehicle. */
      readonly aboard: () => boolean;
    },
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { outing, kit } = this;
    const { bus } = services;
    this.off.push(
      bus.on('engine:ready', () => {
        this.live = true;
      }),
      bus.on('save:loaded', () => {
        this.last = null;
        this.inside = true;
        this.skimming = this.piloting = false;
        this.depth = 0;
      }),
      bus.on('inventory:changed', ({ delta, reason }) => {
        if (reason === 'gathered' && delta > 0) outing.trip.gathered += delta;
      }),
      bus.on('item:handled', () => {
        outing.trip.found++;
      }),
      bus.on('scanner:scan-completed', () => {
        outing.trip.found++;
      }),
      bus.on('item:crafted', ({ item, count }) => {
        outing.trip.made += count;
        // A machine that carries somebody is built, whatever bench it came off.
        if (kit.items.get(item)?.equipment?.slot === 'drive') outing.trip.built++;
      }),
      bus.on('habitat:changed', ({ change }) => {
        if (change === 'built') outing.trip.built++;
      }),
      bus.on('discovery:recorded', () => {
        outing.trip.discovered++;
      }),
      bus.on('insight:earned', () => {
        outing.trip.discovered++;
      }),
      bus.on('recipe:learned', ({ recipe }) => {
        // With everything on record, a whole blueprint is still a find.
        if (kit.learned.has(recipe)) outing.trip.found++;
      }),
      bus.on('vehicle:changed', ({ change }) => {
        if (change === 'built') outing.trip.built++;
        if (change === 'leaking') outing.struck('leak');
        if (change === 'disabled') outing.struck('breach');
        if (change === 'sealed' || change === 'docked') outing.eased('leak');
        if (change === 'repaired') {
          outing.eased('leak');
          outing.eased('breach');
        }
      }),
      bus.on('vehicle:instruments', (now) => {
        this.piloting = !!now;
        if (!now) return;
        this.depth = now.depth;
        if (now.state === 'flat') outing.struck('flat');
        else if (now.charge > 0.05) outing.eased('flat');
      }),
      bus.on('drive:changed', ({ state, charge }) => {
        this.skimming = state === 'running';
        if (state === 'flat') outing.struck('drive');
        else if (charge > 0.2) outing.eased('drive');
      }),
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        if (!this.piloting) this.depth = depth;
        if (breath <= 0.12 && phase !== 'recovering' && phase !== 'ready') outing.struck('air');
        else if (breath > 0.5) outing.eased('air');
      }),
      bus.on('survival:collapsed', () => {
        // The suit brought them back. Nothing that was going on was beaten.
        outing.forget();
        outing.struck('fall');
      }),
    );
  }

  /** Under a warm roof of their own: the craft, or a room that has power. */
  private sheltered(services: GameServices): boolean {
    if (this.options.aboard()) return false;
    const { x, y, z } = services.render.camera.position;
    if (inCabin([x, y, z])) return true;
    const home = this.kit.habitats.roomAt([x, y, z])?.home;
    return !!home && (home.power.charge > 0.01 || home.power.perSecond > 0);
  }

  /** Metres over the ground to the nearest place that counts as home. */
  private fromHome(x: number, z: number): number {
    let best = Math.hypot(x - craftOrigin[0], z - craftOrigin[2]);
    for (const { origin } of this.kit.habitats.homes)
      best = Math.min(best, Math.hypot(x - origin[0], z - origin[2]));
    return best;
  }

  update(dt: number): void {
    const { services, outing, kit } = this;
    if (!services || !this.live || services.clock.paused) return;
    const { x, y, z } = services.render.camera.position;
    if (this.last) {
      const step = Math.hypot(x - this.last[0], y - this.last[1], z - this.last[2]);
      if (step < LEAP) this.walked += step;
    }
    this.last = [x, y, z];
    this.lookIn -= dt;
    this.since += dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK;
    // Time at home is no part of a trip.
    if (!this.inside)
      outing.step(
        this.since,
        this.walked,
        this.fromHome(x, z),
        this.depth,
        this.piloting || this.skimming,
      );
    this.since = this.walked = 0;

    const { warmth, condition } = kit.survival;
    if (warmth < 0.2) outing.struck('cold');
    else if (warmth > 0.45) outing.eased('cold');
    if (condition < 0.35) outing.struck('hurt');
    else if (condition > 0.6) outing.eased('hurt');
    const room = kit.habitats.roomAt([x, y, z])?.home;
    if (room) {
      if (room.power.charge > 0.01 || room.power.perSecond > 0) outing.eased('dark');
      else outing.struck('dark');
    }

    const inside = this.sheltered(services);
    if (inside && !this.inside) this.homecoming(services);
    this.inside = inside;
  }

  private homecoming(services: GameServices): void {
    const trip = this.outing.arrive();
    if (!trip) return;
    if (trip.seconds >= LONG) services.audio.play(audioCueId('score_home'));
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.services = null;
  }
}

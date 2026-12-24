import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { BoilPlumes, type Spout } from './boil-plume';
import { DeepCurrents, type DeepWaterPlan } from './deep-currents';
import type { Survival } from './survival';

/** Metres from which a chimney can be seen and heard. */
const HEARD = 105;
/** Seconds before the same thing is put into words again. */
const WORDLESS = 150;

export interface Wader {
  readonly survival: Pick<Survival, 'bath' | 'knock'>;
  /** How much of a blow, or of heat, the suit turns aside. */
  shielding(): number;
  /** Behind a hull, where the water does not reach them. */
  dry(): boolean;
  still(): boolean;
}

/** The water of the deep rooms, for whoever is in it: it pulls, lifts, buries, scalds and burns. */
export class DeepWater implements GameSystem {
  readonly id = 'deep-water';
  // Before the survival rules, which read what it finds.
  readonly order = SYSTEM_ORDER.gameplay + 1;
  readonly currents: DeepCurrents;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly spouts: Spout[];
  private plumes: BoilPlumes | null = null;
  private readonly states: (number | null)[];
  private readonly told = new Map<string, number>();
  private buried = 0;
  private burnt: number | null = null;
  private rising = false;
  private drew = 0;
  private looked = 0;

  constructor(
    private readonly plan: DeepWaterPlan,
    /** Whether a point is anywhere that this has to be worked out for. */
    private readonly near: (at: Vec3) => boolean,
    private readonly wader: Wader,
  ) {
    this.currents = new DeepCurrents(plan);
    this.states = plan.eruptions.map(() => null);
    this.spouts = plan.eruptions.map(({ chimney }) => {
      const [x = 0, z = 0, r = 1, high = 0] = plan.chimneys[chimney] ?? [];
      return { x, y: plan.roofY - high, z, size: r * 0.85, high };
    });
  }

  init(services: GameServices): void {
    this.services = services;
    const { world, clock, bus } = services;
    const release = world.addWaterMover?.(
      (at, out) => this.near(at) && this.currents.flow(at, clock.elapsed, out),
    );
    if (release) this.off.push(release);
    this.off.push(
      bus.on('save:loaded', () => {
        this.told.clear();
        this.burnt = null;
      }),
    );
    this.plumes = new BoilPlumes(services.render, this.spouts);
  }

  private cue(name: string, position: Vec3 | null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position });
  }

  private say(key: string, text: string): void {
    const { services } = this;
    if (!services) return;
    const now = services.clock.elapsed;
    if (now - (this.told.get(key) ?? -Infinity) < WORDLESS) return;
    this.told.set(key, now);
    services.bus.emit('ui:notification', { kind: 'system', text });
  }

  /** The chimneys stand in the land, so the land knows how high they are. */
  private measure({ world }: GameServices): void {
    const { plan, currents, spouts } = this;
    let moved = false;
    for (const [n, [x, z]] of plan.chimneys.entries()) {
      if (Number.isFinite(currents.tops[n])) continue;
      const bowl = world.heightAt(x, z, plan.roofY - 6);
      if (bowl === null) continue;
      // The middle is a bowl, and what comes out of it comes over the rim.
      currents.tops[n] = bowl + 3.6;
      moved = true;
    }
    if (!moved) return;
    for (const [n, { chimney }] of plan.eruptions.entries()) {
      const [spout, top] = [spouts[n], currents.tops[chimney]];
      if (!spout || top === undefined || !Number.isFinite(top)) continue;
      spout.y = top - 1;
      spout.high = plan.roofY - top;
    }
    this.plumes?.stand();
  }

  update(dt: number): void {
    const { services, wader, plan } = this;
    if (!services || services.clock.paused) return;
    const { bath } = wader.survival;
    const { x, y, z } = services.render.camera.position;
    const eye: Vec3 = [x, y, z];
    if (!this.near(eye)) {
      bath.degrees = bath.scald = bath.brine = 0;
      this.plumes?.hide();
      this.rising = false;
      return;
    }
    this.looked -= dt;
    if (this.looked <= 0) {
      this.looked = 1.5;
      this.measure(services);
    }
    const seconds = services.clock.elapsed;
    this.watch(eye, seconds, dt);

    const wet = this.currents.soak(eye, seconds);
    const dry = wader.dry();
    bath.degrees = dry ? 0 : wet.degrees;
    bath.scald = dry ? 0 : wet.scald;
    bath.brine = dry ? 0 : wet.brine;
    if (dry) {
      this.rising = false;
      return;
    }
    this.sand(wet.sand, dt);
    if (wet.jet !== null && this.burnt !== wet.jet) {
      wader.survival.knock(0.3 * (1 - 0.7 * wader.shielding()));
      this.cue('sounding_scald', null);
      this.say('jet', 'It has boiled over. Get out from over the chimney.');
    }
    this.burnt = wet.jet;
    if (wet.lifted && !this.rising) {
      this.cue('sounding_lift', null);
      this.say('lift', 'Warm water, on its way up. It carries whoever lets it.');
    }
    this.rising = wet.lifted;

    const { mouth, lipY, coneY } = plan;
    const flat = Math.hypot(x - mouth.x, z - mouth.z);
    if (flat < mouth.lip && y < lipY + 6 && y > coneY && plan.draught(seconds) > 0.5)
      this.say('draught', 'The sea is going down the hole, and it takes you along. It has rests.');
  }

  /** Draws the eruptions, and sounds the ones that are close enough. */
  private watch([x, y, z]: Vec3, seconds: number, dt: number): void {
    const { plan, spouts, states } = this;
    let any = false;
    for (const [n, spout] of spouts.entries()) {
      const before = states[n] ?? null;
      const far = Math.hypot(spout.x - x, spout.y - y, spout.z - z);
      const now = far < HEARD ? plan.boiling(n, seconds) : null;
      states[n] = now;
      any ||= now !== null;
      if (now === null) continue;
      const at: Vec3 = [spout.x, spout.y, spout.z];
      if (before === null && now < 0) this.cue('sounding_boil_warn', at);
      if (now >= 0 && (before === null || before < 0) && now < 0.5) this.cue('sounding_boil', at);
    }
    if (any) this.plumes?.update(dt, states, this.wader.still());
    else this.plumes?.hide();

    const { mouth, lipY } = plan;
    const pull = plan.draught(seconds);
    if (pull > 0.1 && this.drew <= 0.1 && Math.hypot(x - mouth.x, y - lipY, z - mouth.z) < 90)
      this.cue('sounding_draught', [mouth.x, lipY - 6, mouth.z]);
    this.drew = pull;
  }

  private sand(under: number | null, dt: number): void {
    // Under the hole it is only what the draught has not carried off yet.
    if (under === null || under === 0) {
      this.buried = Math.max(0, this.buried - dt);
      return;
    }
    this.buried += dt;
    if (this.buried < 0.7) return;
    this.buried = -0.9;
    this.wader.survival.knock(0.07 * (1 - 0.5 * this.wader.shielding()));
    this.cue('sounding_sand', null);
    this.say('sand', 'Sand is coming down on you. Swim out from under it.');
  }

  dispose(): void {
    for (const release of this.off.splice(0)) release();
    this.plumes?.dispose();
    this.plumes = null;
    this.services = null;
  }
}

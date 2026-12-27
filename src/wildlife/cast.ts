import { Vector3 } from 'three';
import {
  audioCueId,
  discoveryId,
  entityId,
  type CreatureDefinition,
  type CreatureHabit,
  type DiscoveryId,
  type GameServices,
  type Speaker,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { Herd, type Look } from './herd';
import type { Senses } from './living-sea';
import type { Point } from './round';
import { Sighting } from '../core/sighting';

export type Part = readonly [along: number, up: number, girth: number];

/**
 * Who lives in one part of the world: a herd for each kind that is drawn, what the scanner finds of
 * it, and what is heard of it.
 */
export class Cast<Habit extends CreatureHabit> {
  readonly eye: Point = [0, 0, 0];
  readonly gaze: Point = [0, 0, 1];
  /** Seconds, for anything that sways. */
  readonly time = { value: 0 };
  private readonly herds = new Map<Habit, Herd>();
  private readonly crowds: Herd[] = [];
  private readonly sightings = new Map<Habit, Sighting>();
  private readonly found = new Map<Habit, DiscoveryId>();
  private readonly off: Unsubscribe[] = [];
  private readonly said = new Map<string, number>();
  private readonly facing = new Vector3();
  private readonly spot: Point = [0, 0, 0];

  constructor(
    private readonly services: GameServices,
    private readonly senses: Pick<Senses, 'watch'>,
  ) {}

  /** Draw up to `most` of a kind. */
  draw(habit: Habit, look: Look, most: number): Herd {
    const herd = new Herd(this.services.render, look, most, this.time);
    this.herds.set(habit, herd);
    return herd;
  }

  /** Draw up to `most` of something that is nobody: what they eat, or what they leave. */
  crowd(look: Look, most: number): Herd {
    const herd = new Herd(this.services.render, look, most, this.time);
    this.crowds.push(herd);
    return herd;
  }

  /** Let the scanner find a kind that the content has a discovery for. */
  offer(
    habit: Habit,
    { id, scanDiscovery }: Pick<CreatureDefinition, 'id' | 'scanDiscovery'>,
  ): void {
    if (!scanDiscovery) return;
    const sighting = new Sighting(this);
    const discovery = discoveryId(scanDiscovery);
    this.sightings.set(habit, sighting);
    this.found.set(habit, discovery);
    const { position, body } = sighting;
    this.off.push(
      this.senses.watch(entityId(id), discovery, {
        position,
        body,
        radius: SCAN_REACH,
        aim: 0,
        yields: true,
      }),
    );
  }

  herd(habit: Habit): Herd | undefined {
    return this.herds.get(habit);
  }

  sighting(habit: Habit): Sighting | undefined {
    return this.sightings.get(habit);
  }

  /**
   * Somebody may look at any part of it, and not only at the middle. `parts` are balls that cover
   * its body: how far along its nose each is, how far up, and how big.
   */
  trace(habit: Habit, at: Vec3, nose: Vec3, parts: readonly Part[], size = 1): void {
    const sighting = this.sightings.get(habit);
    if (!sighting) return;
    const { spot } = this;
    for (const [along, up, girth] of parts) {
      for (const k of [0, 1, 2] as const) spot[k] = at[k] + nose[k] * along * size;
      sighting.consider(spot, girth * size, up * size);
    }
  }

  /** The start of a frame: where somebody looks from, and nothing in sight yet. */
  begin(dt: number): void {
    this.time.value = (this.time.value + dt) % 7200;
    const { camera } = this.services.render;
    camera.position.toArray(this.eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    for (const sighting of this.sightings.values()) sighting.reset();
  }

  /** The end of one. What is in the journal already has nothing more to ask of the scanner. */
  end(): void {
    for (const [habit, discovery] of this.found)
      if (this.services.discovery.isRecorded(discovery)) this.sightings.get(habit)?.reset();
  }

  /**
   * A call. Its caption comes back only after `again` seconds without one. `voice` is which of its
   * kind that was, and how large. A `live` one goes on coming from wherever `at` is by then.
   */
  sing(name: string, at: Vec3, again = 60, voice?: Speaker, live = false): void {
    const now = this.time.value;
    const last = this.said.get(name);
    const quiet = last !== undefined && now >= last && now - last < again;
    if (!quiet) this.said.set(name, now);
    this.cue(quiet ? `${name}_on` : name, at, voice, live);
  }

  cue(name: string, at: Vec3, voice?: Speaker, live = false): void {
    this.services.bus.emit('audio:cue', {
      cue: audioCueId(name),
      position: [...at],
      ...(voice && { voice }),
      ...(live && { along: () => at }),
    });
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    for (const herd of [...this.herds.values(), ...this.crowds.splice(0)])
      herd.dispose(this.services.render);
    this.herds.clear();
  }
}

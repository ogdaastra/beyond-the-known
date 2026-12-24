import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Expedition } from './expedition';
import { whereabouts } from './field-bags';
import { LIVELY, type HabitatSystem } from './habitat-system';
import type { Habitats, Home } from './habitats';
import { craftFloor } from './home-floors';
import './home-watch.css';

/** Metres at which the suit hears a home by itself. Beyond that the home needs a mast. */
const EARSHOT = 120;
/** A home that sleeps wakes when somebody comes this close, and settles a little further out. */
const WAKE = 70;
const EVERY = 0.5;
const LOW = 0.2;
/** Close enough that nobody needs to be shown the rest of the way. */
const ARRIVED = 9;

export type Word = 'steady' | 'low' | 'out' | 'silent';

const flat = ([x, , z]: Vec3, [hx, , hz]: Vec3) => Math.hypot(hx - x, hz - z);

export const powered = ({ power }: Home): boolean => power.charge > 0.01 || power.perSecond > 0;

/** Has it a mast to call with? */
export const calls = (habitats: Habitats, home: Home): boolean =>
  home.pieces.some((piece) => habitats.module(piece.module).shape === 'mast');

/**
 * What can be known about a home from here. A mast runs on its own small cell, so it can still
 * say that the power is out.
 */
export function wordFrom(habitats: Habitats, home: Home, from: Vec3): Word {
  if (flat(from, home.origin) > EARSHOT && !calls(habitats, home)) return 'silent';
  if (!powered(home)) return 'out';
  const { charge, capacity, perSecond } = home.power;
  return perSecond < 0 && charge < capacity * LOW ? 'low' : 'steady';
}

/** How many beds, tanks and benches at a home have something waiting. */
export function waiting(system: HabitatSystem, habitats: Habitats, home: Home): number {
  return home.pieces.filter(
    (piece) =>
      (habitats.module(piece.module).grows ?? piece.trial) && system.growth(home, piece) >= 1,
  ).length;
}

interface Told {
  readonly word: Word;
  readonly ready: number;
}

/** Listens to every home there is, says what cannot wait, and points the way to one of them. */
export class HomeWatch implements GameSystem {
  readonly id = 'home-watch';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly told = new Map<number, Told>();
  private readonly line = document.createElement('p');
  private since = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly system: HabitatSystem,
  ) {
    this.line.className = 'home-guide';
    this.line.hidden = true;
  }

  init(services: GameServices): void {
    this.services = services;
    this.root.append(this.line);
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.told.clear();
        this.since = EVERY;
      }),
    );
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.since += dt;
    if (this.since < EVERY) return;
    const passed = this.since;
    this.since = 0;
    const { x, y, z } = services.render.camera.position;
    const eye: Vec3 = [x, y, z];
    for (const home of this.kit.habitats.homes) this.listen(services, home, eye, passed);
    this.point(services, eye);
  }

  private listen(services: GameServices, home: Home, eye: Vec3, passed: number): void {
    const { habitats } = this.kit;
    const metres = flat(eye, home.origin);
    // Between the two distances it stays as it is, so nobody can stand where it flickers.
    if (!home.sleeps || metres < WAKE) habitats.settleDown(home, false);
    else if (metres > WAKE + 10) habitats.settleDown(home, true);
    // A home with no walls loaded looks after nothing by itself.
    if (!this.system.raised(home) && !powered(home)) this.system.hold(home, passed);

    const word = wordFrom(habitats, home, eye);
    const ready = waiting(this.system, habitats, home);
    const before = this.told.get(home.id);
    this.told.set(home.id, { word, ready });
    // Close by, the home itself says so. Out of hearing, nobody does.
    if (!before || before.word === 'silent' || word === 'silent' || metres < LIVELY) return;
    const { name } = home;
    if (word !== before.word) {
      if (word === 'out') this.call(services, `${name} calls. Its power is out.`, 'home_call');
      else if (word === 'low' && before.word === 'steady')
        this.call(services, `${name} calls. Its power is low.`, 'home_call');
      else if (before.word === 'out')
        this.call(services, `${name} calls. Its power is back.`, 'home_call');
      return;
    }
    if (word !== 'out' && ready > before.ready && ready > 0)
      this.call(services, `${name} calls. Something there is ready.`, 'home_call');
  }

  private call({ bus }: GameServices, text: string, cue: string): void {
    bus.emit('ui:notification', { kind: 'system', text });
    bus.emit('audio:cue', { cue: audioCueId(cue), position: null });
  }

  /** One quiet line at the top of the view, for as long as the player wants it. */
  private point(services: GameServices, eye: Vec3): void {
    const { kit, line } = this;
    const home = kit.habitats.homes.find(({ id }) => id === kit.guide);
    if (kit.guide !== null && kit.guide !== 0 && !home) kit.guide = null;
    line.hidden = kit.guide === null;
    if (kit.guide === null) return;
    const name = home?.name ?? 'Survey craft';
    const at = home?.origin ?? craftFloor.feet;
    if (flat(eye, at) < ARRIVED) {
      kit.guide = null;
      line.hidden = true;
      services.bus.emit('ui:notification', { kind: 'system', text: `${name}. You are here.` });
      return;
    }
    const text = `${name} · ${whereabouts(eye, services.render.camera.rotation.y, at)}`;
    if (line.textContent !== text) line.textContent = text;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.line.remove();
    this.told.clear();
    this.services = null;
  }
}

import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { afterMenu } from './after-menu';
import type { Expedition } from './expedition';
import type { Home } from './habitats';
import { craftFloor, floorOf, type Floor } from './home-floors';
import { inCabin } from './survey-craft';
import type { Rescue } from './survival-system';

const VEIL_MS = 1100;
const HELD_MS = 1400;
/** Metres the suit covers in a second when it finds its own way. */
const PACE = 2.6;
const SHORTEST = 20;
const LONGEST = 600;
/** Closer than this there is nothing to be saved by it. */
const HERE = 12;

/** "2 minutes", for a time that nobody is going to check with a watch. */
export function roughly(seconds: number): string {
  if (seconds < 50) return 'under a minute';
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes === 1 ? 'a minute' : `${String(minutes)} minutes`;
}

/**
 * The way from one home to another. The suit knows it and walks there by itself, for the time that
 * it takes. It only sets off from under a roof: the way back from out there is the player's own.
 */
export class WayBack implements GameSystem {
  readonly id = 'way-back';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private walking: AbortController | null = null;
  private timer = 0;
  private readonly off: Unsubscribe[] = [];
  private readonly veil = document.createElement('div');

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly rescue: Rescue,
  ) {
    this.veil.className = 'rest-veil';
    this.veil.hidden = true;
    this.veil.setAttribute('role', 'status');
  }

  init(services: GameServices): void {
    this.services = services;
    this.root.append(this.veil);
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.walking?.abort();
      }),
    );
  }

  /** Null is the survey craft. */
  private floor(home: Home | null): Floor | null {
    return home ? floorOf(this.kit.habitats, home) : craftFloor;
  }
  private get here(): Vec3 {
    const { x = 0, y = 0, z = 0 } = this.services?.render.camera.position ?? {};
    return [x, y, z];
  }

  /** Seconds the journey takes from here. */
  cost(home: Home | null): number {
    const floor = this.floor(home);
    if (!floor) return 0;
    const [x, y, z] = this.here;
    const metres = Math.hypot(floor.feet[0] - x, floor.feet[1] - y, floor.feet[2] - z);
    return Math.max(SHORTEST, Math.min(LONGEST, metres / PACE));
  }

  /** Why the explorer cannot leave for there now, or null. */
  refusal(home: Home | null): string | null {
    if (this.rescue.aboard()) return 'Leave the vehicle first. It cannot follow you.';
    if (this.rescue.adrift()) return 'Wait until your home has come to rest.';
    const floor = this.floor(home);
    if (!floor) return 'There is no room there to arrive in yet.';
    const [x, y, z] = this.here;
    const [fx, fy, fz] = floor.feet;
    if (Math.hypot(fx - x, fy - y, fz - z) < HERE) return 'You are already there.';
    return inCabin(this.here) || this.kit.habitats.roomAt(this.here)
      ? null
      : 'You can only set off from the survey craft or from one of your homes.';
  }

  async go(home: Home | null): Promise<void> {
    const { services, kit, veil, rescue } = this;
    const floor = this.floor(home);
    if (!services || !floor || this.walking || this.refusal(home) || services.clock.paused) return;
    const { bus, clock, sky } = services;
    const seconds = this.cost(home);
    const { signal } = (this.walking = new AbortController());
    const gone = () => signal.aborted;
    const wait = (ms: number) =>
      new Promise<void>((done) => {
        this.timer = window.setTimeout(done, ms);
      });
    clock.setPaused(true);
    bus.emit('engine:paused', { paused: true });
    veil.hidden = false;
    veil.textContent = `The suit knows the way to ${floor.name}.`;
    veil.dataset['still'] = String(rescue.still());
    requestAnimationFrame(() => veil.toggleAttribute('data-down', true));
    bus.emit('audio:cue', { cue: audioCueId('way_home'), position: null });
    await wait(VEIL_MS);
    let words = '';
    if (!gone()) {
      const [arrived] = await Promise.allSettled([
        rescue.bring(floor.feet, floor.yaw, signal),
        wait(HELD_MS),
      ]);
      // Another save may have been loaded behind the veil. Nothing here belongs to that one.
      if (!gone()) {
        if (arrived.status === 'fulfilled') {
          kit.pass(seconds, sky?.ahead(seconds));
          sky?.pass(seconds);
          if (sky) kit.habitats.shine(sky.daylight);
          kit.survival.walk(seconds);
          words = `You are back at ${floor.name}. The walk took ${roughly(seconds)}.`;
        } else words = 'The way is not clear. You are where you were.';
      }
    }
    veil.toggleAttribute('data-down', false);
    await wait(VEIL_MS / 2);
    veil.hidden = true;
    this.walking = null;
    afterMenu(this.root, () => {
      clock.setPaused(false);
      bus.emit('engine:paused', { paused: false });
    });
    if (!words) return;
    bus.emit('ui:notification', { kind: 'system', text: words });
    bus.emit('save:requested', { reason: 'checkpoint' });
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.walking?.abort();
    for (const off of this.off.splice(0)) off();
    this.veil.remove();
    this.services = null;
  }
}

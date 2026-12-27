import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';

const { exp, max, min } = Math;

/** Seconds that their lids take to come down, and to go up again. */
const [FALL, RISE] = [1.3, 0.5];
/** How far the lids have to be down before anybody begins to listen. */
const DARK = 0.55;
/** How fast they get used to it, and how fast that is over once there is something to see. */
const [SETTLES, LEAVES] = [0.75, 4.5];

export interface Lids {
  /** They see with their own eyes, and nothing else has their mind or their keys. */
  free(): boolean;
  /** How well they listen, from 0 to 1. Told in every frame that it is not nothing. */
  heeds(much: number): void;
}

/**
 * Shutting their eyes to listen. Whatever is loud because it is close, their own breath above all, sinks
 * away, and what is far off comes forward from where it is. Nothing out there waits for them meanwhile.
 */
export class ClosedEyes implements GameSystem {
  readonly id = 'closed-eyes';
  readonly order = SYSTEM_ORDER.gameplay + 5;
  /** How far the lids are down, from 0 to 1. */
  shut = 0;
  /** How well they listen, from 0 to 1, and seconds since they began to. */
  heed = 0;
  since = 0;
  private wants = false;
  /** Something has opened them. The key has to come up before it counts again. */
  private stuck = false;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly lids: Lids) {}

  /** Nothing can be seen. */
  get dark(): boolean {
    return this.shut > DARK;
  }

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('survival:collapsed', () => {
        this.startle();
      }),
      services.bus.on('save:loaded', () => {
        this.startle();
        this.shut = this.heed = this.since = 0;
        this.lids.heeds(0);
      }),
    );
  }

  /** Nobody keeps their eyes shut through this. */
  startle(): void {
    this.stuck = true;
    this.want(false);
  }

  private want(shut: boolean): void {
    if (shut === this.wants) return;
    this.wants = shut;
    this.services?.bus.emit('player:eyes-changed', { shut });
  }

  update(dt: number): void {
    const { services, lids } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    const down = services.input.isDown('close_eyes');
    const free = lids.free();
    if (!down) this.stuck = false;
    else if (!free && !this.stuck) {
      this.stuck = true;
      // Whoever only presses it once has to be told, or it would stay down for nothing.
      if (!this.wants) services.bus.emit('player:eyes-changed', { shut: false });
    }
    this.want(down && free && !this.stuck);
    this.shut = this.wants ? min(1, this.shut + dt / FALL) : max(0, this.shut - dt / RISE);
    const listens = this.wants && this.dark;
    if (!listens && !this.heed) return;
    this.since = listens ? this.since + dt : 0;
    this.heed += (Number(listens) - this.heed) * (1 - exp(-(listens ? SETTLES : LEAVES) * dt));
    if (this.heed < 0.004 && !listens) this.heed = 0;
    lids.heeds(this.heed);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}

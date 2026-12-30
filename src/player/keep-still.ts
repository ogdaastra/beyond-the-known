import {
  PETTING,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type InputAction,
  type Unsubscribe,
} from '../contracts';
import { MENU } from '../core';
import { smooth } from './springs';

const { abs, max, min } = Math;

/** Seconds until they are quite still, and until they are free again. */
const SETTLES = 0.45;
const LOOSENS = 0.35;
/**
 * Seconds of a push that mean it. A shorter one is a twitch. Whoever comes in on a held key gets
 * longer to let go of it.
 */
const MEANT = 0.22;
const HELD_ON = 1;
/** Of a stick, how far it has to be pushed. */
const PUSH = 0.5;
/** Whoever presses twice by mistake has not changed their mind. */
const TWICE = 0.3;

const ways: readonly InputAction[] = [
  'move_forward',
  'move_back',
  'move_left',
  'move_right',
  'swim_up',
  'swim_down',
];

interface Services {
  readonly clock: Pick<GameServices['clock'], 'paused'>;
  readonly input: Pick<GameServices['input'], 'amount' | 'wasPressed'>;
  readonly bus: Pick<GameServices['bus'], 'on'>;
}

/**
 * Whoever strokes an animal holds still for it: they neither drift nor look away. Anything that
 * matters more sets them free at once, and nothing holds them once the animal has gone.
 */
export class KeepStill implements GameSystem {
  /** Before the player moves. */
  readonly order = SYSTEM_ORDER.player - 1;
  private held = 0;
  /** Seconds that the hand has been on it, and that they have pushed to get away. */
  private since = 0;
  private pushed = 0;
  /** They have let go of whatever brought them here. */
  private rested = false;
  private gasping = false;
  private readonly off: Unsubscribe[] = [];
  private services: Services | null = null;

  constructor(
    /** A hand is on it now. */
    private readonly touching: () => boolean,
    /** Take the hand away. */
    private readonly letGo: () => void,
    private readonly menu: () => boolean = () => !!document.querySelector(MENU),
    /** Seconds after which nobody is kept still any longer, whatever they have their hands on. */
    private readonly most = PETTING.over + 1,
    readonly id = 'keep-still',
  ) {}

  /** How still they are held, from 0 to 1. */
  get amount(): number {
    return smooth(this.held);
  }

  init(services: Services): void {
    this.services = services;
    this.off.push(
      services.bus.on('player:dive-changed', ({ phase }) => {
        const gasping = phase === 'low' || phase === 'ascending';
        if (gasping && !this.gasping) this.end();
        this.gasping = gasping;
      }),
      services.bus.on('engine:paused', ({ paused }) => {
        if (paused) this.end();
      }),
      services.bus.on('save:loaded', () => {
        this.end();
        this.held = 0;
      }),
    );
  }

  /** Something has happened to them that comes first. */
  end(): void {
    if (this.touching()) this.letGo();
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    if (this.touching()) {
      this.since += dt;
      if (this.leaves(services, dt)) this.letGo();
    } else {
      this.since = this.pushed = 0;
      this.rested = false;
    }
    // They can still stroke it on their last breath, but then nothing may keep them down there.
    const holds = this.touching() && !this.gasping;
    this.held = max(0, min(1, this.held + (holds ? dt / SETTLES : -dt / LOOSENS)));
  }

  private leaves({ input }: Services, dt: number): boolean {
    const pushes = ways.some((way) => abs(input.amount(way)) > PUSH);
    this.pushed = pushes ? this.pushed + dt : 0;
    this.rested ||= !pushes;
    return (
      this.pushed > (this.rested ? MEANT : HELD_ON) ||
      (this.since > TWICE && input.wasPressed('interact')) ||
      this.since > this.most ||
      this.menu()
    );
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}

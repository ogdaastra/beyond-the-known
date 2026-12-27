import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type InputAction,
  type InputService,
  type Unsubscribe,
  type Vec2,
} from '../contracts';

/** What somebody has asked for in the settings. */
export interface Ease {
  /** One press starts to run, and lasts for as long as they are on their way. */
  readonly toggleRun: boolean;
  /** One press goes down, and the next one gets up. */
  readonly toggleCrouch: boolean;
  /** One press for whatever else is held: a scan, a pick, the receiver, the wrist. */
  readonly toggleHold: boolean;
}

const ways: readonly InputAction[] = [
  'move_forward',
  'move_back',
  'move_left',
  'move_right',
  'swim_up',
  'swim_down',
];
const HOLDS: readonly InputAction[] = [
  'scan',
  'interact',
  'use_equipment',
  'glance',
  'quiet',
  'hold_breath',
  'close_eyes',
];
/** Whoever reaches for one of these has looked at their wrist for long enough. */
const BUSY: readonly InputAction[] = [
  'interact',
  'scan',
  'use_equipment',
  'inventory',
  'journal',
  'build',
  'camera',
];
/** What says that a job is over, or that it cannot be done. */
const ENDS: ReadonlySet<string> = new Set(['denied', 'sample_done']);

/** Keys turn the view at this speed, in the pixels of a mouse for each second. */
const TURN: Vec2 = [820, 560];
/** A tap is for a small step. Held, it takes this many seconds to reach its full speed. */
const GATHER = 0.45;
const LEAST = 0.22;

/**
 * For hands that cannot hold a key down, or cannot move a mouse. A key that is pressed once stays
 * down for the game until it is pressed again, or until there is nothing more for it to do. And
 * the view turns with keys. Everything that reads the keys reads them through this.
 */
export class EasyHands implements GameSystem {
  readonly id = 'easy-hands';
  readonly order = SYSTEM_ORDER.input;
  private readonly kept = new Set<InputAction>();
  private readonly off: Unsubscribe[] = [];
  private clock: GameServices['clock'] | null = null;
  /** Whether the use key is held for something that nobody is told about: taking a room apart. */
  loosens: () => boolean = () => false;
  /** How hard the pointer pushes against the edges of the view, right and down, from -1 to 1. */
  edges: () => Vec2 = () => [0, 0];
  /** What can be done by holding a key at whatever is looked at. */
  private readonly offered = { target: '', scan: false, take: false };
  private piloting = false;
  private wet = false;
  private moved = false;
  private turning = 0;
  /** What the keys have turned the view by since that was last asked for, and what was said then. */
  private readonly due: [number, number] = [0, 0];
  private readonly given: [number, number] = [0, 0];
  private givenAt = -1;

  constructor(
    private readonly input: Pick<InputService, 'isDown' | 'amount' | 'wasPressed' | 'device'>,
    private readonly ease: () => Ease,
  ) {}

  /** Whether a key counts as held although nobody holds it. */
  keeps(action: InputAction): boolean {
    return this.kept.has(action);
  }

  /** How far the keys turn the view in this frame, as a mouse would. The same however often it is read. */
  get turn(): Vec2 {
    const { clock, due, given } = this;
    if (clock && this.givenAt !== clock.frame) {
      this.givenAt = clock.frame;
      [given[0], given[1]] = due;
      due[0] = due[1] = 0;
    }
    return given;
  }

  init({ bus, clock }: Pick<GameServices, 'bus' | 'clock'>): void {
    this.clock = clock;
    const { kept, offered } = this;
    this.off.push(
      bus.on('interaction:focus-changed', ({ target, verb, blocked, scan }) => {
        const other = (target ?? '') !== offered.target;
        offered.target = target ?? '';
        offered.scan = verb === 'scan' || !!scan;
        offered.take = verb === 'take' && !blocked;
        if (other || !offered.scan) kept.delete('scan');
        if (other || !offered.take) kept.delete('interact');
      }),
      bus.on('scanner:scan-completed', () => {
        kept.delete('scan');
      }),
      // Nobody goes on by themselves with what they could not keep up.
      bus.on('player:breath-held', ({ held }) => {
        if (!held) kept.delete('hold_breath');
      }),
      bus.on('player:eyes-changed', ({ shut }) => {
        if (!shut) kept.delete('close_eyes');
      }),
      bus.on('inventory:full', () => {
        kept.delete('interact');
      }),
      bus.on('audio:cue', ({ cue }) => {
        if (ENDS.has(cue) || cue.startsWith('held_')) kept.delete('interact');
      }),
      bus.on('player:movement-mode-changed', ({ mode }) => {
        const piloting = mode === 'piloting';
        this.wet = mode === 'swimming' || mode === 'diving';
        if (this.wet) kept.delete('crouch');
        if (piloting !== this.piloting) this.letGo();
        this.piloting = piloting;
      }),
      bus.on('engine:paused', ({ paused }) => {
        const low = kept.has('crouch');
        if (paused) this.letGo();
        if (low) kept.add('crouch');
      }),
      bus.on('save:loaded', () => {
        this.letGo();
      }),
    );
  }

  private letGo(): void {
    this.kept.clear();
    this.moved = false;
  }

  private toggle(action: InputAction): void {
    if (!this.kept.delete(action)) this.kept.add(action);
  }

  /** Whether there is a use for a key that stays down by itself. */
  private useful(action: InputAction): boolean {
    if (action === 'scan') return this.offered.scan;
    if (action === 'interact') return this.offered.take || this.loosens();
    if (action === 'hold_breath') return !this.piloting;
    return action !== 'quiet' || this.piloting;
  }

  update(dt: number): void {
    const { clock, input, kept } = this;
    if (!clock) return;
    if (clock.paused) {
      this.turning = this.due[0] = this.due[1] = 0;
      return;
    }
    this.look(dt);
    const { toggleRun, toggleCrouch, toggleHold } = this.ease();

    // The stick of a pad is clicked once to run as it is, and the one on the screen pushed further.
    if (!toggleRun || input.device !== 'keys') kept.delete('sprint');
    else {
      if (input.wasPressed('sprint')) {
        this.toggle('sprint');
        this.moved = false;
      }
      const going = ways.some((way) => input.amount(way) > 0);
      if (this.moved && !going) kept.delete('sprint');
      this.moved = going;
    }

    if (!toggleCrouch) kept.delete('crouch');
    else if (input.wasPressed('jump')) kept.delete('crouch');
    else if (input.wasPressed('crouch') && !this.wet && !this.piloting) this.toggle('crouch');

    if (!toggleHold) {
      for (const action of HOLDS) kept.delete(action);
      return;
    }
    for (const action of HOLDS)
      if (input.wasPressed(action) && (kept.has(action) || this.useful(action)))
        this.toggle(action);
    if (!this.useful('interact')) kept.delete('interact');
    if (BUSY.some((action) => input.wasPressed(action))) kept.delete('glance');
  }

  private look(dt: number): void {
    const { input, due } = this;
    const [right, down] = this.edges();
    const x = input.amount('look_right') - input.amount('look_left') + right;
    const y = input.amount('look_down') - input.amount('look_up') + down;
    if (!x && !y) {
      this.turning = 0;
      return;
    }
    // Nobody has asked for the last of it. They are being put down somewhere else.
    if (Math.hypot(...due) > TURN[0] / 4) due[0] = due[1] = 0;
    this.turning = Math.min(1, this.turning + dt / GATHER);
    // A slow frame is no reason to turn a long way at once.
    const step = Math.min(dt, 0.1) * (LEAST + (1 - LEAST) * this.turning ** 2);
    due[0] += x * step * TURN[0];
    due[1] += y * step * TURN[1];
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.letGo();
    this.clock = null;
  }
}

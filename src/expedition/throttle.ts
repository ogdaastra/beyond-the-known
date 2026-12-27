/** What is being pressed on this step. */
export interface Push {
  readonly up: boolean;
  readonly down: boolean;
  /** The key for more than the motors were made for: held for as long as it takes, or tapped. */
  readonly boost: boolean;
}

/** Share of the whole way that it moves in a second, and what a short tap is always good for. */
const [RATE, TAP] = [0.7, 0.1];
/** Seconds up to which a press is a tap. */
const SHORT = 0.3;

/**
 * The lever that stays where it is left, from full astern at -1 to full ahead at 1. It stops at
 * nothing, and again at full ahead, until the button is let go and pressed again. One press more
 * than full is the notch where the motors run hotter than they should.
 */
export class Throttle {
  value = 0;
  private notch = false;
  /** Which way it is being pushed, and whether it has come to a stop on this press. */
  private way = 0;
  private stopped = false;
  private owed = 0;
  private held = 0;

  get boosting(): boolean {
    return this.notch || this.held > SHORT;
  }
  /** What the motors are asked for, from -1 to 1. */
  get asked(): number {
    return this.boosting ? 1 : this.value;
  }

  /** Back to nothing, as it is found by whoever sits down. */
  rest(): void {
    this.value = this.way = this.owed = this.held = 0;
    this.notch = this.stopped = false;
  }

  step(dt: number, { up, down, boost }: Push): void {
    if (boost) this.held += dt;
    else {
      if (this.held > 0 && this.held <= SHORT && (this.notch || this.value > 0))
        this.notch = !this.notch;
      this.held = 0;
    }
    const way = Number(up) - Number(down);
    if (way !== 0 && way !== this.way) this.press(way);
    this.way = way;
    if (this.stopped || (way === 0 && this.owed === 0)) return;
    const by = way !== 0 ? way * RATE * dt : Math.sign(this.owed) * Math.min(RATE * dt, TAP);
    const left = Math.abs(this.owed) - Math.abs(by);
    this.owed = left > 1e-6 ? Math.sign(this.owed) * left : 0;
    const before = this.value;
    const next = Math.max(-1, Math.min(1, before + by));
    // It comes to rest at nothing on its way through.
    this.value = before * next < 0 || Math.abs(next) < 1e-6 ? 0 : next;
    if ((this.value === 0 && before !== 0) || Math.abs(this.value) === 1) {
      this.stopped = true;
      this.owed = 0;
    }
  }

  private press(way: number): void {
    this.owed = way * TAP;
    this.stopped = false;
    if (way > 0 && this.value === 1) this.notch = this.stopped = true;
    if (way < 0 && this.notch) {
      this.notch = false;
      this.stopped = true;
    }
  }
}

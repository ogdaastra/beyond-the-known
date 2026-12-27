/** Seconds over which what is drawn now and then becomes a rate. */
const MOMENT = 2;

/** A finite charge that refills by itself, so a flat bench is never a dead end. */
export class Reserve {
  private level: number;
  private at = 0;
  private limit: number;
  private rate: number;
  /** What was drawn a moment ago, by the second, and when it was last looked at. */
  private pulled = 0;
  private pulledAt = 0;
  constructor(
    capacity: number,
    perSecond: number,
    private readonly now: () => number,
  ) {
    this.level = this.limit = capacity;
    this.rate = perSecond;
  }
  get capacity(): number {
    return this.limit;
  }
  /** Charge gained each second. Negative while more is used than made. */
  get perSecond(): number {
    return this.rate;
  }
  /** Charge drawn each second on top of that, by benches, chargers and docks. It lags by a moment. */
  get drawing(): number {
    return this.pulled * Math.exp(-Math.max(0, this.now() - this.pulledAt) / MOMENT);
  }
  /** Time was skipped, and what was drawn in all of it was not drawn in a moment. */
  calm(): void {
    this.pulled = 0;
  }
  get charge(): number {
    const elapsed = Math.max(0, this.now() - this.at);
    return Math.max(0, Math.min(this.limit, this.level + elapsed * this.rate));
  }
  set charge(value: number) {
    this.level = Math.max(0, Math.min(this.limit, value));
    this.at = this.now();
  }
  /** New generators, loads or cells. What has been stored so far is kept, up to the new limit. */
  configure(capacity: number, perSecond: number): void {
    const held = this.charge;
    this.limit = capacity;
    this.rate = perSecond;
    this.charge = held;
  }
  /** The playtime clock jumped to a loaded save. Keep the level, not the gap. */
  rebase(): void {
    this.at = this.now();
    this.calm();
  }
  draw(amount: number): boolean {
    if (this.charge + 1e-6 < amount) return false;
    this.charge -= amount;
    this.pulled = this.drawing + amount / MOMENT;
    this.pulledAt = this.now();
    return true;
  }
}

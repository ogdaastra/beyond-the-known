/** A finite charge that refills by itself, so a flat bench is never a dead end. */
export class Reserve {
  private level: number;
  private at = 0;
  private limit: number;
  private rate: number;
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
  }
  draw(amount: number): boolean {
    if (this.charge + 1e-6 < amount) return false;
    this.charge -= amount;
    return true;
  }
}

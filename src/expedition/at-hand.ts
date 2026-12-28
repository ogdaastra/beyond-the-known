import { HAND_COMES } from '../contracts';

/** What somebody in a seat has asked for, and does not happen before their hand is on the switch. */
export class AtHand {
  private readonly due: { readonly act: () => void; left: number }[] = [];

  /** `still` is for somebody who is not shown any hands moving. */
  send(act: () => void, still: boolean): void {
    if (still) act();
    else this.due.push({ act, left: HAND_COMES });
  }
  step(dt: number): void {
    for (const one of this.due) one.left -= dt;
    while (this.due[0] && this.due[0].left <= 0) this.due.shift()?.act();
  }
  /** They are not there any more. */
  drop(): void {
    this.due.length = 0;
  }
}

/** Seconds that a key stays down under a finger, and in which it comes up again. */
const [DOWN, UP] = [0.12, 0.09];

/** How far a key is down, from 0 to 1. */
export class Tapped {
  private left = 0;
  tap(): void {
    this.left = DOWN + UP;
  }
  step(dt: number): number {
    this.left = Math.max(0, this.left - dt);
    return Math.min(1, this.left / UP);
  }
}

/** Something that is thrown from one side to the other, from 0 to 1. It snaps over. */
export const thrown = (from: number, to: number, dt: number, still: boolean): number =>
  still ? to : from + Math.sign(to - from) * Math.min(Math.abs(to - from), dt / 0.07);

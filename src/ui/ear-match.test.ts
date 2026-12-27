import { expect, it } from 'vitest';
import { EarMatch, MOST } from './ear-match';

const names = ['usual', 'a', 'b', 'c', 'd', 'e'];
const unlike = (one: string, other: string) => (one === other ? 0 : 5);
let seed = 5;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it('finds the ears of somebody who is mostly right', () => {
  let right = 0;
  for (let run = 0; run < 60; run++) {
    const own = names[run % names.length] ?? '';
    const match = new EarMatch(names, unlike, random);
    while (!match.done) {
      const [one, other] = match.next();
      const sure = random() < 0.9;
      const nearer = one === own ? true : other === own ? false : random() < 0.5;
      match.judge(one, other, nearer === sure ? 'one' : 'other');
    }
    if (match.best === own) right++;
  }
  expect(right).toBeGreaterThan(45);
});

it('ends, whatever is said', () => {
  const match = new EarMatch(names, unlike, random);
  while (!match.done) {
    const [one, other] = match.next();
    expect(one).not.toBe(other);
    match.judge(one, other, 'same');
  }
  expect(match.rounds).toBeLessThanOrEqual(MOST);
});

import { describe, expect, it } from 'vitest';
import { glowAt } from '../../src/expedition/beacons';
import { wayTo } from '../../src/player/wrist';

const eye = { x: 10, y: -5, z: 20 };
const to = (x: number, y: number, z: number, yaw = 0) =>
  wayTo({ name: 'Manta', at: [10 + x, -5 + y, 20 + z] }, eye, yaw);

describe('the way back to what they have left', () => {
  it('points clockwise from where they look', () => {
    expect(to(0, 0, -40)?.turn).toBe(0);
    expect(to(40, 0, 0)?.turn).toBe(4);
    expect(to(0, 0, 40)?.turn).toBe(8);
    expect(to(-40, 0, 0)?.turn).toBe(12);
    // A quarter turn to the left has what was ahead on their right.
    expect(to(0, 0, -40, Math.PI / 2)?.turn).toBe(4);
    expect(to(-40, 0, 0, Math.PI / 2)?.turn).toBe(0);
  });

  it('says so when it is right over or under them', () => {
    expect(to(5, 40, 0)?.turn).toBe('above');
    expect(to(5, -40, 0)?.turn).toBe('below');
  });

  it('counts metres, in tens from far off, and says nothing right beside it', () => {
    expect(to(0, 0, -43.4)?.metres).toBe(43);
    expect(to(0, 0, -437)?.metres).toBe(440);
    expect(to(0, 0, -5)).toBeNull();
  });

  it('is lit up from far off, but neither beside them nor through all of the sea', () => {
    expect(glowAt(3)).toBe(0);
    expect(glowAt(100)).toBe(1);
    expect(glowAt(400)).toBe(0);
  });
});

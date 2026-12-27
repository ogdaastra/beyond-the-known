import { describe, expect, it } from 'vitest';
import { dreamOf, KEPT, remember, TIRED, weightOf, type Memory, type Sleeper } from './plan';

const memory = (of: string, more: Partial<Memory> = {}): Memory => ({
  ...{ of, feeling: 'place', night: 0, look: '', far: '', fov: 70, wide: 1.78, dreamt: 0 },
  ...more,
});
const sleeper = (more: Partial<Sleeper> = {}): Sleeper => ({
  memories: [memory('shore'), memory('reef')],
  ...{ nights: 0, since: 0, awake: TIRED + 60, known: [] },
  ...more,
});
/** Always the same number. */
const always = (n: number) => () => n;

describe('what stays with them', () => {
  it('keeps one of each, and lets go of what matters least', () => {
    let all: readonly Memory[] = [];
    for (let i = 0; i < 12; i++) all = remember(all, memory(`place ${String(i)}`, { night: i }), i);
    expect(all.length).toBeLessThan(KEPT);
    expect(all.at(-1)?.of).toBe('place 11');
    all = remember(all, memory('hunter', { feeling: 'fear', night: 11 }), 11);
    all = remember(all, memory('hunter', { feeling: 'fear', night: 12 }), 12);
    expect(all.filter(({ of }) => of === 'hunter')).toHaveLength(1);
    for (let i = 0; i < 6; i++)
      all = remember(all, memory(`later ${String(i)}`, { night: 12 }), 12);
    expect(all.some(({ of }) => of === 'hunter')).toBe(true);
    expect(all.length).toBeLessThanOrEqual(KEPT);
  });
  it('fades with every night, and faster once it has been dreamt of', () => {
    const fear = memory('hunter', { feeling: 'fear' });
    expect(weightOf(fear, 3)).toBeLessThan(weightOf(fear, 1));
    expect(weightOf({ ...fear, dreamt: 1 }, 1)).toBeLessThan(weightOf(fear, 1) / 2);
  });
});

describe('what they dream', () => {
  it('is nothing for somebody who only lets time go by, or has seen nothing', () => {
    expect(dreamOf(sleeper({ awake: TIRED - 1 }), always(0))).toBeNull();
    expect(dreamOf(sleeper({ memories: [memory('shore')] }), always(0))).toBeNull();
  });
  it('comes the first night that it can, then now and then, and never stays away for long', () => {
    expect(dreamOf(sleeper(), always(0.99))).not.toBeNull();
    const memories = [memory('shore', { dreamt: 1 }), memory('reef')];
    expect(dreamOf(sleeper({ memories }), always(0.99))).toBeNull();
    expect(dreamOf(sleeper({ memories }), always(0.1))).not.toBeNull();
    expect(dreamOf(sleeper({ memories, since: 3 }), always(0.99))).not.toBeNull();
  });
  it('is made of what they saw and whom they met, and of nothing else', () => {
    const memories = ['shore', 'reef', 'arch', 'cave'].map((of) => memory(of));
    for (let n = 0; n < 1; n += 0.07) {
      const dream = dreamOf(sleeper({ memories, known: ['wades'] }), always(n));
      expect(dream?.scenes.every((scene) => memories.includes(scene))).toBe(true);
      expect(new Set(dream?.scenes).size).toBe(dream?.scenes.length);
      expect(dream?.visitor).toBe('wades');
    }
    expect(dreamOf(sleeper({ memories }))?.visitor).toBeNull();
  });
  it('ends badly while a fright is fresh, with what frightened them', () => {
    const fright = memory('hunter', { feeling: 'fear', habit: 'hunts', voice: 'roar' });
    const memories = [memory('shore'), fright];
    expect(dreamOf(sleeper({ memories, known: ['wades'] }))).toMatchObject({
      ...{ bad: true, visitor: 'hunts', voice: 'roar' },
    });
    expect(dreamOf(sleeper({ memories, nights: 6 }), always(0))?.bad).toBe(false);
  });
});

import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { beatAnswers, choose, humming, room } from './beat-answers';
import type { GameServices, Vec3 } from './contracts';
import type { Answerer } from './expedition/rock-rings';
import { court } from './world/basin/plan';
import { rung } from './world/city/plan';
import { halls } from './world/deep/halls';
import { stranger } from './world/wrecks/plan';

// Far from every cave, because those hum.
const OPEN: Vec3 = [-420, -60, -620];
const near = (key: string, away: number, more: Partial<Answerer> = {}): Answerer => ({
  ...{ key, voice: 'crystal', pitch: 1, at: [OPEN[0] + away, OPEN[1], OPEN[2]] },
  ...more,
});

function play(things: () => readonly Answerer[]) {
  const camera = new PerspectiveCamera();
  camera.position.fromArray(OPEN);
  const clock = { elapsed: 5, paused: false };
  const heard: { cue: string; at: number; loud: number; pace: number }[] = [];
  const about = { home: false, quiet: 0 };
  const system = beatAnswers(
    {
      play: (cue, { volume = 1, pace = 1 } = {}) => {
        heard.push({ cue, at: clock.elapsed, loud: volume, pace });
        return { stop: () => undefined };
      },
    },
    { clock, render: { camera } } as unknown as GameServices,
    [things],
    { home: () => about.home, quiet: () => about.quiet },
  );
  const run = (to: number) => {
    for (; clock.elapsed < to; clock.elapsed += 1 / 30) system.update?.(1 / 30, 1);
  };
  return { about, camera, clock, heard, run };
}

describe('what answers the beat', () => {
  it('rings within a second after it, the nearest first, and says so in words only once', () => {
    const game = play(() => [near('b', 24), near('a', 8), near('m', 30, { voice: 'metal' })]);
    game.run(11.9);
    expect(game.heard).toEqual([]);
    game.run(13.1);
    expect(game.heard.map(({ cue }) => cue)).toEqual([
      'beat_crystal',
      'beat_crystal_on',
      'beat_metal',
    ]);
    expect(game.heard.every(({ at }) => at > 12 && at < 13.05)).toBe(true);
    game.run(23.9);
    expect(game.heard).toHaveLength(3);
    game.run(25.1);
    expect(game.heard.slice(3).map(({ cue }) => cue)).toEqual([
      'beat_crystal_on',
      'beat_crystal_on',
      'beat_metal_on',
    ]);
    // Each keeps its own ring, so that somebody learns which is which.
    expect(game.heard[3]?.pace).toBe(game.heard[0]?.pace);
    expect(game.heard[0]?.pace).not.toBe(game.heard[1]?.pace);
  });

  it('waits for a beat that they were there for after a sleep', () => {
    const game = play(() => [near('a', 8)]);
    game.run(6);
    game.clock.elapsed = 600.1;
    game.run(603);
    expect(game.heard).toEqual([]);
    game.run(613.1);
    expect(game.heard).toHaveLength(1);
  });

  it('is silent at home and while the sea holds its breath', () => {
    const game = play(() => [near('a', 8)]);
    game.about.home = true;
    game.run(13.5);
    game.about.home = false;
    game.about.quiet = 0.6;
    game.run(25.5);
    expect(game.heard).toEqual([]);
    game.about.quiet = 0;
    game.run(37.5);
    expect(game.heard).toHaveLength(1);
  });
});

describe('who gets to ring', () => {
  it('is two of a kind and four at most, and nobody on the other side of the surface', () => {
    const many = ['crystal', 'ore', 'metal', 'cave'].flatMap((voice) =>
      [5, 6, 7, 8].map((away) =>
        near(`${voice}${away}`, away, { voice: voice as Answerer['voice'] }),
      ),
    );
    const rings = choose(many, OPEN);
    expect(rings).toHaveLength(4);
    for (const { voice } of rings)
      expect(rings.filter((each) => each.voice === voice).length).toBeLessThan(3);
    expect(choose([near('dry', 5, { at: [OPEN[0], 3, OPEN[2]] })], [OPEN[0], -2, OPEN[2]])).toEqual(
      [],
    );
    expect(choose([near('far', 43)], OPEN)).toEqual([]);
  });
});

describe('places with an answer of their own', () => {
  it('are left alone', () => {
    expect(room(OPEN)).toBe(1);
    expect(room(court.at)).toBe(0);
    expect(room(stranger.at)).toBe(0);
    expect(room([rung.at[0], -20, rung.at[1]])).toBe(0);
  });
});

describe('caves', () => {
  it('hum for somebody outside, and not for somebody in them', () => {
    const cave = halls.find(({ id }) => id === 'west_high');
    const [x, z, r, foot, roof] = cave?.rooms[0] ?? [0, 0, 0, 0, 0];
    const y = (foot + roof) / 2;
    const from = (at: Vec3) => [...humming(at, 75)].filter(({ key }) => key === 'west_high');
    expect(from([x + r + 20, y, z])).toHaveLength(1);
    expect(from([x, y, z])).toEqual([]);
    expect(from([x + 300, y, z])).toEqual([]);
  });
});

import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { ByEar } from './by-ear';
import { audioCueId, type GameServices, type PlayOptions, type Vec3 } from './contracts';
import type { Caller } from './far-calls';

function sea(...places: readonly { at: Vec3; known?: boolean }[]) {
  const state = { heed: 1, busy: false, cold: false, under: true };
  let since = 0;
  const played: { cue: string; options: PlayOptions }[] = [];
  const said: string[] = [];
  const callers = () =>
    places.map(({ at, known = false }, i): Caller => ({
      ...{ cue: audioCueId(`far_${String(i)}`), words: `Call ${String(i)}.` },
      ...{ at: () => at, still: true, known: () => known },
    }));
  const ears = new ByEar(
    {
      play: (cue, options) => {
        played.push({ cue, options: options ?? {} });
        return null;
      },
      remark: (text) => said.push(text),
    },
    {
      callers,
      heed: () => state.heed,
      since: () => since,
      out: () => true,
      busy: () => state.busy,
      veil: () => Number(state.cold),
    },
    () => 0.5,
  );
  ears.init({
    render: { camera: new PerspectiveCamera() },
    clock: { paused: false },
    world: { sampleWater: () => ({ submerged: state.under }) },
  } as unknown as GameServices);
  const listen = (seconds: number) => {
    played.length = 0;
    for (let t = 0; t < seconds; t += 0.1) {
      since = state.heed ? since + 0.1 : 0;
      ears.update(0.1);
    }
    return played.map(({ cue }) => cue);
  };
  return { state, listen, played, said };
}

it('hears nothing of it with open eyes, near a hunter, under a cold layer or out of the water', () => {
  const { state, listen } = sea({ at: [0, 0, 50] });
  for (const change of [{ heed: 0 }, { busy: true }, { cold: true }, { under: false }]) {
    const before = { ...state };
    Object.assign(state, change);
    expect(listen(20)).toEqual([]);
    Object.assign(state, before);
  }
  expect(listen(10).length).toBeGreaterThan(1);
});

it('hears further the longer it lasts, and each again and again from where it is', () => {
  const { listen, played, said } = sea(
    { at: [60, 0, 0] },
    { at: [0, 0, 200] },
    { at: [0, 0, 900] },
  );
  expect(new Set(listen(6))).toEqual(new Set(['far_0']));
  const cues = listen(40);
  expect(cues.filter((cue) => cue === 'far_0').length).toBeGreaterThan(2);
  expect(cues.filter((cue) => cue === 'far_1').length).toBeGreaterThan(2);
  expect(cues).not.toContain('far_2');
  for (const { cue, options } of played) {
    const [x, , z] = options.position ?? [0, 0, 0];
    expect(cue === 'far_0' ? x : z).toBeCloseTo(45);
    expect(cue === 'far_0' ? z : x).toBeCloseTo(0);
  }
  const volume = (name: string) => played.find(({ cue }) => cue === name)?.options.volume ?? 0;
  expect(volume('far_1')).toBeLessThan(volume('far_0'));
  // In words only once.
  expect(said).toEqual(['Call 0.', 'Call 1.']);
});

it('begins with what they have not found yet', () => {
  const { listen } = sea({ at: [40, 0, 0], known: true }, { at: [0, 0, 60] });
  expect(listen(2)).toEqual(['far_1']);
});

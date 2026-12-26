import { BufferGeometry, Matrix4, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { entityId, type GameServices, type ScanLight } from '../contracts';
import { ScanHighlight } from './scan-highlight';

type Focus = { target: string | null; verb: string | null };

/** Looks at one thing that can be scanned, and tells what is lit up after each step. */
function setup(form: ScanLight['form'], body: ScanLight['ball'] = null, plain = false) {
  let focus: (event: Focus) => void = () => undefined;
  let done: () => void = () => undefined;
  let progress = 0;
  const setScanLight = vi.fn<(light: ScanLight | null) => void>();
  const highlight = new ScanHighlight(
    { bodyOf: () => body, isPlain: () => plain },
    () => progress,
    () => form,
  );
  highlight.init({
    bus: {
      on: (name: string, then: typeof focus & typeof done) => {
        if (name === 'interaction:focus-changed') focus = then;
        if (name === 'scanner:scan-completed') done = then;
        return () => undefined;
      },
    },
    render: { camera: new PerspectiveCamera(), setScanLight },
    physics: { shapesOf: () => [], raycast: () => null },
  } as unknown as GameServices);
  const after = (seconds: number, read = 0) => {
    progress = read;
    for (let t = 0; t < seconds; t += 0.05) highlight.update(0.05);
    return setScanLight.mock.lastCall?.[0]?.level ?? 0;
  };
  const complete = () => {
    done();
    // What has been read is not offered again.
    focus({ target: null, verb: null });
  };
  focus({ target: entityId('mock_a'), verb: 'scan' });
  return { after, complete };
}

const still = { geometry: new BufferGeometry(), matrix: new Matrix4() };
const sways = { key: '', defines: {}, uniforms: {}, head: '', move: '' };
const body = { at: [0, 0, 0], radius: 1 } as const;

it.each([
  ['a find', still, null],
  ['an animal', null, body],
])('lights up %s that can be scanned, and more while it is', (_, form, ball) => {
  const { after } = setup(form, ball);
  expect(after(0.5)).toBe(0.5);
  expect(after(0.5, 0.4)).toBe(1);
});

it.each([
  ['a plant', { ...still, sways }, null, false],
  ['a small flier', null, body, true],
])('lights up %s only for as long as it is scanned', (_, form, ball, plain) => {
  const { after, complete } = setup(form, ball, plain);
  // One is nearly always in the look, and each of these frames would cost built-in graphics dearly.
  expect(after(0.5)).toBe(0);
  expect(after(0.5, 0.4)).toBe(1);
  // Let go of it halfway.
  expect(after(0.5)).toBe(0);
  expect(after(0.5, 0.9)).toBe(1);
  complete();
  expect(after(0.1)).toBeGreaterThan(0);
  expect(after(0.5)).toBe(0);
});

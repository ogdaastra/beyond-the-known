import { BufferGeometry, Matrix4, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { entityId, type GameServices, type ScanLight } from '../contracts';
import { ScanHighlight } from './scan-highlight';

type Focus = { target: string; verb: string };

/** What is lit up while this is in the look and can be scanned. */
function lit(form: ScanLight['form'], body: ScanLight['ball'] = null) {
  let focus: (event: Focus) => void = () => undefined;
  const setScanLight = vi.fn<(light: ScanLight | null) => void>();
  const highlight = new ScanHighlight(
    { bodyOf: () => body },
    () => 0,
    () => form,
  );
  highlight.init({
    bus: {
      on: (name: string, then: typeof focus) => {
        if (name === 'interaction:focus-changed') focus = then;
        return () => undefined;
      },
    },
    render: { camera: new PerspectiveCamera(), setScanLight },
    physics: { shapesOf: () => [], raycast: () => null },
  } as unknown as GameServices);
  focus({ target: entityId('mock_a'), verb: 'scan' });
  for (let i = 0; i < 10; i++) highlight.update(0.05);
  return setScanLight.mock.lastCall?.[0] ?? null;
}

it('lights up a find, and nothing that is in the look nearly all the time', () => {
  const still = { geometry: new BufferGeometry(), matrix: new Matrix4() };
  expect(lit(still)).not.toBeNull();
  expect(lit(null, { at: [0, 0, 0], radius: 1 })).not.toBeNull();
  // A plant, and then a small flier. Each of these frames would cost built-in graphics dearly.
  const sways = { key: '', defines: {}, uniforms: {}, head: '', move: '' };
  expect(lit({ ...still, sways })).toBeNull();
  expect(lit(null)).toBeNull();
});

import { PerspectiveCamera } from 'three';
import { it, expect, vi } from 'vitest';
import { Receiver } from './receiver';

function setup(submerged = false, toggle = false) {
  const camera = new PerspectiveCamera();
  const clock = { elapsed: 0, paused: false };
  const input = { isDown: () => true, wasPressed: vi.fn(() => true) };
  const stop = vi.fn();
  const play = vi.fn(() => ({ stop }));
  const world = {
    sampleWater: () => ({ depth: 0, submerged: false, surfaceY: null, current: null }),
  };
  const receiver = new Receiver(toggle, [{ position: [0, 0, -24], submerged }]);
  receiver.init({ clock, input, render: { camera }, world, audio: { play } });
  receiver.update();
  return { receiver, camera, world, clock, input, stop, play };
}
it('tracks local direction, aim, distance and beat without mutating older readings', () => {
  const { receiver, camera, clock } = setup();
  const first = receiver.reading;
  expect(first?.direction).toEqual([0, 0, -1]);
  clock.elapsed = 6;
  receiver.update();
  expect(receiver.reading?.strength).toBeCloseTo(0.2);
  camera.rotation.y = Math.PI / 2;
  clock.elapsed = 12;
  receiver.update();
  expect(receiver.reading?.direction[0]).toBeCloseTo(1);
  expect(receiver.reading?.strength).toBeLessThan(0.1);
  expect(first?.strength).toBeCloseTo(1 / 3);
  camera.rotation.y = 0;
  camera.position.z = -24;
  clock.elapsed = 24;
  receiver.update();
  expect(receiver.reading?.strength).toBeCloseTo(2 / 3);
});
it('boosts the submerged source at depth and cancels pulses immediately on release', () => {
  const { receiver, clock, input, world, stop, play } = setup(true);
  world.sampleWater = () => ({ depth: 2, submerged: true, surfaceY: null, current: null });
  clock.elapsed = 0.15;
  receiver.update();
  expect(receiver.reading?.strength).toBeCloseTo(0.5);
  expect(play).toHaveBeenCalledTimes(1);
  input.isDown = () => false;
  receiver.update();
  expect(receiver.reading).toBeNull();
  expect(stop).toHaveBeenCalledOnce();
});
it('clears toggle on pause and stays silent after disposal', () => {
  const { receiver, clock, input, play } = setup(false, true);
  input.wasPressed.mockReturnValue(false);
  clock.paused = true;
  receiver.update();
  clock.paused = false;
  receiver.update();
  expect(receiver.reading).toBeNull();
  receiver.dispose();
  receiver.update();
  expect(play).toHaveBeenCalledOnce();
});

it('keeps a distant pulse spatial without applying distance twice', () => {
  const { clock, play, receiver, camera } = setup();
  camera.position.set(3, 1, 15);
  clock.elapsed = 2;
  play.mockClear();
  receiver.update();
  const direction = receiver.reading?.direction;
  if (!direction) throw new Error('No bearing');
  expect(play).toHaveBeenCalledWith(
    'range_pulse',
    expect.objectContaining({
      position: [
        expect.closeTo(3 + direction[0]),
        expect.closeTo(1 + direction[1]),
        expect.closeTo(15 + direction[2]),
      ],
    }),
  );
  clock.elapsed = 2.4;
  receiver.update();
  expect(play).toHaveBeenCalledOnce();
});

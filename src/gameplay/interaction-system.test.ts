import { Group, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { entityId, SYSTEM_ORDER, type RaycastHit } from '../contracts';
import { InteractionSystem } from './interaction-system';

const a = entityId('mock_a');
const b = entityId('mock_b');
function hit(userData: string | null, distance = 2): RaycastHit {
  return { userData, distance, group: 'static', point: [0, 0, -distance], normal: [0, 0, 1] };
}

function setup(suspended = () => false) {
  const camera = new PerspectiveCamera();
  const clock = { paused: false, frame: 0 };
  const raycast = vi.fn<() => RaycastHit | null>(() => hit(a));
  const emit = vi.fn<(type: string, payload: unknown) => void>();
  const wasPressed = vi.fn(() => false);
  const system = new InteractionSystem(3, suspended);
  system.init({
    clock,
    render: { camera },
    physics: { raycast },
    bus: { emit },
    input: { wasPressed },
  });
  return { system, camera, clock, raycast, emit, wasPressed };
}

it('casts from the current world camera and excludes the player and triggers', () => {
  const { system, raycast, camera } = setup();
  expect(system.order).toBe(SYSTEM_ORDER.gameplay);
  system.update();
  expect(raycast).not.toHaveBeenCalled();
  system.register(a, 'touch');
  const parent = new Group();
  parent.position.set(3, 0, 1);
  parent.rotation.y = Math.PI / 2;
  parent.add(camera);
  camera.position.y = 2;
  system.update();
  expect(raycast).toHaveBeenCalledWith(
    [3, 2, 1],
    [expect.closeTo(-1), expect.closeTo(0), expect.closeTo(0)],
    3,
    ['terrain', 'static', 'dynamic', 'creature'],
  );
});

it('lets go of everything while the hands are busy, and picks it up again after', () => {
  let busy = false;
  const { system, emit, wasPressed } = setup(() => busy);
  system.register(a, 'use');
  system.update();
  busy = true;
  wasPressed.mockReturnValue(true);
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: null, verb: null });
  expect(emit.mock.calls.some(([type]) => type === 'interaction:performed')).toBe(false);
  busy = false;
  wasPressed.mockReturnValue(false);
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'use' });
});

it('announces changes once and performs the current verb once per press without a knowledge service', () => {
  const { system, raycast, emit, wasPressed, clock } = setup();
  system.register(a, 'read');
  system.register(b, 'use');
  system.update();
  system.update();
  expect(emit).toHaveBeenCalledExactlyOnceWith('interaction:focus-changed', {
    target: a,
    verb: 'read',
  });
  raycast.mockReturnValue(hit(b));
  wasPressed.mockReturnValue(true);
  clock.frame++;
  system.update();
  system.update();
  expect(wasPressed).toHaveBeenCalledWith('interact');
  expect(emit.mock.calls.slice(1)).toEqual([
    ['interaction:focus-changed', { target: b, verb: 'use' }],
    ['interaction:performed', { target: b, verb: 'use' }],
  ]);
  clock.frame++;
  wasPressed.mockReturnValue(false);
  system.update();
  expect(emit).toHaveBeenCalledTimes(3);
});

it.each([null, hit(null), hit('unknown'), hit(a, 3.01)])(
  'clears focus and never acts through missing, occluded or distant hits (%j)',
  (obstacle) => {
    const { system, raycast, emit, wasPressed } = setup();
    system.register(a, 'listen');
    system.update();
    raycast.mockReturnValue(obstacle);
    wasPressed.mockReturnValue(true);
    system.update();
    system.update();
    expect(emit).toHaveBeenCalledTimes(2);
    expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', {
      target: null,
      verb: null,
    });
  },
);

it('clears on unload and protects new registrations from stale cleanup', () => {
  const { system, emit } = setup();
  const remove = system.register(a, 'touch');
  system.update();
  expect(() => system.register(a, 'use')).toThrow(/Duplicate/);
  remove();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: null, verb: null });
  system.register(a, 'take');
  remove();
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'take' });
});

it('cannot perform after a synchronous focus listener unloads a target', () => {
  const { system, emit, wasPressed } = setup();
  const remove = system.register(a, 'use');
  emit.mockImplementationOnce(remove);
  wasPressed.mockReturnValue(true);
  system.update();
  expect(emit.mock.calls.map((call) => call[0])).toEqual([
    'interaction:focus-changed',
    'interaction:focus-changed',
  ]);
});

it('clears focus on pause and disposal and skips further queries', () => {
  const { system, raycast, emit, clock, wasPressed } = setup();
  system.register(a, 'use');
  system.update();
  clock.paused = true;
  wasPressed.mockReturnValue(true);
  system.update();
  expect(raycast).toHaveBeenCalledOnce();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: null, verb: null });
  clock.paused = false;
  wasPressed.mockReturnValue(false);
  system.update();
  system.dispose();
  system.update();
  expect(emit).toHaveBeenCalledTimes(4);
  expect(raycast).toHaveBeenCalledTimes(2);
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: null, verb: null });
});

it('does not turn an instant interact press into a completed scan', () => {
  const { system, wasPressed, emit } = setup();
  system.register(a, 'scan');
  wasPressed.mockReturnValue(true);
  system.update();
  expect(emit.mock.calls).toEqual([['interaction:focus-changed', { target: a, verb: 'scan' }]]);
});

it('resolves the nearest visible site in range without reaching through solid terrain', () => {
  const { system, raycast, emit, camera } = setup();
  camera.position.y = 0.9;
  system.register(a, 'scan', { position: [0, 0, -5], radius: 6 });
  const remove = system.register(b, 'read', { position: [0, 0, -2], radius: 3 });
  raycast.mockReturnValue(hit(null, 1));
  system.update();
  expect(emit).not.toHaveBeenCalled();
  raycast.mockReturnValue(null);
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'read' });
  remove();
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
  // Met just short of its middle, that is the thing itself.
  raycast.mockReturnValue(hit(null, 4.6));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
  raycast.mockReturnValue(hit(null, 4));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: null, verb: null });
  emit.mockClear();
  raycast.mockReturnValue(null);
  camera.rotation.y = Math.PI;
  system.update();
  camera.rotation.y = 0;
  camera.position.z = 2;
  system.update();
  expect(emit).not.toHaveBeenCalled();
});

it('keeps a reachable control under the reticle ahead of overlapping site prompts', () => {
  const { system, camera, emit, raycast } = setup();
  camera.position.y = 0.9;
  system.register(a, 'use');
  system.register(b, 'read', { position: [0, 0, -1], radius: 3 });
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'use' });
  raycast.mockReturnValue(null);
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'read' });
});

it('never lets something that wanders past take the focus from a place', () => {
  const { system, camera, emit, raycast } = setup();
  camera.position.y = 0.9;
  raycast.mockReturnValue(null);
  // Registered both ways round, because the order must not matter.
  for (const order of [
    [a, b],
    [b, a],
  ] as const) {
    const remove = order.map((id) =>
      id === a
        ? system.register(a, 'scan', { position: [0, 0, -1], radius: 3, yields: true })
        : system.register(b, 'read', { position: [0, 0, -2], radius: 3 }),
    );
    system.update();
    expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'read' });
    remove[order.indexOf(b)]?.();
    system.update();
    expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
    remove[order.indexOf(a)]?.();
    system.update();
  }
});

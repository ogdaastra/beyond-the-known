import { Group, PerspectiveCamera } from 'three';
import { expect, it, vi } from 'vitest';
import { entityId, SYSTEM_ORDER, type RaycastHit } from '../contracts';
import { InteractionSystem } from './interaction-system';

const a = entityId('mock_a');
const b = entityId('mock_b');
function hit(
  userData: string | null,
  distance = 2,
  group: RaycastHit['group'] = 'static',
): RaycastHit {
  return { userData, distance, group, point: [0, 0, -distance], normal: [0, 0, 1] };
}

function setup(suspended: () => boolean | 'scan' | 'use' = () => false) {
  const camera = new PerspectiveCamera();
  const clock = { paused: false, frame: 0, elapsed: 0 };
  const raycast = vi.fn<() => RaycastHit | null>(() => hit(a));
  const emit = vi.fn<(type: string, payload: unknown) => void>();
  const wasPressed = vi.fn(() => false);
  const isDown = vi.fn(() => false);
  const system = new InteractionSystem(3, suspended);
  system.init({
    clock,
    render: { camera },
    physics: { raycast },
    bus: { emit },
    input: { wasPressed, isDown },
  });
  return { system, camera, clock, raycast, emit, wasPressed, isDown };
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

it('keeps up with a label that changes while it is looked at, and stays silent while it does not', () => {
  const { system, emit, clock } = setup();
  let charge = 83;
  system.register(a, 'use', undefined, () => ({ text: 'Board', name: `${String(charge)}%` }));
  const pass = () => {
    for (let i = 0; i < 60; i++) {
      clock.frame++;
      system.update();
    }
  };
  pass();
  expect(emit).toHaveBeenCalledTimes(1);
  charge = 84;
  pass();
  expect(emit).toHaveBeenCalledTimes(2);
  expect(emit).toHaveBeenLastCalledWith(
    'interaction:focus-changed',
    expect.objectContaining({ target: a, name: '84%' }),
  );
});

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

/** What is solid in front of the camera, and what only the scanner can see. */
function world(solid: RaycastHit | null, unseen: RaycastHit | null) {
  return (...args: unknown[]) => {
    const [, , range, groups] = args as [unknown, unknown, number, readonly string[]];
    const met = groups.includes('trigger') ? unseen : solid;
    return met && met.distance <= range ? met : null;
  };
}

it('scans any part of a find from as far away as the scanner works, and not through rock', () => {
  const { system, raycast, emit } = setup();
  const focus = (target: string | null) => {
    system.update();
    expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', {
      target,
      verb: target && 'scan',
    });
  };
  system.register(a, 'scan', { position: [30, 0, 30], radius: 4 });
  system.register(b, 'use');
  // A wall of it, solid, nowhere near the point that its page gives.
  raycast.mockImplementation(world(hit(a, 9), null));
  focus(a);
  raycast.mockImplementation(world(hit(a, 11), null));
  focus(null);
  // A shape that nobody can bump into, with the rock behind it and then in front of it.
  raycast.mockImplementation(world(hit(null, 9), hit(a, 8, 'trigger')));
  focus(a);
  raycast.mockImplementation(world(hit(null, 5), hit(a, 8, 'trigger')));
  focus(null);
  // What is used by hand is still only used from close by.
  raycast.mockImplementation(world(hit(b, 4), null));
  system.update();
  expect(system.scanInFocus).toBe(false);
});

it('offers a lever on a find before the find, and lets go of neither during a scan', () => {
  const { system, raycast, emit, isDown } = setup();
  system.register(a, 'scan');
  system.register(b, 'use');
  raycast.mockImplementation(world(hit(b, 2), hit(a, 1, 'trigger')));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'use' });
  raycast.mockImplementation(world(hit(null, 2), hit(a, 1, 'trigger')));
  system.update();
  isDown.mockReturnValue(true);
  raycast.mockImplementation(world(hit(b, 2), hit(a, 1, 'trigger')));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
});

it('offers nothing that is in the journal already, from any distance', () => {
  const { system, raycast, isDown } = setup();
  let known = false;
  system.register(a, 'scan', { position: [30, 0, 30], radius: 4 });
  system.known = (id) => id === a && known;
  raycast.mockImplementation(world(hit(a, 8), null));
  system.update();
  isDown.mockReturnValue(true);
  expect(system.scanInFocus).toBe(true);
  known = true;
  system.update();
  expect(system.scanInFocus).toBe(false);
  isDown.mockReturnValue(false);
  raycast.mockImplementation(world(hit(a, 2.5), null));
  system.update();
  expect(system.scanInFocus).toBe(false);
});

it('sees the largest things from far away, but casts that far only near them', () => {
  const { system, raycast, camera } = setup();
  system.register(a, 'scan', { position: [0, 0, 0], radius: 8, sight: 200 });
  raycast.mockImplementation(world(hit(a, 150), null));
  camera.position.set(0, 0, 100);
  system.update();
  expect(system.scanInFocus).toBe(true);
  camera.position.set(0, 0, 900);
  raycast.mockClear();
  system.update();
  expect(raycast.mock.calls.every((call) => Number((call as unknown[])[2]) <= 10)).toBe(true);
});

it('needs no steady hand from a seat for what is meant to be seen from afar', () => {
  let busy: false | 'scan' = 'scan';
  const { system, raycast, camera } = setup(() => busy);
  system.register(a, 'scan', { position: [0.8, 0, 0], radius: 8, aim: 0, sight: 26 });
  raycast.mockImplementation(world(null, null));
  camera.position.set(0, 0, 20);
  system.update();
  expect(system.scanInFocus).toBe(true);
  busy = false;
  system.update();
  expect(system.scanInFocus).toBe(false);
  busy = 'scan';
  camera.position.set(0, 0, 30);
  system.update();
  expect(system.scanInFocus).toBe(false);
});

it('takes an animal anywhere on its body, and it does not take the place of what is scanned', () => {
  const { system, raycast, emit, isDown } = setup();
  const animal: [number, number, number] = [1.4, 0, -6];
  system.register(a, 'scan', { position: animal, radius: 9, aim: 0, girth: 1.5, yields: true });
  system.register(b, 'scan');
  raycast.mockImplementation(world(null, null));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
  animal[0] = 30;
  raycast.mockImplementation(world(hit(b, 8), null));
  system.update();
  isDown.mockReturnValue(true);
  animal[0] = 0;
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'scan' });
});

it('goes on from a place that is only near the look to the find that is right in it', () => {
  const { system, raycast, emit, isDown } = setup();
  system.register(a, 'scan', { position: [0.8, 0, -4], radius: 9, aim: 0 });
  system.register(b, 'scan');
  raycast.mockImplementation(world(null, null));
  isDown.mockReturnValue(true);
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
  raycast.mockImplementation(world(hit(b, 6), null));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'scan' });
});

it('looks out of a shape that the eye is in, at a find on the far side', () => {
  const { system, raycast, emit } = setup();
  system.register(a, 'scan');
  system.register(b, 'scan');
  raycast.mockImplementation(world(hit(null, 6), hit(a, 0, 'trigger')));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: a, verb: 'scan' });
  raycast.mockImplementation(world(hit(b, 6), hit(a, 0, 'trigger')));
  system.update();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', { target: b, verb: 'scan' });
});

it('lets a plant be scanned only where nothing else is looked at, and says nothing of it', () => {
  const { system, raycast, emit } = setup();
  const seen = (id: typeof a, z: number, common: boolean) =>
    system.register(id, 'scan', {
      position: [0, 0, z],
      radius: 10,
      girth: 0.3,
      yields: true,
      ...(common && { common }),
    });
  raycast.mockReturnValue(null);
  seen(a, -2, true);
  system.update();
  expect(system.scanInFocus).toBe(false);
  expect(system.kind).toBeNull();
  expect(emit).toHaveBeenLastCalledWith(
    'interaction:focus-changed',
    expect.objectContaining({ target: a }),
  );
  // An animal behind it comes first.
  seen(b, -4, false);
  system.update();
  expect(emit).toHaveBeenLastCalledWith(
    'interaction:focus-changed',
    expect.objectContaining({ target: b }),
  );
  expect(system.kind).toBe('scan');
});

it('scans nothing from a vehicle, at its controls or in its rooms, but still uses what is there', () => {
  let busy: boolean | 'scan' | 'use' = false;
  const { system, emit, raycast } = setup(() => busy);
  system.register(a, 'scan');
  system.register(b, 'use');
  const focused = () => {
    system.update();
    return (emit.mock.lastCall?.[1] as { target: string | null } | undefined)?.target ?? null;
  };
  expect(focused()).toBe(a);
  busy = true;
  expect(focused()).toBeNull();
  // From a chair at home there is only scanning.
  busy = 'scan';
  expect(focused()).toBe(a);
  busy = 'use';
  expect(focused()).toBeNull();
  raycast.mockReturnValue(hit(b));
  expect(focused()).toBe(b);
  busy = 'scan';
  expect(focused()).toBeNull();
});

it('offers from a seat only what the scanner can do, as far off as it works, and uses nothing', () => {
  let busy: false | 'scan' = 'scan';
  const { system, emit, raycast, wasPressed } = setup(() => busy);
  // Ore that can be broken off by hand or surveyed, and a door that is nothing to the scanner.
  let ore = 'Survey ore';
  system.register(a, 'take', undefined, () => ({ text: 'Take ore', scan: ore }));
  system.register(b, 'use', undefined, () => ({ text: 'Open' }));
  raycast.mockImplementation(world(hit(a, 9), null));
  wasPressed.mockReturnValue(true);
  system.update();
  const events = () =>
    emit.mock.calls.filter(([type]) => type === 'interaction:focus-changed').map(([, e]) => e);
  expect(events()).toEqual([{ target: a, verb: 'scan', label: 'Survey ore' }]);
  expect(emit.mock.calls.every(([type]) => type === 'interaction:focus-changed')).toBe(true);
  expect(system.spot).toEqual([0, 0, -9]);

  // Its words go on changing, and it goes out of range where a find would.
  ore = 'Survey the rest';
  system.relabel();
  expect(events().at(-1)).toEqual({ target: a, verb: 'scan', label: 'Survey the rest' });
  raycast.mockImplementation(world(hit(a, 11), null));
  system.update();
  expect(events().at(-1)).toEqual({ target: null, verb: null });
  expect(system.spot).toBeNull();
  const said = emit.mock.calls.length;
  raycast.mockImplementation(world(hit(b, 2), null));
  system.update();
  expect(emit).toHaveBeenCalledTimes(said);

  // Once they stand, the same ore is taken by hand, and only from close by.
  raycast.mockImplementation(world(hit(a, 2), null));
  system.update();
  busy = false;
  wasPressed.mockReturnValue(false);
  system.update();
  expect(events().at(-1)).toMatchObject({ target: a, verb: 'take', label: 'Take ore' });
  raycast.mockImplementation(world(hit(a, 9), null));
  system.update();
  expect(events().at(-1)).toMatchObject({ target: null });
});

it('offers no key for something that does its work by itself', () => {
  const { system, emit, wasPressed } = setup();
  let works = true;
  system.register(a, 'use', undefined, () => (works ? null : { text: 'No power', blocked: true }));
  wasPressed.mockReturnValue(true);
  system.update();
  expect(emit.mock.calls).toEqual([['interaction:focus-changed', { target: a, verb: null }]]);
  works = false;
  system.relabel();
  expect(emit).toHaveBeenLastCalledWith('interaction:focus-changed', {
    target: a,
    verb: 'use',
    label: 'No power',
    blocked: true,
  });
});

it('uses what hangs on a locker before the locker, and the locker anywhere beside it', () => {
  const { system, raycast, emit } = setup();
  raycast.mockReturnValue(hit(a, 1.85));
  system.register(a, 'use');
  const position: [number, number, number] = [0, 0, -2];
  system.register(b, 'use', { position, radius: 3, aim: 0, girth: 0.2, first: true });
  const target = () => {
    system.update();
    return emit.mock.lastCall?.[1];
  };
  expect(target()).toMatchObject({ target: b });
  position[0] = 0.3;
  expect(target()).toMatchObject({ target: a });
  position[0] = 0;
  expect(target()).toMatchObject({ target: b });
  // Something that stands well in front of it hides it.
  raycast.mockReturnValue(hit(a, 1.5));
  expect(target()).toMatchObject({ target: a });
});

it('does nothing before the hand is there, and at once where no hand goes', () => {
  const { system, clock, emit, wasPressed } = setup();
  const done = () => emit.mock.calls.filter(([type]) => type === 'interaction:performed').length;
  const hand = vi.fn(() => 0.25);
  system.hand = hand;
  const grasp = { way: 'press', at: () => true } as const;
  const press = () => {
    clock.frame++;
    wasPressed.mockReturnValue(true);
    system.update();
    wasPressed.mockReturnValue(false);
  };
  let drop = system.register(a, 'use', undefined, undefined, () => grasp);
  system.update();
  press();
  expect(hand).toHaveBeenLastCalledWith(grasp);
  clock.elapsed = 0.2;
  system.update();
  expect(done()).toBe(0);
  clock.elapsed = 0.26;
  system.update();
  system.update();
  expect(done()).toBe(1);
  // What is gone by the time that the hand gets there is left alone.
  press();
  drop();
  clock.elapsed = 1;
  system.update();
  expect(done()).toBe(1);
  hand.mockClear();
  drop = system.register(a, 'use', undefined, undefined, () => null);
  system.update();
  press();
  expect(done()).toBe(2);
  expect(hand).not.toHaveBeenCalled();
  drop();
});

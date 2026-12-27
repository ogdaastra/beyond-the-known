import { PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { GameServices, InputAction, Vec3 } from '../contracts';
import { Seat, type Chair } from './seat';

const STEP = 1 / 30;

/** As much of an element as the line with the keys needs. */
class Leaf {
  readonly children: Leaf[] = [];
  readonly dataset: Record<string, string> = {};
  className = '';
  textContent = '';
  hidden = false;
  append(...nodes: Leaf[]): void {
    this.children.push(...nodes);
  }
  setAttribute(): void {
    // Nothing here reads it.
  }
}
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => new Leaf() });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

/** Somebody in front of a window that looks along `angle`, with nothing else in the world. */
function stage({ still = false, angle = 0 } = {}) {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  const down = new Set<InputAction>();
  const pressed = new Set<InputAction>();
  const loaded: (() => void)[] = [];
  const sitter = {
    feet: [0, 0, 0] as Vec3,
    look: [0.4, -0.3] as [number, number],
    setDown(feet: Vec3, yaw: number, pitch = 0) {
      this.feet = feet;
      this.look = [yaw, pitch];
    },
  };
  const clock = { paused: false };
  const services = {
    render: { camera, add: vi.fn(), remove: vi.fn() },
    clock,
    input: {
      device: 'keyboard',
      bindings: () => ({ interact: ['KeyE'] }),
      isDown: (action: InputAction) => down.has(action),
      amount: (action: InputAction) => Number(down.has(action)),
      wasPressed: (action: InputAction) => pressed.has(action),
    },
    bus: {
      on: (_: string, back: () => void) => {
        loaded.push(back);
        return () => undefined;
      },
    },
  } as unknown as GameServices;
  const root = new Leaf();
  const seat = new Seat(root as unknown as HTMLElement, sitter, () => still);
  seat.init(services);
  const state = { stands: true };
  const chair = {
    eye: [2, 1.2, 0] as Vec3,
    angle,
    glass: { ahead: 1, aside: 1.75 },
    lap: { soles: [0.13, 1.2, 0.32] as Vec3, palms: [0.14, 0.7, 0.14] as Vec3 },
    stands: () => state.stands,
    ease: vi.fn<Chair['ease']>(),
    linger: vi.fn<Chair['linger']>(),
  };
  /** Runs for a while, and says where the last picture was drawn from. */
  const run = (seconds: number) => {
    const at = new Vector3();
    const way = new Vector3();
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      camera.position.set(sitter.feet[0], sitter.feet[1] + 1.62, sitter.feet[2]);
      camera.rotation.set(sitter.look[1], sitter.look[0], 0, 'YXZ');
      const eye = camera.position.clone();
      seat.update(STEP);
      at.copy(camera.position);
      camera.getWorldDirection(way);
      seat.home.update?.(STEP, 1);
      expect(camera.position.distanceTo(eye)).toBe(0);
      pressed.clear();
    }
    return { at, way };
  };
  const [panel] = root.children;
  if (!panel) throw new Error('No line with the keys');
  return { seat, chair, sitter, state, clock, down, pressed, loaded, run, panel };
}

it('takes the eyes to the chair and turns them to its front, while the feet stay', () => {
  for (const angle of [0, 1, -2.4]) {
    const { seat, chair, sitter, run } = stage({ angle });
    expect(seat.take(chair)).toBe(true);
    const half = run(0.4).at.x;
    expect(half).toBeGreaterThan(0.1);
    expect(half).toBeLessThan(1.9);
    const { at, way } = run(1);
    expect(at.toArray()).toEqual([2, 1.2, 0]);
    expect(way.distanceTo(new Vector3(Math.cos(angle), 0, -Math.sin(angle)))).toBeLessThan(1e-6);
    expect(sitter.feet).toEqual([0, 0, 0]);
    expect(chair.ease).toHaveBeenCalled();
  }
});

it('takes their body along: feet on the floor from where they stood to the foot of the chair', () => {
  const { seat, chair, down, run } = stage({ angle: 1 });
  expect(seat.handles).toBeNull();
  seat.take(chair);
  const soles = () => {
    const { handles } = seat;
    if (!handles) throw new Error('No body');
    return handles.soles.map((sole) => sole.getWorldPosition(new Vector3()));
  };
  for (let i = 0; i < 40; i++) {
    run(STEP);
    for (const { y } of soles()) expect(Math.abs(y)).toBeLessThan(1e-6);
  }
  expect(seat.handles?.seat.position.toArray()).toEqual(chair.eye);
  const [left, right] = soles();
  const ahead = new Vector3(Math.cos(1), 0, -Math.sin(1));
  const middle = left
    ?.clone()
    .add(right ?? left)
    .multiplyScalar(0.5);
  expect(middle?.sub(new Vector3(2, 0, 0)).distanceTo(ahead.multiplyScalar(0.32))).toBeLessThan(
    1e-6,
  );
  down.add('move_forward');
  run(1);
  expect(seat.handles).toBeNull();
});

it('gets up for a step, but not for a key that was held on the way down', () => {
  const { seat, chair, down, run, panel } = stage();
  down.add('move_forward');
  seat.take(chair);
  run(1.5);
  expect([seat.taken, panel.hidden]).toEqual([true, false]);
  down.clear();
  run(0.1);
  down.add('move_forward');
  run(0.1);
  expect([seat.taken, seat.away, panel.hidden]).toEqual([false, true, true]);
  expect(run(1).at.x).toBe(0);
  expect(seat.away).toBe(false);
});

it('lets time go by when asked, names its keys for a moment only, and rests while paused', () => {
  const { seat, chair, clock, pressed, run, panel } = stage();
  seat.take(chair);
  pressed.add('interact');
  run(0.2);
  expect(chair.linger).not.toHaveBeenCalled();
  run(1);
  expect(panel.children.map(({ textContent }) => textContent).join('')).toMatch(
    /^\S+ · Let some time go by/,
  );
  clock.paused = true;
  pressed.add('interact');
  expect(run(0.1).at.x).toBe(2);
  expect([panel.hidden, chair.linger.mock.calls.length]).toEqual([true, 0]);
  clock.paused = false;
  pressed.add('interact');
  run(0.1);
  expect([panel.hidden, chair.linger.mock.calls.length]).toEqual([false, 1]);
  run(10);
  expect([panel.hidden, seat.taken]).toEqual([true, true]);
});

it('is over when the chair goes, another save opens, or somebody is moved away', () => {
  const gone = stage({ still: true });
  gone.seat.take(gone.chair);
  // Nothing moves by itself for whoever asked for that.
  expect(gone.run(STEP).at.x).toBe(2);
  gone.state.stands = false;
  expect(gone.run(STEP).at.x).toBe(0);
  expect(gone.seat.away).toBe(false);

  const other = stage();
  other.seat.take(other.chair);
  other.run(1);
  for (const back of other.loaded) back();
  expect(other.seat.away).toBe(false);

  const moved = stage();
  moved.seat.take(moved.chair);
  moved.run(1);
  moved.sitter.feet = [40, 0, 0];
  expect(moved.run(STEP).at.x).toBe(40);
  expect(moved.seat.away).toBe(false);
});

it('looks out from the far side of the glass, and at the room from the chair', () => {
  const { seat, chair } = stage({ angle: Math.PI / 2 });
  const from = (direction: [number, number, number]) => {
    const origin: [number, number, number] = [0, 0, 0];
    seat.aim()?.(origin, direction);
    return origin.map((at) => Number(at.toFixed(3)));
  };
  expect(seat.aim()).toBeNull();
  seat.take(chair);
  // It faces -Z.
  expect(from([0, 0, -1])).toEqual([2, 1.2, -1]);
  expect(from([0, 0, 1])).toEqual([2, 1.2, 0]);
  const aside = from([0.96, 0, -0.28]);
  expect(aside[0]).toBeCloseTo(3.75);
});

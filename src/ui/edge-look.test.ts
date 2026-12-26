import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EdgeLook, push } from './edge-look';

it('pushes only near an edge, and harder the nearer it is', () => {
  expect(push(500, 1000, 50)).toBe(0);
  expect(push(975, 1000, 50)).toBeCloseTo(0.5);
  expect(push(25, 1000, 50)).toBeCloseTo(-0.5);
  // It has left the window.
  expect(push(1200, 1000, 50)).toBe(1);
  expect(push(-300, 1000, 50)).toBe(-1);
});

/** The hologram, or something on it. */
class Sheet extends EventTarget {
  closest = () => this;
}
beforeEach(() => {
  vi.stubGlobal('Element', Sheet);
});
const looks: EdgeLook[] = [];
afterEach(() => {
  for (const look of looks.splice(0)) look.dispose();
  vi.unstubAllGlobals();
});

function set() {
  const document = Object.assign(new EventTarget(), {
    up: true,
    pointerLockElement: null as object | null,
    querySelector: () => (document.up ? {} : null),
  });
  const view = Object.assign(new EventTarget(), { document, innerWidth: 1600, innerHeight: 900 });
  const look = new EdgeLook(view as never);
  look.init();
  looks.push(look);
  const move = (clientX: number, clientY: number, movementX = 0, on: unknown = document) => {
    const event = new Event('mousemove');
    Object.defineProperty(event, 'target', { value: on });
    const at = { clientX, clientY, movementX, movementY: 0 };
    document.dispatchEvent(Object.assign(event, at));
  };
  return { document, view, look, move };
}

it('turns the view for a pointer that is pushed to an edge, until it comes back', () => {
  const { look, move } = set();
  move(800, 450);
  expect(look.amount()).toEqual([0, 0]);
  move(1599, 450, 40);
  expect(look.amount()[0]).toBeGreaterThan(0.7);
  expect(look.amount()[1]).toBe(0);
  move(1000, 450, -500);
  expect(look.amount()).toEqual([0, 0]);
});

it('leaves a pointer alone that came up at an edge and moves inwards', () => {
  const { look, move } = set();
  move(1590, 450, -3);
  expect(look.amount()).toEqual([0, 0]);
  move(1592, 450, 2);
  expect(look.amount()[0]).toBeGreaterThan(0);
});

it('lets them go to a button of the hologram that is near an edge', () => {
  const { look, move } = set();
  move(1580, 450, 40, new Sheet());
  expect(look.amount()).toEqual([0, 0]);
  move(1599, 450, 19, new Sheet());
  expect(look.amount()[0]).toBeGreaterThan(0.5);
});

it('stops with the hologram, with the lock and with the window', () => {
  const { document, view, look, move } = set();
  const pushed = () => {
    move(1599, 450, 40);
  };
  pushed();
  document.up = false;
  expect(look.amount()).toEqual([0, 0]);
  document.up = true;
  pushed();
  document.dispatchEvent(new Event('pointerlockchange'));
  expect(look.amount()).toEqual([0, 0]);
  pushed();
  view.dispatchEvent(new Event('blur'));
  expect(look.amount()).toEqual([0, 0]);
});

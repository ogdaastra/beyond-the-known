import type { WebGLRenderer } from 'three';
import { expect, it, vi } from 'vitest';
import { createGlimpse } from './glimpse';

function setup() {
  const card = { answers: true, seen: true };
  const gl = {
    QUERY_RESULT: 1,
    QUERY_RESULT_AVAILABLE: 2,
    ANY_SAMPLES_PASSED_CONSERVATIVE: 3,
    createQuery: vi.fn(() => ({})),
    beginQuery: vi.fn(),
    endQuery: vi.fn(),
    deleteQuery: vi.fn(),
    getQueryParameter: (_query: unknown, what: number) => (what === 1 ? card.seen : card.answers),
  };
  const renderer = { getContext: () => gl } as unknown as WebGLRenderer;
  const glimpse = createGlimpse();
  const frames = (count: number) => {
    let seen = false;
    for (let i = 0; i < count; i++) {
      seen = glimpse.seen(renderer);
      glimpse.open(renderer);
      glimpse.close();
    }
    return seen;
  };
  return { card, gl, glimpse, frames };
}

it('takes a thing for hidden only after a while of being told so', () => {
  const { card, frames } = setup();
  expect(frames(60)).toBe(true);
  card.seen = false;
  expect(frames(10)).toBe(true);
  expect(frames(60)).toBe(false);
  card.seen = true;
  expect(frames(2)).toBe(true);
});

it('takes it for seen while there is no answer, and never piles up questions', () => {
  const { card, gl, glimpse, frames } = setup();
  card.seen = false;
  expect(frames(60)).toBe(false);
  card.answers = false;
  expect(frames(40)).toBe(true);
  expect(gl.beginQuery.mock.calls.length).toBe(gl.endQuery.mock.calls.length);
  expect(gl.createQuery.mock.calls.length).toBeLessThanOrEqual(4);
  glimpse.dispose();
  expect(gl.deleteQuery.mock.calls.length).toBe(gl.createQuery.mock.calls.length);
});

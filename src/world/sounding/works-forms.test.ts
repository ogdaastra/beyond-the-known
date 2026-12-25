import { Object3D } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import type { Vec3 } from '../../contracts';
import type { CityServices } from '../city/mason';
import { pieces, round } from './works-forms';

afterEach(() => {
  vi.restoreAllMocks();
});

it('spreads out what takes long to make, unless somebody is there already', () => {
  let [clock, rows, laid, gone] = [0, 0, 0, 0];
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const services = {
    render: { add: vi.fn(), remove: vi.fn() },
    world: { heightAt: () => 0 },
  } as unknown as CityServices;
  const start = () =>
    pieces(services, [
      {
        at: [0, 0, 0],
        near: round(0, 0, 120, -50, 50),
        *lay({ render }) {
          for (let i = 0; i < 10; i++) {
            rows++;
            clock++;
            yield;
          }
          render.add(new Object3D(), 'world');
          laid++;
          return () => gone++;
        },
      },
    ]);
  const far: Vec3 = [100, 0, 0];
  const works = start();
  works.update([200, 0, 0]);
  expect(rows).toBe(0);
  works.update(far);
  expect([rows, laid]).toEqual([2, 0]);
  for (let i = 0; i < 5; i++) works.update(far);
  works.update(far);
  expect([rows, laid]).toEqual([10, 1]);
  works.dispose();
  expect(gone).toBe(1);

  start().update([20, 0, 0]);
  expect([rows, laid]).toEqual([20, 2]);
});

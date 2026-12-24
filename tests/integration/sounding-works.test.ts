import { beforeAll, expect, it } from 'vitest';
import finds from '../../content/discoveries/the_sounding.json';
import {
  boom,
  firstLine,
  horn,
  lead,
  prints,
  reel,
  ring,
  seat,
  slab,
  spoke,
  stand,
  places,
} from '../../src/world/sounding/works-plan';
import { readFaces, type Faces } from '../../tools/terrain/faces';

let rock: Faces;
beforeAll(async () => {
  rock = await readFaces();
}, 30_000);

const floorAt = (x: number, z: number, y: number) =>
  rock.column(x, z).find((face) => face.up && face.y <= y + 2.5)?.y ?? -Infinity;

it('stands everything that was left there on the ground', () => {
  for (const [name, { at }] of Object.entries({
    reel,
    slab,
    horn,
    boom,
    stand,
    seat,
    lead: { at: lead },
    large: prints.large,
    small: prints.small,
  })) {
    const [x, y, z] = at;
    // Whoever puts it down looks for the ground within this of the height in the plan.
    expect(Math.abs(floorAt(x, z, y) - y), name).toBeLessThan(name === 'large' ? 3 : 1.2);
  }
  for (const turn of places)
    for (const far of [10, 20, 30, 40]) {
      const [x, z] = spoke(turn, far);
      expect(Math.abs(floorAt(x, z, ring.y) - ring.y), `${String(x)} ${String(z)}`).toBeLessThan(3);
    }
});

it('gives whoever sits or stands there a level floor', () => {
  for (const [x, y, z] of [stand.at, seat.at, slab.at, horn.at])
    for (const [dx, dz] of [
      [1.4, 0],
      [-1.2, 0],
      [0, 1.4],
      [0, -1.4],
    ] as const)
      expect(Math.abs(floorAt(x + dx, z + dz, y) - y), [x, z].join()).toBeLessThan(0.7);
});

it('hangs the first line down the side of the hole and through no rock', () => {
  const [x, z] = firstLine.hang;
  const [kx, ky, kz] = firstLine.knee;
  const [ex, ez] = firstLine.edge;
  const column = rock.column(x, z).filter(({ y }) => y < -300 && y > -420);
  expect(column).toHaveLength(1);
  expect(Math.abs((column[0]?.y ?? 0) - lead[1])).toBeLessThan(1.5);
  // Over the edge it is taut, as far as the last rock that it touches.
  const top = floorAt(ex, ez, -325) + 0.12;
  for (let t = 0.1; t < 0.95; t += 0.1) {
    const y = top + (ky - top) * t;
    const under = rock.column(ex + (kx - ex) * t, ez + (kz - ez) * t).find((face) => face.y <= y);
    expect(under?.up, String(t)).toBe(true);
  }
});

it('puts every find where somebody can stand beside it', () => {
  for (const { id, location } of finds) {
    // One of them hangs over a hole, and is looked at from the edge.
    if (id === 'sounding_shed_skin') continue;
    const [x = 0, y = 0, z = 0] = location.position;
    expect(y - floorAt(x, z, y), id).toBeLessThan(2.4);
    expect(y - floorAt(x, z, y), id).toBeGreaterThan(-0.8);
  }
});

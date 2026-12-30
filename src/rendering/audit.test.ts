import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, type WebGLRenderer } from 'three';
import { expect, it, vi } from 'vitest';
import { createAudit, isNamed, kindOf, type Change, type Lack } from './audit';

const named = (name: string, transparent = false) => {
  const mesh = new Mesh(undefined, new MeshBasicMaterial({ transparent }));
  mesh.name = name;
  return mesh;
};

it('tells land, plants and what shows the world through it apart', () => {
  const bed = new Group();
  bed.name = 'scenery-reeds';
  const leaf = named('');
  bed.add(leaf);
  expect(kindOf(leaf, leaf.material)).toBe('plants');
  const land = named('land-squares');
  expect(kindOf(land, land.material)).toBe('land');
  const glass = named('window', true);
  expect(kindOf(glass, glass.material)).toBe('seeThrough');
});

it('draws without one thing after another, and then everything as before', async () => {
  const drawn = vi.fn();
  const renderer = {
    getContext: () => ({ getExtension: () => null }),
    renderBufferDirect: drawn,
    info: { render: { calls: 3, triangles: 4000 }, update: vi.fn() },
  } as unknown as WebGLRenderer;
  const camera = new PerspectiveCamera();
  const changes: (Change | null)[] = [];
  const lacks: (Lack | null)[] = [];
  const audit = createAudit(
    renderer,
    camera,
    (change) => changes.push(change),
    (lack) => lacks.push(lack),
  );
  const land = named('land-squares');
  const report = audit.start();
  const seen: boolean[] = [];
  /** Whether land was there, for every frame that was drawn while something else took turns. */
  const byTurns = new Map<Lack | null, boolean>();
  while (audit.running) {
    audit.before();
    drawn.mockClear();
    renderer.renderBufferDirect(
      camera,
      null as never,
      land.geometry,
      land.material,
      land,
      null as never,
    );
    const shown = drawn.mock.calls.length > 0;
    const lack = lacks.at(-1) ?? null;
    // The last change is none at all: from then on one frame in two goes without something.
    if (lack || byTurns.size) byTurns.set(lack, shown);
    else seen[changes.length - 1] = shown;
    audit.after();
    expect(lacks.at(-1)).toBeNull();
    audit.feed(1 / 20);
  }
  const without = changes.flatMap((change, i) => (change?.without?.includes('land') ? [i] : []));
  expect(without.length).toBe(3);
  seen.forEach((shown, i) => {
    expect(shown).toBe(!without.includes(i));
  });
  expect(changes.at(-1)).toBeNull();
  expect(byTurns.size).toBeGreaterThan(12);
  for (const [lack, shown] of byTurns)
    expect(shown).toBe(!(lack?.named && isNamed(land, lack.named)));
  expect([...byTurns.values()].filter((shown) => !shown)).toHaveLength(1);
  const lines = (await report).split('\n');
  // A heading for each of the two tables, and nothing for the three changes without a row of their own.
  expect(lines).toHaveLength(changes.length - 3 + 2 + byTurns.size - 1);
  expect(lines[1]).toMatch(/^everything +50\.0 +\? +\d+\.\d +3 +4$/);
  renderer.renderBufferDirect(
    camera,
    null as never,
    land.geometry,
    land.material,
    land,
    null as never,
  );
  expect(drawn).toHaveBeenCalled();
});

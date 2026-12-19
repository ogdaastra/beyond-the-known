import type { BufferGeometry } from 'three';
import { InstancedMesh, Matrix4, Mesh, Scene, type Object3D } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { ColliderDesc, ColliderHandle, PhysicsService, RenderService } from '../contracts';
import { buildTestEnvironment } from './test-environment';

function setup() {
  const scene = new Scene();
  const shapes: ColliderDesc[] = [];
  const removeCollider = vi.fn();
  const physics = {
    addCollider(desc: ColliderDesc): ColliderHandle {
      return { id: shapes.push(desc) };
    },
    removeCollider,
  } satisfies Pick<PhysicsService, 'addCollider' | 'removeCollider'>;
  const render = {
    scene,
    add(object: Object3D) {
      scene.add(object);
    },
    remove(object: Object3D) {
      scene.remove(object);
    },
  } satisfies Pick<RenderService, 'scene' | 'add' | 'remove'>;
  const root = buildTestEnvironment(render, physics);
  return { root, shapes, removeCollider, scene };
}

describe('proving grounds', () => {
  it('pairs every solid block with a matching visible instance', () => {
    const { root, shapes } = setup();
    const blocks = root.getObjectByName('range-blocks');
    if (!(blocks instanceof InstancedMesh)) throw new Error('Missing range');
    const actual = new Matrix4();
    const expected = new Matrix4();
    const solid = shapes.filter((desc) => desc.shape.kind === 'box');
    expect(solid.length).toBeGreaterThan(100);
    solid.forEach(({ shape, position }, i) => {
      if (shape.kind !== 'box') throw new Error('Expected box');
      const [x, y, z] = shape.halfExtents;
      expected.makeScale(x * 2, y * 2, z * 2).setPosition(...position);
      blocks.getMatrixAt(i, actual);
      actual.elements.forEach((value, j) => {
        expect(value).toBeCloseTo(expected.elements[j] ?? NaN, 4);
      });
    });
    for (const rise of [0.15, 0.25, 0.5]) {
      const flight = solid.filter((desc) => desc.userData === `step-${rise}`);
      expect(flight).toHaveLength(10);
      expect(flight[9]?.position[1]).toBeCloseTo(5 * rise);
    }
    root.dispose();
  });
  it('uses the same positions, vertices and winding for the three ramp meshes', () => {
    const { root, shapes } = setup();
    for (const degrees of [15, 30, 50]) {
      const name = `slope-${degrees}`;
      const desc = shapes.find((s) => s.userData === name);
      const mesh = root.getObjectByName(name);
      if (!(mesh instanceof Mesh) || desc?.shape.kind !== 'trimesh') throw new Error(name);
      const geometry: BufferGeometry = (mesh as Mesh).geometry;
      expect(geometry.getAttribute('position').array).toBe(desc.shape.vertices);
      expect(geometry.index?.array).toBe(desc.shape.indices);
      expect(mesh.position.toArray()).toEqual(desc.position);
      expect(geometry.getAttribute('position').getY(4)).toBeCloseTo(
        8 * Math.tan((degrees * Math.PI) / 180),
      );
    }
    root.dispose();
  });
  it('keeps the water passable, aligns with the mock shore and disposes once', () => {
    const { root, shapes, removeCollider, scene } = setup();
    expect(
      shapes.find((s) => s.userData === 'range' && s.position[0] === 180 && s.position[2] === 0),
    ).toMatchObject({
      position: [180, -5.5, 0],
      shape: { halfExtents: [20, 5.5, 14] },
    });
    expect(
      shapes.find(
        (s) => s.userData === 'pool-floor' && s.position[0] === 220 && s.position[2] === 0,
      ),
    ).toMatchObject({
      position: [220, -10.5, 0],
      shape: { halfExtents: [20, 0.5, 14] },
    });
    expect(root.getObjectByName('pool-surface')?.position.y).toBe(0);
    expect(shapes.some((s) => s.userData === 'pool-surface')).toBe(false);
    const dispose = vi.fn();
    const water = root.getObjectByName('pool-surface') as Mesh;
    water.geometry.addEventListener('dispose', dispose);
    root.dispose();
    root.dispose();
    expect(removeCollider).toHaveBeenCalledTimes(shapes.length);
    expect(scene.children).toHaveLength(0);
    expect(scene.fog).toBeNull();
    expect(dispose).toHaveBeenCalledOnce();
  });
});

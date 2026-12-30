import {
  BoxGeometry,
  CullFaceBack,
  CullFaceFront,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  type WebGLRenderer,
} from 'three';
import { expect, it, vi } from 'vitest';
import { createBothSides } from './both-sides';

function stage() {
  /** What the graphics card is told, in order. */
  const told: unknown[] = [];
  const state = {
    setMaterial: vi.fn((...all: unknown[]) => told.push(all.length && 'material')),
    setCullFace: vi.fn((face: unknown) => told.push(face)),
  };
  const renderer = {
    state,
    renderBufferDirect: (...all: unknown[]) => {
      state.setMaterial(all[3], false);
      told.push('draw');
    },
  } as unknown as WebGLRenderer;
  const bothSides = createBothSides(renderer);
  const material = new MeshBasicMaterial({ transparent: true, side: DoubleSide });
  const mesh = new Mesh(new BoxGeometry(), material);
  const draw = () => {
    told.length = 0;
    renderer.renderBufferDirect(
      null as never,
      null as never,
      mesh.geometry,
      material,
      mesh,
      null as never,
    );
    return [...told];
  };
  return { bothSides, material, mesh, draw };
}

it('draws the far side first and then the near one, with one shader', () => {
  const { bothSides, material, mesh, draw } = stage();
  const { version } = material;
  bothSides.take(mesh);
  // Three would change its side and look for another shader.
  expect(material.forceSinglePass).toBe(true);
  expect(draw()).toEqual([
    'material',
    CullFaceFront,
    'draw',
    'material',
    CullFaceBack,
    'draw',
    CullFaceBack,
  ]);
  expect(material.side).toBe(DoubleSide);
  expect(material.version).toBe(version);
});

it('draws everything else once', () => {
  const { bothSides, material, mesh, draw } = stage();
  bothSides.take(mesh);
  material.transparent = false;
  expect(draw()).toEqual(['material', 'draw']);
});

it('leaves alone what asks to be drawn once', () => {
  const { bothSides, material, mesh, draw } = stage();
  material.forceSinglePass = true;
  bothSides.take(mesh);
  expect(draw()).toEqual(['material', 'draw']);
});

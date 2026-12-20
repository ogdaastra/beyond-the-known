import {
  MeshLambertMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  ShaderLib,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { expect, it, vi } from 'vitest';
import { createRelief, reliefMap, withRelief } from './coast-relief';

it('builds a repeatable mipmapped normal field with no runtime asset request', () => {
  const map = reliefMap();
  const second = reliefMap();
  expect(map.wrapS).toBe(RepeatWrapping);
  expect(map.wrapT).toBe(RepeatWrapping);
  expect(map.generateMipmaps).toBe(true);
  const data = map.image.data;
  const copy = second.image.data;
  if (!data || !copy) throw new Error('Missing relief pixels');
  expect(data.every((v, i) => v === copy[i])).toBe(true);
  expect(data.some((v, i) => i % 4 === 0 && v > 190)).toBe(true);
  expect(data.some((v, i) => i % 4 === 1 && v < 60)).toBe(true);
  map.dispose();
  second.dispose();
});

it('shares one sampler between stone and sand, excluding plants and releasing it once', () => {
  const base = vi.fn();
  const finish = withRelief(base);
  const relief = createRelief();
  const ground = new MeshLambertMaterial();
  const rock = new MeshStandardMaterial();
  const leaf = new MeshStandardMaterial();
  finish(ground, 'grain');
  finish(rock, 'rock');
  finish(leaf, 'vane');
  expect(base).toHaveBeenCalledTimes(3);
  expect(ground.defines?.['BTK_STONE']).toBe(0);
  expect(rock.defines?.['BTK_STONE']).toBe(1);
  const compile = (m: MeshStandardMaterial | MeshLambertMaterial) => {
    const shader = { ...ShaderLib.lambert, uniforms: {} } as WebGLProgramParametersWithUniforms;
    relief.install(m, shader);
    return shader.uniforms;
  };
  expect(compile(leaf)).toEqual({});
  const uniforms = compile(ground);
  const map = uniforms['coastRelief']?.value as ReturnType<typeof reliefMap>;
  expect(compile(rock)['coastRelief']?.value).toBe(map);
  relief.setDetail(false);
  expect(uniforms['fineRelief']?.value).toBe(false);
  const released = vi.fn();
  map.addEventListener('dispose', released);
  relief.dispose();
  expect(released).toHaveBeenCalledOnce();
  for (const m of [ground, rock, leaf]) m.dispose();
});

it('keeps cliff faces out of the ground contact sampler and treats gravel as ground', () => {
  const finish = withRelief(vi.fn());
  const cliff = new MeshLambertMaterial();
  const gravel = new MeshLambertMaterial();
  finish(cliff, 'cliff');
  finish(gravel, 'gravel');
  expect(cliff.defines?.['BTK_STONE']).toBe(1);
  expect(gravel.defines?.['BTK_STONE']).toBe(0);
  cliff.dispose();
  gravel.dispose();
});

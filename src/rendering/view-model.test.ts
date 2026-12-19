import { expect, it, vi } from 'vitest';
import { Group, type WebGLRenderer } from 'three';
import { createViewLayer } from './view-model';

it('keeps caller roots, replaces the reference once and skips empty passes', () => {
  const layer = createViewLayer();
  const fallback = { root: new Group(), dispose: vi.fn() };
  const draw = vi.fn();
  const clear = vi.fn();
  const renderer = { render: draw, clearDepth: clear, autoClear: true, info: { autoReset: true } };
  const frame = () => {
    layer.draw(renderer as unknown as WebGLRenderer);
  };
  frame();
  expect(clear).not.toHaveBeenCalled();
  layer.preview(fallback);
  layer.resize(1.5);
  expect(layer.camera.aspect).toBe(1.5);
  const rig = new Group();
  layer.add(rig);
  expect(fallback.dispose).toHaveBeenCalledOnce();
  expect(fallback.root.parent).toBeNull();
  draw.mockImplementationOnce(() => {
    expect(renderer.autoClear).toBe(false);
    expect(renderer.info.autoReset).toBe(false);
    throw new Error('draw failure');
  });
  expect(frame).toThrow('draw failure');
  expect(renderer.autoClear).toBe(true);
  expect(renderer.info.autoReset).toBe(true);
  frame();
  expect(clear).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledWith(layer.scene, layer.camera);
  layer.remove(rig);
  frame();
  expect(draw).toHaveBeenCalledTimes(2);
  layer.dispose();
  expect(fallback.dispose).toHaveBeenCalledOnce();
  expect(rig.parent).toBeNull();
});

import { expect, it, vi } from 'vitest';
import {
  Color,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { createViewLayer } from './view-model';

it('restores renderer state after failure and skips empty passes', () => {
  const layer = createViewLayer();
  const draw = vi.fn();
  const clear = vi.fn();
  const renderer = { render: draw, clearDepth: clear, autoClear: true, info: { autoReset: true } };
  const frame = () => {
    layer.draw(renderer as unknown as WebGLRenderer);
  };
  frame();
  expect(clear).not.toHaveBeenCalled();
  layer.resize(1.5);
  expect(layer.camera.aspect).toBe(1.5);
  const rig = new Group();
  layer.add(rig);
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
  expect(rig.parent).toBeNull();
});

it('retains camera-local poses without sharing a parent with the world', () => {
  const layer = createViewLayer();
  const eye = new PerspectiveCamera();
  eye.position.set(3, 12, 7);
  eye.rotation.set(-0.5, 0.6, 0);
  eye.updateMatrixWorld();
  const hands = new Group();
  const tool = new Group();
  tool.position.set(0.25, -0.15, -0.48);
  hands.add(tool);
  layer.add(hands);
  expect(layer.scene.parent).toBeNull();
  expect(eye.layers.test(tool.layers)).toBe(false);
  expect(layer.camera.layers.test(tool.layers)).toBe(true);
  const original = tool.position.clone();
  layer.draw({ clearDepth: vi.fn(), info: {}, render: vi.fn() } as unknown as WebGLRenderer);
  expect(tool.getWorldPosition(new Vector3())).toEqual(original);
  layer.dispose();
  expect(hands.parent).toBeNull();
  expect(tool.parent).toBe(hands);
});

it('can draw the mask by itself, over water that has been laid over the hands', () => {
  const layer = createViewLayer();
  const [hand, tool, mask] = [new Mesh(), new Mesh(), new Mesh()];
  mask.renderOrder = 40;
  layer.add(hand);
  layer.add(mask);
  // Taken in hand later on.
  hand.add(tool);
  const names = { hand, tool, mask };
  const { camera } = layer;
  const drawn: string[] = [];
  const renderer = {
    info: {},
    clearDepth: () => drawn.push('clear'),
    render: () => {
      for (const [name, { layers }] of Object.entries(names))
        if (camera.layers.test(layers)) drawn.push(name);
      // Every lamp is there each time, or all of it would need other shaders.
      expect(
        layer.scene.children.filter(
          (child) => 'isLight' in child && camera.layers.test(child.layers),
        ),
      ).toHaveLength(2);
    },
  } as unknown as WebGLRenderer;
  layer.draw(renderer, 58, 'hands');
  expect(drawn.splice(0)).toEqual(['clear', 'hand', 'tool']);
  // How far away the hands are still counts. They can be before the mask.
  layer.draw(renderer, 58, 'glass');
  expect(drawn.splice(0)).toEqual(['mask']);
  layer.draw(renderer);
  expect(drawn).toEqual(['clear', 'hand', 'tool', 'mask']);
  layer.dispose();
});

it('gives what is held the colours round it, and the sun from where it stands', () => {
  const layer = createViewLayer();
  const white = new Color(1, 1, 1);
  const sea = (depth: number, share = 1, sun = new Vector3(1, 0, 0)) => {
    layer.setLight(1, 0, false);
    layer.surround({
      sky: white,
      ground: white,
      key: white,
      sun,
      beam: 1,
      depth,
      eyes: new Quaternion(),
      share,
    });
    return layer.light.key.clone();
  };
  const [air, deep] = [sea(0), sea(20)];
  // The water takes the red, and none of the strength.
  expect(deep.r / deep.b).toBeLessThan(0.75 * (air.r / air.b));
  expect(Math.max(deep.r, deep.g, deep.b)).toBeCloseTo(Math.max(air.r, air.g, air.b), 5);
  const lamp = layer.scene.children.find((child) => child instanceof DirectionalLight);
  expect(lamp?.position.x).toBeGreaterThan(0);
  sea(0, 0);
  expect(lamp?.position.x).toBeLessThan(0);
  // In a seat it stays with the hull.
  layer.setCockpit(true);
  sea(0);
  expect(lamp?.position.x).toBeLessThan(0);
  layer.dispose();
});

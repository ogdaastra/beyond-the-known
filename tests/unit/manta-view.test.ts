import { ShaderLib, UniformsUtils, type Material, Mesh, type Object3D } from 'three';
import { afterAll, expect, it } from 'vitest';
import { mantaParts, releaseManta } from '../../src/expedition/manta-model';
import { MantaPaint, MantaView, type HullFrame } from '../../src/expedition/manta-view';
import { applyHeightFog } from '../../src/rendering/atmosphere';
import { createRelief } from '../../src/rendering/coast-relief';
import { createSeaLight } from '../../src/rendering/sea-light';

afterAll(releaseManta);

const frame: HullFrame = {
  ...{ lit: true, load: 1, forward: 1, right: 0, rise: 0, turning: 0, lifting: 0, speed: 7 },
  ...{ beat: 1, carried: 0, pilot: false, still: false, lamps: null },
};

/** The shader that a material ends up with, once everything that changes it has had its turn. */
function drawn(material: Material) {
  const { vertexShader, fragmentShader, uniforms } =
    material.type === 'MeshBasicMaterial' ? ShaderLib.basic : ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: UniformsUtils.clone(uniforms) };
  // Nothing here asks the renderer anything.
  (material.onBeforeCompile as (shader: unknown) => void)(shader);
  return shader;
}

it('bends the lights on its wings with the wings, on a full cell and on a flat one', () => {
  const [sea, relief] = [createSeaLight(), createRelief()];
  const paint = new MantaPaint();
  // As the game does it: only what hangs on her when she is added is ever told about the sea.
  const add = (root: Object3D) => {
    root.traverse((object) => {
      applyHeightFog(object, sea, relief);
    });
  };
  const view = new MantaView({ add, remove: () => undefined }, paint);
  const { body, glow } = mantaParts();
  const meshes = view.root.children.filter((child) => child instanceof Mesh);
  const [wings, lights] = [body, glow].map((part) => meshes.find((m) => m.geometry === part));
  if (!wings || !lights) throw new Error('No wings');
  const hull = drawn(wings.material as Material);
  expect(hull.vertexShader).toContain('transformed.y += wingLift');
  for (const lit of [true, false]) {
    view.update(1 / 60, { ...frame, lit });
    const shader = drawn(lights.material as Material);
    expect(shader.vertexShader).toContain('transformed.y += wingLift');
    // The same numbers move both.
    for (const name of ['stroke', 'flaps'])
      expect((shader.uniforms as Record<string, unknown>)[name]).toBe(
        (hull.uniforms as Record<string, unknown>)[name],
      );
  }
  view.dispose();
  paint.dispose();
});

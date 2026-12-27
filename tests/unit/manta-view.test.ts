import {
  Euler,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Quaternion,
  Raycaster,
  ShaderLib,
  UniformsUtils,
  Vector3,
} from 'three';
import { afterAll, expect, it } from 'vitest';
import { LAMPS, mantaParts, releaseManta } from '../../src/expedition/manta-model';
import { MantaPaint, MantaView, type HullFrame } from '../../src/expedition/manta-view';
import { FILM_ROWS, filmRow } from '../../src/expedition/solar-film';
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
  // The cells of the film are laid on the wing at rest, so that they bend with it as well.
  expect(hull.vertexShader).toContain('vWing = vec4(position');
  expect(hull.fragmentShader).toContain('diffuseColor.rgb *= solarTint(film)');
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

it('has no hole in its nose or round the foot of its boom', () => {
  const shell = new Mesh(mantaParts().body, new MeshBasicMaterial());
  const ray = new Raycaster();
  for (const [x, y, way] of [
    [0.01, -0.157, 1],
    [0.03, -0.16, 1],
    [0.07, -0.03, -1],
    [0, 0.05, -1],
    [-0.12, -0.03, -1],
  ] as const) {
    ray.set(new Vector3(x, y, -5 * way), new Vector3(0, 0, way));
    const [hit] = ray.intersectObject(shell);
    expect(-(hit?.point.z ?? 0) * way, `${String(x)}, ${String(y)}`).toBeGreaterThan(2.1);
  }
});

it('keeps the glass of its lamps clear of the wings', () => {
  const [body, glow] = [mantaParts().body, mantaParts().glow].map(
    (part) => new Mesh(part, new MeshBasicMaterial()),
  );
  if (!body || !glow) throw new Error('No lamps');
  const ray = new Raycaster();
  for (const [x, y] of LAMPS)
    for (const radius of [0, 0.05, 0.1])
      for (let turn = 0; turn < Math.PI * 2; turn += 0.5) {
        const from = new Vector3(x + Math.cos(turn) * radius, y + Math.sin(turn) * radius, -4);
        ray.set(from, new Vector3(0, 0, 1));
        const [lens] = ray.intersectObject(glow);
        const [skin] = ray.intersectObject(body);
        expect(lens, `${String(x)}, ${String(radius)}, ${String(turn)}`).toBeDefined();
        expect(lens?.distance).toBeLessThan(skin?.distance ?? Infinity);
      }
});

it('keeps the film on its wings off the hatch, the motors and the stripe', () => {
  const rows = Array.from({ length: FILM_ROWS }, (_, row) => filmRow(row));
  expect(rows.every(([from, to]) => from >= 0 && to >= from && to <= 10)).toBe(true);
  // Behind the hatch it starts further out than at the front.
  expect(rows.at(-1)?.[0]).toBeGreaterThan(rows[0]?.[0] ?? Infinity);
  expect(rows.reduce((sum, [from, to]) => sum + to - from, 0)).toBeGreaterThan(50);
});

it('turns the scanner under its nose to where the pilot looks, and only where there is one', () => {
  const paint = new MantaPaint();
  const view = new MantaView({ add: () => undefined, remove: () => undefined }, paint);
  const eye = view.root.getObjectByName('manta-eye');
  if (!eye) throw new Error('No scanner');
  // She lies turned round, so the look has to be read in her own frame.
  view.root.quaternion.setFromEuler(new Euler(0.2, 2, 0.1, 'YXZ'));
  const look = new Quaternion().setFromEuler(new Euler(-0.5, 2.7, 0, 'YXZ'));
  const run = (eye: NonNullable<HullFrame['eye']> | null) => {
    for (let i = 0; i < 90; i++) view.update(1 / 60, { ...frame, eye });
  };
  run(null);
  expect(eye.visible).toBe(false);
  run({ look, reading: 0 });
  expect(eye.visible).toBe(true);
  view.root.updateMatrixWorld(true);
  const ball = eye.children.find((part) => part.type === 'Group')?.children[0];
  if (!ball) throw new Error('Nothing turns');
  const way = new Vector3(0, 0, -1).transformDirection(ball.matrixWorld);
  expect(way.angleTo(new Vector3(0, 0, -1).applyQuaternion(look))).toBeLessThan(0.02);
  view.dispose();
  paint.dispose();
});

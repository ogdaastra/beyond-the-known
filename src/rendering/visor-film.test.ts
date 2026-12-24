import { PerspectiveCamera, type Mesh, type Object3D, type ShaderMaterial } from 'three';
import { afterEach, expect, it } from 'vitest';
import type { GameEventMap, GameServices, MovementMode } from '../contracts';
import { TypedEventBus } from '../core';
import { VisorFilm, type Wearer } from './visor-film';

const FRAME = 1 / 30;
let film: VisorFilm | undefined;

afterEach(() => {
  film?.dispose();
});

function wear() {
  const bus = new TypedEventBus<GameEventMap>();
  const face = {
    mode: 'walking' as MovementMode,
    effort: 0,
    out: 0,
    wipe: null,
    fogged: false,
  } satisfies Wearer;
  const survival = { temperature: 14 };
  let glass: Object3D | undefined;
  film = new VisorFilm(
    () => face,
    () => false,
  );
  film.init({
    bus,
    clock: { paused: false },
    survival,
    render: {
      camera: new PerspectiveCamera(),
      add: (object: Object3D) => (glass = object),
      remove: () => undefined,
    },
  } as unknown as GameServices);
  const mesh = glass as Mesh<never, ShaderMaterial>;
  /** The most mist that there is on the glass in that time. */
  const mist = (seconds: number, each: (dt: number) => void = () => undefined) => {
    let most = 0;
    for (let t = 0; t < seconds; t += FRAME) {
      each(FRAME);
      film?.update(FRAME);
      if (mesh.visible) most = Math.max(most, Number(mesh.material.uniforms['fog']?.value));
    }
    return most;
  };
  const go = (mode: MovementMode, medium: 'air' | 'water') => {
    face.mode = mode;
    bus.emit('player:medium-changed', { medium, depth: medium === 'water' ? 3 : 0 });
  };
  /** Getting their breath back, as slowly as the lungs do. */
  const rest = (dt: number) => {
    face.effort *= Math.exp(-dt / 13);
  };
  return { face, survival, mesh, mist, go, rest };
}

it('mists over from running on land', () => {
  const { face, mist } = wear();
  face.mode = 'running';
  face.effort = 1;
  expect(mist(6)).toBeGreaterThan(0.3);
});

it('stays free of mist for as long as somebody swims, however hard', () => {
  const { face, survival, mesh, mist, go } = wear();
  survival.temperature = 11;
  face.effort = 1;
  go('diving', 'water');
  expect(mist(10)).toBe(0);
  go('swimming', 'air');
  film?.update(FRAME);
  // The sea still runs off the outside of the glass.
  expect(mesh.visible).toBe(true);
  expect(mesh.material.uniforms['sheet']?.value).toBeGreaterThan(0.9);
  expect(mist(20)).toBeLessThan(0.01);
});

it('does not bring the work of swimming ashore, but does mist over from a run after it', () => {
  const { face, survival, mist, go, rest } = wear();
  survival.temperature = 11;
  face.effort = 1;
  go('diving', 'water');
  mist(5);
  go('walking', 'air');
  expect(mist(30, rest)).toBeLessThan(0.02);
  face.mode = 'running';
  face.effort = 1;
  expect(mist(6)).toBeGreaterThan(0.3);
});

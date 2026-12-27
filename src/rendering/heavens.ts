import { MathUtils, Matrix4, Vector3, type IUniform, type Scene } from 'three';
import type { QualityPreset, SkyService } from '../contracts';
import { createDecks } from './cloud-decks';
import type { SkyLook } from './daylight';
import { createBodies } from './sky-bodies';
import { createPhenomena } from './sky-phenomena';

/**
 * Everything in the sky besides the air, the main sheet of cloud and the stars. The atmosphere owns
 * one of these, gives it the hour, and draws its cloud. Nothing is built until a sky is followed.
 */
export function createHeavens(scene: Scene, field: Readonly<Record<string, IUniform>>) {
  const decks = createDecks();
  const uniforms = { ...field, ...decks.uniforms };
  let bodies: ReturnType<typeof createBodies> | undefined;
  let phenomena: ReturnType<typeof createPhenomena> | undefined;
  let preset: QualityPreset = 'medium';
  const pole = new Vector3();
  const frame = new Matrix4();
  return {
    /** For anything that has to know where the cloud is. */
    uniforms,
    follow(look: SkyLook, sky: SkyService, still: boolean, pixel: number, under: boolean) {
      decks.follow(look, sky, still);
      if (under) {
        bodies?.hide();
        phenomena?.hide();
        return;
      }
      bodies ??= createBodies(scene, uniforms);
      phenomena ??= createPhenomena(scene, uniforms);
      const { sunDirection: sun, dark, eclipse } = look;
      const disc = look.disc * (1 - eclipse);
      const { seconds, mist, cloud } = sky;
      const days = sky.turn / (2 * Math.PI);
      frame.makeRotationAxis(pole.set(...sky.pole), -sky.turn);
      bodies.set(
        {
          ...{ sun, pole, days, frame, eclipse, seconds },
          // For a minute the comet is there by day, if it is anywhere near.
          dark: Math.max(dark, 0.8 * MathUtils.smoothstep(eclipse, 0.8, 1)),
          neighbour: sky.neighbour,
        },
        (1 - Math.max(mist, sky.local?.dust ?? 0)) * (1 - sky.gloom),
        still,
      );
      if (preset === 'low') phenomena.hide();
      else
        phenomena.set(
          {
            sun,
            pole,
            frame,
            seconds,
            days,
            dark,
            disc,
            ice: decks.ice,
            damp: decks.damp,
            mist,
            cloud,
            still,
          },
          pixel,
        );
    },
    advance(dt: number) {
      phenomena?.advance(dt);
    },
    setQuality(next: QualityPreset) {
      preset = next;
    },
    dispose() {
      bodies?.dispose();
      phenomena?.dispose();
    },
  };
}

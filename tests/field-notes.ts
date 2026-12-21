import { expect, type Page } from '@playwright/test';
import type { GameServices } from '../src/contracts';
import type { Mesh } from 'three';

type Host = Window & { __BTK__?: GameServices; fieldNotes?: number[] };

/** Observe the pitches actually scheduled on the Web Audio clock. */
export async function listenForNotes(page: Page) {
  await page.addInitScript(() => {
    const heard: number[] = [];
    (window as Host).fieldNotes = heard;
    const start: unknown = Object.getOwnPropertyDescriptor(
      AudioScheduledSourceNode.prototype,
      'start',
    )?.value;
    if (typeof start !== 'function') throw new Error('Missing audio clock');
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      Reflect.apply(start, this, when === undefined ? [] : [when]);
      const pitch = Math.round(this.frequency.value);
      if (
        this.context.state === 'running' &&
        when !== undefined &&
        when > this.context.currentTime + 0.1 &&
        [196, 220, 247, 294, 330].includes(pitch)
      )
        heard.push(pitch);
    };
  });
}

export async function checkFieldNotes(page: Page, id: string) {
  const reading = await page.evaluate((id) => {
    const g = (window as Host).__BTK__;
    const site = g?.content.bundle.discoveries.find((entry) => entry.id === id);
    const motif = site?.storyMoment?.motif;
    const point = site?.location?.position;
    const batch = g?.render.scene.getObjectByName('site-light') as Mesh | undefined;
    if (!motif || !batch?.visible || !point) throw new Error('Missing field lights');
    const emitters = batch.geometry.getAttribute('emitter');
    const degrees = batch.geometry.getAttribute('degree');
    const light = [];
    for (let i = 0; i < emitters.count; i++) {
      if (degrees.getX(i) < 0) continue;
      if (
        Math.hypot(
          emitters.getX(i) - point[0],
          emitters.getY(i) - point[1],
          emitters.getZ(i) - point[2],
        ) < 0.01
      )
        light.push(degrees.getX(i));
    }
    return {
      light,
      motif,
      heard: (window as Host).fieldNotes?.splice(0),
      expected: motif.map((n) => [196, 220, 247, 294, 330][n]),
    };
  }, id);
  expect(reading.light).toEqual(reading.motif);
  expect(reading.heard).toEqual(reading.expected);
  await expect(page.locator('.story-reader .story-motif b')).toHaveCount(3);
}

import { expect, type Page } from '@playwright/test';
import type { GameServices } from '../src/contracts';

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
    const motif = g?.content.bundle.discoveries.find((entry) => entry.id === id)?.storyMoment
      ?.motif;
    if (!motif) throw new Error('Missing phrase');
    return {
      heard: (window as Host).fieldNotes?.splice(0),
      expected: motif.map((n) => [196, 220, 247, 294, 330][n]),
    };
  }, id);
  expect(reading.heard).toEqual(reading.expected);
  await expect(page.locator('.story-reader .story-motif b')).toHaveCount(3);
}

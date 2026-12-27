import { expect, type Page } from '@playwright/test';
import { nearest } from '../src/audio/orchestra';
import { hertzOf } from '../src/audio/recorded/music';
import type { GameServices } from '../src/contracts';

type Host = Window & { __BTK__?: GameServices; fieldNotes?: number[] };

/** The five notes as they are written, and how fast the recording of a glass has to turn for each. */
const degrees = [196, 220, 246.94, 293.66, 329.63].map((hertz) => ({
  pitch: Math.round(hertz),
  rate: hertz / hertzOf(nearest('glass', hertz).note),
}));

/** Observe the pitches actually scheduled on the Web Audio clock. */
export async function listenForNotes(page: Page) {
  await page.addInitScript((degrees) => {
    const heard: number[] = [];
    (window as Host).fieldNotes = heard;
    const start: unknown = Object.getOwnPropertyDescriptor(
      AudioBufferSourceNode.prototype,
      'start',
    )?.value;
    if (typeof start !== 'function') throw new Error('Missing audio clock');
    AudioBufferSourceNode.prototype.start = function (
      this: AudioBufferSourceNode,
      ...times: [when?: number, offset?: number, duration?: number]
    ) {
      Reflect.apply(start, this, times);
      const note = degrees.find(
        ({ rate }) => Math.abs(rate - this.playbackRate.value) < 1e-6 && rate !== 1,
      );
      const [when = 0] = times;
      if (note && this.context.state === 'running' && when > this.context.currentTime + 0.1)
        heard.push(note.pitch);
    };
  }, degrees);
}

/** The glasses are silent until they are here, and the game waits for no recording. */
export async function waitForGlasses(page: Page) {
  await page.waitForFunction(() => {
    const files = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    const here = files.filter(({ name, responseEnd }) => /glass-[567]\b/.test(name) && responseEnd);
    return here.length >= 3;
  });
  // They still have to be unpacked.
  await page.waitForTimeout(1000);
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

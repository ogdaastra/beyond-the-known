import { expect, type Page } from '@playwright/test';
import type { GameServices } from '../src/contracts';

type Host = Window & { __BTK__?: GameServices; fieldNotes?: number[] };

/** Observe the notes actually scheduled on the Web Audio clock, by what their recordings sound like. */
export async function listenForNotes(page: Page) {
  await page.addInitScript(() => {
    const heard: number[] = [];
    (window as Host).fieldNotes = heard;
    const start: unknown = Object.getOwnPropertyDescriptor(
      AudioBufferSourceNode.prototype,
      'start',
    )?.value;
    if (typeof start !== 'function') throw new Error('Missing audio clock');
    /** How much there is of one pitch in half a second of a recording. */
    const share = (samples: Float32Array, rate: number, hertz: number) => {
      let [re, im] = [0, 0];
      for (let i = 0; i < rate / 2; i++) {
        const turn = (2 * Math.PI * hertz * i) / rate;
        re += (samples[i + rate / 4] ?? 0) * Math.cos(turn);
        im += (samples[i + rate / 4] ?? 0) * Math.sin(turn);
      }
      return Math.hypot(re, im);
    };
    AudioBufferSourceNode.prototype.start = function (
      this: AudioBufferSourceNode,
      ...args: [when?: number, offset?: number, duration?: number]
    ) {
      Reflect.apply(start, this, args);
      const { buffer, context, loop, playbackRate } = this;
      const [when = 0] = args;
      // Every glass is as long as the others.
      if (!buffer || loop || Math.abs(buffer.duration - 6) > 0.05) return;
      if (context.state !== 'running' || when <= context.currentTime + 0.1) return;
      const samples = buffer.getChannelData(0);
      const [pitch = 0] = [196, 220, 247, 294, 330]
        .map((note) => ({
          note,
          loud: share(samples, buffer.sampleRate, note / playbackRate.value),
        }))
        .sort((a, b) => b.loud - a.loud)
        .map(({ note }) => note);
      heard.push(pitch);
    };
  });
}

export async function checkFieldNotes(page: Page, id: string) {
  const expected = await page.evaluate((id) => {
    const g = (window as Host).__BTK__;
    const motif = g?.content.bundle.discoveries.find((entry) => entry.id === id)?.storyMoment
      ?.motif;
    if (!motif) throw new Error('Missing phrase');
    return motif.map((n) => [196, 220, 247, 294, 330][n]);
  }, id);
  await expect.poll(() => page.evaluate(() => (window as Host).fieldNotes)).toEqual(expected);
  await page.evaluate(() => (window as Host).fieldNotes?.splice(0));
  await expect(page.locator('.story-reader .story-motif b')).toHaveCount(3);
}

import { test as base, type Page } from '@playwright/test';

export { expect } from '@playwright/test';
export type { Page } from '@playwright/test';

type Blind = Window & { __BLIND__?: boolean };

/**
 * Without a graphics card the game draws two or three frames a second, and most tests never look
 * at the picture. They run with every draw call left out, at full speed. The scene, its culling,
 * the shaders and the game itself are unchanged, and so is everything drawn in HTML. A test that
 * reads pixels asks for the picture with `test.use({ picture: true })`, or with `showPicture`
 * for as long as it needs one.
 */
export const test = base.extend<{ picture: boolean; blind: undefined }>({
  picture: [false, { option: true }],
  blind: [
    async ({ context, picture }, use) => {
      if (!picture)
        await context.addInitScript(() => {
          (window as Blind).__BLIND__ = true;
          const gl = WebGL2RenderingContext.prototype;
          for (const name of [
            'drawArrays',
            'drawElements',
            'drawRangeElements',
            'drawArraysInstanced',
            'drawElementsInstanced',
          ] as const) {
            const draw: unknown = Object.getOwnPropertyDescriptor(gl, name)?.value;
            if (typeof draw !== 'function') throw new Error('Missing ' + name);
            gl[name] = function (this: WebGL2RenderingContext, ...args: unknown[]) {
              if (!(window as Blind).__BLIND__) Reflect.apply(draw, this, args);
            };
          }
        });
      await use(undefined);
    },
    { auto: true },
  ],
});

/** Draw for as long as `look` takes, in a test that otherwise runs without the picture. */
export async function showPicture<T>(page: Page, look: () => Promise<T>): Promise<T> {
  await page.evaluate(async () => {
    (window as Blind).__BLIND__ = false;
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  try {
    return await look();
  } finally {
    await page.evaluate(() => {
      (window as Blind).__BLIND__ = true;
    });
  }
}

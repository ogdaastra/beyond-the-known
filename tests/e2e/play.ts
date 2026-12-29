import { expect as patient, test as base, type Page } from '@playwright/test';

export type { Frame, Locator, Page } from '@playwright/test';

/** Playwright's own, but `expect.poll` goes on looking ten times a second, not once. */
export const expect = new Proxy(patient, {
  get(whole, key, self): unknown {
    if (key !== 'poll') return Reflect.get(whole, key, self);
    const poll: typeof whole.poll = (look, options) =>
      whole.poll(look, {
        intervals: [100],
        ...(typeof options === 'string' ? { message: options } : options),
      });
    return poll;
  },
});

type Blind = Window & { __BLIND__?: boolean };

/** How much faster than the real one the clock of the game runs in a test. */
const HURRY = 3;

/**
 * Without a graphics card the game draws two or three frames a second, and most tests never look
 * at the picture. They run without one, at full speed: nothing is sent to be drawn at all. The
 * scene, its culling and the game itself are unchanged, and so is everything drawn in HTML.
 * - `picture: true` draws, for a test that reads pixels.
 * - `picture: 'sometimes'` draws only during `showPicture`, but builds every shader for it.
 *
 * Frames arrive as often as ever, but for the game more time has gone by between them, as on a
 * slower computer. It still moves in steps of a sixtieth of a second. A test that measures against
 * a real clock, or listens to a real recording, asks for `hurry: 1`.
 *
 * While a headless Chrome holds the real pointer it sends the page some 50,000 mouse moves a
 * second, all of them nowhere. That takes four frames out of every five. So the page is only told
 * that it holds the pointer. A test about the browser's own lock asks for `realPointer`.
 *
 * The game on the loading screen shares the processor with what loads behind it here. So it draws
 * only a few pictures a second, except for a test that plays it, which asks for `leaps`.
 */
export const test = base.extend<{
  picture: boolean | 'sometimes';
  hurry: number;
  realPointer: boolean;
  leaps: boolean;
  quick: undefined;
}>({
  picture: [false, { option: true }],
  hurry: [HURRY, { option: true }],
  realPointer: [false, { option: true }],
  leaps: [false, { option: true }],
  quick: [
    async ({ context, picture, hurry, realPointer, leaps }, use) => {
      await context.addInitScript(nothingRare);
      if (!picture) await context.addInitScript(drawNothing);
      if (picture === 'sometimes') await context.addInitScript(drawOnRequest);
      if (hurry !== 1) await context.addInitScript(hurryUp, hurry);
      if (!realPointer) await context.addInitScript(pretendLock);
      if (!leaps) await context.addInitScript(drawFramesSeldom);
      await use(undefined);
    },
    { auto: true },
  ],
});

/** Answers what the renderer asks of a graphics card, and leaves out everything it is told to do. */
function drawNothing() {
  const gl = WebGL2RenderingContext.prototype;
  const { ACTIVE_ATTRIBUTES, ACTIVE_UNIFORMS, ACTIVE_UNIFORM_BLOCKS } = gl;
  const counts: unknown[] = [ACTIVE_ATTRIBUTES, ACTIVE_UNIFORMS, ACTIVE_UNIFORM_BLOCKS];
  const real = /^(is|create(?!Shader|Program))|^get(Parameter|.*Extensions?|ContextAttributes)$/;
  const real2 = /^get(ShaderPrecisionFormat|InternalformatParameter)$/;
  const answers: Record<string, (...args: unknown[]) => unknown> = {
    createShader: () => ({}),
    createProgram: () => ({}),
    getShaderParameter: () => true,
    getProgramParameter: (_, what) => (counts.includes(what) ? 0 : true),
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    getUniformLocation: () => null,
    getAttribLocation: () => -1,
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getError: () => gl.NO_ERROR,
    fenceSync: () => ({}),
    clientWaitSync: () => gl.ALREADY_SIGNALED,
  };
  for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(gl))) {
    if (typeof value !== 'function' || name === 'constructor') continue;
    if (real.test(name) || real2.test(name)) continue;
    Object.defineProperty(gl, name, { value: answers[name] ?? (() => undefined) });
  }
}

/** What happens only once in a long while would come in the middle of some other test. */
function nothingRare() {
  (window as Window & { __NOTHING_RARE__?: boolean }).__NOTHING_RARE__ = true;
}

function drawOnRequest() {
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
}

function drawFramesSeldom() {
  if (window === window.top) return;
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => window.setTimeout(() => request(callback), 200);
}

function hurryUp(times: number) {
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    request((time) => {
      callback(time * times);
    });
}

function pretendLock() {
  let holder: Element | null = null;
  const hold = (next: Element | null) => {
    if (holder === next) return;
    holder = next;
    // The browser says so a moment later too, never before the call returns.
    setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')));
  };
  Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => holder });
  Element.prototype.requestPointerLock = function () {
    hold(this);
    return Promise.resolve();
  };
  Document.prototype.exitPointerLock = () => {
    hold(null);
  };
}

/** Draw for as long as `look` takes, in a test that otherwise runs without the picture. */
export async function showPicture<T>(page: Page, look: () => Promise<T>): Promise<T> {
  await page.evaluate(async () => {
    if ((window as Blind).__BLIND__ === undefined)
      throw new Error("showPicture needs test.use({ picture: 'sometimes' })");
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

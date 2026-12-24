import type { WebGLRenderer } from 'three';

/** Questions that wait for an answer at once, at most. */
const MOST = 4;
/** Frames for which it still counts as seen, so that one passing leaf does not turn it off and on. */
const LINGER = 40;
/** Frames after which an old answer says nothing any more. */
const FORGET = 12;

/**
 * Tells whether any part of a thing reached the picture, or was hidden behind what stands before
 * it. The graphics card answers a few frames after it is asked, and nobody waits for it. Until it
 * has answered, the thing counts as seen.
 */
export function createGlimpse() {
  let gl: WebGL2RenderingContext | undefined;
  let asking = false;
  let frame = 0;
  let lastSeen = 0;
  let lastAnswer = -Infinity;
  const idle: WebGLQuery[] = [];
  const asked: WebGLQuery[] = [];
  let made = 0;

  function listen(from: WebGL2RenderingContext) {
    for (let query = asked[0]; query; query = asked[0]) {
      if (!from.getQueryParameter(query, from.QUERY_RESULT_AVAILABLE)) return;
      if (from.getQueryParameter(query, from.QUERY_RESULT)) lastSeen = frame;
      lastAnswer = frame;
      asked.shift();
      idle.push(query);
    }
  }

  /** Call right before the thing, or one piece of it, is drawn. */
  function open(renderer: WebGLRenderer) {
    if (asking) return;
    gl ??= renderer.getContext() as WebGL2RenderingContext;
    let query = idle.pop();
    if (!query && made < MOST) {
      query = gl.createQuery();
      made++;
    }
    if (!query) return;
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query);
    asked.push(query);
    asking = true;
  }
  /** Call right after it. */
  function close() {
    if (asking) gl?.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
    asking = false;
  }

  return {
    open,
    close,
    /** Call once a frame, before anything is drawn. */
    seen(renderer: WebGLRenderer): boolean {
      frame++;
      gl ??= renderer.getContext() as WebGL2RenderingContext;
      listen(gl);
      return frame - lastAnswer > FORGET || frame - lastSeen < LINGER;
    },
    dispose() {
      for (const query of [...idle, ...asked]) gl?.deleteQuery(query);
      idle.length = asked.length = made = 0;
    },
  };
}

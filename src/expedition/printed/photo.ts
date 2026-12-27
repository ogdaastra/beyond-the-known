import { paint } from './finishes';
import type { Models } from './models';

/** A photo on its card, in metres: the card, the edge round the picture, and the wider one below it. */
export const CARD = { wide: 0.36, high: 0.302, edge: 0.016, foot: 0.04 } as const;
/** The picture on the card, from 0 to 1 across it and up it: left, foot, right, top. */
export const FRAME = [
  CARD.edge / CARD.wide,
  CARD.foot / CARD.high,
  1 - CARD.edge / CARD.wide,
  1 - CARD.edge / CARD.high,
] as const;

/** The name under which a bodger is asked for the card itself. What is on it comes with the job. */
export const PHOTO = 'photo';
/** What a bodger can make that is no item, and so is in no list of recipes either. */
export const sheets: Models = {
  [PHOTO]: [
    CARD.wide,
    (s) => {
      s.unit = 0.02;
      s.box(paint(0xf3efe4, 0.5), [CARD.wide, CARD.high, 0.003], undefined, undefined, 0.0009);
    },
  ],
};

/**
 * A picture that is still coming up, in GLSL: first only a murk, then its shadows, and its colours
 * last. `far` goes from 0 to 1.
 */
export const DEVELOP = /* glsl */ `
  vec3 developed(vec3 shot, float far) {
    float grey = dot(shot, vec3(0.299, 0.587, 0.114));
    vec3 murk = vec3(0.21, 0.235, 0.2);
    // The dark parts come first.
    float shows = smoothstep(0.0, 1.0, far * 2.1 - grey * 0.7);
    vec3 plain = mix(murk, mix(vec3(0.02, 0.05, 0.05), vec3(0.72, 0.68, 0.55), sqrt(grey)), shows);
    return mix(plain, shot, smoothstep(0.42, 1.0, far));
  }`;

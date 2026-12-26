import { smooth } from './growth';
import { below, between, type Kind } from './kind';
import * as own from './shallow-forms';

/**
 * What only one of the places near the shore has. `wild` is false, so these grow nowhere that
 * `favour` does not send them: see `src/shallow-growth.ts`.
 */
const only: readonly Kind[] = [
  {
    name: 'cap',
    form: own.cap,
    size: [3.2, 12.5],
    girth: [0.8, 1.15],
    tints: [0xffffff, 0xd9a58c],
    glow: 0xffb870,
    tries: 11,
    cluster: [4, 5.5],
    clear: 2.6,
    tall: true,
    stands: true,
    solid: { half: [0.045, 0.42, 0.045], from: 0 },
    shade: 0.3,
    shell: { from: 0, pieces: 6, cuts: 5 },
    near: 34,
    reach: 90,
    most: 420,
    chance: ({ y, up, open, broad, patch }) =>
      between(-y, 14, 34, 2) *
      smooth(up, 0.7, 0.86) *
      smooth(open, 0.5, 0.75) *
      smooth(broad * 0.6 + patch * 0.4, 0.4, 0.58),
  },
  {
    name: 'tubes',
    form: own.tubes,
    size: [0.5, 1.9],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xffd8c0],
    glow: 0xff6a50,
    folds: 'shy',
    tries: 40,
    cluster: [6, 1.5],
    clear: 0.4,
    shade: 0.5,
    shell: { from: 0.9, pieces: 8, foot: true },
    near: 20,
    reach: 62,
    most: 900,
    under: true,
    chance: ({ y, up, ground, rise, tuft, patch }) =>
      between(-y, 12, 70, 2) *
      smooth(up, 0.3, 0.55) *
      // They crowd on the crusts, and round the foot of a chimney.
      (0.25 + 0.75 * Math.max(ground === 'rock' || ground === 'salt' ? 1 : 0, below({ rise }))) *
      smooth(tuft * 0.5 + patch * 0.5, 0.4, 0.56),
  },
  {
    name: 'pearls',
    form: own.pearls,
    size: [0.16, 0.85],
    girth: [0.9, 1.4],
    tints: [0xffffff, 0xa8e8ff],
    glow: 0x90ffd0,
    drifts: true,
    tries: 46,
    cluster: [6, 1.6],
    clear: 0.2,
    shade: 0.8,
    halo: 0.8,
    near: 16,
    reach: 52,
    most: 1100,
    under: true,
    chance: ({ y, up, crest, patch, tuft }) =>
      between(-y, 8, 42, 1.5) *
      smooth(up, 0.6, 0.85) *
      // In the pools and not on their rims.
      (1 - 0.8 * smooth(crest(), 0.05, 0.5)) *
      smooth(patch * 0.55 + tuft * 0.45, 0.34, 0.52),
  },
  {
    name: 'redblade',
    page: null,
    form: own.redblade,
    size: [0.5, 1.5],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xe88a70],
    drifts: true,
    tries: 150,
    cluster: [5, 1.1],
    clear: 0,
    near: 16,
    reach: 50,
    most: 5200,
    chance: ({ y, up, open, crest, patch, broad }) =>
      between(-y, 14, 34, 1.4) *
      smooth(up, 0.8, 0.93) *
      smooth(open, 0.4, 0.7) *
      // Thick in the lee of an edge, and thin on a bald top.
      (1 - 0.7 * smooth(crest(), 0.4, 1.4)) *
      smooth(patch * 0.5 + broad * 0.5, 0.38, 0.54),
  },
  {
    name: 'harp',
    form: own.harp,
    size: [0.7, 2.6],
    girth: [0.9, 1.3],
    tints: [0xffffff, 0xc8a8ff],
    glow: 0xffd8b0,
    across: true,
    tries: 30,
    cluster: [5, 1.9],
    clear: 0.7,
    near: 20,
    reach: 58,
    most: 700,
    under: true,
    chance: ({ y, up, rise, tuft, broad }) =>
      between(-y, 12, 62, 2) *
      smooth(up, 0.4, 0.65) *
      (0.2 + 0.8 * below({ rise })) *
      smooth(tuft * 0.5 + broad * 0.5, 0.4, 0.56),
  },
  {
    // All the light that there is in the caves between those places.
    name: 'wicks',
    form: own.wicks,
    size: [0.9, 4.2],
    girth: [0.6, 1.1],
    tints: [0xffffff, 0xa8d0ff],
    glow: 0x8ff5e0,
    always: true,
    stance: 'roof',
    tries: 60,
    cluster: [7, 2.4],
    clear: 0,
    headroom: 2.4,
    near: 20,
    reach: 62,
    most: 700,
    halo: 0.5,
    under: true,
    chance: ({ y, open, patch, tuft }) =>
      smooth(-y, 6, 12) *
      (1 - smooth(open, 0.25, 0.5)) *
      smooth(patch * 0.5 + tuft * 0.5, 0.22, 0.44),
  },
];

export const shallowKinds: readonly Kind[] = only.map((kind): Kind => ({
  ...kind,
  sea: true,
  wild: false,
}));

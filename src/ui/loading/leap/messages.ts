/** What the page and the game in the frame tell each other. They share nothing else. */

export type SoundName =
  'out-1' | 'out-2' | 'in-1' | 'in-2' | 'glad' | 'peep' | 'bell' | 'g' | 'a' | 'b' | 'd' | 'e';

export type ToFrame =
  | {
      readonly kind: 'open';
      /** From 0 to 1. */
      readonly volume: number;
      /** They asked for less motion, so nothing moves before they play. */
      readonly calm: boolean;
      /** The highest leap so far, in metres. */
      readonly best: number;
      readonly device: 'keys' | 'pad' | 'touch';
      /** It is a new game that loads, and no save. */
      readonly fresh: boolean;
    }
  | { readonly kind: 'font'; readonly file: ArrayBuffer }
  | { readonly kind: 'sound'; readonly name: SoundName; readonly file: ArrayBuffer }
  /** How far the save has loaded, from 0 to 1. */
  | { readonly kind: 'share'; readonly share: number }
  | { readonly kind: 'ready' };

export type FromFrame =
  /** It can be opened. */
  | { readonly kind: 'here' }
  /** It has drawn its first picture. */
  | { readonly kind: 'drawn' }
  | { readonly kind: 'best'; readonly best: number }
  /** They want into the game. */
  | { readonly kind: 'enter' };

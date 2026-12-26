/** What a part is made of. */
export interface Finish {
  readonly colour: number;
  /** 0 to 1. */
  readonly metal?: number;
  readonly rough?: number;
  /** How much it shines by itself. */
  readonly glow?: number;
  /** What is on it when seen from close by. See `print-skin.ts`. */
  readonly weave?: number;
  /** It is glass, and is seen through. */
  readonly clear?: boolean;
  /** Leave the colours of the shape itself alone, and use this one. */
  readonly plain?: boolean;
}

/** Threads one way and the other, brushed along, grains, and hair. */
export const WEAVE = { cloth: 1, brushed: 2, stone: 3, fibre: 4 } as const;

export const paint = (colour: number, rough = 0.42): Finish => ({ colour, rough });
export const metal = (colour: number, rough = 0.3): Finish => ({ colour, rough, metal: 1 });
export const brushed = (colour: number, rough = 0.38): Finish => ({
  ...{ colour, rough, metal: 1 },
  weave: WEAVE.brushed,
});
export const rubber = (colour: number): Finish => ({ colour, rough: 0.8 });
export const cloth = (colour: number): Finish => ({ colour, rough: 0.95, weave: WEAVE.cloth });
export const fibre = (colour: number): Finish => ({ colour, rough: 0.9, weave: WEAVE.fibre });
export const stone = (colour: number, rough = 0.75): Finish => ({
  ...{ colour, rough },
  weave: WEAVE.stone,
});
export const glass = (colour: number, rough = 0.06): Finish => ({ colour, rough, clear: true });
/** Wet, waxed or lacquered. */
export const gloss = (colour: number): Finish => ({ colour, rough: 0.12 });
export const light = (colour: number, glow = 1): Finish => ({ colour, rough: 0.4, glow });

/** The expedition's own paint and metal, the same on everything that it sent. */
export const ivory = paint(0xe7dec3);
export const orange = paint(0xf06a2c);
export const navy = paint(0x27445a);
export const slate = paint(0x47606c, 0.5);
export const dark = rubber(0x1c262d);
export const black = rubber(0x11181d);
export const steel = brushed(0xaab6bc);
export const chrome = metal(0xd5dde0, 0.16);
export const iron = brushed(0x59646b, 0.45);
export const copper = metal(0xe08a52, 0.26);
export const brass = metal(0xd9ab5c, 0.26);
export const gold = metal(0xf0c060, 0.2);

/** What is laid over the cloth of a suit, or nothing for the one that everybody lands in. */
export type Armour = 'plates' | 'ribs' | 'stones' | 'spars' | 'lames' | 'scales';

/** How a dive suit looks to whoever wears it, and to somebody who sees them from outside. */
export interface SuitLook {
  /** Soles, straps and the inside of the hand. */
  readonly rubber: number;
  /** What most of it is made of, and the panels let into that. */
  readonly neoprene: number;
  readonly panel: number;
  /** Printed on where it wears: knees, knuckles and fingertips. */
  readonly print: number;
  /** Raised seams and the edge of the gloves. */
  readonly pipe: number;
  readonly metal: number;
  /** The hard pieces: their face, their edges, and whatever is set into them. */
  readonly armour: Armour | null;
  readonly shell: number;
  readonly edge: number;
  readonly inlay: number;
}

/** The one that they land in. */
export const plainSuit: SuitLook = {
  rubber: 0x202b34,
  neoprene: 0x374b59,
  panel: 0x467f95,
  print: 0x485d69,
  pipe: 0xf08a45,
  metal: 0x9fb0b6,
  armour: null,
  shell: 0x467f95,
  edge: 0x9fb0b6,
  inlay: 0xf08a45,
};

/** The ones that take them deeper. Each has the colours of the broken ones on the sea bed. */
const better: Readonly<Record<string, SuitLook>> = {
  itm_pressure_suit: {
    rubber: 0x1f2a35,
    neoprene: 0x33506a,
    panel: 0x3f6788,
    print: 0x4a6b86,
    pipe: 0xf47736,
    metal: 0x9fb0b6,
    armour: 'plates',
    shell: 0xd6d8d0,
    edge: 0xf0efe6,
    inlay: 0xf47736,
  },
  itm_trench_suit: {
    rubber: 0x222d35,
    neoprene: 0x393133,
    panel: 0xb4532c,
    print: 0x524648,
    pipe: 0xe7dec3,
    metal: 0x8f9ba0,
    armour: 'ribs',
    shell: 0xd8683a,
    edge: 0xe7dec3,
    inlay: 0x2a3338,
  },
  itm_fathom_suit: {
    rubber: 0x1c2038,
    neoprene: 0x333a62,
    panel: 0x4a5490,
    print: 0x4a5282,
    pipe: 0xe5bd8b,
    metal: 0xc9a06a,
    armour: 'stones',
    shell: 0x7e8fd0,
    edge: 0xb3bfee,
    inlay: 0x1d2647,
  },
  itm_draught_suit: {
    rubber: 0x20303a,
    neoprene: 0x3a6a8c,
    panel: 0x93c8e2,
    print: 0x2a4f6c,
    pipe: 0xe7dec3,
    metal: 0xb8c8ce,
    armour: 'spars',
    shell: 0xc0e9f9,
    edge: 0xe4f6fb,
    inlay: 0x78c0e2,
  },
  itm_kiln_suit: {
    rubber: 0x2d211c,
    neoprene: 0x5a3a28,
    panel: 0x7a5030,
    print: 0x75503a,
    pipe: 0xf3dcae,
    metal: 0xb89468,
    armour: 'lames',
    shell: 0xd99a4a,
    edge: 0xf3dcae,
    inlay: 0x8a5a30,
  },
  itm_still_suit: {
    rubber: 0x172c30,
    neoprene: 0x1d5450,
    panel: 0x2f6467,
    print: 0x3a6b6e,
    pipe: 0xe8b9b0,
    metal: 0xe0a24e,
    armour: 'scales',
    shell: 0x4cc4bc,
    edge: 0xbfeee8,
    inlay: 0x5a45b8,
  },
};

/** How they look in what they wear on their body. Whatever is not a suit goes under or over one. */
export const suitLook = (worn: string | null | undefined): SuitLook =>
  better[worn ?? ''] ?? plainSuit;

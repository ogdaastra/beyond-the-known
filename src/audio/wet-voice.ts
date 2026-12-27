import type { Vec3 } from '../contracts';
import { Drops, type Fall } from './drops';
import type { Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';

const { cos, max, min, PI, random, sin, sqrt } = Math;

/** What a drop falls on: wet leaves, the ground under the edge of a roof, bare rock, or a roof. */
export type Lands = 'leaf' | 'eaves' | 'rock' | 'roof';

/** A pane that rain runs down, by the metres from the ear to its corners. */
export interface WetPane {
  readonly middle: Vec3;
  /** Half of it to one side and half of it up, as they lie in the world. */
  readonly across: Vec3;
  readonly up: Vec3;
  /** How much of the rain the wind brings against it, from 0 to 1. */
  readonly share: number;
}

export interface Wetting {
  /** Rain on the hood, on whatever grows nearby and on the glass of a room, each from 0 to 1. */
  readonly hood: number;
  readonly leaves: number;
  readonly glass: number;
  readonly panes: readonly WetPane[];
}

/** Drops in a second in the hardest rain, and how loud one of them is close by. */
const HOOD = { rate: 20, level: 0.36 } as const;
const LEAVES = { rate: 22, level: 0.32 } as const;
const GLASS = { rate: 11, level: 0.36 } as const;
const DRIP: Readonly<Record<Lands, { level: number; near: number; pace: number }>> = {
  leaf: { level: 0.45, near: 2.2, pace: 0.9 },
  eaves: { level: 0.17, near: 2.4, pace: 1.25 },
  rock: { level: 0.2, near: 2.6, pace: 1.1 },
  roof: { level: 0.2, near: 1.3, pace: 0.9 },
};

/** The hood is a hand's breadth away on every side but below, so its drops are all about as loud. */
function onHood(): Fall {
  const [turn, lift] = [2 * PI * random(), 0.12 + 0.88 * random()];
  const flat = sqrt(1 - lift * lift);
  return { way: [sin(turn) * flat, lift, -cos(turn) * flat], near: 1 };
}

/** From the ground up to the shoulder, and never right under somebody. */
function onLeaves(): Fall {
  const [turn, far] = [2 * PI * random(), sqrt(4 + 45 * random())];
  return {
    way: [sin(turn) * far, 1.7 * random() - 1.5, -cos(turn) * far],
    ...{ near: 4, pace: 0.95 + 0.2 * random() },
  };
}

/** Somewhere on one of them, more often on a close one and on one that faces the wind. */
function onGlass(panes: readonly WetPane[]): Fall {
  const weigh = ({ middle: [x, y, z], share }: WetPane) => share / (1.5 + x * x + y * y + z * z);
  let left = random() * panes.reduce((sum, pane) => sum + weigh(pane), 0);
  const pane = panes.find((each) => (left -= weigh(each)) <= 0) ?? panes[0];
  const [a, b] = [2 * random() - 1, 2 * random() - 1];
  const at = (i: 0 | 1 | 2) =>
    pane ? pane.middle[i] + a * pane.across[i] + b * pane.up[i] : i === 1 ? 1 : 0;
  return { way: [at(0), at(1), at(2)], near: 1.2 };
}

/**
 * Rain by what it falls on, a drop at a time: the hood close about the ears, leaves all round, and
 * the windows of a room. When it is over, whatever is still wet goes on dripping.
 */
export class WetVoice implements SoundLayer {
  private context: AudioContext | null = null;
  private drops: Readonly<Record<'hood' | 'leaf' | 'glass' | 'tin' | 'rock', Drops>> | null = null;
  private caption: ((text: string) => void) | null = null;

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    { round }: Field,
  ): void {
    this.context = context;
    this.caption = caption;
    const drops = (name: string | readonly string[], slot: number) =>
      new Drops(context, library, name, round, slot);
    this.drops = {
      hood: drops('world/rain-hood-1', 0.1),
      leaf: drops('world/rain-leaf-1', 0.12),
      glass: drops('world/rain-glass-1', 0.15),
      tin: drops('world/rain-tin-1', 0.25),
      rock: drops(
        [1, 2, 3, 4, 5].map((n) => `world/drops-${String(n)}`),
        0.8,
      ),
    };
    signal.addEventListener('abort', () => (this.drops = null), { once: true });
  }

  /** Call a few times a second for as long as it rains. */
  set({ hood, leaves, glass, panes }: Wetting): void {
    const { drops } = this;
    if (!drops) return;
    // A light rain is fewer drops, and hardly smaller ones.
    drops.hood.fall(HOOD.rate * hood, HOOD.level * hood ** 0.3, onHood);
    drops.leaf.fall(LEAVES.rate * leaves, LEAVES.level * leaves ** 0.3, onLeaves);
    if (panes.length)
      drops.glass.fall(GLASS.rate * glass, GLASS.level * glass ** 0.3, () => onGlass(panes));
  }

  /** A single drop, `way` metres from the ear. `pitch` is that of the place, which keeps its own. */
  drip(lands: Lands, way: Vec3, pitch = 1): void {
    const { context, drops } = this;
    if (!context || !drops) return;
    const { level, near, pace } = DRIP[lands];
    const from = { leaf: drops.leaf, eaves: drops.rock, rock: drops.rock, roof: drops.tin }[lands];
    from.one(context.currentTime + 0.02, level, {
      ...{ way, near, pace: pace * max(0.6, min(1.6, pitch)) },
    });
  }

  say(text: string): void {
    this.caption?.(text);
  }
}

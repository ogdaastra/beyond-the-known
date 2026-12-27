import { lasting } from './fine';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import { Strand } from './strand';

const { max, min } = Math;

/** What goes on for as long as the palm lies there: its recording, and how loud it is at the most. */
const beds = {
  /** Rock is never quite silent. */
  rock: { name: 'body/palm-rock-1', loud: 0.3 },
  /** A wall with pumps and fans behind it. */
  wall: { name: 'body/palm-wall-1', loud: 0.8 },
  /** Something very large that shoves itself along, played at half its pace. */
  drag: { name: 'body/palm-drag-1', loud: 1 },
} as const;
type Bed = keyof typeof beds;
/** What comes once, and is over. */
const thuds = {
  beat: { takes: ['body/palm-beat-1', 'body/palm-beat-2'], loud: 0.9 },
  step: { takes: ['body/palm-step-1', 'body/palm-step-2', 'body/palm-step-3'], loud: 0.7 },
} as const;
export type Thud = keyof typeof thuds;

/** How far it leans to the ear on the side of that hand. It comes up the arm, and so from inside. */
const LEANS = 0.3;
/** Hertz that are left of something at the end of its reach, and of something close by. */
const [DULL, PLAIN] = [150, 620];

/** What the palms have under them now. */
export interface Underhand {
  /** How much of a palm is down, from 0 to 1. */
  readonly contact: number;
  readonly side: -1 | 1;
  readonly rock: number;
  readonly wall: number;
  readonly drag: number;
}

interface Arm {
  readonly palm: GainNode;
  readonly pan: StereoPannerNode;
  readonly edge: BiquadFilterNode;
  readonly strands: Readonly<Record<Bed, Strand>>;
}

/**
 * What comes up through the hand and the bones of the arm. All of it hangs on the palm: the moment
 * that it is lifted there is nothing any more, not even the rest of a thud that has begun.
 */
export class HandVoice implements SoundLayer {
  /**
   * It reaches the ear from the inside, and nothing stands in its way. Their own breath and blood step
   * back when they shut their eyes to listen (`bones`), but this is what they are listening for.
   */
  readonly bus = 'canal';
  private context: AudioContext | null = null;
  private library: Library | null = null;
  private arm: Arm | null = null;
  private contact = 0;
  private side = 0;
  private drag = -1;
  private turn = 0;

  connect(
    context: AudioContext,
    output: AudioNode,
    signal: AbortSignal,
    _caption: (text: string) => void,
    library: Library,
  ): void {
    this.context = context;
    this.library = library;
    const palm = context.createGain();
    palm.gain.value = 0;
    const pan = context.createStereoPanner();
    palm.connect(pan).connect(output);
    const edge = context.createBiquadFilter();
    edge.type = 'lowpass';
    edge.frequency.value = DULL;
    edge.connect(palm);
    this.arm = {
      ...{ palm, pan, edge },
      strands: {
        rock: new Strand(context, library, beds.rock.name, palm),
        wall: new Strand(context, library, beds.wall.name, palm),
        drag: new Strand(context, library, beds.drag.name, edge, { pace: 0.5 }),
      },
    };
    signal.addEventListener(
      'abort',
      () => {
        for (const strand of Object.values(this.arm?.strands ?? {})) strand.stop();
        pan.disconnect();
        this.context = this.library = this.arm = null;
      },
      { once: true },
    );
  }

  /** A hand is on its way to something. It takes about as long as these need to be there. */
  expect(): void {
    this.library?.prepare([
      ...Object.values(thuds).flatMap(({ takes }) => takes),
      ...Object.values(beds).map(({ name }) => name),
    ]);
  }

  /** Call it in every frame, also without a palm on anything. */
  set({ contact, side, rock, wall, drag }: Underhand): void {
    const { arm, context } = this;
    if (!arm || !context) return;
    const now = context.currentTime;
    if (contact !== this.contact) {
      arm.palm.gain.setTargetAtTime(contact, now, contact > this.contact ? 0.05 : 0.03);
      this.contact = contact;
    }
    if (contact > 0 && side !== this.side) {
      this.side = side;
      arm.pan.pan.setTargetAtTime(LEANS * side, now, 0.03);
    }
    if (drag > 0 && Math.abs(drag - this.drag) > 0.01) {
      this.drag = drag;
      arm.edge.frequency.setTargetAtTime(DULL * (PLAIN / DULL) ** drag, now, 0.4);
    }
    const down = contact > 0 ? 1 : 0;
    arm.strands.rock.set(down * beds.rock.loud * rock, 0.3);
    arm.strands.wall.set(down * beds.wall.loud * wall, 0.3);
    arm.strands.drag.set(down * beds.drag.loud * drag, 0.5);
  }

  /** Once, `loud` from 0 to 1. What is softer has come further, and has lost more of its edge. */
  thud(what: Thud, loud: number): void {
    const { arm, context, library, contact } = this;
    if (!arm || !context || !library || contact <= 0 || loud <= 0) return;
    const { takes, loud: most } = thuds[what];
    const buffer = library.get(takes[this.turn++ % takes.length] ?? takes[0]);
    if (!buffer) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const pace = 0.96 + 0.08 * Math.random();
    source.playbackRate.value = pace;
    const dull = context.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = DULL * (PLAIN / DULL) ** max(0.25, min(1, loud));
    const gain = context.createGain();
    gain.gain.value = most * loud;
    source.connect(dull).connect(gain).connect(arm.palm);
    source.start(0, 0, lasting(buffer.duration, pace));
    source.onended = () => {
      gain.disconnect();
    };
  }
}

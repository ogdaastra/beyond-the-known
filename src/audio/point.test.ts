import { expect, it } from 'vitest';
import { headOf, lateness, Point } from './point';

/** Just enough of a browser to see when a panner is turned, and what can be heard through it then. */
function studio() {
  type Param = ReturnType<typeof param>;
  const clock = { currentTime: 0, sampleRate: 48000 };
  const param = () => {
    let level = 1;
    const plans: (readonly [at: number, value: number, ramp: boolean])[] = [];
    const slides: (readonly [at: number, value: number, seconds: number])[] = [];
    return {
      get value() {
        return level;
      },
      set value(next) {
        level = next;
      },
      setValueAtTime: (value: number, at: number) => {
        plans.push([at, value, false]);
        slides.push([at, value, 0]);
      },
      linearRampToValueAtTime: (value: number, at: number) => plans.push([at, value, true]),
      setTargetAtTime: (value: number, at: number, seconds: number) => {
        level = value;
        slides.push([at, value, seconds]);
      },
      /** Where it has slid to. */
      slid(time: number, first: number) {
        let now = first;
        for (const [i, [at, value, seconds]] of slides.entries()) {
          if (at > time) break;
          const until = Math.min(time, slides[i + 1]?.[0] ?? time);
          now = seconds ? value + (now - value) * Math.exp((at - until) / seconds) : value;
        }
        return now;
      },
      at(time: number) {
        let [now, since] = [level, 0];
        for (const [at, value, ramp] of plans) {
          if (at > time) return ramp ? now + ((value - now) * (time - since)) / (at - since) : now;
          [now, since] = [value, at];
        }
        return now;
      },
    };
  };
  const panners: { fade: Param | null; turned: number[]; ways: number[][]; holds: Param[] }[] = [];
  const node = () => ({
    gain: param(),
    to: null as unknown,
    connect(to: unknown) {
      this.to = to;
    },
    disconnect: () => undefined,
  });
  /** The panner that is being wired up. */
  const last = () => panners.at(-1);
  const context = Object.assign(clock, {
    createGain: node,
    createChannelSplitter: node,
    createChannelMerger: () => ({
      ...node(),
      connect(to: ReturnType<typeof node>) {
        const made = last();
        if (made) made.fade = to.gain;
      },
    }),
    createDelay: () => {
      const delayTime = param();
      last()?.holds.push(delayTime);
      return { ...node(), delayTime };
    },
    createPanner: () => {
      const made = {
        ...{ fade: null as Param | null, turned: [] as number[], holds: [] as Param[] },
        ways: [[], [], []] as number[][],
      };
      panners.push(made);
      const axis = (i: number) => ({
        set value(way: number) {
          made.turned.push(clock.currentTime);
          made.ways[i]?.push(way);
        },
      });
      return {
        ...{
          positionX: axis(0),
          positionY: axis(1),
          positionZ: axis(2),
          disconnect: () => undefined,
        },
        connect: (to: ReturnType<typeof node>) => (made.fade = to.gain),
      };
    },
  });
  return { clock, panners, context: context as unknown as BaseAudioContext };
}

it('never turns a panner that somebody hears, and always has one that they do', () => {
  const { clock, panners, context } = studio();
  const facing = (turn: number) =>
    headOf([0, 0, 0], [Math.sin(turn), 0, -Math.cos(turn)], [0, 1, 0]);
  const point = new Point(context, 'HRTF', {} as AudioNode, facing(0), () => undefined);
  point.place([3, 0, -4]);
  // Four seconds at 26 frames a second, turning all the way round.
  for (let frame = 1; frame < 104; frame++) {
    clock.currentTime = frame / 26;
    point.turn(facing((frame * 2 * Math.PI) / 104));
  }
  expect(panners).toHaveLength(2);
  const open = (i: number, time: number) => panners[i]?.fade?.at(time) ?? NaN;
  let turns = 0;
  for (const [i, { turned }] of panners.entries())
    for (const at of turned.filter((time) => time > 0)) {
      turns++;
      // Not then, nor while the browser is still sliding to its new direction.
      expect(open(i, at)).toBeCloseTo(0);
      expect(open(i, at + 0.03)).toBeCloseTo(0);
    }
  expect(turns).toBeGreaterThan(60);
  for (let time = 0; time < 4; time += 0.003) expect(open(0, time) + open(1, time)).toBeCloseTo(1);
});

it('is as loud as a panner would make it, and leaves a head that is still alone', () => {
  const { clock, panners, context } = studio();
  const head = headOf([0, 0, 0], [0, 0, -1], [0, 1, 0]);
  const point = new Point(context, 'HRTF', {} as AudioNode, head, () => undefined);
  point.refDistance = 2;
  point.place([0, 0, -8]);
  expect(point.input.gain.value).toBeCloseTo(0.25);
  clock.currentTime = 1;
  point.place([0.1, 0, -4]);
  expect(point.input.gain.value).toBeCloseTo(0.5, 2);
  expect(panners).toHaveLength(1);
});

it('lets both panners reach an ear at the same moment while one takes over', () => {
  const { clock, panners, context } = studio();
  const facing = (turn: number) =>
    headOf([0, 0, 0], [Math.sin(turn), 0, -Math.cos(turn)], [0, 1, 0]);
  const point = new Point(context, 'HRTF', {} as AudioNode, facing(0), () => undefined);
  point.toward([0, 0, -1]);
  const samples = (i: number, ear: 0 | 1, time: number) => {
    const { ways = [], holds = [] } = panners[i] ?? {};
    const [x = 0, y = 0, z = 0] = ways.map((axis) => axis.at(-1));
    return 48000 * (lateness([x, y, z])[ear] + (holds[ear]?.slid(time, 0.001) ?? NaN));
  };
  const heard = (i: number, time: number) => (panners[i]?.fade?.at(time) ?? 0) > 0.02;
  let [both, before] = [0, 48];
  // A quick look over the shoulder and back, at 60 frames a second.
  for (let frame = 1; frame < 150; frame++) {
    const now = (clock.currentTime = frame / 60);
    point.turn(facing(2.4 * Math.sin(Math.min(1, frame / 120) * Math.PI)));
    for (const ear of [0, 1] as const) {
      const [one, other] = [samples(0, ear, now), panners[1] ? samples(1, ear, now) : NaN];
      if (heard(0, now) && heard(1, now)) {
        both++;
        expect(Math.abs(one - other)).toBeLessThan(1.1);
      }
      if (ear) continue;
      // It slides there, and never jumps.
      const at = heard(0, now) ? one : other;
      expect(Math.abs(at - before)).toBeLessThan(3);
      before = at;
    }
  }
  expect(both).toBeGreaterThan(40);
  // Whoever looks ahead again hears it as it is, without anything between two samples.
  for (const [i, { holds }] of panners.entries())
    if (heard(i, 3))
      for (const hold of holds) expect(48000 * hold.slid(3, 0.001)).toBeCloseTo(48, 1);
});

it('brings what is far off forward for somebody who listens, most of all what they turn to', () => {
  const { clock, context } = studio();
  const head = headOf([0, 0, 0], [0, 0, -1], [0, 1, 0]);
  const heard = (at: readonly [number, number, number], heed: number) => {
    const point = new Point(context, 'HRTF', {} as AudioNode, { ...head, heed }, () => undefined);
    point.refDistance = 10;
    clock.currentTime += 1;
    point.place(at);
    return point.input.gain.value;
  };
  // Nothing at all changes while their eyes are open.
  expect(heard([0, 0, -100], 0)).toBeCloseTo(0.1);
  const [ahead, beside, behind] = [
    heard([0, 0, -100], 1),
    heard([100, 0, 0], 1),
    heard([0, 0, 100], 1),
  ];
  expect(ahead).toBeGreaterThan(0.5);
  expect(beside).toBeLessThan(0.65 * ahead);
  expect(behind).toBeLessThan(beside);
  expect(behind).toBeGreaterThan(0.2);
  // Further off is still softer, and what is right here is not much louder than it was.
  expect(heard([0, 0, -200], 1)).toBeLessThan(0.85 * ahead);
  expect(heard([0, 0, -5], 1)).toBeLessThan(1.4);
});

import { expect, it } from 'vitest';
import { headOf, Point } from './point';

/** Just enough of a browser to see when a panner is turned, and what can be heard through it then. */
function studio() {
  type Param = ReturnType<typeof param>;
  const clock = { currentTime: 0 };
  const param = () => {
    let level = 1;
    const plans: (readonly [at: number, value: number, ramp: boolean])[] = [];
    return {
      get value() {
        return level;
      },
      set value(next) {
        level = next;
      },
      setValueAtTime: (value: number, at: number) => plans.push([at, value, false]),
      linearRampToValueAtTime: (value: number, at: number) => plans.push([at, value, true]),
      setTargetAtTime: (value: number) => (level = value),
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
  const panners: { fade: Param | null; turned: number[] }[] = [];
  const node = () => ({
    gain: param(),
    to: null as unknown,
    connect(to: unknown) {
      this.to = to;
    },
    disconnect: () => undefined,
  });
  const context = Object.assign(clock, {
    createGain: node,
    createPanner: () => {
      const made = { fade: null as Param | null, turned: [] as number[] };
      panners.push(made);
      const axis = () => ({
        set value(_: number) {
          made.turned.push(clock.currentTime);
        },
      });
      return {
        ...{ positionX: axis(), positionY: axis(), positionZ: axis(), disconnect: () => undefined },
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

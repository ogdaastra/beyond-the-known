import { MathUtils, Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import type { SeaGlow, Vec3 } from '../contracts';
import {
  between,
  createRooms,
  FEW_GLOWS,
  FROM_ABOVE,
  FROM_BELOW,
  pastEmbers,
  ROOM_HUES,
  roomHands,
  roomLoss,
  roomShare,
  roomUniforms,
} from './deep-rooms';

const hue = (metres: number) => between(ROOM_HUES, metres, new Vector3());

describe('light by depth', () => {
  it('leaves the open sea as it was, and has the rooms to itself under its floor', () => {
    expect(roomShare(326)).toBe(0);
    expect(roomShare(345)).toBe(1);
  });

  it('goes from one room to the next without a step', () => {
    for (let metres = 330; metres < 780; metres += 0.5) {
      expect(hue(metres).distanceTo(hue(metres + 0.5))).toBeLessThan(0.007);
      for (const past of [0, 1])
        expect(
          roomLoss(metres, past, new Vector3()).distanceTo(
            roomLoss(metres + 0.5, past, new Vector3()),
          ),
        ).toBeLessThan(0.001);
    }
  });

  it('gives every room a colour of its own, and the last one hardly any', () => {
    const [fall, wood, kilns, still] = [385, 510, 640, 720].map(hue) as [
      Vector3,
      Vector3,
      Vector3,
      Vector3,
    ];
    expect(fall.z).toBeGreaterThan(fall.x);
    expect(wood.y).toBeGreaterThan(2 * wood.x);
    expect(kilns.x).toBeGreaterThan(2 * kilns.z);
    expect(fall.length()).toBeGreaterThan(wood.length());
    expect(still.length()).toBeLessThan(0.3 * wood.length());
  });

  it('keeps the embers out of the ways that lead past them', () => {
    expect(pastEmbers(-425, 620)).toBe(0);
    expect(pastEmbers(-152, 620)).toBe(1);
    expect(pastEmbers(-152, 510)).toBe(0);
    // Smoke takes the blue first. Clear water takes the red first.
    const [smoke, clear] = [0, 1].map((past) => roomLoss(620, past, new Vector3()));
    expect(smoke?.z).toBeGreaterThan(smoke?.x ?? 0);
    expect(clear?.x).toBeGreaterThan(clear?.z ?? 0);
  });

  it('lights the hands of whoever is there', () => {
    const [fall, wood, kilns, still] = [385, 510, 640, 720].map((metres) =>
      roomHands(metres, 0, new Vector3()),
    ) as [Vector3, Vector3, Vector3, Vector3];
    expect(fall.z).toBeGreaterThan(fall.x);
    expect(kilns.x).toBeGreaterThan(kilns.z);
    expect(still.length()).toBeLessThan(0.5 * wood.length());
  });

  it('gives a shader the few stops that it needs round the eye', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    // What the shader does with them.
    const known = (metres: number) => {
      const [first, ...rest] = uniforms.seaRoomHue.value;
      let from = first ?? new Vector4();
      const colour = from.clone();
      for (const to of rest) {
        colour.lerp(to, MathUtils.smoothstep(metres, from.w, to.w));
        from = to;
      }
      return new Vector3(colour.x, colour.y, colour.z);
    };
    for (let eye = 300; eye < 780; eye += 3) {
      rooms.settle({ x: -425, y: -eye, z: -540 }, eye);
      for (const metres of [eye - 17, eye, eye + 17])
        if (metres >= 326) expect(known(metres).distanceTo(hue(metres))).toBeLessThan(1e-6);
    }
    expect(rooms.past()).toBe(0);
    rooms.settle({ x: -152, y: -620, z: -540 }, 620);
    expect(rooms.past()).toBe(1);
    expect(known(620).x).toBeLessThan(0.6 * hue(620).x);
  });

  it('knows where the water is bright enough for a lamp to add little', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    const bright = [300, 326, 385, 510, 640, 720].map((metres) => {
      rooms.settle({ x: -425, y: -metres, z: -540 }, metres);
      return uniforms.seaBright.value;
    });
    expect(bright).toEqual([0, 0, 1, 0, 0, 0]);
  });

  it('has light from above and from below at the same depths', () => {
    const { seaAbove, seaBelow } = roomUniforms();
    expect(seaAbove.value).toHaveLength(seaBelow.value.length);
    expect(FROM_ABOVE.map(([metres]) => metres)).toEqual(FROM_BELOW.map(([metres]) => metres));
  });
});

describe('the nearest lights', () => {
  const glow = (at: Vec3, power = 1): SeaGlow => ({ at, colour: [power, power, power], reach: 8 });
  const row = Array.from({ length: 14 }, (_, i) => glow([i * 11, 0, (i % 3) * 7]));

  it('has as many as there are, up to eight', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    rooms.settle({ x: 0, y: 0, z: 0 }, 400);
    expect(uniforms.seaGlowCount.value).toBe(0);
    rooms.set(row.slice(0, 3), { from: [0, 0, 0], part: 0.25 });
    rooms.settle({ x: 0, y: 0, z: 0 }, 400);
    expect(uniforms.seaGlowCount.value).toBe(3);
    expect(uniforms.seaGlowHue.value[2]?.x).toBe(1);
    expect(uniforms.seaPulse.value).toEqual(new Vector4(0, 0, 0, 0.25));
    rooms.set(row, { from: [0, 0, 0], part: 0 });
    rooms.settle({ x: 0, y: 0, z: 0 }, 400);
    expect(uniforms.seaGlowCount.value).toBe(8);
    expect(uniforms.seaGlowAt.value[0]?.x).toBe(0);
    rooms.setDetail(false);
    rooms.settle({ x: 0, y: 0, z: 0 }, 400);
    expect(uniforms.seaGlowCount.value).toBe(4);
  });

  it('leaves out those that shine on nothing in the picture, without making others brighter', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    rooms.set(row, { from: [0, 0, 0], part: 0 });
    const hues = () =>
      uniforms.seaGlowAt.value.map(({ x }, i) => [x, uniforms.seaGlowHue.value[i]?.x] as const);
    rooms.settle({ x: 0, y: 0, z: 0 }, 20);
    const all = new Map(hues());
    const asked: number[] = [];
    rooms.settle({ x: 0, y: 0, z: 0 }, 20, ([x], radius) => {
      asked.push(radius);
      return x > 60;
    });
    const count = uniforms.seaGlowCount.value;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(8);
    for (const [x, power] of hues().slice(0, count)) {
      expect(x).toBeGreaterThan(60);
      expect(power).toBe(all.get(x));
    }
    // Everything that it lights is inside of the ball.
    for (const radius of asked) expect(radius).toBeGreaterThan(8 * Math.sqrt(30));
    // The deepest water mirrors lights that are not in the picture themselves.
    rooms.settle({ x: 0, y: 0, z: 0 }, 400, () => false);
    expect(uniforms.seaGlowCount.value).toBe(8);
  });

  it('puts out the first ones when they are not in use', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    rooms.set(row.slice(0, 3), { from: [0, 0, 0], part: 0 });
    rooms.settle({ x: 0, y: 0, z: 0 }, 20);
    rooms.settle({ x: 0, y: 0, z: 0 }, 20, () => false);
    expect(uniforms.seaGlowCount.value).toBe(0);
    for (const hue of uniforms.seaGlowHue.value.slice(0, FEW_GLOWS)) expect(hue.length()).toBe(0);
  });

  it('weighs fires that flicker among the lights that stand still', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    const lamp: SeaGlow = { at: [4, -10, 0], colour: [0.2, 0.2, 0.2], reach: 1 };
    const fire: SeaGlow = { at: [1, -10, 0], colour: [1, 0.4, 0.1], reach: 1 };
    rooms.set([lamp], { from: [0, 0, 0], part: 0 });
    const lit = (fires: SeaGlow[]) => {
      rooms.burn(fires);
      rooms.settle({ x: 0, y: -10, z: 0 }, 10);
      return uniforms.seaGlowCount.value;
    };
    expect([lit([]), lit([fire]), lit([])]).toEqual([1, 2, 1]);
  });

  it('never lets one appear or go out at once while somebody swims by', () => {
    const uniforms = roomUniforms();
    const rooms = createRooms(uniforms);
    rooms.set(row, { from: [0, 0, 0], part: 0 });
    const shown = (x: number) => {
      rooms.settle({ x, y: 3, z: 2 }, 400);
      const power = new Map<string, number>();
      for (let i = 0; i < uniforms.seaGlowCount.value; i++) {
        const at = uniforms.seaGlowAt.value[i];
        if (at) power.set(`${at.x} ${at.z}`, uniforms.seaGlowHue.value[i]?.x ?? 0);
      }
      return power;
    };
    let before = shown(0);
    for (let x = 0.1; x < 140; x += 0.1) {
      const now = shown(x);
      for (const key of new Set([...before.keys(), ...now.keys()]))
        expect(Math.abs((now.get(key) ?? 0) - (before.get(key) ?? 0))).toBeLessThan(0.08);
      before = now;
    }
  });
});

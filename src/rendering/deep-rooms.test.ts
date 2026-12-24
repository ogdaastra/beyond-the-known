import { Vector3, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import type { SeaGlow, Vec3 } from '../contracts';
import {
  between,
  createRooms,
  pastEmbers,
  ramp,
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
      expect(hue(metres).distanceTo(hue(metres + 0.5))).toBeLessThan(0.006);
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

  it('works out the same in a shader, two stops at a time', () => {
    const code = ramp('hueAt', ROOM_HUES);
    expect(code).toContain('vec3 hueAt(float depth)');
    expect(code.match(/return mix\(vec3/g)).toHaveLength(ROOM_HUES.length - 1);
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

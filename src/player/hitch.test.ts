import { BufferAttribute, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { entityId, type Mount, type Vec3 } from '../contracts';
import type { Held } from './first-person-controller';
import { Hitch, type HitchOptions } from './hitch';

const DT = 1 / 60;

/** Something with a flat back, twenty metres long, that goes where `way` says. */
function giant(way: (t: number) => Vec3) {
  const skin = new PlaneGeometry(4, 20, 8, 40).rotateX(-Math.PI / 2);
  const points = skin.getAttribute('position').count;
  skin.setAttribute('limb', new BufferAttribute(new Float32Array(points * 2), 2));
  const state = { t: 0, far: 0 };
  const mount: Mount = {
    ...{ kind: entityId('test_giant'), find: null, voices: [], beat: 0 },
    ...{ skin: () => skin, back: { fore: 8, aft: -8, wide: 1.5 } },
    get far() {
      return state.far;
    },
    place(x, y, z, out) {
      const [px, py, pz] = way(state.t);
      [out[0], out[1], out[2]] = [px + x, py + y, pz + z];
    },
  };
  return { mount, state };
}

function dive(
  way: (t: number) => Vec3 = () => [0, 0, 0],
  options: Partial<HitchOptions> = {},
  rein?: Mount['rein'],
) {
  const { mount, state } = giant(way);
  if (rein) Object.assign(mount, { rein });
  const camera = new PerspectiveCamera();
  camera.position.set(0.3, 2.4, 0);
  camera.rotation.set(-1.2, Math.PI, 0, 'YXZ');
  const listeners = new Map<string, ((news: never) => void)[]>();
  const said: { verb: unknown; label?: string }[] = [];
  const emit = (name: string, news: unknown) => {
    if (name === 'interaction:focus-changed') said.push(news as (typeof said)[number]);
    for (const heed of listeners.get(name) ?? []) heed(news as never);
  };
  const pressed = new Set<string>();
  const amounts: Record<string, number> = {};
  const clock = { elapsed: 0, paused: false };
  const offers: Vec3[] = [];
  let flung: Vec3 | null = null;
  // As the controller keeps it: where they look, and where their body has got to.
  const look = { yaw: Math.PI, pitch: -1.2 };
  const body = camera.position.clone();
  let wall = Infinity;
  const hitch = new Hitch({
    mounts: () => [mount],
    ...{ movement: () => 'diving' as const, busy: () => false },
    ...{ needed: () => [false, false] as const, still: () => false, share: () => 1 },
    offer: (_id, _find, position) => {
      offers.push(position);
      return () => undefined;
    },
    turn: (yaw, pitch) => {
      look.yaw += yaw;
      look.pitch += pitch;
    },
    fling: (velocity) => {
      flung = velocity;
    },
    ...options,
  });
  hitch.init({
    bus: {
      emit,
      on: (name: string, heed: (news: never) => void) => {
        listeners.set(name, [...(listeners.get(name) ?? []), heed]);
        return () => undefined;
      },
    },
    input: {
      amount: (key: string) => amounts[key] ?? 0,
      wasPressed: (key: string) => pressed.has(key),
    },
    world: { sampleWater: ([, y]: Vec3) => ({ submerged: y < 50, depth: 50 - y }) },
    ...{ render: { camera }, clock, physics: {} },
  } as unknown as Parameters<Hitch['init']>[0]);
  const step = (seconds: number) => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      clock.elapsed += DT;
      const now: Held = { eye: body.toArray(), yaw: look.yaw, pitch: look.pitch, roll: 0 };
      const held = hitch.drawn(now);
      hitch.fixedUpdate();
      if (held) body.set(held.eye[0], held.eye[1], Math.min(wall, held.eye[2]));
      camera.position.copy(body);
      camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
      state.t += DT;
      hitch.update(DT);
      hitch.pose(DT, (point, out) => out.copy(point).sub(camera.position));
      pressed.clear();
    }
  };
  const grab = () => {
    step(DT);
    emit('interaction:performed', { verb: 'cling' });
    step(1.5);
  };
  return {
    ...{ hitch, camera, look, step, grab, emit, pressed, amounts, state, said, offers },
    get flung() {
      return flung;
    },
    block(z: number) {
      wall = z;
    },
  };
}

describe('holding on to a giant', () => {
  it('is offered within reach of its back, and not further off', () => {
    const { step, offers, camera, hitch } = dive();
    step(DT);
    expect(offers[0]?.[1]).toBeLessThan(3);
    camera.position.y = 30;
    const far = dive(() => [0, -9, 0]);
    far.step(DT);
    far.emit('interaction:performed', { verb: 'cling' });
    expect([hitch.on, far.hitch.on]).toEqual([false, false]);
  });

  it('lets them say where to, on one that listens, and only lets go when they mean it', () => {
    const asked: { look: Vec3; ahead: number; left: number }[] = [];
    const { hitch, look, step, grab, amounts, pressed } = dive(undefined, {}, (_e, to, a, l) => {
      asked.push({ look: [...to], ahead: a, left: l });
    });
    grab();
    expect(hitch.holds?.kind).toBe('test_giant');
    look.pitch = 0;
    amounts['move_forward'] = 1;
    amounts['move_left'] = 0.5;
    step(0.5);
    const last = asked.at(-1);
    expect(last?.ahead).toBeGreaterThan(0.8);
    expect(last?.left).toBeGreaterThan(0.4);
    expect(last?.look[2]).toBeGreaterThan(0.9);
    // Up and down are ways to go there, and not ways off it.
    amounts['swim_up'] = 1;
    pressed.add('swim_up');
    step(0.5);
    expect(asked.at(-1)?.look[1]).toBeGreaterThan(0.2);
    expect(hitch.carrier).not.toBeNull();
    pressed.add('interact');
    step(0.5);
    expect(hitch.holds).toBeNull();
  });

  it('carries them along, with their hands where they took hold', () => {
    const { hitch, camera, step, grab } = dive((t) => [
      Math.sin(t),
      0.5 * Math.sin(t * 0.7),
      2 * t,
    ]);
    grab();
    expect(hitch.carrier).not.toBeNull();
    expect(hitch.touches).toBe(2);
    const from = camera.position.clone();
    const start = hitch.grasps.map(({ pose }) => [...pose.slice(0, 3)]);
    step(10);
    expect(camera.position.z - from.z).toBeCloseTo(20, 0);
    expect(hitch.touches).toBe(2);
    // Seen from their own eyes, both hands are still where they were.
    hitch.grasps.forEach(({ pose }, i) => {
      const [x = 0, y = 0, z = 0] = start[i] ?? [];
      expect(
        new Vector3(...(pose.slice(0, 3) as never as Vec3)).distanceTo(new Vector3(x, y, z)),
      ).toBeLessThan(0.09);
    });
  });

  it('lets them pull themselves along its back, and never off the end of it', () => {
    const { hitch, camera, step, grab, amounts } = dive();
    grab();
    amounts['move_forward'] = 1;
    step(4);
    expect(camera.position.z).toBeGreaterThan(1);
    expect(hitch.touches).toBeGreaterThan(6);
    step(30);
    expect(camera.position.z).toBeLessThan(8);
    expect(hitch.on).toBe(true);
  });

  it.each(['interact', 'swim_up'])('lets go at once on %s, and pushes them off it', (key) => {
    const one = dive((t) => [0, 0, 2 * t]);
    one.grab();
    one.pressed.add(key);
    one.step(DT);
    expect(one.hitch.on).toBe(false);
    const [, up = 0, ahead = 0] = one.flung ?? [];
    expect(up).toBeGreaterThan(1);
    expect(ahead).toBeGreaterThan(0.8);
  });

  it('leaves them behind where rock stands in their way', () => {
    const one = dive((t) => [0, 0, 2 * t]);
    one.grab();
    one.block(one.camera.position.z + 1);
    one.step(2);
    expect(one.hitch.on).toBe(false);
  });

  it('lets go of whoever has no air left, and tells them how in good time', () => {
    const one = dive();
    one.grab();
    one.step(0.2);
    expect(one.said.at(-1)).toMatchObject({ verb: 'cling', label: 'Let go' });
    one.step(8);
    expect(one.said.at(-1)?.verb).toBeNull();
    one.emit('player:dive-changed', { phase: 'low' });
    one.step(0.2);
    expect(one.said.at(-1)?.verb).toBe('cling');
    one.emit('player:dive-changed', { phase: 'ascending' });
    expect(one.hitch.on).toBe(false);
  });

  it('goes on saying how to let go where their suit has had enough', () => {
    const one = dive(undefined, { rated: () => 52 });
    one.grab();
    one.step(20);
    expect(one.said.at(-1)?.verb).toBe('cling');
  });

  it('forgets all of it with another save, and lets go of one that is gone', () => {
    const one = dive();
    one.grab();
    one.emit('save:loaded', {});
    expect([one.hitch.on, one.hitch.given]).toEqual([false, 0]);
    const other = dive();
    other.grab();
    other.state.far = Infinity;
    other.step(DT);
    expect(other.hitch.on).toBe(false);
  });

  it('keeps the view level for whoever wants little movement', () => {
    const still = dive((t) => [0, 0.5 * Math.sin(t), 2 * t], { still: () => true });
    still.grab();
    still.step(3);
    still.camera.rotation.reorder('YXZ');
    expect(Math.abs(still.camera.rotation.z)).toBeLessThan(1e-3);
  });
});

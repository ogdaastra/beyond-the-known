import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameServices, InputAction, RaycastHit, Vec3, WaterSample } from '../contracts';
import { ChaseView, type Outside } from './chase-view';

const STEP = 1 / 60;
const seat = new Vector3(0, 1, 0);

/** A craft on an empty plain, with nothing around it but what a test puts there. */
function stage({ aims = false, still = false, flown = false } = {}) {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.1, 500);
  const craft = {
    position: new Vector3(),
    turn: new Quaternion(),
    back: 8,
    up: 2.5,
    look: 0.5,
    aims,
    flown,
  } satisfies Outside;
  const outside: (number | null)[] = [];
  const state = {
    manned: true,
    pressed: false,
    /** Height of the sea, or null for none, and what stands at `wall` metres behind the craft. */
    sea: null as number | null,
    wall: Infinity,
    paused: false,
  };
  const ray = (from: Vec3, way: Vec3, metres: number): RaycastHit | null => {
    if (state.wall === Infinity || way[2] <= 0.01) return null;
    const distance = (state.wall - from[2]) / way[2];
    return distance > 0 && distance < metres
      ? { distance, point: [0, 0, 0], normal: [0, 0, -1], group: 'terrain', userData: null }
      : null;
  };
  const services = {
    render: { camera, setOutside: (depth: number | null) => outside.push(depth) },
    input: { wasPressed: (action: InputAction) => action === 'outside_view' && state.pressed },
    clock: {
      get paused() {
        return state.paused;
      },
    },
    physics: { raycast: ray },
    world: {
      sampleWater: ([, y]: Vec3) =>
        ({
          surfaceY: state.sea,
          submerged: state.sea !== null && y < state.sea,
          depth: state.sea === null ? 0 : Math.max(0, state.sea - y),
        }) as WaterSample,
    },
  } as unknown as GameServices;
  const view = new ChaseView([() => null, () => (state.manned ? craft : null)], () => still);
  view.init(services);
  let [yaw, pitch] = [0, 0];
  const up = new Vector3();
  /** Where the picture was drawn from, one entry for each frame. */
  const drawn: { at: Vector3; way: Vector3; fov: number }[] = [];
  const run = (frames: number, move?: (frame: number) => void) => {
    for (let i = 0; i < frames; i++) {
      move?.(i);
      camera.position.copy(seat).applyQuaternion(craft.turn).add(craft.position);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      if (flown) camera.quaternion.premultiply(craft.turn);
      const eye = camera.position.clone();
      const gaze = camera.quaternion.clone();
      view.update(STEP);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      drawn.push({
        at: camera.position.clone(),
        way: camera.getWorldDirection(new Vector3()),
        fov: camera.fov,
      });
      view.home.update?.(STEP, 1);
      expect(camera.position.distanceTo(eye)).toBe(0);
      expect(camera.quaternion.angleTo(gaze)).toBeLessThan(1e-6);
      expect(camera.fov).toBe(70);
      state.pressed = false;
    }
    const last = drawn.at(-1);
    if (!last) throw new Error('Nothing was drawn');
    return last;
  };
  return {
    camera,
    craft,
    up,
    state,
    view,
    outside,
    drawn,
    run,
    look: (y: number, p = 0) => {
      yaw = y;
      pitch = p;
    },
    press: () => (state.pressed = true),
  };
}

describe('the view from outside of something that is flown by hand', () => {
  const nose = new Vector3();
  const X = new Vector3(1, 0, 0);
  const Z = new Vector3(0, 0, 1);

  it('keeps the horizon while it rolls right over', () => {
    const s = stage({ flown: true });
    s.press();
    s.run(60);
    for (let i = 0; i < 150; i++) {
      s.craft.turn.setFromAxisAngle(Z, (-i / 150) * Math.PI * 2);
      const { at } = s.run(1);
      expect(s.up.y).toBeGreaterThan(0.95);
      expect(at.z).toBeGreaterThan(6);
    }
  });

  it('goes over the top behind it in a loop, without a jump, and is level after it', () => {
    const s = stage({ flown: true });
    s.press();
    s.run(60);
    let least = 1;
    const was = s.up.clone();
    for (let i = 0; i <= 330; i++) {
      s.craft.turn.setFromAxisAngle(X, (i / 330) * Math.PI * 2);
      const { way } = s.run(1);
      expect(way.dot(nose.set(0, 0, -1).applyQuaternion(s.craft.turn))).toBeGreaterThan(0.75);
      expect(s.up.angleTo(was)).toBeLessThan(0.08);
      was.copy(s.up);
      least = Math.min(least, s.up.y);
    }
    expect(least).toBeLessThan(-0.8);
    s.run(120);
    expect(s.up.y).toBeGreaterThan(0.95);
  });

  it('rights itself behind a craft that goes on upside down after half a loop', () => {
    const s = stage({ flown: true });
    s.press();
    s.run(60);
    for (let i = 0; i <= 165; i++) {
      s.craft.turn.setFromAxisAngle(X, (i / 330) * Math.PI * 2);
      s.run(1);
    }
    expect(s.up.y).toBeLessThan(-0.8);
    s.run(30);
    expect(s.up.y).toBeLessThan(-0.8);
    s.run(300);
    expect(s.up.y).toBeGreaterThan(0.95);
  });

  it('goes round it with the look from the seat', () => {
    const s = stage({ flown: true });
    s.craft.turn.setFromAxisAngle(new Vector3(0, 1, 0), 1);
    s.press();
    s.run(60);
    s.look(Math.PI / 2);
    const { way } = s.run(60);
    expect(Math.atan2(-way.x, -way.z)).toBeCloseTo(1 + Math.PI / 2, 1);
  });
});

describe('the view from outside', () => {
  let s = stage();
  beforeEach(() => {
    s = stage();
  });

  it('goes out behind the craft in a third of a second and never leaves the eyes there', () => {
    s.run(3);
    expect(s.view.away).toBe(0);
    s.press();
    s.run(1);
    expect(s.drawn.at(-1)?.at.distanceTo(seat)).toBe(0);
    s.run(10);
    const half = s.view.away;
    expect(half).toBeGreaterThan(1);
    const { at, way } = s.run(20);
    expect(s.view.away).toBeGreaterThan(half);
    expect(at.z).toBeCloseTo(8, 1);
    expect(at.y).toBeCloseTo(2.5, 1);
    expect(way.z).toBeLessThan(-0.95);
    expect(s.outside.at(-1)).toBe(0);
    s.press();
    s.run(30);
    expect(s.view.away).toBe(0);
    expect(s.outside.at(-1)).toBeNull();
  });

  it('is kept in mind for the next craft, and ends when nobody is at the controls', () => {
    s.press();
    s.run(30);
    s.state.manned = false;
    s.run(30);
    expect(s.view.away).toBe(0);
    s.state.manned = true;
    s.run(30);
    expect(s.view.away).toBeGreaterThan(7);
  });

  it('lets go of a camera on the craft as soon as nobody is at the controls', () => {
    const s = stage();
    const mast = { name: 'Mast', at: [0, 9, 0], yaw: 0, pitch: 0 } as const;
    Object.assign(s.craft, { cameras: [mast] });
    s.press();
    s.run(30);
    s.press();
    expect(s.run(30).at.y).toBeCloseTo(9);
    expect(s.view.watching).toBe('Mast');
    s.state.manned = false;
    expect(s.run(2).at.distanceTo(seat)).toBeLessThan(1e-6);
    expect(s.view.watching).toBeNull();
    expect(s.view.away).toBe(0);
  });

  it('goes round with the look, over it as the look goes down, and round with the craft', () => {
    s.press();
    s.look(Math.PI / 2);
    s.run(60);
    let { at } = s.run(1);
    expect(at.x).toBeCloseTo(8, 1);
    s.look(0, -0.6);
    ({ at } = s.run(60));
    expect(at.y).toBeGreaterThan(5);
    s.look(Math.PI / 2);
    s.craft.turn.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
    s.run(4);
    const early = s.run(1).at.clone();
    ({ at } = s.run(180));
    expect(at.x).toBeCloseTo(8, 1);
    // It took its time to come round.
    expect(early.x).toBeLessThan(7);
  });

  it('falls behind and widens at speed, and does neither with reduced motion', () => {
    const drive = (stage_: ReturnType<typeof stage>) => {
      stage_.press();
      const { at, fov } = stage_.run(120, () => {
        stage_.craft.position.z -= 10 * STEP;
      });
      return { gap: at.z - stage_.craft.position.z, fov };
    };
    const moving = drive(s);
    expect(moving.gap).toBeGreaterThan(8.7);
    expect(moving.gap).toBeLessThan(11);
    expect(moving.fov).toBeGreaterThan(74);
    const calm = drive(stage({ still: true }));
    expect(calm.gap).toBeCloseTo(8, 1);
    expect(calm.fov).toBe(70);
  });

  it('cuts straight across with reduced motion', () => {
    s = stage({ still: true });
    s.press();
    s.run(2);
    expect(s.view.away).toBeGreaterThan(7);
  });

  it('never goes behind a wall', () => {
    s.press();
    s.run(60);
    s.state.wall = 4;
    for (let i = 0; i < 90; i++) expect(s.run(1).at.z).toBeLessThan(4);
    // There is a better place than up against it: over it, or beside the craft.
    expect(s.run(60).at.distanceTo(s.craft.position)).toBeGreaterThan(4);
    s.state.wall = Infinity;
    expect(s.run(240).at.z).toBeGreaterThan(7.8);
  });

  it('comes closer beside a wall and turns no faster than a calm head would', () => {
    s.press();
    s.run(60);
    s.state.wall = 4;
    let before = s.run(1).way.clone();
    let fastest = 0;
    for (let i = 0; i < 240; i++) {
      // The craft creeps along and the wall comes and goes, as it does beside broken rock.
      if (i % 40 === 0) s.state.wall = i % 80 === 0 ? 3 : 5;
      const { way } = s.run(1);
      fastest = Math.max(fastest, way.angleTo(before) / STEP);
      before = way.clone();
    }
    expect(fastest).toBeLessThan(1);
    // Not looking straight down on it either.
    expect(before.y).toBeGreaterThan(-0.75);
  });

  it('stays clear of the surface of the sea, on the side that the craft is on', () => {
    s.state.sea = 0.2;
    s.press();
    s.look(0, 0.28);
    for (const { at } of [s.run(60)]) expect(at.y).toBeGreaterThan(0.55);
    let crossed = 0;
    for (let i = 0; i < 240; i++) {
      s.craft.position.y -= 0.01;
      const before = s.drawn.at(-1)?.at.y ?? 0;
      const { y } = s.run(1).at;
      expect(Math.abs(y - 0.2)).toBeGreaterThan(0.4);
      if (before > 0.2 !== y > 0.2) crossed++;
    }
    expect(crossed).toBe(1);
    expect(s.outside.at(-1)).toBeGreaterThan(0.4);
  });

  it('holds the picture while the game is paused', () => {
    s.press();
    s.run(60, () => (s.craft.position.z -= 8 * STEP));
    s.state.paused = true;
    const { at } = s.run(1);
    s.press();
    expect(s.run(20).at.distanceTo(at)).toBeLessThan(1e-3);
  });

  it('goes round something that is held up to be looked at, whatever the pilot likes', () => {
    const pose = { round: Math.PI / 2, over: 0.4, right: 0.3, above: 0, bulk: 2.6 };
    Object.assign(s.craft, { back: 5, up: 0.5, pose });
    s.press();
    const { at, way } = s.run(80);
    expect(at.x).toBeCloseTo(5 * Math.cos(0.4), 1);
    expect(at.z).toBeCloseTo(0, 1);
    // It stands to the right of the middle, so the camera looks past it to the left.
    const middle = new Vector3(0, 0.5, 0).sub(at).normalize();
    expect(middle.angleTo(way)).toBeCloseTo(0.3, 1);
    expect(middle.cross(way).y).toBeGreaterThan(0);
    s.state.manned = false;
    s.run(80);
    expect(s.view.away).toBe(0);
  });
});

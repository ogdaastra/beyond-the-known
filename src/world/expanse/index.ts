import {
  CylinderGeometry,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
} from 'three';
import type { Vec3, WaterMover } from '../../contracts';
import { Mason, stone, tone, type CityServices } from '../city/mason';
import { hoop } from '../city/hoop';
import { buildStands, put, type Dial } from '../city/stands';
import { haul } from '../../core';
import { hitball, hitbox } from '../../core/hitbox';
import { bellAir, buildPylons, radiusAt, standIn } from './pylons';
import { duct, pylonAt } from './plan';
import { buildRecords } from './records';
import { buildVault, gateStands } from './vault';

export { gateStands, ringStone, rootFoot } from './vault';
export { standIn } from './pylons';

const { atan2, cos, exp, hypot, PI, sin } = Math;
const middle = pylonAt('middle');

/** Two valves in the upper bell of the middle pylon, with a tube of water behind each. */
const valve = (turn: number): Dial => {
  const at = standIn('middle_high', turn, 0.62);
  const a = middle.turn + turn;
  return { at, turn: atan2(cos(a), sin(a)) };
};
const valves = [valve(-0.36), valve(0.36)] as const;
export const valveStands = valves.map((stand, i) => ({
  ...stand,
  name: i ? 'the lower valve' : 'the upper valve',
}));

/** Once the pylon is in tune the water round it turns over: down on one side, up on the other. */
const turnover: WaterMover = ([x, y, z], out) => {
  if (y > middle.head || y < -300) return false;
  const [dx, dz] = [x - middle.x, z - middle.z];
  const off = hypot(dx, dz) - radiusAt(middle, y);
  if (off < 6.6 || off > 17) return false;
  const side = dx / hypot(dx, dz);
  const pull = exp(-(((off - 11) / 3.6) ** 2)) * Math.max(-1, Math.min(1, side * 2.4));
  // It lets go of whoever comes to the end of it.
  const ends = Math.min(1, (middle.head - y) / 10, (y + 300) / 10);
  out[0] = -0.12 * (off - 11) * (dx / hypot(dx, dz));
  out[1] = 3.1 * pull * ends;
  out[2] = -0.12 * (off - 11) * (dz / hypot(dx, dz));
  return true;
};
/** What comes out of the wall between the vanes. */
const jet: WaterMover = ([x, y, z], out) => {
  const [ax, ay, az] = duct.at;
  const [ux, uz] = [cos(duct.turn), -sin(duct.turn)];
  const along = (x - ax) * ux + (z - az) * uz;
  if (along < -1 || along > 26) return false;
  const off = hypot((x - ax) * -uz + (z - az) * ux, y - ay);
  const wide = 2.2 + along * 0.16;
  if (off > wide) return false;
  const pace = 4.4 * (1 - (off / wide) ** 2) * (1 - along / 27);
  out[0] = ux * pace;
  out[1] = 0.1 * pace;
  out[2] = uz * pace;
  return true;
};

function buildDuct(services: CityServices) {
  const m = new Mason();
  m.mark('expanse_pristine_trench_conduit');
  const { at, turn } = duct;
  // Its front is along +X before the turn.
  const face = turn + PI / 2;
  for (let k = 0; k < 3; k++) {
    const r = 2.5 + k * 0.22;
    hoop(
      m,
      (a, out, side) =>
        put(at, face, (r + out) * cos(a), (r + out) * sin(a), -2.4 + k * 1.3 + side),
      {
        ...{ parts: 24, thick: 0.25, wide: 0.65 },
        colour: (i) => (k === 2 ? (i % 6 ? tone.alloy : tone.bright) : 0x2d4354),
      },
    );
  }
  // Vanes round a hub, each of them set at a slant.
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6 + 0.12;
    const ring = (r: number, wide: number) =>
      (
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const
      ).map(([s, t]) =>
        put(
          at,
          face,
          r * cos(a) - s * wide * sin(a),
          r * sin(a) + s * wide * cos(a),
          0.1 + s * 0.2 + t * 0.05,
        ),
      );
    m.chain([ring(0.4, 0.09), ring(2.34, 0.42)], () => (i % 2 ? tone.bright : tone.alloy));
  }
  m.rod(put(at, face, 0, 0, -0.35), put(at, face, 0, 0, 0.55), 0.5, tone.alloy, {
    ...{ sides: 12, loose: false },
  });
  return m.build('expanse-duct', services, stone(0x101a20));
}

/** Small bubbles in a column that somebody can see from a long way off. */
function bubbles({ render }: CityServices) {
  const most = 220;
  const ball = new SphereGeometry(1, 7, 5);
  const skin = new MeshLambertMaterial({
    color: 0xd9f6f4,
    emissive: 0x36585c,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new InstancedMesh(ball, skin, most);
  mesh.name = 'expanse-bubbles';
  mesh.frustumCulled = false;
  mesh.visible = false;
  render.add(mesh, 'world');
  const matrix = new Matrix4();
  const [ux, uz] = [cos(duct.turn), -sin(duct.turn)];
  return {
    update(eye: Vec3, seconds: number, turning: boolean) {
      const byDuct = hypot(eye[0] - duct.at[0], eye[1] - duct.at[1], eye[2] - duct.at[2]) < 90;
      const byPylon = turning && eye[1] < -40 && hypot(eye[0] - middle.x, eye[2] - middle.z) < 80;
      mesh.visible = byDuct || byPylon;
      if (!mesh.visible) return;
      for (let i = 0; i < most; i++) {
        const roll = (i * 0.618034) % 1,
          other = (i * 0.754878) % 1;
        const size = 0.03 + 0.08 * other * other;
        if (byDuct && (!byPylon || i % 2)) {
          const t = (roll + seconds * 0.16) % 1;
          const out = t * 22,
            wide = (0.4 + out * 0.13) * other;
          const a = i * 2.4 + seconds;
          matrix
            .makeScale(size, size, size)
            .setPosition(
              duct.at[0] + ux * out - uz * wide * cos(a),
              duct.at[1] + wide * sin(a) + 7 * t * t,
              duct.at[2] + uz * out + ux * wide * cos(a),
            );
        } else {
          // Up the eastern side of the pylon, round whoever is swimming there.
          const y = eye[1] - 26 + ((roll * 52 + seconds * 3.4) % 52);
          const a = (other - 0.5) * 1.9;
          const far = radiusAt(middle, y) + 8 + 6 * ((i * 0.569) % 1);
          matrix
            .makeScale(size, size, size)
            .setPosition(
              middle.x + far * cos(a),
              Math.min(y, middle.head),
              middle.z + far * sin(a),
            );
        }
        mesh.setMatrixAt(i, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      render.remove(mesh);
      mesh.dispose();
      ball.dispose();
      skin.dispose();
    },
  };
}

/** The old work in the deep water, and whatever of it still moves. */
export function mountExpanse(services: CityServices) {
  const { physics, render, world } = services;
  const off = buildPylons(services);
  // What is read off the water or the ground itself, and has nothing built round it.
  off.push(
    hitball(physics, 'expanse_trench_signal_surge', [-66, -106.4, -340], 2.5),
    hitbox(physics, 'expanse_thin_floor_sonar', [-84, -318.4, -372], [3, 0.6, 3]),
    hitbox(physics, 'expanse_seabed_gravity_hold', [-122, -311.9, -357.4], [2.4, 0.5, 2.4]),
  );
  off.push(buildDuct(services), buildRecords(services));
  const vault = buildVault(services);
  const dials = [...valves, ...gateStands];
  const stands = buildStands('expanse', services, dials);
  // A tube by each valve, with as much water in it as the valve lets in.
  const tube = new CylinderGeometry(0.13, 0.13, 1, 10, 1, true).translate(0, 0.5, 0);
  const clear = new MeshBasicMaterial({
    color: 0xbfe4e6,
    transparent: true,
    opacity: 0.22,
    side: DoubleSide,
    depthWrite: false,
  });
  const full = new MeshBasicMaterial({ color: 0x86d8d2, transparent: true, opacity: 0.75 });
  const tubes = valves.map(({ at, turn }) => {
    const [case_, water] = [new Mesh(tube, clear), new Mesh(tube, full)];
    case_.position.fromArray(put(at, turn, 0, 1.25, -0.42));
    case_.scale.set(1, 1.7, 1);
    water.position.copy(case_.position);
    water.scale.set(0.82, 0.2, 0.82);
    render.add(case_, 'world');
    render.add(water, 'world');
    return { case_, water, at: 0.2, goal: 0.2 };
  });
  const foam = bubbles(services);
  let turning = false;
  off.push(
    world.addAirPocket?.({ sample: bellAir }) ?? (() => undefined),
    world.addWaterMover?.((at, out) => turning && turnover(at, out)) ?? (() => undefined),
    world.addWaterMover?.(jet) ?? (() => undefined),
  );
  return {
    bells(values: readonly number[], solved: boolean, now: boolean) {
      stands.slide(0, values, now);
      turning = solved;
      tubes.forEach((each, i) => {
        each.goal = 0.4 * (values[i] ?? 1);
        if (now) each.water.scale.y = each.at = each.goal;
      });
    },
    gate(values: readonly number[], solved: boolean, now: boolean) {
      stands.slide(valves.length, values, now);
      vault.show(values, solved, now);
    },
    update(dt: number, seconds: number, still: boolean, eye: Vec3) {
      stands.update(dt, still);
      vault.update(dt, still);
      for (const each of tubes) if (haul(each, dt, 0.6, 0.35, still)) each.water.scale.y = each.at;
      foam.update(eye, still ? 3 : seconds, turning);
    },
    dispose() {
      foam.dispose();
      for (const { case_, water } of tubes) {
        render.remove(case_);
        render.remove(water);
      }
      tube.dispose();
      clear.dispose();
      full.dispose();
      stands.dispose();
      vault.dispose();
      for (const release of off.reverse()) release();
    },
  };
}
export type Expanse = ReturnType<typeof mountExpanse>;

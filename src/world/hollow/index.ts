import { Mesh, ShaderMaterial, SphereGeometry } from 'three';
import type { Vec3 } from '../../contracts';
import { haul } from '../../core';
import { carved, Loose, tone, type CityServices } from '../city/mason';
import { buildStands, put, type Dial } from '../city/stands';
import { limb } from '../city/turned';
import { temper } from '../glow';
import { buildAnchor } from './anchor';
import { anchor as hung, bridge, gallery, release, ring } from './plan';
import { hitball, hitbox, hitshape } from '../../core/hitbox';
import { SWELL } from './realm';
import { bloomsAt, buildRing, dark } from './ring';

export {
  anchor,
  balcony,
  bridge,
  choice,
  cradle,
  gallery,
  heart,
  mast,
  outcomes,
  release,
  ring,
  roots,
  SEA,
  TOP,
  within,
} from './plan';
export { holdRealm, SWELL, type HollowRealm } from './realm';

const { cos, hypot, PI, sin } = Math;

/** What has been done here: nothing yet, or one of two things that cannot both be. */
export type Outcome = 'waiting' | 'held' | 'freed';

/** A ball of glass with a small world in it, and the light that bends round that. */
function buildLens({ render, physics }: CityServices) {
  const { at, turn } = gallery.lens;
  const ball = new SphereGeometry(0.92, 40, 28);
  const material = new ShaderMaterial({
    transparent: true,
    uniforms: { seconds: { value: 0 } },
    vertexShader: `
      varying vec3 n, look, own;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        n = normalize(mat3(modelMatrix) * normal);
        look = normalize(cameraPosition - world.xyz);
        own = position;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float seconds;
      varying vec3 n, look, own;
      void main() {
        float facing = abs(dot(normalize(n), normalize(look)));
        // How far from the middle of the ball anybody looks into it.
        vec3 across = own - look * dot(own, look);
        float r = length(across) / 0.92;
        // In the middle rings that stand still, one inside the other, and lie at a slant in the
        // glass like the rings of a planet. Further out they come loose.
        const vec3 up = vec3(-0.79, 0.51, 0.34);
        float slope = dot(look, up);
        vec3 plane = own - look * dot(own, up) / (abs(slope) < 0.08 ? 0.08 : slope);
        float flat_ = length(plane) / 0.92;
        float inside = (1.0 - smoothstep(0.5, 0.62, flat_)) * smoothstep(0.02, 0.2, abs(slope));
        float rings = pow(0.5 + 0.5 * cos(flat_ * 62.0 + 0.8 * sin(seconds * 0.5236)), 1.6);
        float loose = 0.5 + 0.5 * cos(r * 62.0 - seconds * 0.7 + 9.0 * r * r);
        float veil = exp(-pow((flat_ - 0.57) / 0.022, 2.0));
        float body = exp(-pow(r / 0.11, 2.0));
        // Glass: bright where it is lit from above, with the lamp over it caught once.
        vec3 sheen = normalize(look + normalize(vec3(-0.35, 0.9, 0.3)));
        float caught = pow(max(0.0, dot(normalize(n), sheen)), 90.0);
        float rim = pow(1.0 - facing, 3.0);
        vec3 colour = vec3(0.95, 0.8, 0.45) * (inside * rings * 0.4 + body * 1.4)
          + vec3(0.55, 0.72, 0.95) * (1.0 - inside) * loose * 0.12 * (1.0 - r)
          + vec3(1.0, 0.94, 0.8) * (veil * 0.5 + 0.55 * rim * (0.35 + 0.65 * n.y * n.y) + caught);
        gl_FragColor = vec4(colour, 0.3 + 0.55 * max(max(veil, body), max(rim, caught)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(ball, material);
  mesh.name = 'hollow-lens';
  mesh.position.fromArray(put(at, turn, 0, 2.2, 0));
  render.add(mesh, 'world');
  const forget = hitshape(physics, 'hollow_metric_veil_projection', mesh);
  return {
    update(seconds: number) {
      const { seconds: uniform } = material.uniforms;
      if (uniform) uniform.value = seconds;
    },
    dispose() {
      forget();
      render.remove(mesh);
      ball.dispose();
      material.dispose();
    },
  };
}

/** The middle of everything: what hangs there, the ring under it, and two ways to touch it. */
export function mountHollow(services: CityServices) {
  const { physics, render } = services;
  const off = buildRing(services);
  const anchor = buildAnchor(services);
  const lens = buildLens(services);
  const dials: readonly Dial[] = [...bridge.stands, ...release.stands];
  const stands = [
    buildStands('hollow', services, dials),
    buildStands('hollow-latch', services, [bridge.latch, release.latch], 2),
  ] as const;

  const [rx, ry, rz] = ring.at;
  const { meter } = gallery;
  const [bx, by, bz] = bloomsAt;
  off.push(
    // The threads are in a tall sheaf over the well.
    hitbox(physics, 'hollow_chorus_filaments', [rx, ry + 23, rz], [4.4, 22, 4.4]),
    // All of the dial, and not only the rim of it and the two hands.
    hitbox(
      physics,
      'hollow_internal_drift_meter',
      put(meter.at, meter.turn, 0, 2.2, 0),
      [1, 1, 0.1],
      meter.turn,
    ),
    hitbox(physics, 'hollow_chorus_blooms', [bx, by + 0.32, bz], [1.7, 0.42, 1.7]),
    // Read off the ground at the end of the causeway.
    hitbox(physics, 'hollow_radial_gravity_gradient', [-132, -231, 136.4], [2.4, 0.6, 2.4]),
    // Whatever turns inside the cage, seen between the bars of it.
    hitball(physics, 'hollow_anchor_first_sight', hung.at, hung.r * 0.84),
  );
  const parts: Loose[] = [];
  const loose = (name: string, lay: ConstructorParameters<typeof Loose>[2]) => {
    const part = new Loose(name, services, lay, carved(0x201b12));
    parts.push(part);
    render.add(part.group, 'world');
    return part.group;
  };
  // Leaves of metal round the well. They stand half open until somebody decides.
  const leaves = Array.from({ length: 10 }, (_, i) => {
    const a = (i * PI) / 5 + 0.3;
    const group = loose(`hollow-leaf-${String(i + 1)}`, (m) => {
      // Bent like a petal, both along and across, and its tip has gone to one side.
      const [long, half] = [9, 6];
      const point = (i: number, k: number, back: number): Vec3 => {
        const t = i / long;
        const s = k / (half / 2) - 1;
        const wide = 1.02 + 1.5 * t * (1 - t) - 0.72 * t ** 3;
        const thick = back * (0.09 - 0.05 * t) * (1 - 0.7 * s * s);
        const h = 4.75 * t - 0.42 * t ** 3 * (s - 0.35) ** 2;
        return [
          0.3 * (1 - s * s) * (1 - 0.4 * t) - 0.42 * t * t - thick,
          h,
          s * wide + 0.4 * t * t,
        ];
      };
      m.within([0, 0], () => {
        for (let i = 0; i < long; i++)
          for (let k = 0; k < half; k++)
            for (const back of [0, 1]) {
              const quad = [
                point(i, k, back),
                point(i, k + 1, back),
                point(i + 1, k + 1, back),
                point(i + 1, k, back),
              ];
              const [x, y, z] = quad[0] ?? [0, 0, 0];
              const rim = k === 0 || k === half - 1 || i === long - 1;
              m.outward(quad, [x + (back ? 9 : -9), y, z], rim ? 0xa57b57 : tone.alloy, 1, true);
            }
        const edge = (a: readonly [number, number], b: readonly [number, number], from: Vec3) => {
          m.outward(
            [point(...a, 0), point(...b, 0), point(...b, 1), point(...a, 1)],
            from,
            tone.bright,
            1,
            true,
          );
        };
        for (let i = 0; i < long; i++) {
          edge([i, 0], [i + 1, 0], [0, 2, 9]);
          edge([i, half], [i + 1, half], [0, 2, -9]);
        }
        for (let k = 0; k < half; k++) edge([long, k], [long, k + 1], [0, -9, 0]);
      });
      // The rib that it was beaten out over.
      limb(
        m,
        Array.from({ length: 8 }, (_, i) => {
          const [x, y, z] = point(0.2 + (i / 7) * (long - 1), half / 2, 1);
          return [x - 0.02, y, z] as const;
        }),
        (t) => [0.05 - 0.02 * t, 0.075 - 0.04 * t],
        [0, 0, 1],
        () => tone.bright,
      );
    });
    group.position.set(rx + 7.3 * cos(a), ry + 0.4, rz + 7.3 * sin(a));
    group.rotation.order = 'YZX';
    group.rotation.y = -a;
    return group;
  });
  const hands = [0, 1].map((i) => {
    const group = loose(i ? 'hollow-hand-outer' : 'hollow-hand-inner', (m) => {
      m.block([0, 0.42, 0], [i ? 0.025 : 0.045, 0.45, 0.015], i ? 0x94fffa : tone.bright, {
        bevel: 0,
      });
      m.block([0, 0, 0], [0.08, 0.08, 0.03], dark.deep, { bevel: 0.02 });
    });
    const { at, turn } = gallery.meter;
    group.position.fromArray(put(at, turn, 0, 2.2, 0.04 + i * 0.05));
    group.rotation.y = turn;
    return group;
  });

  const held = { at: 0, goal: 0 };
  const freed = { at: 0, goal: 0 };
  const pose = () => {
    // Upright when it is held, and flat on the stone when it is let go.
    const lean = -0.62 + 0.72 * held.at - 0.92 * freed.at;
    for (const leaf of leaves) leaf.rotation.z = lean;
    anchor.tune(held.at, freed.at);
    temper(held.at, 1 + 0.2 * held.at - 0.5 * freed.at);
  };
  pose();
  return {
    dials(side: 0 | 1, values: readonly number[], latched: number, now: boolean) {
      stands[0].slide(side * 4, values, now);
      stands[1].slide(side, [latched + 1], now);
    },
    /** `now` leaves the change itself out, for a game that is loaded after it. */
    settle(outcome: Outcome, now: boolean) {
      held.goal = Number(outcome === 'held');
      freed.goal = Number(outcome === 'freed');
      if (!now) return;
      held.at = held.goal;
      freed.at = freed.goal;
      pose();
    },
    /** From 0 to 1: how much of either has happened by now. */
    get state(): Readonly<{ held: number; freed: number }> {
      return { held: held.at, freed: freed.at };
    },
    update(dt: number, seconds: number, still: boolean, eye: Vec3) {
      const near = eye[1] < -80 && hypot(eye[0] - rx, eye[2] - rz) < 330;
      for (const { group } of parts) group.visible = near;
      const caught = haul(held, dt, 1 / 7, 2, still);
      if (haul(freed, dt, 1 / 11, 3, still) || caught) pose();
      anchor.update(seconds, still, eye);
      if (!near) return;
      for (const each of stands) each.update(dt, still);
      lens.update(still ? 0 : seconds % 3600);
      // One hand keeps time. The other wanders off it, unless something has been put right.
      const beat = still ? 0.2 : ((seconds % SWELL) / SWELL) * 2 * PI;
      const stray = (0.34 + 0.2 * sin(seconds * 0.11)) * (1 - held.at);
      const [inner, outer] = hands;
      if (inner) {
        const now = -beat - stray;
        const left = Math.atan2(sin(-1.2 - now), cos(-1.2 - now));
        inner.rotation.z = now + left * Math.min(1, freed.at * 5);
      }
      if (outer) outer.rotation.z = -beat;
    },
    dispose() {
      temper(0, 1);
      anchor.dispose();
      lens.dispose();
      for (const each of stands) each.dispose();
      for (const part of parts) {
        render.remove(part.group);
        part.dispose();
      }
      for (const drop of off.reverse()) drop();
    },
  };
}
export type Hollow = ReturnType<typeof mountHollow>;

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  IcosahedronGeometry,
  LineSegments,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { Vec3 } from '../../contracts';
import { Loose, Mason, type CityServices } from '../city/mason';
import { crystal } from '../crystal';
import { glowing } from '../glow';
import { anchor, heart, piers, ring, roots } from './plan';
import { SWELL } from './realm';

const { abs, cos, hypot, PI, sin, sqrt } = Math;
const { r: R } = anchor;

const roll = (n: number) => {
  const s = sin(n * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};

/** The corners and edges of a ball of triangles, each corner pushed in or out a little. */
function lattice(radius: number, detail: number, uneven: number, seed: number) {
  const ball = new IcosahedronGeometry(radius, detail);
  const at = ball.getAttribute('position');
  const corners: Vec3[] = [];
  const known = new Map<string, number>();
  const index = (i: number) => {
    const p: Vec3 = [at.getX(i), at.getY(i), at.getZ(i)];
    const key = p.map((v) => v.toFixed(2)).join();
    let n = known.get(key);
    if (n === undefined) {
      known.set(key, (n = corners.length));
      const k = 1 + uneven * (roll(n + seed) - 0.5);
      corners.push([p[0] * k, p[1] * k, p[2] * k]);
    }
    return n;
  };
  const edges = new Map<string, readonly [number, number]>();
  const faces: [number, number, number][] = [];
  for (let i = 0; i < at.count; i += 3) {
    const [a, b, c] = [index(i), index(i + 1), index(i + 2)];
    faces.push([a, b, c]);
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const)
      edges.set(`${String(Math.min(p, q))}-${String(Math.max(p, q))}`, [p, q]);
  }
  ball.dispose();
  return { corners, edges: [...edges.values()], faces };
}

/**
 * What hangs in the middle. A cage that grew before the rock did, with roots that the rock set round,
 * and inside it a lattice and a heart that turn against each other, more slowly than anybody notices.
 */
export function buildAnchor(services: CityServices) {
  const { render } = services;
  const [ax, ay, az] = anchor.at;
  const off: (() => void)[] = [];
  const amber = [0xc9a24e, 0xdad691, 0xb98f46, 0xf0e2a0];

  // ---- The cage and its roots. ----
  const cage = glowing({ base: 0.3, swing: 0.5, body: 0x6b5f42, clear: true });
  const m = new Mason();
  const shell = lattice(R * 0.86, 1, 0.24, 3);
  const here = ([x, y, z]: Vec3): Vec3 => [ax + x, ay + y, az + z];
  m.mark('hollow_anchor_first_sight');
  m.within([ax, az], () => {
    for (const [i, [p, q]] of shell.edges.entries()) {
      const [a, b] = [shell.corners[p], shell.corners[q]];
      // It is not whole. It never was.
      if (!a || !b || roll(i + 70) < 0.12) continue;
      m.rod(here(a), here(b), 0.42 + 0.5 * roll(i), amber[i % 4] ?? 0xdad691, { sides: 5 });
    }
  });
  shell.corners.forEach((p, i) => {
    const long = hypot(...p);
    const k = (long + 1.5 + 6.5 * roll(i + 20) ** 2) / long;
    crystal(
      m,
      here([p[0] * 0.93, p[1] * 0.93, p[2] * 0.93]),
      here([p[0] * k, p[1] * k, p[2] * k]),
      1.25,
      0.12,
      {
        turn: i,
        colours: amber,
        loose: true,
      },
    );
  });
  m.mark('hollow_accreted_ceiling_roots');
  roots.forEach((end, i) => {
    const d: Vec3 = [end[0] - ax, end[1] - ay, end[2] - az];
    const k = (R * 0.8) / hypot(...d);
    crystal(
      m,
      here([d[0] * k, d[1] * k, d[2] * k]),
      end,
      1.1 + 0.8 * roll(i),
      2 + 1.6 * roll(i + 5),
      {
        turn: i * 0.7,
        colours: amber,
      },
    );
    // Thin ones that came off the side of it.
    for (let n = 0; n < 2; n++) {
      const t = 0.35 + 0.4 * roll(i * 3 + n);
      const from = here([d[0] * t, d[1] * t, d[2] * t]);
      const to: Vec3 = [
        end[0] + 14 * (roll(i + n * 9) - 0.5),
        end[1] + 5 * roll(i + n),
        end[2] + 14 * (roll(i + n * 17) - 0.5),
      ];
      crystal(m, from, to, 0.35, 0.7, { turn: n + i, colours: amber, loose: true });
    }
  });
  off.push(m.build('hollow-anchor', services, cage));

  // ---- What turns inside. ----
  const bright = glowing({ base: 0.5, swing: 0.5, body: 0x9c8c5c, clear: true });
  const web = glowing({ base: 0.36, swing: 0.7, body: 0x8c7c50 });
  const heartOf = new Loose(
    'hollow-heart',
    services,
    (s) => {
      const { corners, faces } = lattice(R * 0.36, 1, 0.16, 9);
      s.within([0, 0], () => {
        faces.forEach(([a, b, c], i) => {
          const points = [corners[a], corners[b], corners[c]].filter((p) => p !== undefined);
          s.outward(points, [0, 0, 0], [0xf3e3a0, 0xe8d38a, 0xfff0bd][i % 3] ?? 0xf3e3a0, 1);
        });
      });
    },
    bright,
  );
  const inner = new Loose(
    'hollow-lattice',
    services,
    (s) => {
      const { corners, edges } = lattice(R * 0.6, 1, 0.1, 5);
      s.within([0, 0], () => {
        edges.forEach(([p, q], i) => {
          const [a, b] = [corners[p], corners[q]];
          if (a && b && roll(i + 33) > 0.2)
            s.rod(a, b, 0.16 + 0.2 * roll(i), 0xe7dca0, { sides: 4 });
        });
      });
    },
    web,
  );
  for (const { group } of [heartOf, inner]) {
    group.position.set(ax, ay, az);
    render.add(group, 'world');
  }

  // ---- Threads between it and the ring. ----
  const [rx, ry, rz] = ring.at;
  const threads = 1500,
    parts = 18;
  const at = new Float32Array(threads * parts * 2 * 3);
  const run = new Float32Array(threads * parts * 2 * 2);
  let n = 0;
  for (let i = 0; i < threads; i++) {
    // Most of them from the middle, and the rest from the blades round the rim.
    const rim = i % 5 === 0;
    const a = rim ? (piers[(i / 5) % piers.length] ?? 0) + 0.7 * (roll(i + 2) - 0.5) : i * 2.399963;
    const r0 = rim ? 21.4 : 3 + 4.4 * sqrt(roll(i));
    const b = rim ? (piers[(i / 5) % piers.length] ?? 0) + 0.05 * (roll(i + 3) - 0.5) : a;
    const y0 = rim ? 5.4 : 0.6;
    const up = a + 0.7 * (roll(i + 11) - 0.5);
    const v = rim ? -0.35 - 0.4 * roll(i + 7) : -0.62 - 0.36 * roll(i + 7);
    const far = R * 0.84 * sqrt(1 - v * v);
    const from: Vec3 = [rx + r0 * cos(b), ry + y0, rz + r0 * sin(b)];
    const to: Vec3 = [ax + far * cos(up), ay + R * 0.84 * v, az + far * sin(up)];
    const point = (t: number): Vec3 => {
      // Drawn in at the waist, as threads on a spindle are.
      const w = rim ? 0.08 * (1 - (1 - t) ** 6) : 0.42 * sin(PI * t);
      return [
        (from[0] + (to[0] - from[0]) * t) * (1 - w) + rx * w,
        from[1] + (to[1] - from[1]) * t,
        (from[2] + (to[2] - from[2]) * t) * (1 - w) + rz * w,
      ];
    };
    for (let k = 0; k < parts; k++)
      for (const t of [k / parts, (k + 1) / parts]) {
        at.set(point(t), n * 3);
        run.set([t, i], n * 2);
        n++;
      }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(at, 3));
  geometry.setAttribute('run', new BufferAttribute(run, 2));
  const silk = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      seconds: { value: 0 },
      calm: { value: 0 },
      taut: { value: 0 },
      gone: { value: 0 },
    },
    vertexShader: `
      attribute vec2 run;
      uniform float seconds, calm, taut, gone;
      varying float shine;
      void main() {
        vec3 p = position;
        float own = fract(run.y * 0.618034);
        float slack = sin(3.14159 * run.x) * (1.0 - 0.85 * taut);
        float t = seconds * (1.0 - calm);
        p.x += slack * 0.5 * sin(t * (0.32 + 0.3 * own) + own * 40.0 + run.x * 5.0);
        p.z += slack * 0.5 * cos(t * (0.27 + 0.3 * own) + own * 71.0 + run.x * 4.0);
        // Let go, they rise through what held them and spread.
        float leave = smoothstep(own * 0.5, own * 0.5 + 0.5, gone);
        p.y += leave * (30.0 + 55.0 * own) * (0.35 + 0.65 * run.x);
        p.xz += leave * 26.0 * vec2(cos(own * 6.28 + run.x * 2.0), sin(own * 6.28 + run.x * 2.0)) * own;
        // Light runs up each of them, out of step with the next. In tune, all of it goes together.
        float step = mix(own * 0.42, 0.0, taut);
        float wave = fract(seconds / ${SWELL.toFixed(1)} - run.x * 0.22 + step);
        float pulse = smoothstep(0.0, 0.05, wave) * exp(-5.0 * wave);
        shine = (0.05 + 0.95 * mix(pulse, 0.3, calm) + 0.12 * taut) * (1.0 - leave) * (0.12 + 0.88 * own * own);
        vec4 seen = viewMatrix * vec4(p, 1.0);
        // A line is never thinner than a dot on the screen, so far away each has to be fainter.
        shine *= min(0.5, 7.0 / length(seen.xyz)) * (mod(run.y, 5.0) < 0.5 ? 1.0 : 0.36);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      varying float shine;
      void main() {
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.5) * shine, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  silk.name = 'hollow-threads';
  const lines = new LineSegments(geometry, silk);
  lines.name = 'hollow-threads';
  lines.frustumCulled = false;
  render.add(lines, 'world');

  // ---- The bright air round it. ----
  const halo = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { power: { value: 1 } },
    vertexShader: `
      varying vec2 at;
      void main() {
        at = position.xy;
        // Turned to the eye, and drawn in front of the cage so that nothing cuts through it.
        vec4 middle = viewMatrix * vec4(${anchor.at.map((v) => v.toFixed(1)).join(', ')}, 1.0);
        float far = length(middle.xyz);
        middle.xyz *= max(0.3, 1.0 - ${(R * 1.1).toFixed(1)} / far);
        middle.xy += position.xy * ${(R * 4.6).toFixed(1)} * max(0.3, 1.0 - ${(R * 1.1).toFixed(1)} / far);
        gl_Position = projectionMatrix * middle;
      }`,
    fragmentShader: `
      varying vec2 at;
      uniform float power;
      void main() {
        float r = length(at);
        float light = 0.1 * exp(-24.0 * r * r) + 0.16 * exp(-4.6 * r) * (1.0 - smoothstep(0.7, 1.0, r));
        gl_FragColor = vec4(vec3(1.0, 0.84, 0.5) * light * power, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  halo.name = 'hollow-halo';
  const air = new Mesh(new PlaneGeometry(2, 2), halo);
  air.name = 'hollow-halo';
  air.frustumCulled = false;
  render.add(air, 'world');
  let bloom = 1;

  const put = (name: string, value: number) => {
    const uniform = silk.uniforms[name];
    if (uniform) uniform.value = value;
  };
  return {
    /** How far it has gone towards being held for good, or towards being let go. */
    tune(held: number, freed: number) {
      put('taut', held);
      put('gone', freed);
      bright.power.value = 1 + 0.5 * held - 0.72 * freed;
      web.power.value = 1 + 0.4 * held - 0.6 * freed;
      cage.power.value = 1 + 0.25 * held - 0.45 * freed;
      bloom = 1 + 0.3 * held - 0.6 * freed;
    },
    update(seconds: number, still: boolean, eye: Vec3) {
      const near = eye[1] < -80 && hypot(eye[0] - heart[0], eye[2] - heart[2]) < 330;
      lines.visible = air.visible = heartOf.group.visible = inner.group.visible = near;
      if (!near) return;
      put('seconds', seconds % (SWELL * 256));
      put('calm', Number(still));
      const beat = still ? 0 : sin((seconds * 2 * PI) / SWELL);
      const power = halo.uniforms['power'];
      if (power) power.value = bloom * (1 + 0.16 * beat);
      if (still) return;
      const breath = 1 + 0.022 * beat;
      heartOf.group.scale.setScalar(breath);
      heartOf.group.rotation.set(0.21, seconds * 0.021, 0.12);
      inner.group.rotation.set(-0.16, -seconds * 0.013, abs(sin(seconds * 0.004)) * 0.4);
    },
    dispose() {
      render.remove(lines);
      render.remove(air);
      geometry.dispose();
      silk.dispose();
      air.geometry.dispose();
      halo.dispose();
      for (const part of [heartOf, inner]) {
        render.remove(part.group);
        part.dispose();
      }
      for (const release of off) release();
    },
  };
}

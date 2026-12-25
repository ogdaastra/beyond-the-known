import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  MathUtils,
  MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';

const { cos, exp, hypot, max, min, PI, sin } = Math;
const { clamp, lerp, smoothstep } = MathUtils;
type Triple = readonly [number, number, number];

/** Half the length of the crack, along X. */
export const CRACK = 0.34;
/** How high its mouth is above the ground. */
export const MOUTH = 0.24;
/** The melt stands this high in it. It must not sink below the ground that the vent stands on. */
const MELT = 0.12;
/** Points round the vent, and rows from its lip to the outer edge. */
const [ROUND, ROWS] = [144, 36];

/** Seconds before it blows in which it can be seen and heard working up to it. */
export const NOTICE = 1.6;

/**
 * How hot a vent is at one moment of its round, from 0 to 1. It is quiet for `open` seconds and
 * blows for `shut` seconds. Nothing in this ever jumps, not even where one round meets the next.
 */
export function ventHeat(at: number, open: number, shut: number): number {
  const round = open + shut;
  const last = 0.62;
  if (at >= open) {
    const since = at - open;
    const up = lerp(0.42, 1, smoothstep(since, 0, 0.22));
    return up * lerp(1, last, smoothstep(at, round - 1.1, round));
  }
  const cooling = last * exp(-at / 0.95) * (1 - smoothstep(at, 3, 5));
  return cooling + 0.42 * smoothstep(at, open - NOTICE, open) ** 1.6;
}

/** The middle of the crack, and half its width, at a place along it. */
const middle = (x: number) => 0.055 * sin(5.1 * x + 0.6) + 0.026 * sin(14.3 * x + 0.8);
const width = (x: number) =>
  0.036 * (1 + 0.45 * sin(8.6 * x + 1.4) + 0.3 * sin(21 * x + 0.5) + 0.12 * sin(47 * x));

/** A tongue of melt that ran down from the lip and set: its line, and half its width along it. */
interface Tongue {
  readonly line: readonly (readonly [x: number, z: number])[];
  readonly half: number;
}

function tongues(): readonly Tongue[] {
  // Where each left the lip, which way it went, how it bent, how far it got, and how wide it is.
  // Most of it ran to one side, where the lip is lower.
  const runs = [
    [0.15, 0.1, 0.9, 0.26, 0.19],
    [0.95, 0.75, -0.6, 0.34, 0.2],
    [1.4, 1.5, 0.7, 0.4, 0.17],
    [1.9, 2.05, -0.5, 0.42, 0.22],
    [2.8, 2.75, 0.6, 0.3, 0.18],
    [3.3, 3.35, -0.8, 0.24, 0.17],
    [4.0, 4.0, 0.5, 0.25, 0.2],
    [4.8, 4.75, -0.6, 0.3, 0.19],
    [5.7, 5.6, 0.7, 0.22, 0.18],
  ] as const;
  return runs.map(([from, way, bend, far, half]) => {
    let [x, z] = lip(from);
    const line: [number, number][] = [[x, z]];
    for (let i = 1; i <= 7; i++) {
      const turn = way + (bend * i) / 7;
      x += (cos(turn) * far) / 7;
      z += (sin(turn) * far) / 7;
      line.push([x, z]);
    }
    return { line, half };
  });
}

/** A place on the edge of the crack. */
function lip(angle: number): [number, number] {
  const x = CRACK * cos(angle);
  return [x, middle(x) + width(x) * sin(angle)];
}
/** How high the lip stands there. It was built up where the melt spat over it. */
const rim = (angle: number) =>
  MOUTH + 0.035 * sin(angle * 2 + 0.7) + 0.022 * sin(angle * 5 + 2.1) + 0.03 * cos(angle - 4.4);

class Shape {
  readonly at: number[] = [];
  readonly colour: number[] = [];
  /** x: 0 for lava and 1 for glass. y: how close to the melt. z and w: see the shader. */
  readonly own: number[] = [];
  /** Where a piece of glass grows from the lip. */
  readonly root: number[] = [];
  readonly faces: number[] = [];

  point(at: Triple, tint: Color, own: readonly [number, number, number, number], root: Triple) {
    this.at.push(...at);
    this.colour.push(tint.r, tint.g, tint.b);
    this.own.push(...own);
    this.root.push(...root);
    return this.at.length / 3 - 1;
  }
  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.at, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colour, 3));
    geometry.setAttribute('own', new Float32BufferAttribute(this.own, 4));
    geometry.setAttribute('root', new Float32BufferAttribute(this.root, 3));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** Lava that welled out of a crack, ran a little way in thick tongues, and set. */
function lava(shape: Shape): void {
  const ran = tongues();
  const fresh = new Color(0x221d1a);
  const baked = new Color(0x6b4431);
  const old = new Color(0x5a574e);
  const silt = new Color(0xb4b096);
  const tint = new Color();

  /** Height of the slope, how far along the nearest tongue, and how near its middle. */
  const slope = (x: number, z: number, t: number, top: number) => {
    let high = lerp(top, 0, smoothstep(t, -0.12, 0.62));
    let along = 0;
    let near = 0;
    let most = -Infinity;
    let next = -Infinity;
    for (const { line, half } of ran) {
      let best = Infinity;
      let part = 0;
      for (let i = 1; i < line.length; i++) {
        const [ax, az] = line[i - 1] ?? [0, 0];
        const [bx, bz] = line[i] ?? [0, 0];
        const [dx, dz] = [bx - ax, bz - az];
        const s = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        const far = hypot(x - ax - dx * s, z - az - dz * s);
        if (far >= best) continue;
        best = far;
        part = (i - 1 + s) / (line.length - 1);
      }
      // It swells towards its foot, where it was held back by its own skin.
      const off = best / (half * (0.7 + 0.3 * smoothstep(part, 0.1, 0.8)));
      const over =
        lerp(top - 0.05, 0.03, smoothstep(part, 0, 1)) +
        half * (0.2 + 0.32 * smoothstep(part, 0.1, 0.7)) * (1 - off * off);
      if (over <= most) next = max(next, over);
      else {
        next = most;
        most = over;
        along = part;
        near = max(0, 1 - off * off);
      }
      // Where two of them meet, the seam between them is soft.
      const mix = clamp(0.5 + (over - high) / 0.05, 0, 1);
      high = lerp(high, over, mix) + 0.0125 * mix * (1 - mix);
    }
    // All of it goes on down into the ground.
    return {
      high: lerp(max(high, -0.1), -0.1, smoothstep(t, 0.8, 1)),
      along,
      near: near * smoothstep(most - next, 0, 0.05),
    };
  };

  const rings: number[][] = [];
  // Inside the crack: the melt, and the walls up to the lip.
  for (const [across, high] of [
    [0, 0],
    [0.55, 0.004],
    [0.86, 0.02],
    [0.97, 0.45],
    [0.93, 0.82],
  ] as const) {
    const ring: number[] = [];
    for (let i = 0; i < ROUND; i++) {
      const angle = (i / ROUND) * 2 * PI;
      const x = CRACK * cos(angle) * (0.94 + 0.06 * across);
      const z = middle(x) + width(x) * sin(angle) * across;
      const y = lerp(MELT, rim(angle), high);
      tint.copy(fresh).lerp(baked, 0.5 * high);
      ring.push(shape.point([x, y, z], tint, [0, 1 + (1 - high), 0, 0], [0, 0, 0]));
    }
    rings.push(ring);
  }
  for (let row = 0; row <= ROWS; row++) {
    const t = (row / ROWS) ** 1.25;
    const ring: number[] = [];
    for (let i = 0; i < ROUND; i++) {
      const angle = (i / ROUND) * 2 * PI;
      const [cx, cz] = lip(angle);
      const reach = 0.92 + 0.06 * sin(2 * angle + 0.4);
      const x = lerp(cx, reach * cos(angle), t);
      const z = lerp(cz, reach * 0.95 * sin(angle), t);
      const { high, along, near } = slope(x, z, t, rim(angle));
      // The lip itself is rounded over.
      const y = high - 0.03 * exp(-row / 0.9);
      const metres = hypot(x - cx, z - cz);
      tint.copy(fresh).lerp(baked, smoothstep(metres, 0.02, 0.1));
      tint.lerp(old, smoothstep(metres, 0.1, 0.34));
      // What drifts down stays in the hollows and on the oldest of it.
      tint.lerp(silt, 0.75 * smoothstep(metres, 0.16, 0.5) * (1 - 0.7 * near));
      tint.lerp(silt, 0.9 * (1 - smoothstep(high, 0.03, 0.13)));
      const rope = smoothstep(near, 0.12, 0.7) * smoothstep(along, 0.06, 0.3);
      ring.push(
        shape.point(
          [x, y, z],
          tint,
          [0, exp(-metres / 0.13), rope, along * 6 - 1.6 * near],
          [0, 0, 0],
        ),
      );
    }
    rings.push(ring);
  }
  for (let r = 1; r < rings.length; r++)
    for (let i = 0; i < ROUND; i++) {
      const j = (i + 1) % ROUND;
      const [a, b, c, d] = [rings[r - 1]?.[i], rings[r - 1]?.[j], rings[r]?.[j], rings[r]?.[i]];
      if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
      shape.faces.push(a, b, c, a, c, d);
    }
}

/** Blades of glass that grew out of the lip, in a few crowded places and with gaps between them. */
function glass(shape: Shape): void {
  // Where on the lip, how tall, how far it leans outwards and along the lip, and how wide.
  // prettier-ignore
  const blades = [
    [0.62, 0.11, 0.62, 0.3, 0.015], [0.78, 0.19, 0.44, -0.14, 0.022], [0.92, 0.27, 0.22, 0.1, 0.028],
    [1.02, 0.16, 0.5, 0.34, 0.019], [1.1, 0.22, 0.32, -0.26, 0.021], [1.24, 0.1, 0.8, 0.12, 0.016],
    [1.4, 0.07, 0.95, -0.3, 0.013], [2.62, 0.09, 0.7, 0.3, 0.015], [2.78, 0.17, 0.36, -0.12, 0.022],
    [2.9, 0.12, 0.6, 0.24, 0.017], [4.08, 0.08, 0.8, -0.3, 0.014], [4.2, 0.2, 0.34, 0.16, 0.024],
    [4.32, 0.13, 0.55, -0.2, 0.018], [4.46, 0.24, 0.2, 0.05, 0.025], [4.6, 0.12, 0.66, 0.38, 0.017],
    [4.78, 0.06, 1.0, -0.1, 0.012], [5.85, 0.1, 0.56, -0.2, 0.017], [6.0, 0.15, 0.4, 0.22, 0.02],
  ] as const;
  // Across a blade: sharp along both sides, and a ridge off the middle on each face.
  const SIDES = [
    [-1, 0],
    [-0.28, 0.36],
    [0.42, 0.26],
    [1, 0],
    [0.3, -0.34],
    [-0.45, -0.24],
  ] as const;
  const STEPS = 9;
  const tint = new Color(0x0d0a09);
  blades.forEach(([angle, high, out, aside, broad], n) => {
    const [tall, wide] = [high * 1.2, broad * 1.3];
    const [x, z] = lip(angle);
    const [ax, az] = lip(angle - 0.05);
    const [bx, bz] = lip(angle + 0.05);
    const long = hypot(bx - ax, bz - az);
    // Along the lip, and away from the crack.
    const run = [(bx - ax) / long, (bz - az) / long] as const;
    const away = [run[1], -run[0]] as const;
    const root: Triple = [x + away[0] * 0.012, rim(angle) - 0.045, z + away[1] * 0.012];
    const twist = 0.22 * sin(n * 2.7);
    const place = (step: number, side: number): { at: Triple; edge: number } => {
      const t = step / STEPS;
      const [u, v] = SIDES[side % SIDES.length] ?? [0, 0];
      // It broke off: one side runs up straight, and the other comes over to meet it.
      const chip = 1 + 0.1 * sin(n * 3.1 + t * 7 + u * 2);
      const [long_, short] = [1 - max(0, t - 0.93) / 0.07, 1 - max(0, t - 0.68) / 0.32];
      const slim = wide * (1 - 0.42 * t) * chip;
      const [left, right] = n % 2 ? [-long_, 2 * short - long_] : [long_ - 2 * short, long_];
      const across = slim * lerp(left, right, (u + 1) / 2) + 0.0005 * u;
      const thick = slim * v * max(0.02, short) * 0.9;
      const turn = twist * t;
      const [p, q] = [
        across * cos(turn) - thick * sin(turn),
        across * sin(turn) + thick * cos(turn),
      ];
      const [lean, slip] = [tall * out * (t + 0.1 * t * t), tall * aside * t + p];
      return {
        at: [
          root[0] + run[0] * slip + away[0] * (lean + q),
          root[1] + tall * t,
          root[2] + run[1] * slip + away[1] * (lean + q),
        ],
        edge: v === 0 ? 1 : 0,
      };
    };
    for (let side = 0; side < SIDES.length; side++) {
      const strip: number[] = [];
      for (let step = 0; step <= STEPS; step++)
        for (const k of [side, side + 1]) {
          const { at, edge } = place(step, k);
          strip.push(shape.point(at, tint, [1, step / STEPS, edge, n / blades.length], root));
        }
      for (let step = 0; step < STEPS; step++) {
        const [a, b, c, d] = strip.slice(step * 2, step * 2 + 4);
        if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
        shape.faces.push(a, c, b, b, c, d);
      }
    }
  });
}

/** Black glass round a crack in the sea bed. When the crack clears its throat, stand back. */
export function emberVent(): BufferGeometry {
  const shape = new Shape();
  lava(shape);
  glass(shape);
  return shape.build();
}

/** Soft noise in the round, from 0 to 1. */
const noise = /* glsl */ `
  float ventRoll(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float ventNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(ventRoll(i), ventRoll(i + vec3(1, 0, 0)), f.x),
        mix(ventRoll(i + vec3(0, 1, 0)), ventRoll(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(ventRoll(i + vec3(0, 0, 1)), ventRoll(i + vec3(1, 0, 1)), f.x),
        mix(ventRoll(i + vec3(0, 1, 1)), ventRoll(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

/** How a site is painted when paint alone will not do. */
export interface Skin {
  readonly material: MeshStandardMaterial;
  /** `still` for somebody who asked for less movement. */
  update(dt: number, still: boolean): void;
}

/**
 * The colour of each one of them says how it is: red is how hot, green how much of its glass is
 * there, and blue is a number of its own.
 */
export function emberSkin(): Skin {
  const clock = { value: 0 };
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  material.name = 'ember-vent';
  // It shines by itself, and the water leaves it that.
  material.defines = { ...material.defines, SEA_OWN_LAMPS: '', BTK_EMBER_VENT: '' };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms['ventClock'] = clock;
    const passed = 'varying vec3 ventAt, ventState;\nvarying vec4 ventOwn;\n';
    shader.vertexShader =
      `${passed}attribute vec4 own;\nattribute vec3 root;\n` +
      shader.vertexShader
        .replace(
          '#include <color_vertex>',
          `vColor = vec4(color, 1.0);
          #ifdef USE_INSTANCING_COLOR
            ventState = instanceColor;
          #else
            ventState = vec3(0.0, 1.0, 0.5);
          #endif
          ventOwn = own;
          ventAt = position;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (own.x > 0.5) transformed = mix(root, position, ventState.y);`,
        );
    shader.fragmentShader =
      `${passed}uniform float ventClock;\n${noise}` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `float ventGlass = step(0.5, ventOwn.x);
          float ventGrain = ventNoise(ventAt * 34.0 + ventState.z * 20.0);
          // Finer than that: pits where gas got out, and grit that settled. It fades before it could flicker.
          float ventFine = 1.0 - smoothstep(1.5, 7.0, length(vViewPosition));
          float ventGrit = mix(0.5, 0.55 * ventNoise(ventAt * 95.0) + 0.45 * ventNoise(ventAt * 210.0), ventFine);
          float ventPit = (1.0 - ventGlass) * ventFine * smoothstep(0.66, 0.84, ventNoise(ventAt * 62.0 + 7.0));
          // The skin broke up as it cooled.
          float ventCrack = abs(ventNoise(ventAt * 8.0 + 0.9 * ventNoise(ventAt * 21.0)) - 0.5);
          ventCrack = (1.0 - ventGlass) * (1.0 - smoothstep(0.0, 0.035, ventCrack)) * smoothstep(0.35, 0.6, ventNoise(ventAt * 5.0 + 3.0));
          // Fresh lava has a skin like glass. It goes dull as it ages.
          float roughnessFactor = mix(mix(0.8, 0.4, clamp(ventOwn.y, 0.0, 1.0)), 0.13, ventGlass);
          roughnessFactor = clamp(roughnessFactor + 0.22 * (ventGrain - 0.5) * (1.0 - ventGlass), 0.08, 1.0);
          diffuseColor.rgb *= (0.5 + 0.4 * ventGrain + 0.36 * ventNoise(ventAt * 11.0) + mix(0.9, 0.2, ventGlass) * (ventGrit - 0.3))
            * (1.0 - 0.5 * ventPit) * (1.0 - 0.6 * ventCrack);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            // Its skin was dragged into ropes while it still moved. Glass broke in shallow shells.
            float wave = ventOwn.w * 6.2831853 + 2.2 * ventNoise(ventAt * 9.0);
            // Where two flows met there are none.
            float ropes = ventOwn.z * (1.0 - smoothstep(0.08, 0.3, fwidth(ventOwn.w))) * smoothstep(0.3, 0.65, ventNoise(ventAt * 4.0 + 9.0));
            float rise = (1.0 - ventGlass) * (0.007 * ropes * sin(wave)
                - 0.004 * ventPit - 0.009 * ventCrack + 0.0035 * (ventGrit - 0.5)
                + 0.018 * ventNoise(ventAt * 19.0) + 0.0035 * ventGrain)
              + ventGlass * 0.0022 * ventNoise(ventAt * vec3(30.0, 16.0, 30.0));
            float close = 1.0 - smoothstep(5.0, 14.0, length(vViewPosition));
            vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
            vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
            float det = dot(dx, r1);
            vec3 tilt = sign(det) * (dFdx(rise) * r1 + dFdy(rise) * r2) * close;
            normal = normalize(max(abs(det), 1e-9) * normal - tilt);
          }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float heat = ventState.x;
            vec3 eye = normalize(vViewPosition);
            float graze = 1.0 - clamp(dot(normal, eye), 0.0, 1.0);
            // It never stops moving down there, even when it is quiet.
            float breath = 0.5 + 0.5 * sin(ventClock * 0.9 + ventState.z * 40.0);
            float shiver = ventNoise(vec3(ventClock * 7.0, ventState.z * 30.0, 0.0)) - 0.5;
            float work = clamp(heat * (1.0 + 0.3 * shiver), 0.0, 1.1);
            vec3 cold = vec3(0.30, 0.018, 0.003), warm = vec3(1.25, 0.21, 0.022), white = vec3(2.4, 1.25, 0.36);
            float fire = 0.0;
            if (ventGlass < 0.5) {
              // Plates of crust drift apart over the melt and close again.
              vec3 q = vec3(ventAt.x * 13.0 + 0.35 * ventClock * (0.3 + heat), ventAt.z * 17.0, 0.16 * ventClock + ventState.z * 9.0);
              float bend = ventNoise(q);
              float open_ = 1.0 - smoothstep(0.02, 0.3 + 0.4 * heat, abs(ventNoise(q * 1.7 + 2.4 * bend) - 0.5));
              float deep = clamp(ventOwn.y - 1.0, 0.0, 1.0);
              fire = deep * deep * (0.32 + 0.08 * breath + 0.5 * open_ + 0.75 * work);
              // Light from the melt on the walls and the lip.
              fire += 0.12 * (1.0 - deep) * smoothstep(0.55, 1.6, ventOwn.y) * (0.45 + 1.8 * work);
              // Hairline cracks in the skin round the lip, that open as it works.
              float vein = abs(ventNoise(ventAt * 15.0 + 1.3 * ventNoise(ventAt * 31.0)) - 0.5);
              float near = smoothstep(0.25, 0.85, min(ventOwn.y, 1.0));
              fire += near * (1.0 - deep) * (1.0 - smoothstep(0.003, 0.014 + 0.016 * work, vein)) * (0.05 + 0.6 * work);
            } else {
              // Black glass with a red heart. It shows low down, and where the glass is thin.
              float up = ventOwn.y;
              float heart = exp(-4.2 * up) * (0.55 + 0.45 * ventNoise(ventAt * 26.0));
              float thin = ventOwn.z * ventOwn.z * ventOwn.z;
              fire = heart * (0.42 + 0.06 * breath + 0.7 * work) + thin * (0.16 * (1.0 - 0.6 * up) + 0.24 * work);
            }
            vec3 glow = mix(cold * smoothstep(0.0, 0.3, fire), warm, smoothstep(0.16, 0.72, fire));
            totalEmissiveRadiance += mix(glow, white, smoothstep(0.75, 1.5, fire));
            // The bright water overhead shows in the glass.
            #ifdef USE_FOG
              vec3 back = reflect(-eye, normal) * mat3(viewMatrix);
              float sheen = (0.035 + 0.5 * pow(graze, 4.0)) * mix(0.1, 1.0, ventGlass) * smoothstep(-0.2, 0.9, back.y);
              totalEmissiveRadiance += fogColor * sheen * 0.45;
            #endif
          }`,
        );
    // The haze is declared after what is painted here.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <fog_pars_fragment>', '')
      .replace(passed, `${passed}#include <fog_pars_fragment>\n`);
  };
  return {
    material,
    update(dt, still) {
      if (!still) clock.value = (clock.value + dt) % 3600;
    },
  };
}

/** How far up the melt a vent of this size reaches from the ground. */
export const mouthOf = (size: number) => min(1.4, size) * MOUTH;

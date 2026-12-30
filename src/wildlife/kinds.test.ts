import { MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { join, parts, share } from './kinds';
import { enliven, spine, swim, wings, type Frame, type Hide } from './skin';

const coat = (name: string, frame: Partial<Frame> = {}): Hide => ({
  name,
  frame: { ...swim(1, 2, 0.1, 3), ...frame },
  marks: 9,
  glow: 0xffffff,
});
const kindOf = (hide: Hide) => {
  const kind = share(hide);
  if (!kind) throw new Error(`${hide.name} needs a shader to itself`);
  return kind;
};

describe('parts', () => {
  it('takes a piece of shader apart', () => {
    const all = parts(`
      attribute vec3 live, move; // Comments go; all of them.
      /** So do { these }. */
      vec2 a, b;
      float c = max(1.0, 2.0);
      float d(vec2 p, float q) { if (q > 0.0) { return p.x; } return p.y; }`);
    expect(all.map(({ name }) => name)).toEqual(['live', 'a', 'b', 'c', 'd']);
    expect(all.at(-1)?.text).toMatch(/^float d\(.*return p\.y; \}$/);
  });
});

describe('share', () => {
  it('packs what a kind passes on into the one place that all share', () => {
    const kind = kindOf(
      coat('a', {
        head: `attribute vec3 live, move; varying vec2 skinA; varying float skinB;\n${spine}`,
        normal: 'skinA = live.xy; skinB = 1.0;',
        shared: 'varying vec2 skinA; varying float skinB;',
        shine: 'skinShine = skinA.y * skinB;',
      }),
    );
    expect(kind.normal).toBe('skinOwn.xy = live.xy; skinOwn.z = 1.0;');
    expect(kind.shine).toBe('skinShine = skinOwn.xy.y * skinOwn.z;');
  });

  it.each<[string, Partial<Frame>]>([
    ['more numbers for each', { head: 'attribute vec3 live, foot;' }],
    ['numbers of its own', { head: 'uniform float skinBeat;' }],
    ['too much to pass on', { head: 'varying vec3 skinA, skinB;' }],
    ['a skin that stands out', { relief: 'skinRise' }],
    ['light that needs what the colour found', { tone: 'float a = 1.0;', shine: 'skinShine = a;' }],
    ['values that the light keeps', { shared: 'float skinVein = 0.0;' }],
  ])('leaves out a kind with %s', (_, frame) => {
    expect(share(coat('b', frame))).toBeNull();
  });
});

describe('join', () => {
  it('gives kinds a number, and room to those that come too late elsewhere', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((name) => kindOf(coat(name)));
    if (!a || !b || !c) throw new Error('missing');
    const first = join(a, 'late');
    const second = join(b, 'late');
    expect([first.index, second.index]).toEqual([0, 1]);
    expect(second.company).toBe(first.company);
    expect(first.company.shader.move).toContain('case 1:');
    expect(join(a, 'late')).toEqual(first);
    const third = join(c, 'late');
    expect(third.company).not.toBe(first.company);
    expect(third.index).toBe(0);
  });

  it('has shared helpers once, and keeps apart what only has the same name', () => {
    const own = (n: number) =>
      `${spine}\n${wings}\nfloat skinBend(float x) { return x * ${String(n)}.0; }`;
    const make = (n: number) =>
      kindOf(coat(`kind-${String(n)}`, { head: own(n), normal: 'skinLight = skinBend(live.x);' }));
    const { company } = join(make(1), 'names');
    join(make(2), 'names');
    const { head } = company.shader;
    expect(head.match(/void skinSwim\(/g)).toHaveLength(1);
    expect(head.match(/vec3 skinMid;/g)).toHaveLength(1);
    expect(head).toMatch(/float skinBend\(float x\) \{ return x \* 1\.0; \}/);
    expect(head).toMatch(/float skinBend1\(float x\) \{ return x \* 2\.0; \}/);
    expect(head).toContain('skinLight = skinBend1(live.x);');
  });

  it('keeps kinds apart that tell the compiler something different', () => {
    const plain = join(kindOf(coat('plain')), 'orders');
    const thin = join(kindOf(coat('thin', { tone: '\n#undef DOUBLE_SIDED\n' })), 'orders');
    expect(thin.company).not.toBe(plain.company);
    expect(thin.company.shader.tone).toContain('\n#undef DOUBLE_SIDED\n');
    expect(plain.company.shader.tone).not.toContain('#');
  });
});

it('has two kinds in a herd use one shader, each with its own numbers', () => {
  const wear = (name: string, marks: number) => {
    const material = new MeshStandardMaterial();
    enliven(material, { ...coat(name, { fogScale: marks / 10 }), marks }, { value: 0 }, true);
    const shader = {
      uniforms: {},
      vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <fog_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <opaque_fragment>',
    } as unknown as WebGLProgramParametersWithUniforms;
    return { material, shader };
  };
  const all = [wear('one', 3), wear('two', 5)];
  for (const { material, shader } of all) material.onBeforeCompile(shader, null as never);
  const [one, two] = all;
  expect(one?.shader.vertexShader).toBe(two?.shader.vertexShader);
  expect(one?.shader.fragmentShader).toBe(two?.shader.fragmentShader);
  expect(one?.material.customProgramCacheKey()).toBe(two?.material.customProgramCacheKey());
  expect(all.map(({ shader }) => shader.uniforms['skinKind']?.value as number)).toEqual([0, 1]);
  expect(two?.shader.uniforms['skinHide']?.value).toMatchObject({ x: 5, y: 0.35, z: 0.5 });
});

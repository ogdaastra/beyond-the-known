import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import type {
  ColliderDesc,
  ColliderHandle,
  PhysicsService,
  RenderService,
  Vec3,
} from '../contracts';

const STONE = 0xbfa987;
const MASS = 0x56616a;
const MARK = 0xffe1b2;
const ACCENT = 0x80535d;

interface Block {
  center: Vec3;
  size: Vec3;
  color: number;
}

/** The front edge is at local Z=0, ascent toward -Z. */
function ramp(degrees: number) {
  const run = 8;
  const rise = run * Math.tan((degrees * Math.PI) / 180);
  const vertices = new Float32Array([
    -1.5,
    0,
    0,
    1.5,
    0,
    0,
    -1.5,
    0,
    -run,
    1.5,
    0,
    -run,
    -1.5,
    rise,
    -run,
    1.5,
    rise,
    -run,
  ]);
  const indices = new Uint32Array([
    0,
    1,
    4,
    4,
    1,
    5, // incline
    0,
    4,
    2,
    1,
    3,
    5, // sides
    2,
    4,
    3,
    3,
    4,
    5, // back
    0,
    2,
    1,
    1,
    2,
    3, // underside
  ]);
  return { kind: 'trimesh' as const, vertices, indices };
}

/** Pass the physics service at boot, or omit it for a visual-only preview. */
export function buildTestEnvironment(
  render: Pick<RenderService, 'scene' | 'add' | 'remove'>,
  physics?: Pick<PhysicsService, 'addCollider' | 'removeCollider'>,
) {
  const { background, fog } = render.scene;
  const root = new Group();
  root.name = 'test-environment';

  render.scene.background = new Color(0x1b2233);
  render.scene.fog ??= new FogExp2(0x1b2233, 0.0022);

  root.add(new HemisphereLight(0x86a7bb, 0x735849, 1.65));
  const sun = new DirectionalLight(0xffe1b2, 3.2);
  sun.position.set(48, 32, -100);
  root.add(sun);

  const handles: ColliderHandle[] = [];
  function register(desc: ColliderDesc): void {
    if (physics) handles.push(physics.addCollider(desc));
  }
  const blocks: Block[] = [];
  function block(name: string, center: Vec3, size: Vec3, color: number, terrain = false): void {
    blocks.push({ center, size, color });
    const [x, y, z] = size;
    register({
      position: center,
      group: terrain ? 'terrain' : 'static',
      userData: name,
      shape: { kind: 'box', halfExtents: [x / 2, y / 2, z / 2] },
    });
  }

  // The mock world has a flat spawn at (0, 0, 12) and water east of X=200.
  // Smaller boxes keep Rapier capsule contacts precise across the range.
  for (let z = -336; z <= 336; z += 28) {
    for (let x = -380; x < 400; x += 40) {
      if (x < 200) block('range', [x, -5.5, z], [40, 11, 28], STONE, true);
      else block('pool-floor', [x, -10.5, z], [40, 1, 28], 0x355a62, true);
    }
  }
  for (const z of [-20, 20]) block('pool-side', [220, -5, z], [40, 10, 0.5], MASS);
  block('pool-end', [240, -5, 0], [0.5, 10, 40], MASS);
  for (let i = 0; i < 40; i++) {
    const height = 10 - i * 0.25;
    block(
      'pool-stair',
      [200.25 + i * 0.5, -10 + height / 2, 12],
      [0.5, height, 3],
      i % 4 === 0 ? MARK : STONE,
    );
  }
  for (let x = 20; x <= 200; x += 20)
    block('distance-post', [x - 0.25, 1, 16], [0.5, 2, 0.5], x % 100 === 0 ? ACCENT : MASS);

  const surface = new Mesh(
    new PlaneGeometry(200, 700),
    new MeshStandardMaterial({
      color: 0x409b9c,
      roughness: 0.25,
      transparent: true,
      opacity: 0.62,
      side: DoubleSide,
      depthWrite: false,
    }),
  );
  surface.name = 'pool-surface';
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(300, 0, 0);
  root.add(surface);

  // A break in the tower remains visible at eye level. Metre bands start at its foot.
  block('west-pier', [-5, 22, -58], [6, 44, 8], MASS);
  block('east-pier', [4, 16, -58], [4, 32, 8], MASS);
  block('lintel', [0, 9, -58], [4, 2, 8], MASS);
  for (let y = 1; y <= 30; y += 1)
    block('metre-band', [3, y, -53.95], [y % 5 === 0 ? 2 : 0.75, 0.1, 0.1], MARK);
  block('distant-pier', [48, 48, -166], [16, 96, 16], MASS);
  block('distant-fin', [63, 32, -166], [8, 64, 16], MASS);

  // Three matched flights. A 32 cm controller should refuse the last one.
  for (const [lane, rise] of [0.15, 0.25, 0.5].entries()) {
    for (let i = 0; i < 10; i++) {
      const height = (i + 1) * rise;
      block(
        `step-${rise}`,
        [6 + 4 * lane, height / 2, 4 - i * 0.75],
        [3, height, 0.75],
        i % 2 === 0 ? MASS : ACCENT,
      );
    }
  }
  block('metre-cube', [-3, 0.5, 6], [1, 1, 1], ACCENT);
  block('eye-reference', [3, 0.9, 6], [0.5, 1.8, 0.5], MARK);

  // Flush paint marks, no physical lips. One-metre ticks on the approach and
  // a dashed centre line east to the water, batched with the range geometry.
  for (let z = 0; z <= 20; z++) {
    for (const x of [-2, 2]) {
      blocks.push({
        center: [x, 0.005, z],
        size: [z % 5 === 0 ? 1 : 0.35, 0.01, 0.06],
        color: MASS,
      });
    }
  }
  for (let x = 5; x < 200; x += 5) {
    blocks.push({ center: [x, 0.005, 12], size: [2.5, 0.01, 0.15], color: ACCENT });
  }
  const stone = new MeshStandardMaterial({ roughness: 0.86, flatShading: true });
  const batch = new InstancedMesh(new BoxGeometry(), stone, blocks.length);
  batch.name = 'range-blocks';
  const matrix = new Matrix4();
  const tint = new Color();
  blocks.forEach(({ center, size, color }, i) => {
    batch.setMatrixAt(i, matrix.makeScale(...size).setPosition(...center));
    batch.setColorAt(i, tint.setHex(color));
  });
  root.add(batch);

  const ramps: BufferGeometry[] = [];
  const rampMaterial = new MeshStandardMaterial({ color: MASS, flatShading: true });
  for (const [lane, angle] of [15, 30, 50].entries()) {
    const position: Vec3 = [-6 - lane * 4, 0, 4];
    const shape = ramp(angle);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(shape.vertices, 3));
    geometry.setIndex(new BufferAttribute(shape.indices, 1));
    ramps.push(geometry);
    const mesh = new Mesh(geometry, rampMaterial);
    mesh.name = `slope-${angle}`;
    mesh.position.set(...position);
    root.add(mesh);
    register({ position, shape, group: 'static', userData: mesh.name });
  }
  render.add(root);
  let disposed = false;
  return Object.assign(root, {
    dispose() {
      if (disposed) return;
      disposed = true;
      render.remove(root);
      render.scene.background = background;
      render.scene.fog = fog;
      for (const handle of handles) physics?.removeCollider(handle);
      batch.dispose();
      batch.geometry.dispose();
      stone.dispose();
      for (const geometry of ramps) geometry.dispose();
      rampMaterial.dispose();
      surface.geometry.dispose();
      surface.material.dispose();
      sun.dispose();
      root.clear();
    },
  });
}

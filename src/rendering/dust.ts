import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  Vector3,
  type Scene,
  type Texture,
} from 'three';

const GRAINS = 620;
/** Whole banks of it going by. They cover much of the picture, so there are few. */
const BANKS = 22;
/** Everything fills a box this wide and high round the eye, and wraps as that moves. */
const WIDE = 34;
const HIGH = 14;
const PALE = new Color(1.06, 0.92, 0.8);

/** Dust on the wind: grains that streak past and soft banks between them. One draw for all of it. */
export function createDust(scene: Scene) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  let seed = 1733;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const cells = new Float32Array((BANKS + GRAINS) * 4);
  for (let i = 0; i < cells.length; i++) cells[i] = roll();
  geometry.setAttribute('cell', new InstancedBufferAttribute(cells, 4));
  const travel = new Vector3();
  const way = new Vector3(1, 0, 0);
  const tint = new Color();
  const uniforms = {
    travel: { value: travel },
    way: { value: way },
    tint: { value: tint },
    amount: { value: 0 },
    /** Metres that a grain is drawn out by. It is a speck where the air stands still. */
    streak: { value: 0.1 },
    folds: { value: null as Texture | null },
  };
  const material = new ShaderMaterial({
    name: 'dust',
    uniforms,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 cell;
      uniform vec3 travel, way;
      uniform float amount, streak;
      varying vec3 local; // Across, along, and a number of its own.
      varying float strength, bank;
      void main() {
        bank = gl_InstanceID < ${BANKS} ? 1.0 : 0.0;
        vec3 box = vec3(${WIDE.toFixed(1)}, ${HIGH.toFixed(1)}, ${WIDE.toFixed(1)});
        vec3 at = mod(cell.xyz * box + travel * (0.8 + 0.4 * cell.w) - cameraPosition, box) - 0.5 * box;
        float range = length(at);
        strength = bank > 0.5
          ? 0.5 * amount * smoothstep(5.0, 9.0, range) * (1.0 - smoothstep(12.0, 16.5, length(at.xz)))
          : 0.95 * amount * smoothstep(0.7, 2.0, range) * (1.0 - smoothstep(8.0, 14.0, range));
        strength *= 1.0 - smoothstep(0.32, 0.5, abs(at.y) / box.y);
        if (strength < 0.004) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 eye = normalize(at);
        vec3 side = normalize(cross(way, eye) + vec3(1e-5));
        vec3 along = normalize(cross(eye, side));
        vec2 size = bank > 0.5
          ? vec2(1.5 + 1.2 * cell.w, 3.2 + 2.2 * cell.w)
          : vec2(0.004 + 0.0017 * range, max(0.004 + 0.0017 * range, streak * (0.6 + 0.8 * cell.w)));
        vec3 spot = at + side * position.x * size.x + along * position.y * size.y;
        local = vec3(position.xy, cell.w);
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * spot, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform sampler2D folds;
      varying vec3 local;
      varying float strength, bank;
      void main() {
        float edge = 1.0 - smoothstep(0.0, 1.0, length(local.xy));
        float body = edge;
        if (bank > 0.5) body = edge * edge
          * smoothstep(0.32, 0.72, texture2D(folds, local.xy * vec2(0.11, 0.21) + local.z * 7.0).b) * 1.5;
        gl_FragColor = vec4(tint, min(1.0, strength * body));
        #include <colorspace_fragment>
      }`,
  });
  material.allowOverride = false;
  const mesh = new Mesh(geometry, material);
  mesh.name = 'dust';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.layers.set(1);
  mesh.renderOrder = 4;
  scene.add(mesh);
  let fine = true;
  let sheltered = 0;
  return {
    setDetail(value: boolean) {
      fine = value;
    },
    setGrain(texture: Texture) {
      uniforms.folds.value = texture;
    },
    /** `amount` from 0 to 1, `wind` in metres a second. Under a roof none of it blows by. */
    update(dt: number, amount: number, wind: Vector3, colour: Color, roof: boolean) {
      sheltered += ((roof ? 1 : 0) - sheltered) * Math.min(1, dt * 3);
      const left = amount * (1 - sheltered);
      mesh.visible = left > 0.02;
      if (!mesh.visible) return;
      geometry.instanceCount = BANKS + Math.ceil(GRAINS * (fine ? 1 : 0.4));
      uniforms.amount.value = left;
      tint.copy(colour).multiply(PALE);
      for (const [axis, size] of [WIDE, HIGH, WIDE].entries())
        travel.setComponent(
          axis,
          // Every grain has a pace of its own in steps of a hundredth, so the round is a long one.
          (travel.getComponent(axis) + dt * wind.getComponent(axis)) % (size * 50),
        );
      const speed = wind.length();
      way.copy(wind).divideScalar(speed || 1);
      uniforms.streak.value = 0.012 + 0.026 * speed;
    },
    hide() {
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

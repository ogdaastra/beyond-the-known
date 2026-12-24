import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
  type Camera,
  type Scene,
} from 'three';

const DROPS = 1100;
const RINGS = 90;
/** Drops fill a box this wide and high around the eye, and wrap as it moves. */
const WIDE = 26;
const HIGH = 16;
const FALL = 13;
const RING_SECONDS = 0.42;
const PALE = new Color(0.62, 0.7, 0.78);

/** Height of whatever the rain lands on, or null where nothing is loaded. */
export type Landing = (x: number, z: number) => number | null;

function card() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** Falling streaks and the rings they leave. Two draws, whatever the weather. */
export function createRain(scene: Scene) {
  let seed = 991;
  const roll = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const drops = card();
  const cells = new Float32Array(DROPS * 4);
  for (let i = 0; i < cells.length; i++) cells[i] = roll();
  drops.setAttribute('cell', new InstancedBufferAttribute(cells, 4));
  const travel = new Vector3();
  const tint = new Color();
  const slant = new Vector3(0, -1, 0);
  const room = new Matrix4();
  const streaks = new ShaderMaterial({
    uniforms: {
      travel: { value: travel },
      slant: { value: slant },
      tint: { value: tint },
      amount: { value: 0 },
      /** Under a roof the nearest drops are the ones beyond its edge. */
      clear: { value: 0.7 },
      /** Turns a point in the world into one in a room with its walls at 1, where nothing falls. */
      room: { value: room },
      roofed: { value: 0 },
    },
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 cell;
      uniform vec3 travel, slant;
      uniform float amount, clear, roofed;
      uniform mat4 room;
      varying vec2 local;
      varying float strength;
      void main() {
        vec3 box = vec3(${WIDE.toFixed(1)}, ${HIGH.toFixed(1)}, ${WIDE.toFixed(1)});
        vec3 at = mod(cell.xyz * box + travel * (0.86 + 0.28 * cell.w) - cameraPosition, box) - 0.5 * box;
        float range = length(at.xz);
        strength = amount * smoothstep(clear, clear + 1.6, range) * (1.0 - smoothstep(8.5, 12.8, range));
        vec3 walls = abs((room * vec4(at + cameraPosition, 1.0)).xyz);
        if (roofed > 0.5 && max(walls.x, max(walls.y, walls.z)) < 1.0) strength = 0.0;
        if (strength < 0.01) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec3 eye = normalize(at);
        vec3 side = normalize(cross(slant, eye) + vec3(1e-5));
        float length2 = 0.34 + 0.22 * cell.w;
        float width = 0.0045 + 0.0016 * range;
        vec3 spot = at + slant * position.y * length2 + side * position.x * width;
        local = position.xy;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * spot, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec2 local;
      varying float strength;
      void main() {
        float across = 1.0 - local.x * local.x;
        float along = (1.0 - local.y * local.y) * (0.55 - 0.45 * local.y);
        gl_FragColor = vec4(tint, strength * across * along);
        #include <colorspace_fragment>
      }`,
  });
  streaks.allowOverride = false;
  const falling = new Mesh(drops, streaks);
  falling.name = 'rain';

  const splash = card();
  const spots = new Float32Array(RINGS * 4);
  for (let i = 0; i < RINGS; i++) spots[i * 4 + 3] = -roll() * RING_SECONDS;
  const spotData = new InstancedBufferAttribute(spots, 4);
  splash.setAttribute('spot', spotData);
  const ringMaterial = new ShaderMaterial({
    uniforms: { tint: { value: tint }, amount: { value: 0 }, seconds: { value: 0 } },
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 spot;
      uniform float seconds;
      varying vec2 local;
      varying float age;
      void main() {
        age = (seconds - spot.w) / ${RING_SECONDS.toFixed(2)};
        if (age < 0.0 || age > 1.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        float radius = 0.02 + 0.11 * sqrt(age);
        vec3 at = spot.xyz + vec3(position.x * radius, 0.0, position.y * radius);
        local = position.xy;
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float amount;
      varying vec2 local;
      varying float age;
      void main() {
        float r = length(local);
        float ring = smoothstep(0.5, 0.82, r) * (1.0 - smoothstep(0.82, 1.0, r));
        gl_FragColor = vec4(tint, ring * (1.0 - age) * amount * 0.85);
        #include <colorspace_fragment>
      }`,
  });
  ringMaterial.allowOverride = false;
  const rings = new Mesh(splash, ringMaterial);
  rings.name = 'rain-rings';
  for (const mesh of [falling, rings]) {
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.layers.set(1);
    // After the water, which would otherwise be drawn over the rings on it.
    mesh.renderOrder = 4;
    scene.add(mesh);
  }
  let scale = 1;
  let next = 0;
  let owed = 0;
  let sheltered = 0;
  return {
    setDetail(fine: boolean) {
      scale = fine ? 1 : 0.42;
    },
    /** A room so long that some of the rain would otherwise fall at the far end of it. */
    setRoom(frame: Matrix4 | null) {
      if (frame) room.copy(frame);
      const { roofed } = streaks.uniforms;
      if (roofed) roofed.value = frame ? 1 : 0;
    },
    /**
     * `amount` from 0 to 1. `roof` is whether something overhead keeps the rain off the player.
     */
    update(
      dt: number,
      camera: Camera,
      amount: number,
      wind: readonly [x: number, z: number],
      colour: Color,
      roof: boolean,
      ground: Landing,
    ) {
      falling.visible = rings.visible = amount > 0.02;
      if (!falling.visible) return;
      const count = Math.ceil(DROPS * scale * (0.35 + 0.65 * amount));
      drops.instanceCount = count;
      tint.copy(colour).lerp(PALE, 0.35);
      slant.set(wind[0], -FALL, wind[1]);
      travel.x = (travel.x + dt * slant.x) % (WIDE * 50);
      travel.y = (travel.y + dt * slant.y) % (HIGH * 50);
      travel.z = (travel.z + dt * slant.z) % (WIDE * 50);
      slant.normalize();
      const strength = 0.45 + 0.55 * amount;
      sheltered += ((roof ? 1 : 0) - sheltered) * Math.min(1, dt * 5);
      const { uniforms } = streaks;
      if (uniforms['amount']) uniforms['amount'].value = strength * Math.min(1, amount * 4);
      if (uniforms['clear'])
        uniforms['clear'].value = 0.7 + (uniforms['roofed']?.value ? 1.6 : 6.3) * sheltered;
      const seconds = ringMaterial.uniforms['seconds'];
      if (!seconds || typeof seconds.value !== 'number') return;
      seconds.value += dt;
      if (ringMaterial.uniforms['amount'])
        ringMaterial.uniforms['amount'].value = strength * (1 - sheltered);
      if (roof) return;
      owed = Math.min(12, owed + (dt * RINGS * scale * amount) / RING_SECONDS);
      for (; owed >= 1; owed--) {
        // Closer in more often, where a ring can be seen.
        const range = 1.1 + 8 * roll() ** 1.4;
        const angle = roll() * Math.PI * 2;
        const x = camera.position.x + Math.cos(angle) * range;
        const z = camera.position.z + Math.sin(angle) * range;
        const y = ground(x, z);
        if (y === null) continue;
        spots.set([x, y + 0.02, z, seconds.value], next * 4);
        next = (next + 1) % RINGS;
        spotData.needsUpdate = true;
      }
    },
    hide() {
      falling.visible = rings.visible = false;
    },
    dispose() {
      for (const mesh of [falling, rings]) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}

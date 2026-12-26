import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  MathUtils,
  Matrix4,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  Vector3,
  type Scene,
} from 'three';
import type { LocalWeather, QualityPreset, SeaLamp, SeaRoom } from '../contracts';
import type { createSeaLight } from './sea-light';
import { seaWater } from './sea-optics';

/** Side of the cube of water round the eye that is kept full. */
const BOX = 24;
const MANY = 9000;
const COUNTS: Readonly<Record<QualityPreset, number>> = { low: 1100, medium: 4500, high: MANY };
const ROOMS = 8;

/** Metres a second at which dust, flakes and living specks go down. */
const SINK = [0.018, 0.085, -0.012] as const;
/** How much of that is left at a depth, how much of it is ash, and how much of it shines. */
function natureOf(depth: number): readonly [falls: number, ash: number, alight: number] {
  const over = (from: number, to: number) => MathUtils.smoothstep(depth, from, to);
  const [pale, wood, kiln, still] = [
    over(330, 350),
    over(436, 460),
    over(560, 585),
    over(666, 684),
  ];
  return [
    1 + 1.4 * pale * (1 - wood) - 0.94 * still,
    kiln * (1 - still),
    1 - 0.7 * pale + 0.7 * wood - 0.75 * kiln - 0.17 * still,
  ];
}

/**
 * How much hangs in one part of the cube, from 0.1 to 1: in loose banks and strands, with nearly
 * clear water between them. It meets itself at the sides of the cube, so that no edge ever shows.
 */
export function thickness(x: number, y: number, z: number): number {
  const turn = (2 * Math.PI) / BOX;
  const [a, b, c] = [x * turn, y * turn, z * turn];
  // Bent by one another, or the banks would stand in rows.
  const p = a + 0.9 * Math.sin(2 * b + c);
  const q = b + 0.8 * Math.sin(c - 2 * a + 1.3);
  const r = c + 0.9 * Math.sin(a + b + 4.1);
  const banks = Math.sin(2 * p + r) + Math.sin(3 * q - p + 2) + Math.sin(2 * r - q + 5);
  return 0.1 + 0.9 * MathUtils.smoothstep(banks, -0.9, 1.7);
}

/**
 * The sea is never empty. Dust, flakes that fall from above and small living specks drift round
 * the eye, brighten where sunlight or a lamp crosses them, and glow a little on their own in the
 * dark. Nothing is moved by the processor.
 */
export function createSeaDrift(scene: Scene, light: ReturnType<typeof createSeaLight>) {
  const place = new Float32Array(MANY * 3);
  const nature = new Float32Array(MANY * 3);
  let seed = 977;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < MANY; i++) {
    let x: number, y: number, z: number;
    do [x, y, z] = [random() * BOX, random() * BOX, random() * BOX];
    while (random() > thickness(x, y, z));
    place.set([x, y, z], i * 3);
    const kind = random();
    // 0 is dust, 1 is a falling flake and 2 is alive.
    const what = kind < 0.74 ? 0 : kind < 0.86 ? 1 : 2;
    nature[i * 3] = what;
    nature[i * 3 + 1] = (what === 1 ? 0.018 : 0.0095) * (0.5 + random() ** 3 * 2.4);
    nature[i * 3 + 2] = random();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(place, 3));
  geometry.setAttribute('nature', new BufferAttribute(nature, 3));
  const rooms = Array.from({ length: ROOMS }, () => new Matrix4());
  const uniforms = {
    ...light.uniforms,
    drift: { value: new Vector3() },
    /** Metres that dust, flakes and living specks have sunk so far. */
    sunk: { value: new Vector3() },
    /** What of the depth's own there is in it: ash, and life that lights up by itself. */
    ash: { value: 0 },
    alight: { value: 1 },
    tall: { value: 540 },
    clearing: { value: 0.45 },
    stir: { value: 0 },
    rooms: { value: rooms },
    roomCount: { value: 0 },
    /** The one that goes about with whoever is in it. */
    cabin: { value: new Matrix4() },
    cabined: { value: 0 },
  };
  const material = new ShaderMaterial({
    name: 'sea-drift',
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    // Premultiplied, so that one drawing holds pale dust and points of light.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      attribute vec3 nature; // Kind, size in metres, and a number of its own.
      uniform vec3 drift, sunk;
      uniform float tall, clearing, stir, seaTime, seaEyeDepth, ash, alight;
      uniform mat4 rooms[${ROOMS}]; // From the world to a box of half size one.
      uniform int roomCount;
      uniform mat4 cabin;
      uniform float cabined;
      varying vec4 colour;
      varying vec2 shape;
      ${seaWater}
      void main() {
        bool flake = nature.x > 0.5 && nature.x < 1.5;
        bool alive = nature.x > 1.5;
        float own = nature.z * 6.2831853;
        // Flakes fall, dust hangs, and what is alive goes its own way in small jerks.
        vec3 going = drift;
        going.y -= flake ? sunk.y : alive ? sunk.z : sunk.x;
        vec3 wander = vec3(sin(seaTime * 0.31 + own), 0.7 * sin(seaTime * 0.23 + own * 3.0), cos(seaTime * 0.27 + own * 2.0)) * 0.34;
        if (alive) wander += 0.13 * vec3(sin(seaTime * 1.9 + own * 5.0), sin(seaTime * 2.3 + own), cos(seaTime * 1.7 + own * 4.0));
        vec3 offset = mod(position + going + wander - cameraPosition, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        vec3 at = cameraPosition + offset;
        float far = length(offset);
        float under = cameraPosition.y + seaEyeDepth - at.y;
        float seen = smoothstep(clearing, clearing * 2.4, far) * (1.0 - smoothstep(${(BOX * 0.3).toFixed(1)}, ${(BOX * 0.5).toFixed(1)}, far))
          * smoothstep(0.02, 0.35, under);
        if (cabined > 0.5) {
          vec3 inside = abs((cabin * vec4(at, 1.0)).xyz);
          if (max(inside.x, max(inside.y, inside.z)) < 1.0) seen = 0.0;
        }
        for (int i = 0; i < ${ROOMS}; i++) {
          if (i >= roomCount) break;
          vec3 inside = abs((rooms[i] * vec4(at, 1.0)).xyz);
          if (max(inside.x, max(inside.y, inside.z)) < 1.0) seen = 0.0;
        }
        colour = vec4(0.0);
        shape = vec2(flake ? 1.0 : 0.0, own);
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        if (seen <= 0.002) return;
        vec4 view = viewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        float size = nature.y * projectionMatrix[1][1] * tall / max(0.2, -view.z);
        // Nothing is drawn smaller than a pixel. It is drawn fainter.
        float drawn = clamp(size * (flake ? 1.0 : 1.7), 2.0, 34.0);
        float thin = min(1.0, size * 1.7 / drawn);
        gl_PointSize = drawn;

        float hour = seaHour(under);
        vec3 hue = seaHue(under);
        float curtain = seaCurtainAt(at, max(0.0, under), seaTime, 2.8) * seaDirect * exp(-0.04 * under);
        vec3 left = exp(-seaEyeLoss * far);
        vec3 stain = mix(vec3(1.0), seaStain.rgb, seaStain.a);
        vec3 lit = hue * hour * 1.25 + stain * vec3(0.36, 0.44, 0.40) * seaSun * exp(-0.075 * under);
        lit += vec3(0.42, 0.72, 0.64) * curtain;
        float roomed = seaRoomed(under);
        // In the rooms it catches whatever shines there: crystal, a wave going by, or fire.
        vec3 wave = vec3(0.0);
        if (roomed > 0.0) {
          wave = seaWaves(at, under);
          lit += roomed * (0.35 * seaGlowOn(at, vec3(0.0), 1.0) + 0.5 * wave);
        }
        // A lamp shows the dust in its beam, and nothing else in the dark.
        float beam = 0.0;
        if (seaLampPower > 0.0) {
          vec3 to = at - seaLampAt.xyz;
          float way = length(to);
          float cone = smoothstep(seaLampAlong.w, mix(seaLampAlong.w, 1.0, 0.45), dot(to / max(0.01, way), seaLampAlong.xyz));
          float reach = 1.0 - smoothstep(0.35 * seaLampAt.w, seaLampAt.w, way);
          beam = 2.2 * seaLampPower * cone * reach * smoothstep(0.3, 1.4, way) / (1.0 + 0.045 * way * way);
          lit += vec3(1.0, 0.97, 0.86) * beam * (1.0 - 0.75 * hour * exp(-0.09 * under));
        }
        float alpha = seen * thin * (flake ? 0.8 : 0.7) * (0.4 + 0.6 * min(1.0, dot(lit, vec3(0.4))));
        alpha = min(1.0, alpha * (1.0 + 0.9 * seaStain.a));
        colour = vec4(lit * left * alpha, alpha * left.g);
        if (alive) {
          // Its own light: slow and faint, until something swims through it.
          float dark = 1.0 - clamp(1.6 * hour * exp(-0.075 * under), 0.0, 1.0);
          float pulse = pow(0.5 + 0.5 * sin(seaTime * (0.5 + nature.z) + own * 7.0), 6.0);
          float roused = stir * (1.0 - smoothstep(1.5, 5.5, far)) * (0.4 + 0.6 * fract(nature.z * 37.0));
          vec3 own_ = mix(vec3(0.16, 0.95, 0.82), vec3(0.30, 0.55, 1.0), step(0.6, fract(nature.z * 13.0)));
          float glow = dark * (alight * (0.10 + 0.5 * pulse) + (0.25 + 1.25 * alight) * roused) * seen;
          // An ember has gone out or it has not. Life in the second room answers the waves.
          own_ = mix(own_, vec3(1.0, 0.42, 0.10), ash);
          if (roomed > 0.0) glow += 1.6 * roomed * alight * seen * dot(wave, vec3(0.5));
          colour.rgb += own_ * glow * left * min(1.0, 0.35 + thin);
          gl_PointSize = drawn * (1.0 + 1.4 * min(1.0, glow));
        }
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 colour;
      varying vec2 shape;
      void main() {
        vec2 at = gl_PointCoord * 2.0 - 1.0;
        float r = length(at);
        if (shape.x > 0.5) {
          // A flake is a torn scrap, not a disc.
          float a = atan(at.y, at.x);
          r *= 1.12 + 0.24 * sin(a * 2.0 + shape.y) + 0.13 * sin(a * 5.0 - shape.y * 2.0);
        }
        gl_FragColor = colour * (1.0 - smoothstep(0.12, 1.0, r));
      }`,
  });
  material.allowOverride = false;
  const points = new Points(geometry, material);
  points.name = 'sea-drift';
  points.frustumCulled = false;
  points.visible = false;
  points.layers.set(1);
  // After the surface, which is as transparent as they are.
  points.renderOrder = 2;
  scene.add(points);
  const before = new Vector3();
  const half = new Vector3();
  let known = false;
  const box = new Matrix4();
  return {
    uniforms,
    setQuality(preset: QualityPreset) {
      geometry.setDrawRange(0, COUNTS[preset]);
    },
    setCabin(frame: Matrix4 | null) {
      uniforms.cabined.value = frame ? 1 : 0;
      if (frame) uniforms.cabin.value.copy(frame);
    },
    setLamp(lamp: SeaLamp | null) {
      uniforms.seaLampPower.value = lamp ? lamp.power : 0;
      if (!lamp) return;
      const [x, y, z] = lamp.position;
      uniforms.seaLampAt.value.set(x, y, z, lamp.metres);
      const [dx, dy, dz] = lamp.direction;
      uniforms.seaLampAlong.value.set(dx, dy, dz, Math.cos(lamp.angle));
    },
    /** Only the nearest few matter: nothing drifts further away than half the cube. */
    setRooms(next: readonly SeaRoom[], eye: Vector3) {
      const near = next
        .map((room) => ({
          room,
          far: Math.hypot(room.at[0] - eye.x, room.at[1] - eye.y, room.at[2] - eye.z),
        }))
        .filter(({ room, far }) => far < BOX * 0.9 + Math.hypot(...room.half))
        .sort((a, b) => a.far - b.far)
        .slice(0, ROOMS);
      near.forEach(({ room }, i) => {
        box
          .makeRotationY(room.turn)
          .setPosition(...room.at)
          .scale(half.fromArray(room.half));
        rooms[i]?.copy(box).invert();
      });
      uniforms.roomCount.value = near.length;
    },
    /** `clearing` is how near anything may come, in metres. `tall` is the height of the picture. */
    update(
      eye: Vector3,
      dt: number,
      tall: number,
      clearing: number,
      still: boolean,
      weather?: LocalWeather,
    ) {
      points.visible = light.uniforms.seaEyeDepth.value > 0;
      uniforms.tall.value = tall / 2;
      uniforms.clearing.value = clearing;
      if (dt <= 0) return;
      const speed = known ? Math.min(8, before.distanceTo(eye) / dt) : 0;
      before.copy(eye);
      known = true;
      // Something swimming through it wakes what is alive in it, and so does a long wave.
      const [fx, fy, fz] = weather?.flow ?? [0, 0, 0];
      const waves =
        0.8 * (weather?.swell ?? 0) * MathUtils.smoothstep(Math.hypot(fx, fz), 0.12, 0.5);
      uniforms.stir.value = MathUtils.damp(
        uniforms.stir.value,
        Math.max(waves, MathUtils.smoothstep(speed, 0.4, 3.4)),
        speed > 1 ? 3 : 0.8,
        dt,
      );
      const pace = still ? 0.25 : 1;
      const { drift, sunk } = uniforms;
      // Water that is heated from below carries everything up with it, and the lowest hangs still.
      const [falls, warm, alight] = natureOf(light.uniforms.seaEyeDepth.value);
      uniforms.ash.value = warm;
      uniforms.alight.value = alight;
      // Red dust from the air comes down in it, and warm water off the floor of a lake goes up.
      const settling = 0.2 * (weather?.silt ?? 0) - 0.12 * (weather?.breath ?? 0);
      for (const [axis, speed] of SINK.entries())
        sunk.value.setComponent(
          axis,
          (sunk.value.getComponent(axis) + dt * (falls * speed - 0.16 * warm + settling) + BOX) %
            BOX,
        );
      // It goes wherever the water does, like whoever is swimming in it.
      drift.value.x = (drift.value.x + dt * (0.11 * pace + fx) + BOX) % BOX;
      drift.value.y = (drift.value.y + dt * fy + BOX) % BOX;
      drift.value.z = (drift.value.z + dt * (fz - 0.07 * pace) + BOX) % BOX;
    },
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

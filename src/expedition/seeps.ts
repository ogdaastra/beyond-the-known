import {
  BufferAttribute,
  BufferGeometry,
  Points,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import { bubbleGlass } from './bubbles';

const CELL = 19;
/** Cells each way from the one the diver is in. */
const REACH = 3;
const MOST = 26;
const EACH = 34;

/** Three numbers between 0 and 1 that belong to one square of the bed for good. */
function lot(x: number, z: number): readonly [number, number, number, number] {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ 0x5bd1e995;
  const next = () => {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
  return [next(), next(), next(), next()];
}

/**
 * Cold gas that leaks out of the bed here and there, in thin strings of bubbles that lead the eye
 * up to the light. Where they stand never changes. The graphics card moves them.
 */
export class Seeps implements GameSystem {
  readonly id = 'seeps';
  readonly order = SYSTEM_ORDER.world + 6;
  private services: GameServices | null = null;
  private points: Points<BufferGeometry, ShaderMaterial> | null = null;
  private readonly foot = new BufferAttribute(new Float32Array(MOST * EACH * 4), 4);
  private readonly own = new BufferAttribute(new Float32Array(MOST * EACH * 3), 3);
  private readonly time = { value: 0 };
  private readonly tall = { value: 540 };
  private lookIn = 0;
  private last = '';

  constructor(private readonly still: () => boolean) {}

  init(services: GameServices): void {
    this.services = services;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(MOST * EACH * 3), 3));
    geometry.setAttribute('foot', this.foot);
    geometry.setAttribute('own', this.own);
    geometry.setDrawRange(0, 0);
    const material = new ShaderMaterial({
      name: 'seeps',
      transparent: true,
      depthWrite: false,
      fog: true,
      toneMapped: false,
      uniforms: { ...UniformsUtils.clone(UniformsLib.fog), time: this.time, tall: this.tall },
      vertexShader: /* glsl */ `
        attribute vec4 foot; // Where it leaves the bed, and how far it climbs.
        attribute vec3 own; // Its place in the string, its size and a number of its own.
        uniform float time, tall, fogDensity;
        varying vec4 bubble;
        void main() {
          float speed = 0.34 + own.y * 9.0;
          float t = fract(own.x + time * speed / foot.w);
          float climbed = t * foot.w;
          // Every so often a string runs dry for a while.
          float gust = sin(time * 0.31 - climbed * 0.5 + foot.x) + sin(time * 0.173 + foot.z);
          float wide = 0.05 + 0.055 * climbed;
          float a = own.z * 6.2831853 + climbed * 2.1 + time * 0.7;
          vec3 at = foot.xyz + vec3(cos(a) * wide * own.z, climbed, sin(a * 1.13) * wide * fract(own.z * 7.0));
          at.xz += 0.12 * climbed * vec2(sin(time * 0.11 + foot.x), cos(time * 0.13 + foot.z)) * 0.5;
          vec4 view = viewMatrix * vec4(at, 1.0);
          float away = max(0.05, -view.z);
          gl_Position = projectionMatrix * view;
          // Gas swells as the weight of water comes off it.
          float size = own.y * (1.0 + 0.06 * climbed);
          float drawn = 2.0 * size * projectionMatrix[1][1] * tall / away;
          gl_PointSize = clamp(drawn, 1.5, 200.0);
          float shown = smoothstep(0.0, 0.04, t) * (1.0 - smoothstep(0.97, 1.0, t)) * smoothstep(-0.9, -0.2, gust);
          bubble = vec4(shown * min(1.0, drawn / 1.5 + 0.25), smoothstep(0.007, 0.03, size), own.z * 40.0 + time * 8.0,
            exp(-fogDensity * fogDensity * away * away) * smoothstep(0.2, 0.7, away));
          if (bubble.x * bubble.w < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: bubbleGlass,
    });
    this.points = new Points(geometry, material);
    this.points.name = 'seeps';
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 3;
    this.points.onBeforeRender = (renderer) => {
      this.tall.value = (renderer.getRenderTarget() ?? renderer.domElement).height / 2;
    };
    services.render.add(this.points, 'effects');
  }

  update(dt: number): void {
    const { services, points } = this;
    if (!services || !points || services.clock.paused) return;
    this.time.value = (this.time.value + dt * (this.still() ? 0.4 : 1)) % 3600;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = 0.7;
    this.find(services, points);
  }

  /** Ground arrives in tiles, so look again now and then even when nobody has moved. */
  private find({ render, world, physics }: GameServices, points: Points): void {
    const { x, z } = render.camera.position;
    const cx = Math.round(x / CELL);
    const cz = Math.round(z / CELL);
    const found: { far: number; at: [number, number, number, number]; own: number }[] = [];
    for (let i = -REACH; i <= REACH; i++) {
      for (let j = -REACH; j <= REACH; j++) {
        const [chance, dx, dz, own] = lot(cx + i, cz + j);
        if (chance > 0.42) continue;
        const px = (cx + i + (dx - 0.5) * 0.8) * CELL;
        const pz = (cz + j + (dz - 0.5) * 0.8) * CELL;
        const bed = world.heightAt(px, pz);
        if (bed === null) continue;
        const surface = world.sampleWater([px, bed + 0.3, pz], true).surfaceY;
        if (surface === null || surface - bed < 2.6) continue;
        found.push({ far: Math.hypot(px - x, pz - z), at: [px, bed, pz, surface - bed], own });
      }
    }
    found.sort((a, b) => a.far - b.far).splice(MOST);
    const key = found.map(({ at }) => at.map((v) => v.toFixed(1)).join()).join(';');
    points.visible = found.length > 0;
    if (key === this.last) return;
    this.last = key;
    found.forEach(({ at: [px, bed, pz, tall], own }, i) => {
      // Rock and wreckage overhead ends the string.
      const over = physics.raycast([px, bed + 0.25, pz], [0, 1, 0], tall, ['static', 'terrain']);
      const climb = Math.max(0.6, over ? over.distance + 0.2 : tall - 0.03);
      for (let n = 0; n < EACH; n++) {
        const k = i * EACH + n;
        const size = ((n * 0.618 + own) % 1) ** 3;
        this.foot.setXYZW(k, px, bed, pz, climb);
        this.own.setXYZ(
          k,
          (n + ((own * 31 + n * 0.37) % 1) * 0.8) / EACH,
          0.004 + size * 0.022,
          (n * 0.7548 + own) % 1,
        );
      }
    });
    points.geometry.setDrawRange(0, found.length * EACH);
    this.foot.needsUpdate = this.own.needsUpdate = true;
  }

  dispose(): void {
    if (!this.points) return;
    this.services?.render.remove(this.points);
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points = null;
  }
}

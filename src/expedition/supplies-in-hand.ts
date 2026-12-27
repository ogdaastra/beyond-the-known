import {
  DoubleSide,
  Group,
  Mesh,
  Quaternion,
  Vector3,
  Vector4,
  type BufferGeometry,
  type MeshLambertMaterial,
  type Object3D,
} from 'three';
import type { Handled, HandledSupplies, ItemId, Used } from '../contracts';
import { finished, skin, speck } from './held-tool';
import type { InHandReply } from './in-hand.worker';
import { unpack } from './packed';
import { drawInHand, isSupply, unitOf, type SupplyName } from './printed/in-hand';

const { atan, max, min } = Math;
const clamp = (n: number, low = 0, high = 1) => max(low, min(high, n));

/** Bowls and cups: how wide they are inside, how high it stands in them, and how far that sinks. */
const bowls: Partial<
  Record<SupplyName, { wide: number; high: number; rim: number; deep: number }>
> = {
  itm_amber_tea: { wide: 2.66, high: 4.95, rim: 5.8, deep: 4.2 },
  itm_reef_broth: { wide: 4.1, high: 2.8, rim: 3.5, deep: 2 },
  itm_garden_stew: { wide: 3.6, high: 3.6, rim: 4.4, deep: 2.6 },
};

/** Points spread evenly through what is in a bottle, to know how high so much of it stands. */
function spread(shape: BufferGeometry): readonly Vector3[] {
  shape.computeBoundingBox();
  const box = shape.boundingBox;
  if (!box) return [];
  // It is round and stands up, so a disc at each height will do.
  const out: Vector3[] = [];
  const wide = box.max.x;
  for (let i = 0; i < 180; i++) {
    const r = wide * Math.sqrt((i * 0.754877) % 1);
    const a = i * 2.39996;
    const y = box.min.y + (box.max.y - box.min.y) * ((i * 0.56984) % 1);
    out.push(new Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
  }
  return out;
}

/** A supply that somebody has in their hand, with what is left of it. */
class Supply implements Handled {
  readonly root = new Group();
  private readonly parts = new Map<string, Group>();
  private readonly turn = new Quaternion();
  private readonly up = new Vector3();
  private readonly slosh = new Vector3();
  private readonly rush = new Vector3();
  private readonly heights: number[] = [];
  private points: readonly Vector3[] = [];

  constructor(
    readonly name: SupplyName,
    private readonly made: Materials,
  ) {
    this.root.name = `in-hand-${name}`;
  }

  get ready(): boolean {
    return this.parts.size > 0;
  }

  fill(part: string, solid: BufferGeometry, clear: BufferGeometry | null): void {
    const group = new Group();
    group.name = part;
    const { made } = this;
    // What is in a glass can be seen to sink. What is in a bowl goes down as one.
    const runs = part === 'fill' && !bowls[this.name];
    if (solid.index?.count) group.add(new Mesh(solid, runs ? made.fluid : made.solid));
    if (clear) group.add(new Mesh(clear, made.clear));
    if (runs) this.points = spread(solid);
    this.parts.set(part, group);
    this.root.add(group);
  }

  show(state: Used, dt: number, up: Vector3): void {
    const { parts, root } = this;
    const on = (part: string, seen: boolean) => {
      const group = parts.get(part);
      if (group) group.visible = seen;
    };
    on('bar', state.bites === 0);
    on('bitten', state.bites === 1);
    on('eaten', state.bites === 2);
    on('cap', !state.open);
    on('lid', state.sealed);
    on('pad', state.whole);
    on('fill', state.left > 0.01 && !(state.sealed && bowls[this.name]));
    on('body', this.name !== 'itm_suit_patch');
    this.made.glow.value = 1 + 1.6 * state.warm;
    const fill = parts.get('fill');
    if (!fill?.visible) return;
    root.getWorldQuaternion(this.turn).invert();
    // Straight up, as the thing itself has it, and a little late, as anything that runs is.
    this.up.copy(up).applyQuaternion(this.turn);
    const { slosh, rush } = this;
    const step = min(dt, 0.05);
    rush.addScaledVector(this.up, 190 * step).addScaledVector(slosh, -190 * step);
    rush.multiplyScalar(Math.exp(-5.5 * step));
    slosh.addScaledVector(rush, step);
    if (slosh.distanceTo(this.up) > 0.6 || dt <= 0) {
      slosh.copy(this.up);
      rush.set(0, 0, 0);
    }
    this.up.copy(slosh).normalize();
    if (bowls[this.name]) this.lower(fill, state.left);
    else this.sink(state.left);
  }

  /** As much of it as is left stands level, however the bottle is held. */
  private sink(left: number): void {
    const { heights, points, made, up } = this;
    for (const [i, point] of points.entries()) heights[i] = point.dot(up);
    heights.sort((a, b) => a - b);
    const at = heights[Math.floor(clamp(left) * (points.length - 1))] ?? 0;
    made.level.value.set(up.x, up.y, up.z, at);
  }
  private lower(fill: Object3D, left: number): void {
    const bowl = bowls[this.name];
    if (!bowl) return;
    const unit = unitOf(this.name);
    const down = bowl.deep * (1 - left);
    // It never stands over the rim, or it would be on their knees.
    const most = atan((bowl.rim - bowl.high + down * 0.9 + 0.1) / bowl.wide);
    const tilt = this.up.angleTo(Y);
    this.turn.setFromUnitVectors(Y, this.up);
    if (tilt > most) this.turn.slerp(FLAT, 1 - most / tilt);
    const wide = 1 - 0.3 * (1 - left);
    fill.scale.set(wide, 1, wide);
    fill.quaternion.copy(this.turn);
    fill.position.set(0, (bowl.high - down) * unit, 0);
    fill.position.sub(PIVOT.set(0, bowl.high * unit, 0).applyQuaternion(this.turn));
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((child) => {
      if (child instanceof Mesh) (child as Mesh).geometry.dispose();
    });
  }
}
const Y = new Vector3(0, 1, 0);
const FLAT = new Quaternion();
const PIVOT = new Vector3();

/** What all of them are made of. */
class Materials {
  readonly glow = { value: 1 };
  /** Nothing of what runs is above this plane: a direction, and how far along it. */
  readonly level = { value: new Vector4(0, 1, 0, 1) };
  readonly solid = this.lit(skin(false));
  readonly clear = skin(true);
  readonly fluid = this.wet(skin(false));

  /** What glows in it can come up. */
  private lit(material: MeshLambertMaterial): MeshLambertMaterial {
    const { glow } = this;
    material.onBeforeCompile = (shader, renderer) => {
      finished(shader, renderer);
      shader.uniforms['warmth'] = glow;
      shader.fragmentShader =
        'uniform float warmth;\n' +
        shader.fragmentShader.replace('toolTint * toolKind.z', 'toolTint * toolKind.z * warmth');
    };
    material.customProgramCacheKey = () => 'supply-in-hand';
    return material;
  }

  /** Cut off level at the top. Whoever looks in from above sees the far side of it as its surface. */
  private wet(material: MeshLambertMaterial): MeshLambertMaterial {
    const { level } = this;
    material.side = DoubleSide;
    material.onBeforeCompile = (shader, renderer) => {
      finished(shader, renderer);
      shader.uniforms['level'] = level;
      shader.vertexShader =
        'uniform vec4 level; varying vec3 levelWay;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n levelWay = normalMatrix * level.xyz;',
        );
      shader.fragmentShader =
        'uniform vec4 level; varying vec3 levelWay;\n' +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            'if (dot(toolAt, level.xyz) > level.w) discard;\n#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.95, 1.0), 0.4);',
          )
          .replace(
            '#include <normal_fragment_maps>',
            '#include <normal_fragment_maps>\n if (!gl_FrontFacing) normal = normalize(levelWay);',
          );
    };
    material.customProgramCacheKey = () => 'supply-that-runs';
    return material;
  }

  get all(): readonly MeshLambertMaterial[] {
    return [this.solid, this.clear, this.fluid];
  }
}

/**
 * Whatever they eat, drink, breathe or put on a wound, as it looks in their hand. Each is drawn
 * beside the game once somebody has one with them, or at first use where there is no other thread.
 */
export class SuppliesInHand implements HandledSupplies {
  private readonly made = new Materials();
  private readonly things = new Map<SupplyName, Supply>();
  private readonly speck = speck();
  private worker: Worker | null = null;
  /** Never seen. With it in the scene, what they are made of is ready before one is picked up. */
  readonly sample = new Group();

  constructor() {
    for (const material of this.made.all) this.sample.add(new Mesh(this.speck, material));
    for (const child of this.sample.children) child.visible = false;
  }

  /** Have it drawn by the time that they want it. */
  expect(item: string): void {
    if (!isSupply(item) || this.things.has(item)) return;
    this.things.set(item, new Supply(item, this.made));
    if (typeof Worker === 'undefined') return;
    if (!this.worker) {
      const worker = new Worker(new URL('./in-hand.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = ({ data: { name, parts } }: MessageEvent<InHandReply>) => {
        const thing = this.things.get(name);
        if (!thing || thing.ready) return;
        for (const [part, solid, clear] of parts)
          thing.fill(part, unpack(solid), clear && unpack(clear));
      };
      this.worker = worker;
    }
    this.worker.postMessage(item);
  }

  get(item: ItemId): Handled | null {
    if (!isSupply(item)) return null;
    this.expect(item);
    const thing = this.things.get(item);
    // Better a short halt than an empty hand.
    if (thing && !thing.ready)
      for (const [part, { solid, clear }] of Object.entries(drawInHand(item)))
        thing.fill(part, solid, clear);
    return thing ?? null;
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const thing of this.things.values()) thing.dispose();
    this.things.clear();
    this.sample.removeFromParent();
    this.speck.dispose();
    for (const material of this.made.all) material.dispose();
  }
}

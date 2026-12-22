import {
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  type BufferGeometry,
  type Color,
  type MeshStandardMaterial,
} from 'three';
import type { GameServices } from '../contracts';
import type { Pod } from './pod';
import { pose } from './sea';
import { enliven, hollow } from './skin';

/** The pod owns these buffers. A finished model replaces the fallback as soon as it loads. */
export interface Shell {
  readonly levels: readonly { readonly body: BufferGeometry; readonly band: BufferGeometry }[];
  readonly skin: MeshStandardMaterial;
  readonly glow: MeshStandardMaterial;
  readonly light: Color;
  dispose(): void;
}

/** Draw the whole group in two calls. The group origin follows the first scan target. */
export class PodView {
  private readonly root = new Group();
  private readonly live: InstancedBufferAttribute;
  private readonly levels;
  private readonly offset = [0, 0, 0];
  private far = false;
  private readonly time = { value: 0 };

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
    private readonly shell: Shell,
    private readonly pod: Pod,
  ) {
    const count = pod.members.length;
    this.live = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.live.setUsage(DynamicDrawUsage);
    this.root.name = pod.site;
    this.root.visible = false;
    this.levels = shell.levels.map((source, i) => {
      const group = new Group();
      const body = new InstancedMesh(source.body, shell.skin, count);
      const band = new InstancedMesh(source.band, shell.glow, count);
      body.name = i ? 'mantle-far' : 'mantle-close';
      band.name = 'mantle-band';
      for (const mesh of [body, band]) {
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.geometry.setAttribute('live', this.live);
        group.add(mesh);
      }
      this.root.add(group);
      return { source, group, body, band };
    });
    render.add(this.root, 'world');
    // Add movement after the renderer has fitted the water and lighting.
    for (const [i, material] of [shell.skin, shell.glow].entries()) {
      enliven(
        material,
        {
          name: i ? 'sea-drifter-bands' : 'sea-drifters',
          frame: hollow(!!i),
          marks: 9,
          depth: i ? 0 : 0.4,
          glow: shell.light,
        },
        this.time,
      );
    }
  }

  update(light: number, nearest: number, still: boolean, elapsed: number): void {
    if (!still) this.time.value = elapsed;
    const { pod, live, levels, root, offset } = this;
    root.visible = pod.awake;
    // Swap buffers once, even when the group is out of range. Changing detail
    // after that only toggles visibility, without disposing or uploading geometry.
    this.far = nearest > (this.far ? 20 : 22);
    for (const level of levels) {
      const { body, band, source, group } = level;
      if (body.geometry !== source.body) {
        body.geometry = source.body.setAttribute('live', live);
        band.geometry = source.band.setAttribute('live', live);
      }
      group.visible = level === levels[Number(this.far)];
    }
    const first = pod.members[0];
    const level = levels[Number(this.far)];
    if (!pod.awake || !first || !level) return;
    root.position.fromArray(first.rover.position);
    const { body, band } = level;
    for (let slot = 0; slot < pod.members.length; slot++) {
      const one = pod.members[slot];
      if (!one) continue;
      const { position, nose, roll } = one.rover;
      offset[0] = position[0] - root.position.x;
      offset[1] = position[1] - root.position.y;
      offset[2] = position[2] - root.position.z;
      pose(
        body.instanceMatrix.array,
        slot,
        offset,
        0,
        nose[0],
        nose[1],
        nose[2],
        1,
        still ? 0 : roll + one.spin,
      );
      live.setXYZ(slot, one.squeeze, light * one.light, slot * 2.1);
    }
    band.instanceMatrix.array.set(body.instanceMatrix.array);
    live.needsUpdate = body.instanceMatrix.needsUpdate = band.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.render.remove(this.root);
    for (const { body, band } of this.levels) {
      body.dispose();
      band.dispose();
    }
    this.shell.dispose();
  }
}

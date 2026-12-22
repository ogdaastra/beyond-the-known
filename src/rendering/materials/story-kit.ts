import { Group, LOD, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { discoveryId, type GameServices } from '../../contracts';
import url from '../../../assets/models/shelf-rock.glb?url';
import type { Finish } from './coast';
import { cutStone } from './cut-stone';

import { chaseCarving, type Form } from './chasing';
const basalt = 0x193447,
  shell = 0xbbe1ce,
  copper = 0xffae60,
  vein = 0xffd48a;

// A common dark socket and warm inner cut, but each action reads in silhouette.
// Both faces carry the inlay so the return journey works from either direction.
export function carving(form: Form, far: boolean) {
  const stone = cutStone(),
    light = cutStone();
  const edge = far ? 0 : 0.014;
  stone.plate(
    [
      [-0.49, -0.32],
      [0.49, -0.32],
      [0.33, 0.45],
      [-0.37, 0.45],
    ],
    0.52,
    -0.26,
    basalt,
    edge,
  );
  stone.bar(0, 0.34, 0.8, 0.07, 0.57, -0.285, copper);
  stone.bar(0, 0.41, 0.64, 0.12, 0.39, -0.195, shell);
  for (const side of [-1, 1]) {
    if (form === 'listen') {
      // Concentric open resonators. The outside pair leans away from the stem.
      for (let i = 0; i < 2; i++) {
        const x = (0.12 + i * 0.22) * side,
          y = 1.57 + i * 0.44;
        stone.plate(
          [
            [x * 0.62, 0.42],
            [x, 0.42],
            [x + 0.42 * side, 1.11],
            [x + 0.23 * side, y],
            [x + 0.1 * side, y - 0.18],
            [x + 0.23 * side, 1.12],
          ],
          0.24,
          -0.12,
          i ? shell : copper,
          edge,
        );
        if (!far)
          for (const face of [-1, 1])
            stone.plate(
              [
                [x, 0.54],
                [x + 0.36 * side, 1.12],
                [x + 0.18 * side, y - 0.12],
                [x + 0.27 * side, 1.12],
              ],
              0.018,
              face * 0.139 - 0.009,
              basalt,
            );
      }
    } else if (form === 'read') {
      const h = side > 0 ? 1.73 : 1.98;
      stone.plate(
        [
          [side * 0.055, 0.45],
          [side * 0.55, 0.54],
          [side * 0.68, h - 0.2],
          [side * 0.055, h],
        ],
        0.28,
        -0.14,
        basalt,
        edge,
      );
      stone.plate(
        [
          [side * 0.5, 0.52],
          [side * 0.62, 0.6],
          [side * 0.72, h - 0.16],
          [side * 0.6, h - 0.09],
        ],
        0.34,
        -0.17,
        shell,
        edge,
      );
      for (const face of [-1, 1]) {
        for (let i = 0; i < (far ? 3 : 6); i++) {
          const w = 0.14 + ((i + side + 3) % 3) * 0.08;
          const line = i % 3 === 0 ? light : stone;
          line.bar(
            (0.15 + w / 2) * side,
            0.75 + i * (far ? 0.31 : 0.145),
            w,
            0.042,
            0.024,
            face * 0.158 - 0.012,
            i % 3 === 0 ? vein : copper,
          );
        }
      }
    } else {
      stone.plate(
        [
          [side * 0.06, 0.45],
          [side * 0.31, 0.45],
          [side * 0.88, 1.18],
          [side * 0.15, 2.09],
          [side * 0.5, 1.18],
        ],
        0.28,
        -0.14,
        shell,
        edge,
      );
      stone.plate(
        [
          [side * 0.05, 0.46],
          [side * 0.23, 0.48],
          [side * 0.69, 1.18],
          [side * 0.16, 1.84],
          [side * 0.47, 1.18],
        ],
        0.33,
        -0.165,
        basalt,
      );
      if (!far)
        stone.plate(
          [
            [side * 0.3, 0.46],
            [side * 0.52, 0.56],
            [side * 0.93, 1.22],
          ],
          0.2,
          -0.1,
          copper,
        );
    }
  }
  // Give the outer cuts a continuous edge at a distance. Keep the centre
  // hollow so that the three profiles survive fog and low-resolution draws.
  for (const side of [-1, 1]) {
    const w = far ? 0.105 : 0.062;
    const line = (x: number, y: number, u: number, v: number) => {
      light.plate(
        [
          [side * (x - w), y],
          [side * x, y],
          [side * u, v],
          [side * (u - w), v],
        ],
        0.38,
        -0.19,
        vein,
      );
    };
    if (form === 'listen') {
      line(0.76, 1.11, 0.57, 2.01);
      line(0.54, 1.11, 0.35, 1.57);
    } else if (form === 'read') {
      line(0.62, 0.6, 0.72, side > 0 ? 1.57 : 1.82);
    } else {
      line(0.31, 0.45, 0.88, 1.18);
      line(0.88, 1.18, 0.15, 2.09);
    }
  }
  const h = form === 'read' ? 1.66 : form === 'listen' ? 1.46 : 1.51;
  stone.bar(0, 0.47, 0.115, h - 0.52, 0.19, -0.095, copper);
  light.plate(
    [
      [-0.046, 0.51],
      [0.046, 0.51],
      [0.046, h - 0.24],
      [0.12, h - 0.14],
      [0, h + 0.1],
      [-0.12, h - 0.14],
      [-0.046, h - 0.24],
    ],
    0.34,
    -0.17,
    vein,
  );
  if (!far) chaseCarving(form, stone, light);
  return { stone: stone.build(), light: light.build() };
}

// Keep the moving and biological subjects free of static props. The existing
// authored scan anchors below stand in for witness beats on the two walks.
const sockets = new Map<string, number>([
  ['basin_hollow_sounding', 0.24],
  ['basin_seabed_resonator', 0],
  ['ruins_submerged_alloy_seam', 0],
  ['ruins_north_wall_collar', 0],
]);

export function attachStoryKit({ render, content, bus, discovery }: GameServices, finish?: Finish) {
  const root = new Group();
  root.name = 'story-kit';
  const body = new MeshLambertMaterial({ vertexColors: true, emissive: 0x122433 });
  body.color.setScalar(1.85);
  finish?.(body, 'rock');
  const rock = new MeshLambertMaterial({ color: 0x97b7ad });
  finish?.(rock, 'cliff');
  const shapes = {
    read: [carving('read', false), carving('read', true)],
    listen: [carving('listen', false), carving('listen', true)],
    witness: [carving('witness', false), carving('witness', true)],
  };
  const lights = new Map<string, MeshBasicMaterial>();
  const seats: Group[] = [];
  for (const site of content.bundle.discoveries) {
    if (
      site.deprecated ||
      !site.location ||
      !['arrival_basin', 'submerged_ruins'].includes(site.region)
    )
      continue;
    const { id, trigger } = site;
    if (trigger === 'interact' || (trigger === 'scan' && !sockets.has(id))) continue;
    const form =
      site.storyMoment?.kind ?? (trigger === 'read' || trigger === 'listen' ? trigger : 'witness');
    const lod = new LOD();
    lod.name = 'story-' + form;
    lod.position.fromArray(site.location.position);
    // Seat the sockets on the actual exposed tops of the older models.
    const lift =
      id === 'basin_coastal_glyphs'
        ? 0.48
        : id === 'basin_chime_shell_echo'
          ? 0.31
          : (sockets.get(id) ?? 0);
    lod.position.y += lift;
    lod.rotation.y = Math.sin(lod.position.x * 1.7) * 0.46;
    const lamp = new MeshBasicMaterial({ vertexColors: true });
    lights.set(id, lamp);
    for (const [index, shape] of shapes[form].entries()) {
      const group = new Group();
      group.visible = false;
      const inset = new Mesh(shape.light, lamp);
      inset.name = 'story-inlay';
      group.add(new Mesh(shape.stone, body), inset);
      lod.addLevel(group, index ? 12 : 0, 0.1);
      if (!index && !lift) seats.push(group);
    }
    lod.addLevel(new Group(), 42, 0.1);
    root.add(lod);
  }
  let focused: string | null = null;
  function paint() {
    for (const [id, light] of lights) {
      const seen = discovery.isRecorded(discoveryId(id));
      if (seen) light.color.setRGB(0.16, 0.72, 1.2);
      else light.color.setRGB(2.8, 1.2, 0.6);
      if (id === focused) light.color.multiplyScalar(2.6);
    }
  }
  const offFocus = bus.on('interaction:focus-changed', ({ target }) => {
    focused = target;
    paint();
  });
  const offEntry = bus.on('discovery:recorded', paint);
  const offLoad = bus.on('save:loaded', paint);
  paint();
  render.add(root);
  let closed = false;
  let release: (() => void) | undefined;
  if (render.assets)
    void render.assets
      .loadModel(url)
      .then((lease) => {
        if (closed) {
          lease.release();
          return;
        }
        release = () => {
          lease.release();
        };
        const source = lease.asset.scene.getObjectByName('foot-1');
        if (!(source instanceof Mesh)) return;
        for (const seat of seats) {
          const foot = new Mesh((source as Mesh).geometry, rock);
          foot.scale.set(0.23, 0.33, 0.27);
          foot.position.y = -0.19;
          seat.add(foot);
        }
        // Let the renderer apply its fog and water hooks to the new feet.
        render.remove(root);
        render.add(root);
      })
      .catch(() => {
        /* The cut base stands on its own without the scanned skirt. */
      });
  return () => {
    closed = true;
    offFocus();
    offEntry();
    offLoad();
    render.remove(root);
    release?.();
    for (const set of Object.values(shapes))
      for (const shape of set) {
        shape.stone.dispose();
        shape.light.dispose();
      }
    for (const light of lights.values()) light.dispose();
    body.dispose();
    rock.dispose();
  };
}

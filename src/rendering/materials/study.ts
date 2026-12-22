import type { BufferGeometry } from 'three';
import {
  BoxGeometry,
  BufferAttribute,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { RenderService } from '../../contracts';
import { createCoastalPlants } from './coastal';
import { seaHue } from '../sea-optics';
import { createMaterials } from './index';

const placements = {
  'arch-span': [-3, 0, -2],
  'arch-bay': [10.5, 0, -4],
  'pillar-spire': [1.4, 0, -2],
  'pillar-split': [-7.8, 0, -1],
  doorway: [4, 1.5, 1],
  'slab-deck': [4, 1, 1],
  'slab-bridge': [-3, 0, 1.5],
  'chime-shell': [-3, 0.5, 2],
  stairs: [4, -0.5, 5],
} as const;

// Produce asset URLs at build time. No public folder, dev server or external CDN needed.
const urls = import.meta.glob<string>('../../../assets/models/{modular,placeholder}/*.glb', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});

export async function buildStudy(
  render: Pick<RenderService, 'add' | 'remove' | 'assets'>,
  read: (url: string) => Promise<ArrayBuffer> = async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not load kit piece: ' + url);
    return response.arrayBuffer();
  },
) {
  const assets = render.assets;
  const loader = assets ? undefined : new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const releases: (() => void)[] = [];
  async function placeModel(url: string, name: string) {
    if (assets) {
      const lease = await assets.loadModel(url);
      releases.push(() => {
        lease.release();
      });
      const source = lease.asset.scene.children[0];
      if (!(source instanceof Mesh)) throw new Error('Expected mesh in ' + name);
      // Transform and material assignments belong only to this placement.
      return (source as Mesh).clone(false);
    }
    if (!loader) throw new Error('Missing review reader');
    const gltf = await loader.parseAsync(await read(url), '');
    const piece = gltf.scene.children[0];
    if (!(piece instanceof Mesh)) throw new Error('Expected mesh in ' + name);
    const mesh = piece as Mesh;
    geometries.add(mesh.geometry);
    for (const material of [mesh.material].flat()) material.dispose();
    return mesh;
  }
  const materials = createMaterials();
  const root = new Group();
  root.name = 'lookdev';
  const geometries = new Set<BufferGeometry>();
  const levels = [new Group(), new Group()] as const;
  const sand = new MeshStandardMaterial({ color: 0xbfa987, roughness: 0.92 });
  const waterSamples = new MeshStandardMaterial({ roughness: 0.32 });
  const sun = new DirectionalLight(0xffe1b2, 3.6);
  sun.position.set(-9, 12, 7);
  sun.castShadow = true;
  // Only an LOD change moves casters. Keep the shadow map across camera moves.
  sun.shadow.autoUpdate = false;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -14,
    right: 14,
    bottom: -12,
    top: 12,
    near: 0.5,
    far: 45,
  });
  sun.shadow.normalBias = 0.016;
  const kit = new Group();
  root.add(sun, new HemisphereLight(0xdfe8ff, 0xbfa987, 1.8), kit);
  kit.add(...levels);

  const plants = createCoastalPlants([
    { form: 'cup', foot: [-3.67, -0.12, 0.44], height: 0.47, yaw: 0.5 },
    { form: 'cup', foot: [-3.91, -0.12, 0.69], height: 0.19, yaw: 2 },
    { form: 'cup', foot: [-3.36, -0.12, 0.63], height: 0.24, yaw: 1.3 },
    { form: 'sail', foot: [-3.06, -0.12, 0.36], height: 0.6, yaw: 0.7 },
    { form: 'sail', foot: [-2.87, -0.12, 0.29], height: 0.45, yaw: 1.6 },
    { form: 'sail', foot: [-3.22, -0.12, 0.28], height: 0.39, yaw: 2.2 },
    { form: 'fan', foot: [-2.42, -0.12, 0.49], height: 0.38, yaw: 1.3 },
    { form: 'fan', foot: [-2.08, -0.12, 0.65], height: 0.18, yaw: 2.7 },
  ]);
  plants.group.position.set(-3, 0, 3);
  plants.group.traverse((child) => {
    if (child instanceof InstancedMesh) child.castShadow = true;
  });
  kit.add(plants.group);
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (root.parent) render.remove(root);
    for (const geometry of geometries) geometry.dispose();
    plants.dispose();
    root.traverse((child) => {
      if (child instanceof InstancedMesh) child.dispose();
    });
    materials.dispose();
    sand.dispose();
    waterSamples.dispose();
    sun.dispose();
    root.clear();
    for (const release of releases) release();
    releases.length = 0;
  }

  // Both levels stay resident for immediate comparisons. Only the selected level draws.
  const results = await Promise.allSettled(
    levels.flatMap((group, level) =>
      Object.entries(placements).map(async ([id, position]) => {
        const name =
          id === 'chime-shell'
            ? 'placeholder/' + id + (level ? '-far' : '')
            : 'modular/' + id + '-lod' + String(level);
        const url = urls['../../../assets/models/' + name + '.glb'];
        if (!url) throw new Error('Missing review asset ' + name);
        const mesh = await placeModel(url, name);
        mesh.material = materials.kitStone;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.set(position[0], position[1], position[2]);
        group.add(mesh);
        if (level === 1 && id === 'pillar-spire') {
          // Repeat the split against the haze using a single far-detail draw.
          const skyline = [
            [-99, -112, 10],
            [-76, -128, 8],
            [-40, -145, 5],
            [144, -190, 14],
            [160, -182, 10],
          ] as const;
          const ridge = new InstancedMesh(mesh.geometry, materials.kitStone, skyline.length);
          for (const [i, [x, z, scale]] of skyline.entries()) {
            ridge.setMatrixAt(
              i,
              new Matrix4().makeScale(scale, scale, scale).setPosition(x, -12, z),
            );
          }
          kit.add(ridge);
        }
      }),
    ),
  );
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    dispose();
    throw failure.reason;
  }

  function place(
    geometry: BufferGeometry,
    surface: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
  ) {
    geometries.add(geometry);
    const mesh = new Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    kit.add(mesh);
    return mesh;
  }
  const box = new BoxGeometry();
  // Stagger salt shelves in the same 0.5 m grid as the kit. One sand draw.
  const shelves = [
    [-6, -0.12, 3.32, 2.5, 1.24],
    [-6.4, -0.24, 3.7, 2.3, 0.85],
    [-3, 0, -2.5, 12, 3.5],
    [9, 0, -4, 7, 2.5],
    [4, 1, 1, 4, 4],
    [-3, 0, 1.5, 4, 2],
    [-3, -0.12, 0, 2.5, 2],
    [-8, 0, -0.375, 2, 0.75],
    [-9, -0.2, -5, 6, 3],
    [9, -0.22, -3, 6, 3],
    [4, -0.13, -2, 5, 3],
    [-13, 0.5, -6, 5, 4],
    [-15, 1, -9, 6, 4],
    [-17, 2, -13, 6, 6],
    [-21, 2.5, -16, 8, 6],
    [-27, 4, -21, 9, 8],
    [-31, 5, -24, 10, 8],
    [-11, -0.1, 0, 4, 2],
    [-7, -0.32, 1, 4, 2],
    [-6, -0.4, 2, 1.5, 1],
    [17, 1, -12, 10, 6],
    [13, 0.25, -10, 6, 4],
    [22, 1.5, -17, 12, 8],
    [34, 3, -24, 20, 9],
    [12, -0.28, -5, 6, 3],
    [9, -0.33, 0, 3, 2],
  ] as const;
  const bank = new InstancedMesh(box, sand, shelves.length);
  for (const [i, [x, top, z, w, d]] of shelves.entries()) {
    const h = top + 1;
    bank.setMatrixAt(i, new Matrix4().makeScale(w, h, d).setPosition(x, top - h / 2, z));
  }
  bank.castShadow = bank.receiveShadow = true;
  kit.add(bank);

  // Bake a still, faceted swell and shallow-to-deep colour falloff once.
  const plane = new PlaneGeometry(2, 2, 64, 64);
  const points = plane.getAttribute('position');
  const colours = new Float32Array(points.count * 3);
  const tint = new Color();
  const reflectedSky = new Color(0x86a7bb);
  const expand = (v: number) => v * (16 + 530 * v ** 6);
  for (let i = 0; i < points.count; i++) {
    const x = expand(points.getX(i));
    const y = expand(points.getY(i));
    const wave =
      (Math.sin(2.1 * x + y) * 0.018 + Math.cos(5 * y - x) * 0.009) *
      Math.max(0, 1 - Math.hypot(x, y) / 24);
    points.setXYZ(i, x, y, wave);
    const radius = Math.hypot(x, y);
    seaHue(Math.max(0, radius - 3) * 1.25, tint)
      .lerp(reflectedSky, Math.min(1, Math.max(0, (radius - 12) / 45)))
      .multiplyScalar(0.86 + wave * 4)
      .toArray(colours, 3 * i);
  }
  plane.setAttribute('color', new BufferAttribute(colours, 3));
  materials.water.vertexColors = true;
  materials.water.color.set(0xffffff);
  materials.water.flatShading = true;
  const water = place(plane, materials.water, 0, -0.46, 0);
  water.rotation.x = -Math.PI / 2;
  water.castShadow = false;

  // One tactile row for comparing finishes at the same angle and scale.
  const sample = new SphereGeometry(0.39, 32, 16);
  const row = [materials.stone, materials.wetStone, materials.alloy, materials.life];
  place(box, materials.stone, -1, -0.36, 6.6).scale.set(4.3, 0.28, 1.2);
  place(box, materials.alloy, -1, -0.27, 6.6).scale.set(4.34, 0.04, 1.24);
  row.forEach((surface, i) => place(sample, surface, i - 2.5, 0.15, 6.6));

  // Sample four optical distances across the front of the plinth in one batch.
  const swatches = new InstancedMesh(box, waterSamples, 4);
  for (const [i, path] of [2, 12, 35, 50].entries()) {
    swatches.setMatrixAt(
      i,
      new Matrix4().makeScale(0.98, 0.16, 0.3).setPosition(i - 2.5, -0.36, 7.35),
    );
    swatches.setColorAt(i, seaHue(path, new Color()));
  }
  kit.add(swatches);
  function setLevel(level: 0 | 1) {
    sun.shadow.needsUpdate = true;
    plants.setLevel(level);
    levels[0].visible = level === 0;
    levels[1].visible = level === 1;
  }
  setLevel(0);
  render.add(root);
  return {
    setLevel,
    dispose,
    showKit(visible: boolean) {
      kit.visible = visible;
      sun.shadow.needsUpdate = true;
    },
  };
}

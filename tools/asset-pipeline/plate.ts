// Browser-only still life for comparing the two kit levels outside the game.
import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const level = location.search.slice(1);
const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(2);
renderer.setSize(1200, 600);
renderer.shadowMap.enabled = true;
document.body.style.margin = '0';
document.body.appendChild(renderer.domElement);
const scene = new Scene();
scene.background = new Color('#dfe8dd');
scene.fog = new Fog('#dfe8dd', 34, 64);
const camera = new OrthographicCamera(-14, 14, 7, -7, 0.1, 100);
camera.position.set(10, 12, 30);
camera.lookAt(0, 2, 0);
const sun = new DirectionalLight('#ffe1b2', 3.25);
sun.position.set(-10, 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17 });
sun.shadow.normalBias = 0.018;
scene.add(sun, new HemisphereLight('#dfe8ff', '#bfa987', 1.65));
const floor = new Mesh(new PlaneGeometry(120, 120), new MeshStandardMaterial({ color: '#bfa987' }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const layout = [
  ['arch-span', -7, 0, -3],
  ['pillar-spire', -1.9, 0, -3],
  ['arch-bay', 1.6, 0, -3],
  ['pillar-split', 4.7, 0, -3],
  ['doorway', 8, 0, -3],
  ['slab-bridge', -6, 0, 3],
  ['slab-deck', 0, 0, 3],
  ['stairs', 6, 0, 3],
] as const;
for (const [id, x, y, z] of layout) {
  const path =
    '/assets/models/modular/' + id + '-' + (level === 'blocks' ? 'lod0' : level) + '.glb';
  const { scene: piece } = await loader.loadAsync(path);
  const mesh = piece.children[0];
  if (!(mesh instanceof Mesh)) throw new Error('Expected mesh');
  if (level === 'blocks') {
    const geometry = (mesh as Mesh).geometry;
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (!bounds) throw new Error('Missing bounds');
    const { x: w, y: h, z: d } = bounds.max;
    mesh.geometry = new BoxGeometry(2 * w, h, 2 * d).translate(0, h / 2, 0);
    mesh.material = new MeshStandardMaterial({ color: '#8a8f9c' });
  }
  mesh.castShadow = mesh.receiveShadow = true;
  piece.position.set(x, y, z);
  scene.add(piece);
}
renderer.render(scene, camera);
document.body.dataset['render'] = JSON.stringify(renderer.info.render);

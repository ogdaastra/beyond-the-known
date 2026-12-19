import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  TorusGeometry,
} from 'three';
import type { RenderService } from '../contracts';

/**
 * Placeholder "proving ground" so every workstream has something to look at.
 * Not art direction: Agent 1 replaces this with the technical test environment,
 * Agent 4 defines the real look.
 */
export function buildTestEnvironment(render: RenderService): Group {
  const root = new Group();
  root.name = 'test-environment';

  render.scene.background = new Color(0x1b2233);
  render.scene.fog ??= new FogExp2(0x1b2233, 0.0022);

  root.add(new HemisphereLight(0x9fb7ff, 0x2a1f1a, 1.2));
  const sun = new DirectionalLight(0xffe2c4, 2.2);
  sun.position.set(60, 120, 40);
  root.add(sun);

  const ground = new Mesh(
    new PlaneGeometry(400, 400, 1, 1),
    new MeshStandardMaterial({ color: 0x3a3f3a, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'ground';
  root.add(ground);

  const pillarMaterial = new MeshStandardMaterial({ color: 0x8a8f9c, roughness: 0.7 });
  const pillarGeometry = new BoxGeometry(2, 12, 2);
  const positions: readonly (readonly [number, number])[] = [
    [0, 0],
    [10, -10],
    [-14, -6],
    [6, -28],
    [-24, -30],
  ];
  for (const [x, z] of positions) {
    const pillar = new Mesh(pillarGeometry, pillarMaterial);
    pillar.position.set(x, 6, z);
    root.add(pillar);
  }

  // A distant structure for a sense of scale.
  const ring = new Mesh(
    new TorusGeometry(120, 6, 16, 96),
    new MeshStandardMaterial({ color: 0x55607a, emissive: 0x0a1630, roughness: 0.6 }),
  );
  ring.position.set(0, 90, -600);
  root.add(ring);

  const beacon = new Mesh(
    new CylinderGeometry(0.4, 0.4, 3, 12),
    new MeshStandardMaterial({ color: 0x223344, emissive: 0x3fd6ff, emissiveIntensity: 2 }),
  );
  beacon.position.set(10, 1.5, -10);
  root.add(beacon);

  render.add(root);
  return root;
}

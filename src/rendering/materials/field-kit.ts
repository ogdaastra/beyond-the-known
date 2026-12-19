import { BufferGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type RenderAssets,
} from '../../contracts';
import kitUrl from '../../../assets/models/field-kit.glb?url';

/** Rigid joints in metres. The pose owner can move them even before the GLB arrives. */
export function makeFieldKit(assets: RenderAssets | undefined) {
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: 0x111824 });
  const empty = new BufferGeometry();
  const parts: Mesh[] = [];
  function joint(name: string) {
    const mesh = new Mesh(empty, material);
    mesh.name = name;
    parts.push(mesh);
    return mesh;
  }
  const root = new Group(),
    hands = new Group(),
    right = new Group(),
    body = new Group();
  root.name = 'first-person-kit';
  root.add(hands, body);
  const left = joint('open-glove'),
    scanner = joint('held-scanner'),
    receiver = joint('held-receiver');
  receiver.visible = false;
  right.add(joint('grip'), scanner, receiver);
  hands.add(left, right);
  const leftLeg = joint('leg'),
    rightLeg = joint('leg');
  leftLeg.position.set(-0.113, -0.785, 0.065);
  rightLeg.position.set(0.113, -0.785, 0.065);
  body.add(joint('suit'), leftLeg, rightLeg);
  body.visible = false;

  let closed = false;
  let release: (() => void) | undefined;
  async function install(loader: RenderAssets) {
    const lease = await loader.loadModel(kitUrl);
    if (closed) {
      lease.release();
      return;
    }
    release = () => {
      lease.release();
    };
    for (const part of parts) {
      const source = lease.asset.scene.getObjectByName(part.name);
      if (source instanceof Mesh) part.geometry = (source as Mesh).geometry;
    }
  }
  if (assets)
    void install(assets).catch((error: unknown) => {
      if (!closed) console.warn('Field kit unavailable', error);
    });
  return {
    root,
    hands,
    body,
    left,
    right,
    scanner,
    receiver,
    leftLeg,
    rightLeg,
    dispose() {
      if (closed) return;
      closed = true;
      root.removeFromParent();
      empty.dispose();
      material.dispose();
      release?.();
    },
  };
}

// Temporary pose for the main branch until A5's moving rig takes this factory.
// Stay within the collision capsule pending A1's camera-local layer.
export function fieldKitPose(): GameSystem {
  let kit: ReturnType<typeof makeFieldKit> | undefined;
  let services: GameServices;
  return {
    id: 'first-person-kit',
    order: SYSTEM_ORDER.gameplay + 3,
    init(s) {
      services = s;
      kit = makeFieldKit(s.render.assets);
      kit.hands.scale.setScalar(0.46);
      kit.left.rotation.set(0.46, -0.34, -1.38);
      s.render.add(kit.root, 'effects');
    },
    update() {
      if (!kit) return;
      const {
        render: { camera },
        input,
      } = services;
      const { hands, left, right, scanner, receiver, body } = kit;
      hands.position.copy(camera.position);
      hands.quaternion.copy(camera.quaternion);
      const spread = Math.min(1, camera.aspect / 1.4);
      receiver.visible = input.isDown('use_equipment');
      scanner.visible = !receiver.visible;
      const raised = receiver.visible || input.isDown('scan');
      left.position.set(-0.32 * spread, -0.28, -0.49);
      right.position.set(
        (raised ? 0.214 : 0.296) * spread,
        raised ? -0.203 : -0.305,
        raised ? -0.54 : -0.49,
      );
      right.rotation.set(raised ? 0.28 : 0.47, raised ? 0.23 : 0.35, -0.08);
      body.visible = camera.rotation.x < -0.42;
      if (body.visible) {
        body.position.copy(camera.position);
        body.rotation.set(0, camera.rotation.y, 0);
      }
    },
    dispose() {
      if (!kit) return;
      services.render.remove(kit.root);
      kit.dispose();
      kit = undefined;
    },
  };
}

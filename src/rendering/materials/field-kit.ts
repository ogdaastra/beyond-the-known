import { BufferGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import type { RenderAssets } from '../../contracts';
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

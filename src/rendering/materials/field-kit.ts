import { BufferGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import {
  discoveryId,
  type GameServices,
  type RenderAssets,
  type Unsubscribe,
} from '../../contracts';
import kitUrl from '../../../assets/models/field-kit.glb?url';
import fittingsUrl from '../../../assets/models/field-fittings.glb?url';

type FieldState = Pick<GameServices, 'bus' | 'discovery'>;

/** Rigid joints in metres. The pose owner can move them even before the GLB arrives. */
export function makeFieldKit(assets: RenderAssets | undefined, field?: FieldState) {
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: 0x111824 });
  const empty = new BufferGeometry();
  const parts: Mesh[] = [];
  function joint(name: string, group = parts) {
    const mesh = new Mesh(empty, material);
    mesh.name = name;
    group.push(mesh);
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
  const cleanup: Unsubscribe[] = [];
  async function install(loader: RenderAssets, url: string, joints: Mesh[]) {
    const lease = await loader.loadModel(url);
    if (closed) {
      lease.release();
      return;
    }
    cleanup.push(() => {
      lease.release();
    });
    for (const part of joints) {
      const source = lease.asset.scene.getObjectByName(part.name);
      if (source instanceof Mesh) part.geometry = (source as Mesh).geometry;
    }
  }
  if (assets)
    void install(assets, kitUrl, parts).catch((error: unknown) => {
      if (!closed) console.warn('Field kit unavailable', error);
    });
  if (field && assets) {
    const fittings: Mesh[] = [];
    const lamp = joint('lamp-housing', fittings);
    const winding = joint('receiver-winding', fittings);
    const cell = joint('reserve-cell', fittings);
    scanner.add(lamp, cell);
    receiver.add(winding);
    let requested = false;
    // These are the three persistent field records used by the gameplay
    // equipment system. Rendering never grants equipment or writes a save.
    const refresh = () => {
      lamp.visible = field.discovery.isRecorded(discoveryId('basin_silent_craft'));
      winding.visible = field.discovery.isRecorded(discoveryId('basin_subterranean_hum'));
      cell.visible = field.discovery.isRecorded(discoveryId('basin_uncorroded_alloy'));
      if (requested || !fittings.some((part) => part.visible)) return;
      requested = true;
      void install(assets, fittingsUrl, fittings).catch((error: unknown) => {
        requested = false;
        if (!closed) console.warn('Field fittings unavailable', error);
      });
    };
    cleanup.push(field.bus.on('discovery:recorded', refresh), field.bus.on('save:loaded', refresh));
    refresh();
  }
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
      for (const release of cleanup) release();
    },
  };
}

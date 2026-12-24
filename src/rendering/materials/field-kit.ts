import { BufferGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import {
  type GameEventMap,
  type GameServices,
  type RenderAssets,
  type Unsubscribe,
} from '../../contracts';
import kitUrl from '../../../assets/models/field-kit.glb?url';
import fittingsUrl from '../../../assets/models/field-fittings.glb?url';

/** The tools of the explorer, and a place for their arms and their body, in metres. The tools can be moved even before the GLB arrives. */
export function makeFieldKit(assets: RenderAssets | undefined, bus?: GameServices['bus']) {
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
    body = new Group();
  root.name = 'first-person-kit';
  root.add(hands, body);
  const scanner = joint('held-scanner'),
    receiver = joint('held-receiver');
  receiver.visible = false;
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
  if (bus && assets) {
    const fittings: Mesh[] = [];
    const lamp = joint('lamp-housing', fittings);
    const winding = joint('receiver-winding', fittings);
    const cell = joint('reserve-cell', fittings);
    scanner.add(lamp, cell);
    receiver.add(winding);
    let requested = false;
    lamp.visible = winding.visible = cell.visible = false;
    const refresh = (state: GameEventMap['equipment:changed']) => {
      lamp.visible = state.light;
      winding.visible = state.receiver;
      cell.visible = state.reserve;
      if (requested || !fittings.some((part) => part.visible)) return;
      requested = true;
      void install(assets, fittingsUrl, fittings).catch((error: unknown) => {
        requested = false;
        if (!closed) console.warn('Field fittings unavailable', error);
      });
    };
    cleanup.push(bus.on('equipment:changed', refresh));
  }
  return {
    root,
    hands,
    body,
    material,
    scanner,
    receiver,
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

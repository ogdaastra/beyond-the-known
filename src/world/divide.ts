import type { ColliderHandle, PuzzleId } from '../contracts';
import { Stonework, type StoneServices } from './stonework';

const z = -127.35;
const slate = 0x455567,
  shale = 0x849190,
  copper = 0xba6746,
  ivory = 0xffdfa2;

function buildSpan(left: number, right: number, gate: boolean, stone: Stonework) {
  const count = Math.ceil((right - left) / (gate ? 2 : 3.4));
  const w = (right - left) / count;
  for (let i = 0; i < count; i++) {
    const x = left + w * (i + 0.5);
    // Follow the rising eastern bank. Keep the middle below the distant
    // crests and the seaward corners above the outer cliffs.
    const wear = Math.sin(1.64 * i + left);
    const crown = 0.32 * wear + 0.24 * Math.cos(x * 0.49);
    const top = gate
      ? 6.8 + Math.abs(x + (x < -53 ? 60 : 46)) * 0.38
      : Math.max(
          7.9 + Math.min(1.55, Math.max(0, (x + 20) * 0.028)),
          (-x - 92) * 1.4 + 10,
          (x - 108) * 1.35 + 13,
          (x - 65) * 0.12 + 9,
        ) + crown;
    const d = gate ? 0.48 : 0.86 + 0.14 * wear;
    stone.add([x, 0, z], 0, [
      [-27, 0, w * 0.65, d, slate],
      [-8, 0, w * 0.63, d, shale],
      [-6.6, 0, w * 0.62, d, copper],
      [-6.25, 0, w * 0.62, d, gate ? ivory : slate],
      [-6, 0, w * 0.63, d, slate],
      [1, 0, w * 0.61, d, shale],
      [1.2, 0, w * 0.62, d, gate ? ivory : copper],
      [1.55, 0, w * 0.62, d, gate ? ivory : copper],
      [1.7, 0, w * 0.61, d, slate],
      [top - 2.2, 0, w * 0.63, d, shale],
      [top - 1.6, 0, w * 0.59, d * 0.97, 0xb79174],
      [top - 1.38, 0, w * 0.58, d * 0.93, copper],
      [top - 0.8, 0, w * 0.56, d * 0.86, 0xd1ad89],
      [top - 0.34, 0.22 * wear, w * 0.42, d * 0.62, 0xe3c49c],
      [top, 0.38 * wear, w * (0.21 + 0.08 * wear), d * 0.31, ivory],
    ]);
  }
}

/** The existing physical latch is authoritative, including on save import. */
export function mountDivide(
  { physics, render, bus }: StoneServices,
  puzzle: PuzzleId,
  isOpen: () => boolean,
) {
  const wall = new Stonework(),
    shutter = new Stonework();
  buildSpan(-128, -67, false, wall);
  buildSpan(-53, -50, false, wall);
  buildSpan(-42, 128, false, wall);
  buildSpan(-50, -42, true, shutter);
  buildSpan(-67, -53, true, shutter);
  const wings = wall.build('divide-wings'),
    door = shutter.build('divide-shutter');
  if (!wings || !door) throw new Error('Empty crossing');
  // Keep the shadow side in the middle distance, behind foreground stone.
  wings.mesh.material.emissive.setHex(0x443a43);
  door.mesh.material.emissive.setHex(0x21505a);
  const fixed = physics.addCollider({
    group: 'static',
    position: [0, 0, 0],
    shape: wings.shape,
    userData: 'divide',
  });
  let block: ColliderHandle | undefined;
  render.add(wings.mesh);
  render.add(door.mesh);
  const apply = () => {
    const closed = !isOpen();
    door.mesh.visible = closed;
    if (closed && !block)
      block = physics.addCollider({
        group: 'static',
        position: [0, 0, 0],
        shape: door.shape,
        userData: 'divide',
      });
    if (!closed && block) {
      physics.removeCollider(block);
      block = undefined;
    }
  };
  apply();
  const change = bus.on('puzzle:state-changed', (event) => {
    if (event.puzzle !== puzzle) return;
    const wasClosed = door.mesh.visible;
    apply();
    if (wasClosed && !door.mesh.visible)
      bus.emit('ui:notification', { kind: 'system', text: 'The northern passage is open.' });
  });
  const restore = bus.on('save:loaded', apply);
  return () => {
    change();
    restore();
    physics.removeCollider(fixed);
    if (block) physics.removeCollider(block);
    for (const part of [door, wings]) {
      render.remove(part.mesh);
      part.dispose();
    }
  };
}

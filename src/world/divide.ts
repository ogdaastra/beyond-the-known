import type { ColliderHandle, GameServices, PuzzleId } from '../contracts';
import { Stonework } from './stonework';

const z = -127.35;
const slate = 0x263944,
  shale = 0x527071,
  copper = 0xba6746,
  ivory = 0xffdfa2;

function buildSpan(left: number, right: number, gate: boolean, stone: Stonework) {
  const count = Math.ceil((right - left) / (gate ? 2 : 5));
  const w = (right - left) / count;
  for (let i = 0; i < count; i++) {
    const x = left + w * (i + 0.5);
    const top = gate
      ? 6.8 + Math.abs(x + (x < -53 ? 60 : 46)) * 0.38
      : Math.max(
          10,
          (-x - 92) * 1.4 + 10,
          (x - 108) * 1.35 + 13,
          Math.min(16, 9 + (x + 50) * 0.35),
        ) +
        2.2 * Math.cos(i * 1.8);
    const d = gate ? 0.48 : 0.86;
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
      [top - 1, 0, w * 0.56, d, shale],
      [top - 0.65, 0, w * 0.55, d, copper],
      [top, 0, w * 0.29, d * 0.74, ivory],
    ]);
  }
}

/** The existing physical latch is authoritative, including on save import. */
export function mountDivide(
  { physics, render, bus }: GameServices,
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

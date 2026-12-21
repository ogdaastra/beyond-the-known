import type { PuzzleId } from '../contracts';
import { Stonework, type StoneServices } from './stonework';

const blue = 0x224754,
  green = 0x40716c,
  brass = 0xc07a4d,
  pearl = 0xffe3ab;

// Paired buttresses step out over the deep cut. The central two metres
// stay open all the way to the bottom and back up to air.
export function mountLookout(
  { physics, bus, render }: StoneServices,
  puzzle: PuzzleId,
  active: () => boolean,
) {
  const frame = new Stonework(),
    veins = new Stonework();
  for (const side of [-1, 1]) {
    for (const [x, dist, top] of [
      [-21, 3.7, -19],
      [-25, 3.1, -21],
      [-28.4, 3.3, -25],
      [-32, 4.5, -29],
      [-36, 5, -35],
      [-39, 2.6, -40],
    ] as const) {
      const z = -224 + dist * side;
      const yaw = (side * Math.PI) / 2;
      const foot = [x, top, z] as const;
      frame.add(
        foot,
        yaw,
        [
          [-56 - top, 0, 1.45, 1.35, blue],
          [-10, 0, 1.14, 1.1, green],
          [-6, -0.35, 1.36, 1.2, blue],
          [-5.7, -0.4, 1.4, 1.25, brass],
          [-5.5, -0.4, 1.3, 1.2, pearl],
          [-5, -0.4, 1.2, 1, green],
          [-3, 0, 0.95, 0.85, blue],
          [-1.2, 0.78, 0.67, 0.62, brass],
          [0, 1.55, 0.22, 0.2, pearl],
        ],
        10,
      );
      for (let i = 0; i < 5; i++) {
        const y = top - 2 - i * 3.4;
        if (y < -52) break;
        const offset = i === 0 ? 1.18 : i === 1 ? 0.91 : 1.24;
        veins.add(
          [x, y, z],
          yaw,
          [
            [-0.9, offset, 0.12, 0.04, brass],
            [-0.35, offset, 0.26, 0.21, pearl],
            [0.42, offset, 0.23, 0.19, pearl],
            [0.82, offset, 0.07, 0.05, brass],
          ],
          6,
        );
      }
    }
  }
  // Broken seats follow the lip of the lower bowl. Skip the entrance
  // and leave a four-metre-wide open shaft up the middle.
  for (let step = 0; step < 3; step++) {
    const radius = 3 + step * 1.36;
    const top = -51 + step * 1.2;
    for (let i = 2; i <= 14; i++) {
      const angle = (i * Math.PI) / 8;
      const foot = [-30 + radius * Math.cos(angle), top, -224 + radius * Math.sin(angle)] as const;
      const width = radius * 0.19;
      const yaw = Math.PI / 2 - angle;
      frame.add(foot, yaw, [
        [-5, 0, width, 0.82, blue],
        [-0.5, 0, width, 0.72, green],
        [-0.16, 0, width, 0.66, brass],
        [0, 0, width * 0.9, 0.6, blue],
      ]);
      veins.add(
        foot,
        yaw,
        [
          [0, 0, width * 0.72, 0.08, brass],
          [0.07, 0, width * 0.64, 0.06, pearl],
        ],
        6,
      );
    }
  }
  const ribs = frame.build('lookout-gallery'),
    lights = veins.build('lookout-inlays');
  if (!ribs || !lights) throw new Error('Empty lookout');
  const collider = physics.addCollider({ group: 'static', shape: ribs.shape, position: [0, 0, 0] });
  ribs.mesh.material.color.setRGB(1.4, 3.5, 4);
  const paint = () => {
    const lit = active();
    lights.mesh.material.emissive.setHex(lit ? 0xa3ffdf : 0x133132);
    lights.mesh.material.emissiveIntensity = lit ? 12 : 1;
  };
  paint();
  const off = bus.on('puzzle:state-changed', (e) => {
    if (e.puzzle === puzzle) paint();
  });
  const restore = bus.on('save:loaded', paint);
  render.add(ribs.mesh);
  render.add(lights.mesh);
  return () => {
    off();
    restore();
    physics.removeCollider(collider);
    for (const part of [ribs, lights]) {
      render.remove(part.mesh);
      part.dispose();
    }
  };
}

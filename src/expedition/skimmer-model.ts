import { Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { Forge, type Station } from './forge';

const ivory = 0xe7dec3;
const seal = 0x17222d;
const CELLS = 8;

/**
 * Two ducted motors on a short spine, seen from behind by whoever is holding it. The grips are
 * at x = ±0.15. A strip of cells across the back shows the charge.
 */
export function skimmerModel(long: boolean) {
  const accent = long ? 0x3fb0d8 : 0xf47736;
  const f = new Forge(0);
  const angles = Array.from({ length: 17 }, (_, i) => (i / 16) * Math.PI * 2);
  // Spine: a smooth keel that narrows to the front. Stations run along X, so turn it after.
  const spine: Station[] = [
    { x: -0.12, half: 0.035, low: -0.03, high: 0.03, square: 2.6 },
    { x: -0.09, half: 0.062, low: -0.045, high: 0.05, square: 3 },
    { x: 0.06, half: 0.066, low: -0.05, high: 0.058, square: 3 },
    { x: 0.24, half: 0.045, low: -0.036, high: 0.04, square: 2.6 },
    { x: 0.33, half: 0.012, low: -0.012, high: 0.014, square: 2.2 },
  ];
  f.loft(spine, angles, (x, y) => (y > 0.012 ? (x > 0.2 ? accent : ivory) : 0x39505c));
  f.collar(
    spine[0] ?? { x: 0, half: 0, low: 0, high: 0 },
    { x: -0.122, half: 0.002, low: -0.001, high: 0.001 },
    angles,
    () => seal,
  );
  for (const side of [-1, 1]) {
    const z = side * 0.17;
    const duct: Station[] = [0.0, 0.02, 0.1, 0.14].map((x, i) => {
      const r = [0.088, 0.1, 0.098, 0.084][i] ?? 0.09;
      return { x, half: r, low: -r, high: r, square: 2 };
    });
    const shift = (list: Station[]) => list;
    const g = new Forge(0);
    g.loft(shift(duct), angles, (x) => (x < 0.03 ? accent : ivory));
    const bore = duct.map((s, i) => ({ ...s, half: s.half - (i === 0 ? 0.004 : 0.014) }));
    g.loft(
      bore.map((s) => ({ ...s, low: -s.half, high: s.half })),
      angles,
      () => 0x22313a,
      true,
    );
    const [first] = duct;
    const [inner] = bore;
    if (first && inner)
      g.collar(first, { ...inner, low: -inner.half, high: inner.half }, angles, () => accent);
    f.part(g.build(0.0001), 0xffffff, { at: [0, 0, z], grain: 0 });
    // Motor pod on three vanes.
    f.tube(seal, 0.016, 0.026, 0.09, 10, { at: [0.075, 0, z], turn: [0, 0, -1.571], grain: 0 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      f.box(0x4b606b, [0.03, 0.006, 0.078], {
        at: [0.09, 0.05 * Math.sin(a), z + 0.05 * Math.cos(a)],
        turn: [-a, 0, 0],
        grain: 0,
      });
    }
    // Arm out to the duct, and an upright grip behind it.
    f.panel(0x39505c, [0.05, 0.03, 0.09], { at: [0.06, 0.012, side * 0.075], grain: 0 }, 0.01);
    f.panel(seal, [0.034, 0.028, 0.12], { at: [-0.085, 0.022, side * 0.1], grain: 0 }, 0.01);
    f.tube(seal, 0.016, 0.018, 0.12, 10, { at: [-0.1, -0.02, side * 0.15], grain: 0.03 });
    f.hoop(accent, 0.0185, 0.004, 12, { at: [-0.1, 0.03, side * 0.15], turn: [1.571, 0, 0] });
  }
  // Bezel for the charge strip.
  f.panel(seal, [0.012, 0.034, 0.13], { at: [-0.098, 0.058, 0], turn: [0, 0, 0.5], grain: 0 });
  // Swap the painted-white duct tint back in: `part` multiplies, so nothing else is needed.
  const paint = new MeshLambertMaterial({ vertexColors: true, emissive: 0x0d1620 });
  const body = new Mesh(f.buildSmooth(0, 0.7), paint);

  const strip = new Forge(0);
  for (let i = 0; i < CELLS; i++)
    strip.box(0xffffff, [0.006, 0.02, 0.0105], {
      at: [-0.106, 0.0625, (i - (CELLS - 1) / 2) * 0.0142],
      turn: [0, 0, 0.5],
      grain: 0,
    });
  const glow = new MeshBasicMaterial({ color: 0x67ffde });
  const cells = new Mesh(strip.build(0.0001), glow);
  const perCell = cells.geometry.getAttribute('position').count / CELLS;

  const bladeForge = new Forge(0);
  for (let i = 0; i < 5; i++)
    bladeForge.box(0xb9c6cc, [0.004, 0.06, 0.024], {
      at: [0, 0.043 * Math.cos((i / 5) * 6.2832), 0.043 * Math.sin((i / 5) * 6.2832)],
      turn: [(i / 5) * 6.2832, 0.55, 0],
      grain: 0.03,
    });
  bladeForge.rock(seal, 0.018);
  const blade = bladeForge.build(0.0001);
  const fans = [-1, 1].map((side) => {
    const fan = new Mesh(blade, paint);
    fan.position.set(0.02, 0, side * 0.17);
    return fan;
  });

  // Built with its nose along +X. The view looks along -Z.
  const frame = new Group();
  frame.rotation.y = Math.PI / 2;
  frame.add(body, cells, ...fans);
  const root = new Group();
  root.name = 'held-skimmer';
  root.add(frame);
  const live = new Color(0x67ffde);
  const low = new Color(0xffa24a);
  return {
    root,
    /** Lights whole cells, so the level reads at a glance and without colour. */
    meter(charge: number) {
      const lit = charge > 0 ? Math.max(1, Math.round(charge * CELLS)) : 0;
      cells.geometry.setDrawRange(0, lit * perCell);
      glow.color.copy(lit <= 2 ? low : live);
    },
    spin(angle: number) {
      for (const [i, fan] of fans.entries()) fan.rotation.x = i ? angle : -angle;
    },
    dispose() {
      root.removeFromParent();
      for (const geometry of [body.geometry, cells.geometry, blade]) geometry.dispose();
      paint.dispose();
      glow.dispose();
    },
  };
}

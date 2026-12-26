import {
  Color,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SphereGeometry,
  Vector2,
  type BufferGeometry,
} from 'three';
import { batteryShape } from './charger-model';
import { Forge, type Station } from './forge';

const ivory = 0xe7dec3;
const seal = 0x17222d;
const CELLS = 8;
/** Sides of anything round. */
const ROUND = 56;
/** Its screen, in metres, and how far that leans back to face the eyes. */
const PANE = { wide: 0.152, high: 0.0855, x: -0.072, y: 0.103, lean: 0.42 };

/** Once round the wall of a duct, along its axis and out from it: a wing bent into a ring. */
const wall: readonly (readonly [x: number, r: number])[] = [
  [0.14, 0.0775],
  [0.1395, 0.0805],
  [0.136, 0.0838],
  [0.12, 0.0925],
  [0.1, 0.0978],
  [0.08, 0.0998],
  [0.055, 0.1005],
  [0.03, 0.1],
  [0.014, 0.0982],
  [0.004, 0.0948],
  [0, 0.0905],
  [0.001, 0.0868],
  [0.006, 0.0848],
  [0.02, 0.0845],
  [0.06, 0.0842],
  [0.1, 0.0822],
  [0.125, 0.0785],
  [0.1355, 0.076],
  [0.139, 0.0757],
  [0.14, 0.0775],
];

/**
 * Two ducted motors on a short spine, seen from behind by whoever is holding it. The grips are
 * at x = ±0.15. What its screen shows is drawn by whoever holds it, on `skimmer-pane`.
 */
export function skimmerModel(long: boolean) {
  const accent = long ? 0x3fb0d8 : 0xf47736;
  const f = new Forge(0);
  const angles = Array.from({ length: ROUND + 1 }, (_, i) => (i / ROUND) * Math.PI * 2);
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
    { x: -0.122, half: 0, low: 0, high: 0 },
    angles,
    () => seal,
    -1,
  );
  f.collar(
    spine[4] ?? { x: 0, half: 0, low: 0, high: 0 },
    { x: 0.333, half: 0, low: 0.001, high: 0.001 },
    angles,
    (_x, y) => (y > 0.012 ? accent : 0x39505c),
  );
  for (const side of [-1, 1]) {
    const z = side * 0.17;
    f.part(new LatheGeometry(wall.map(([x, r]) => new Vector2(r, x)).reverse(), ROUND), 0xffffff, {
      at: [0, 0, z],
      turn: [0, 0, -Math.PI / 2],
      grain: 0,
    });
    // Motor pod on three vanes.
    f.tube(seal, 0.016, 0.026, 0.09, ROUND / 2, {
      at: [0.075, 0, z],
      turn: [0, 0, -1.571],
      grain: 0,
    });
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
    f.tube(seal, 0.016, 0.018, 0.12, ROUND / 2, { at: [-0.1, -0.02, side * 0.15], grain: 0.03 });
    f.hoop(accent, 0.0185, 0.004, ROUND / 2, {
      at: [-0.1, 0.03, side * 0.15],
      turn: [1.571, 0, 0],
    });
  }
  // The screen stands on the spine, behind the fans and between the hands.
  const { wide, high, x, y, lean } = PANE;
  const back = [Math.cos(lean), Math.sin(lean)] as const;
  f.panel(ivory, [0.011, high + 0.013, wide + 0.013], {
    at: [x + back[0] * 0.0066, y - back[1] * 0.0066, 0],
    turn: [0, 0, -lean],
    grain: 0,
  });
  f.panel(seal, [0.004, high + 0.009, wide + 0.009], {
    at: [x + back[0] * 0.0022, y - back[1] * 0.0022, 0],
    turn: [0, 0, -lean],
    grain: 0,
  });
  f.panel(seal, [0.03, 0.05, 0.05], { at: [x + 0.012, 0.055, 0], turn: [0, 0, -lean], grain: 0 });
  // The well that its battery lies in, in front of the screen, between two orange clips.
  f.panel(seal, [0.142, 0.016, 0.066], { at: [0.085, 0.056, 0], grain: 0 }, 0.006);
  for (const end of [0.02, 0.15])
    f.panel(accent, [0.012, 0.03, 0.07], { at: [end, 0.062, 0], grain: 0 }, 0.004);
  const paint = new MeshLambertMaterial({ vertexColors: true, emissive: 0x0d1620 });
  const body = new Mesh(f.buildSmooth(0, 0.7, 1000), paint);
  // A square of one by one that lies on the glass, seen from the back of the skimmer.
  const pane = new Group();
  pane.name = 'skimmer-pane';
  pane.position.set(x - 0.0004, y, 0);
  pane.rotation.set(0, -Math.PI / 2, 0);
  pane.rotateX(-lean);
  pane.scale.set(wide, high, 1);

  const bladeForge = new Forge(0);
  for (let i = 0; i < 5; i++)
    bladeForge.box(0xb9c6cc, [0.004, 0.06, 0.024], {
      at: [0, 0.043 * Math.cos((i / 5) * 6.2832), 0.043 * Math.sin((i / 5) * 6.2832)],
      turn: [(i / 5) * 6.2832, 0.55, 0],
      grain: 0.03,
    });
  bladeForge.part(new SphereGeometry(0.018, ROUND / 2, 14), seal, { grain: 0 });
  const blade = bladeForge.buildSmooth(0, 0.7, 1000);
  const fans = [-1, 1].map((side) => {
    const fan = new Mesh(blade, paint);
    fan.position.set(0.02, 0, side * 0.17);
    return fan;
  });

  // Built with its nose along +X. The view looks along -Z.
  const frame = new Group();
  frame.rotation.y = Math.PI / 2;
  const battery = new Mesh(batteryShape(0.8).buildSmooth(0), paint);
  battery.position.set(0.138, 0.078, 0);
  battery.rotation.z = Math.PI / 2;
  frame.add(body, pane, battery, ...fans);
  const root = new Group();
  root.name = 'held-skimmer';
  root.add(frame);
  const live = new Color(0x67ffde);
  const low = new Color(0xffa24a);
  let cells: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  /** One that is parked has its screen asleep, with nothing on it but how full it is. */
  const asleep = () => {
    const strip = new Forge(0);
    for (let i = 0; i < CELLS; i++)
      strip.box(0xffffff, [0.066, 0.3, 0.001], {
        at: [(i - (CELLS - 1) / 2) * 0.1, 0, 0],
        grain: 0,
      });
    cells = new Mesh(strip.build(0.0001), new MeshBasicMaterial());
    pane.add(cells);
    return cells;
  };
  return {
    root,
    /** Lights whole cells, so the level reads at a glance and without colour. */
    meter(charge: number) {
      const { geometry, material } = cells ?? asleep();
      const lit = charge > 0 ? Math.max(1, Math.round(charge * CELLS)) : 0;
      geometry.setDrawRange(0, (lit * geometry.getAttribute('position').count) / CELLS);
      material.color.copy(lit <= 2 ? low : live);
    },
    /** Whether its battery is in. */
    battery(there: boolean) {
      battery.visible = there;
    },
    spin(angle: number) {
      for (const [i, fan] of fans.entries()) fan.rotation.x = i ? angle : -angle;
    },
    dispose() {
      root.removeFromParent();
      for (const geometry of [body.geometry, battery.geometry, blade]) geometry.dispose();
      cells?.geometry.dispose();
      cells?.material.dispose();
      paint.dispose();
    },
  };
}

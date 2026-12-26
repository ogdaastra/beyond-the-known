/** Every broken piece that lies in the sea, made from the model of what it was. */
import type { BufferGeometry } from 'three';
import { atlasParts, Rig, solidAtlas, Stance } from '../../src/expedition/atlas-model';
import { Forge } from '../../src/expedition/forge';
import { horizonParts } from '../../src/expedition/horizon-model';
import { mantaParts, strippedCabin } from '../../src/expedition/manta-model';
import { striderParts } from '../../src/expedition/strider-model';
import { dark, hazard, ivory, orange, steel } from '../../src/expedition/wreck-parts';
import { arm, box, helmet, kit, leg, lid, suits, torso, type KitName, type SuitName } from './kit';
import { Wreckage, type Triple } from './soup';

const HALF = Math.PI / 2;
const of = (shape: BufferGeometry) => new Wreckage(shape);
const drawn = (make: (f: Forge) => void) => {
  const f = new Forge(0);
  make(f);
  return of(f.buildSmooth(0, 0.6));
};
let count = 0;
/** Every shape is broken in a way of its own, and the same way each time. */
const seeded = () => ++count * 1.37;

/** How a thing is laid in its case, and how it lies outside it. */
interface Packing {
  readonly size: readonly [long: number, wide: number];
  readonly turn?: Triple;
  /** How much larger than life the ones are that would be lost on a sea bed. */
  readonly scale?: number;
  readonly tint?: number;
}
const FLAT: Triple = [0, HALF, HALF];
const packed: Partial<Record<KitName, Packing>> = {
  swim_fins: { size: [0.95, 0.72] },
  rebreather: { size: [0.8, 0.6] },
  arc_cutter: { size: [0.78, 0.5], turn: FLAT, scale: 1.5 },
  field_lamp: { size: [0.78, 0.5], scale: 1.15 },
  pack_frame: { size: [1.25, 0.9] },
  skimmer: { size: [0.86, 0.7], scale: 1.35 },
  sample_kit: { size: [0.74, 0.46], turn: FLAT, scale: 1.6 },
  long_tongs: { size: [0.98, 0.5], turn: [0, HALF, 0], scale: 1.5 },
  tuned_pick: { size: [0.82, 0.5], turn: [0, HALF, HALF], scale: 1.6 },
  reef_lamp: { size: [0.86, 0.52], scale: 1.15, tint: 0xc9d2c4 },
  long_skimmer: { size: [0.86, 0.7], scale: 1.35, tint: 0xcfd9da },
  wide_frame: { size: [1.3, 1.1], tint: 0xcfd9da },
  fine_cutter: { size: [0.86, 0.5], scale: 1.35, tint: 0xcfd9da },
  still_lamp: { size: [0.86, 0.52], scale: 1.15, tint: 0x6a6480 },
  sail_mantle: { size: [1.3, 1.1], tint: 0x6a6480 },
  core_cutter: { size: [0.86, 0.6], scale: 1.4, tint: 0x6a6480 },
  evening_lamp: { size: [0.86, 0.52], scale: 1.15, tint: 0xa7b0b4 },
  vigil_lamp: { size: [0.8, 0.6], scale: 1.3, tint: 0xa7b0b4 },
};

/** In what is left of its case, which has burst open on one side. */
function cased(name: KitName, { size, turn, scale = 1, tint = ivory }: Packing) {
  const seed = seeded();
  const [long, wide] = size;
  const case_ = of(box(long, wide, tint))
    .refine(0.16)
    .dent([long * 0.3, 0.12, wide * 0.5], 0.4, [-0.05, -0.04, -0.12])
    .tear([long * 0.36, 0, wide * 0.3], [1, 0.25, 0.75], 0.09, seed, 2);
  return case_
    .join(
      middled(of(kit[name]()).turn(turn ?? [0, 0, 0])),
      [-long * 0.05, Math.min(0.24, wide * 0.42) * 0.46, -wide * 0.03],
      [0.04, 0.09, 0.02],
      scale,
    )
    .age(seed, 0.42);
}
/** What is left of one that nothing held on to. */
function strewn(name: KitName, { size, turn, scale = 1, tint = ivory }: Packing) {
  const seed = seeded();
  const [long, wide] = size;
  const thing = of(kit[name]())
    .turn(turn ?? [0, 0, 0])
    .bend(([x, y, z]) => [x * scale, y * scale, z * scale]);
  grounded(thing);
  const [low, high] = thing.reach(0);
  thing
    .tear([low + (high - low) * 0.7, 0.05, 0], [1, 0.2, 0.35], 0.045 * scale, seed, 3)
    .largest(0.05 * scale)
    .turn([0.12, 0.3, 0.1]);
  grounded(thing);
  return drawn(() => undefined)
    .join(
      of(lid(long, wide, tint))
        .refine(0.2)
        .dent([0, 0, 0], long * 0.5, [0, -0.05, 0]),
      [0.1, 0, -wide * 0.3],
      [0.1, 0.5, 0.06],
    )
    .join(thing, [-0.12, 0.05, wide * 0.32])
    .age(seed, 0.5);
}

/** Stands it on Y = 0. */
function grounded(one: Wreckage): Wreckage {
  return one.shift([0, -one.reach(1)[0], 0]);
}

/** A module that came off the hull it was made for: torn through once, and once knocked in. */
function parted(name: KitName, side: 1 | -1, share: number, lean: Triple = [0.08, 0, 0.1]) {
  const seed = seeded();
  const thing = of(kit[name]());
  const [low, high] = thing.reach(0);
  const [, top] = thing.reach(1);
  const at = side > 0 ? low + (high - low) * share : high - (high - low) * share;
  const size = Math.max(high - low, top);
  thing
    .refine(size * 0.14)
    .dent([low + (high - low) * (side > 0 ? 0.25 : 0.75), top, 0], size * 0.4, [
      0.02,
      -size * 0.09,
      size * 0.05,
    ])
    .tear([at, 0, 0], [side, 0.25, 0.2], Math.min(0.12, size * 0.075), seed)
    .largest(0.11)
    .turn(lean);
  return grounded(thing).age(seed, 0.55);
}

const suited = (name: SuitName) => {
  const cut = suits[name];
  const whole = () =>
    // The chest, crushed, with the helmet rolled off it.
    grounded(
      of(torso(cut))
        .refine(0.09)
        .dent([0.02, 0.42 * cut.bulk, 0.08], 0.32, [0.02, -0.2 * cut.bulk, -0.04])
        .tear([0.3, 0.1, 0], [1, 0.1, 0.4], 0.07, seeded(), 3)
        .line(0.014, 0.22)
        .join(
          of(arm(cut)).tear([0.4, 0, 0], [1, 0, 0.3], 0.05, seeded(), 4),
          [-0.18, 0.12, 0.42],
          [0.2, 1.1, -0.14],
        )
        .turn([0.18, 0, -0.06]),
    ).age(seeded(), 0.5);
  const head = () =>
    grounded(
      of(helmet(cut))
        .refine(0.07)
        .dent([0.1, 0.4 * cut.bulk, 0.1], 0.24, [-0.05, -0.12, -0.06])
        .tear([0.13, 0.2, -0.05], [1, 0.4, -0.5], 0.05, seeded(), 3)
        .line(0.012, 0.22)
        .turn([0.3, 0, 0.25]),
    )
      .join(of(arm(cut)).turn([0, 0.7, -0.05]), [0.24, 0.09 * cut.bulk, 0.42])
      .age(seeded(), 0.45);
  const legs = () =>
    grounded(
      of(leg(cut))
        .turn([0.2, 0.2, 0])
        .join(
          of(leg(cut)).tear([0.55, 0, 0], [1, 0.2, 0], 0.06, seeded(), 4),
          [0.06, 0.02, 0.36],
          [-1.1, -0.25, 0.02],
        ),
    ).age(seeded(), 0.5);
  return { whole, head, legs };
};

/** The suit with arms that somebody sits in, as it stands with nobody in it. */
const atlas = (() => {
  let made: BufferGeometry | null = null;
  return () => {
    if (!made) {
      atlasParts();
      const rig = new Rig();
      rig.pose(new Stance());
      made = solidAtlas(rig);
    }
    return of(made);
  };
})();

const vehicles: Record<string, () => Wreckage> = {
  // Nose along -Z, as in the game. The front half with its canopy frame, rolled on its side.
  manta_nose: () =>
    grounded(
      of(mantaParts().body)
        .keep(([, , z]) => z < 0.9)
        .refine(0.3)
        .dent([-0.7, 0.5, -1.4], 1.1, [0.3, -0.24, 0.16])
        .tear([0, 0, 0.35], [0.25, 0.1, 1], 0.2, 3)
        .tear([1.25, 0, 0], [1, 0.1, 0.1], 0.16, 5)
        .line(0.03)
        .join(of(strippedCabin()).tear([0, 0, 0.3], [0, 0, 1], 0.1, 8))
        .turn([0.1, 0.1, -0.42]),
    ).age(1, 0.6),
  manta_wing: () =>
    grounded(
      of(mantaParts().body)
        .keep(([x]) => x > 0.4)
        .tear([0.95, 0, 0], [-1, 0.1, 0.2], 0.17, 11)
        .line(0.03)
        .turn([0.1, 0.4, 0.16]),
    ).age(2, 0.65),
  manta_motor: () =>
    grounded(
      of(mantaParts().starboard)
        .refine(0.2)
        .dent([0.1, 0.3, -0.3], 0.5, [-0.1, -0.16, 0.06])
        .tear([0, 0, 0.34], [0.1, 0.3, 1], 0.1, 14)
        .join(of(mantaParts().rotor), [0, 0, -0.12], [0.1, 0.08, 0.4])
        .turn([-0.5, 0.2, 0.3]),
    ).age(3, 0.5),
  manta_tail: () =>
    grounded(
      of(mantaParts().body)
        .keep(([x, , z]) => z > 0.2 && Math.abs(x) < 1.6)
        .tear([0, 0, 0.75], [0.1, -0.1, -1], 0.18, 17)
        .line(0.03)
        .turn([0.14, 0, 0.5]),
    ).age(4, 0.6),
  strider_cab: () =>
    grounded(
      of(striderParts().hull)
        .refine(0.4)
        .dent([0.9, 2.4, -1.2], 1.4, [-0.24, -0.4, 0.2])
        .tear([0, 0, -0.35], [0.15, 0.3, 1], 0.24, 21)
        .line(0.04)
        .turn([0.08, 0.1, 0.3]),
    ).age(5, 0.6),
  strider_wheel: () =>
    grounded(
      of(striderParts().wheel)
        .refine(0.2)
        .turn([0, 0, HALF - 0.2])
        .join(
          of(striderParts().arm).tear([0, 0, 0.35], [0, 0, 1], 0.09, 24),
          [0.2, 0.16, -0.7],
          [0.05, 0.9, 0.3],
        ),
    ).age(6, 0.55),
  strider_door: () =>
    grounded(
      of(striderParts().door)
        .refine(0.25)
        .dent([0.3, 1.1, 0], 0.9, [0, 0, 0.22])
        .tear([0, 2.0, 0], [0.35, 1, 0], 0.1, 27)
        .line(0.04)
        .turn([-HALF + 0.12, 0, 0.07]),
    ).age(7, 0.5),
  atlas_arm: () => {
    const one = atlas()
      .keep(([x, y]) => x > 1.05 && y > 0.75)
      .tear([1.24, 0, 0], [-1, 0.2, 0], 0.08, 31)
      .turn([1.35, 0.3, 0.1]);
    return grounded(one).age(8, 0.5);
  },
  atlas_leg: () =>
    grounded(
      atlas()
        .keep(([x, y]) => x > 0.06 && x < 1.32 && y < 2.1 && (x < 1.1 || y < 0.9))
        .tear([0, 1.62, 0], [0.1, 1, 0.2], 0.11, 34)
        .largest(0.07)
        .turn([-1.42, 0.2, 0.1]),
    ).age(9, 0.5),
  atlas_ball: () =>
    grounded(
      atlas()
        .keep(([x, y, z]) => Math.abs(x) < 1.02 && y > 1.9 && y < 4.1 && z < 0.1)
        .tear([0, 3, -0.25], [0.12, 0.35, 1], 0.14, 37)
        .largest(0.09)
        .turn([0.75, 0.2, 0.25]),
    ).age(10, 0.55),
  atlas_back: () =>
    grounded(
      atlas()
        .keep(([x, y, z]) => Math.abs(x) < 1.15 && y > 1.9 && z > 0.3 && y < 4.4)
        .tear([0, 0, 0.55], [0, 0.15, -1], 0.12, 41)
        .tear([-0.7, 0, 0], [-1, 0, 0], 0.1, 42)
        .turn([-1.2, 0.1, 0]),
    ).age(11, 0.55),
  // Eight metres of a ship that never sailed.
  horizon_ribs: () =>
    grounded(
      of(horizonParts().skeleton)
        .keep(([x, y, z]) => x < -2.3 && z > -4 && z < 5.6 && y < 1.7)
        .tear([0, 0, 3.6], [0.1, 0.1, 1], 0.3, 45)
        .tear([0, 0, -2.6], [0.1, 0, -1], 0.3, 46)
        .tear([-2.7, 0, 0], [1, 0.1, 0.1], 0.25, 47)
        .largest(0.2)
        .turn([0.06, 0, 0.55]),
    ).age(12, 0.55),
  horizon_side: () =>
    grounded(
      of(horizonParts().shell)
        .keep(([x, y, z]) => x > 1 && y < 1.4 && z < -4 && z > -13)
        .tear([0, 0, -6], [0.1, 0.1, 1], 0.32, 51)
        .tear([0, 0, -11], [0.2, 0.1, -1], 0.32, 52)
        .tear([2, 0, 0], [-1, 0, 0], 0.2, 53)
        .largest(0.2)
        .line(0.07)
        .turn([0.05, 0.2, 1.35]),
    ).age(13, 0.6),
  horizon_bow: () =>
    grounded(
      of(horizonParts().shell)
        .keep(([, , z]) => z < -13)
        .tear([0, 0, -15.4], [0.15, 0.3, 1], 0.36, 55)
        .line(0.07)
        .turn([-0.16, 0, 0.7]),
    ).age(14, 0.6),
  horizon_keel: () =>
    grounded(
      of(horizonParts().skeleton)
        .keep(([, y, z]) => z > 6 && z < 15 && y < 1.2)
        .tear([0, -1.2, 0], [0.2, 1, 0], 0.3, 57)
        .tear([0, 0, 12.4], [0.2, 0, 1], 0.3, 58)
        .tear([0, 0, 7.6], [0, 0.2, -1], 0.3, 59)
        .turn([-0.05, 0, -0.25]),
    ).age(15, 0.55),
};

/** What lies about with them and tells nothing. */
const props: Record<string, () => Wreckage> = {
  crate: () =>
    of(box(1.7, 1.15, 0xc9cfc4))
      .bend(([x, y, z]) => [x, y * 2.1, z])
      .refine(0.3)
      .dent([0.6, 0.6, 0.5], 0.8, [-0.16, -0.12, -0.24])
      .tear([0.5, 0, 0.3], [1, 0.3, 0.8], 0.16, 61, 2)
      .age(61, 0.6),
  crate_side: () =>
    of(lid(1.6, 1.05, 0xc9cfc4))
      .refine(0.25)
      .dent([0.2, 0, 0.1], 0.8, [0, 0.14, 0])
      .tear([-0.5, 0, -0.2], [-1, 0, -0.6], 0.12, 63, 2)
      .age(63, 0.7),
  panel: () =>
    of(kit.lacquered_hull())
      .bend(([x, y, z]) => [x * 0.8, y * 0.7, z * 0.7])
      .tear([0.3, 0, 0.1], [1, 0, 0.5], 0.16, 65)
      .age(65, 0.8),
  // Webbing that held it all, in loops where it fell.
  straps: () =>
    drawn((f) => {
      for (let i = 0; i < 4; i++) {
        const lean = i * 0.9;
        const at = (t: number, side: number): Triple => {
          const u = t - 0.5;
          const [x, z] = [u * 2.1, 0.3 * Math.sin(t * 7 + i * 2) + side * 0.035];
          const y =
            0.035 + 0.07 * Math.abs(Math.sin(t * 5.5 + i)) ** 2 + side * 0.02 * Math.sin(t * 9);
          return [
            x * Math.cos(lean) - z * Math.sin(lean),
            y,
            x * Math.sin(lean) + z * Math.cos(lean),
          ];
        };
        const tint = i % 2 ? 0x9a5a32 : 0x3a474e;
        for (let k = 0; k < 16; k++) {
          const [a, b] = [k / 16, (k + 1) / 16];
          f.quad(at(a, -1), at(a, 1), at(b, 1), at(b, -1), [tint]);
        }
        const [x, y, z] = at(0.02, 0);
        f.panel(steel, [0.13, 0.03, 0.1], { at: [x, y + 0.01, z], turn: [0, -lean, 0] }, 0.012);
      }
    }).age(67, 0.3),
  /** A weight on a line, with a clamp for whatever was sent down on it. */
  sinker: () =>
    drawn((f) => {
      f.tube(0x55606a, 0.3, 0.42, 0.62, 12, { at: [0, 0.3, 0], tip: 0x7b8790 });
      f.tube(hazard, 0.36, 0.38, 0.09, 12, { at: [0, 0.36, 0] });
      f.hoop(steel, 0.13, 0.035, 14, { at: [0, 0.7, 0] });
      let [x, y, z] = [0, 0.78, 0];
      for (let i = 0; i < 26; i++) {
        const a = i * 0.34;
        const [nx, ny, nz] = [
          x + 0.17 * Math.cos(a * 0.7 + 0.4),
          Math.max(0.03, y - (i < 6 ? 0.15 : 0.02)),
          z + 0.17 * Math.sin(a * 0.9),
        ];
        const long = Math.hypot(nx - x, ny - y, nz - z);
        f.tube(0x2c3338, 0.02, 0.02, long * 1.15, 6, {
          at: [(x + nx) / 2, (y + ny) / 2, (z + nz) / 2],
          turn: [0, -Math.atan2(nz - z, nx - x), HALF + Math.asin((ny - y) / long)],
        });
        [x, y, z] = [nx, ny, nz];
      }
    }).age(69, 0.45),
  /** Four legs and a ring, where something hung to be tried under load. */
  rig: () =>
    grounded(
      drawn((f) => {
        for (const [i, a] of [0.4, 1.97, 3.54, 5.1].entries()) {
          const [x, z] = [Math.cos(a), Math.sin(a)];
          const steps = i === 2 ? 4 : 7;
          for (let k = 0; k < steps; k++) {
            const t = (k + 0.5) / 7;
            f.tube(orange, 0.05, 0.05, 0.36, 8, {
              at: [x * (1.15 - t * 0.55), t * 2.2, z * (1.15 - t * 0.55)],
              turn: [-z * 0.24, 0, x * 0.24],
              tip: 0xb8562e,
            });
          }
          f.panel(steel, [0.4, 0.06, 0.4], { at: [x * 1.18, 0.03, z * 1.18] }, 0.02);
        }
        f.hoop(steel, 0.62, 0.05, 24, { at: [0, 2.16, 0], turn: [HALF, 0, 0] });
        f.hoop(steel, 0.86, 0.035, 24, { at: [0, 1.05, 0], turn: [HALF, 0, 0] });
        f.box(steel, [1.24, 0.08, 0.08], { at: [0, 2.16, 0] });
        f.tube(dark, 0.09, 0.09, 0.26, 10, { at: [0.1, 2.0, 0] });
      })
        .refine(0.4)
        .dent([-0.5, 2.1, -0.4], 1.1, [0.1, -0.5, 0.15])
        .turn([0.05, 0, 0.09]),
    ).age(71, 0.5),
};

const modules: Partial<Record<KitName, readonly Triple[]>> = {
  cargo_pod: [[0.4, 0, 0.12]],
  long_cell: [[0.1, 0, 0.08]],
  soft_ducts: [[0.24, 0, 0.1]],
  wide_lamps: [[0.3, 0, 0.05]],
  sounder: [[0.5, 0, 0.5]],
  pressure_frame: [[0.16, 0, 0.06]],
  race_fans: [[0.3, 0, -0.1]],
  lacquered_hull: [[0.1, 0, 0.12]],
  timed_fans: [[-0.26, 0, 0.12]],
  trench_frame: [[0.2, 0, 0.05]],
  storm_cell: [[0.2, 0, 0.1]],
  hull_armour: [[-0.14, 0, 0.12]],
  draught_frame: [[0.24, 0, 0.05]],
  still_frame: [[0.3, 0, 0.04]],
  light_bar: [[0.5, 0, 0.1]],
  cell_rack: [[0.5, 0, 0.1]],
  twin_jets: [[0.3, 0, 0.2]],
  second_basket: [[0.3, 0, 0.12]],
  lamp_crown: [[0.34, 0, 0.14]],
  deep_frame: [[0.3, 0, 0.1]],
  heavy_cutter: [[0.1, 0, 0.25]],
  draught_brace: [[0.34, 0, 0.1]],
  still_brace: [[0.3, 0, 0.12]],
  pressure_ribs: [[0.2, 0, 0.05]],
  silent_screws: [[0.3, 0, 0.2]],
  long_cells: [[0.16, 0, 0.06]],
  flood_array: [[0.4, 0, 0.05]],
  heavy_plating: [[0.12, 0, 0.1]],
  leaning_vanes: [[0.3, 0, 0.14]],
  pearl_cell: [[0.2, 0, 0.1]],
  pearl_bank: [[0.16, 0, 0.08]],
  hull_scanner: [[0.2, 0, 0.3]],
};

/** Everything that belongs to a rover is taken from the rover. */
const rover: Record<string, () => Wreckage> = {
  deep_treads: () =>
    grounded(
      of(striderParts().treads)
        .refine(0.25)
        .tear([0, 0.12, 0], [0.2, 1, 0.3], 0.1, 81)
        .turn([0, 0, 1.2]),
    ),
  sprung_arms: () =>
    grounded(
      of(striderParts().arm)
        .join(
          drawn((f) => {
            for (let i = 0; i < 9; i++)
              f.hoop(0xe8a13c, 0.1, 0.022, 14, {
                at: [0, 0.2 + i * 0.05, 0.36],
                turn: [HALF + 0.1, 0, 0],
              });
            f.tube(steel, 0.035, 0.035, 0.56, 9, { at: [0, 0.42, 0.36] });
          }),
        )
        .tear([0, 0, 0.62], [0, 0.1, 1], 0.08, 83)
        .turn([0.1, 0.3, 1.1]),
    ),
  roof_rack: () =>
    grounded(
      of(striderParts().rack)
        .refine(0.35)
        .tear([0, 0, 0.35], [0.2, 0, -1], 0.13, 85)
        .turn([0.1, 0.1, 0.16]),
    ),
  sun_film: () =>
    grounded(
      of(striderParts().film)
        .refine(0.3)
        .tear([0, 0, 0.2], [0.3, 0, 1], 0.2, 87)
        .bend(([x, y, z]) => [x, y + 0.13 * Math.sin(x * 2.4 + z * 1.6), z]),
    ),
  wading_pipe: () =>
    grounded(
      of(striderParts().snorkel)
        .refine(0.25)
        .tear([0, 3.3, 0], [0.3, 1, 0], 0.07, 89)
        .turn([1.4, 0, 0.2]),
    ),
};

export interface Shape {
  readonly name: string;
  readonly make: () => BufferGeometry;
}
const list: Shape[] = [];
const put = (name: string, make: () => Wreckage, most?: number) =>
  list.push({ name, make: () => middled(make()).build(most) });
/** Its foot is at the origin, under its middle. */
function middled(one: Wreckage): Wreckage {
  const [[x0, x1], [y0], [z0, z1]] = [one.reach(0), one.reach(1), one.reach(2)];
  return one.shift([-(x0 + x1) / 2, -y0, -(z0 + z1) / 2]);
}
for (const [name, packing] of Object.entries(packed) as [KitName, Packing][]) {
  put(`${name}_case`, () => cased(name, packing), 1700);
  put(`${name}_part`, () => strewn(name, packing), 1500);
}
for (const name of Object.keys(suits) as SuitName[]) {
  const parts = suited(name);
  put(`${name}_chest`, parts.whole, 2200);
  put(`${name}_helmet`, parts.head, 1900);
  put(`${name}_legs`, parts.legs, 1700);
}
for (const [name, [lean]] of Object.entries(modules) as [KitName, readonly Triple[]][]) {
  put(`${name}_a`, () => parted(name, 1, 0.72, lean), 1700);
  put(`${name}_b`, () => parted(name, -1, 0.56, lean && [-lean[0] * 0.7, 0.4, -lean[2]]), 1500);
}
for (const [name, make] of Object.entries(rover))
  put(`${name}_a`, () => make().age(seeded(), 0.55), 1700);
for (const [name, make] of Object.entries(vehicles))
  put(name, make, name.startsWith('horizon') ? 5200 : 3600);
for (const [name, make] of Object.entries(props)) put(`prop_${name}`, make, 1000);
export const shapes: readonly Shape[] = list;

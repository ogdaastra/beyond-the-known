import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
} from 'three';
import type { ExperimentDefinition, Grasp, ItemDefinition } from '../contracts';
import { facing } from '../core/grasps';
import { ChargerDisplay, chargerShapes, type Charging } from './charger-model';
import { thrown } from './at-hand';
import { dockLamp, dockLever, leverAt, leverTab, leverTurn, SWITCHED } from './dock-switch';
import { Forge } from './forge';
import { blossom, houseplant, lampShade, weave } from './cabin-pieces';
import { dishAt, greensAt, holoLight, lampPool, shaft, showAt, trialAt } from './habitat-furniture';
import { greens } from './cabin-kitchen';
import type { Swinging } from './chime-swing';
import { HOOP, pipes } from './chime-swing';
import { chimeDisc, chimePipe } from './habitat-chime';
import { bellHub, pumpAt, pumpLever, pumpTurn } from './habitat-outposts';
import { hub, rotor } from './yard-machines';
import { solidsOf } from './habitat-solids';
import type { Habitats, Home, Piece } from './habitats';
import { FLOWERS, lampColours } from './home-life';
import { onShow } from './keepsakes';
import { uneven } from '../core/uneven';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);
const gold = new Color(0xffc27a);
/** From where the blades of a turbine turn to the top of a bell, where the same ones lie flat. */
const upright = new Matrix4()
  .makeRotationZ(Math.PI / 2)
  .setPosition(...bellHub)
  .multiply(new Matrix4().makeTranslation(-hub[0], -hub[1], -hub[2]));
/** Every rug is woven in a colour of its own. */
const wools = [0xb4502e, 0x3d6a70, 0x8a7a3a, 0x7a4a5a, 0x4a6a48] as const;

/** Something the size of a hand, in the likeness of what is on show. */
function specimen(category: ItemDefinition['category']): BufferGeometry {
  const f = new Forge(0);
  const pale = { tip: 0xffffff };
  if (category === 'crystal') {
    f.spar(0xb8b8b8, 0xffffff, 0.055, 0.3, { at: [0, -0.16, 0] });
    f.spar(0xa8a8a8, 0xffffff, 0.035, 0.18, { at: [0.05, -0.15, 0.03], turn: [0.4, 0, -0.4] });
    f.spar(0xa8a8a8, 0xffffff, 0.03, 0.15, { at: [-0.05, -0.15, -0.02], turn: [-0.3, 0, 0.5] });
  } else if (category === 'organic') {
    for (let i = 0; i < 9; i++)
      f.leaf(0x8a8a8a, 0xffffff, 0.24 + (i % 3) * 0.05, 0.06, 0.12, {
        at: [0, -0.16, 0],
        turn: [0, i * 2.4, 0],
      });
  } else if (category === 'mineral') {
    f.rock(0x9a9a9a, 0.12, { ...pale, scale: [1.1, 0.8, 0.9], grain: 0.2 });
    f.rock(0x8a8a8a, 0.07, { ...pale, at: [0.1, -0.05, 0.05], grain: 0.2 });
  } else {
    // Made things: a neat part on a stand, which is how they come off the bench.
    f.panel(0xe0e0e0, [0.2, 0.13, 0.15], { ...pale, grain: 0 });
    f.tube(0x909090, 0.05, 0.05, 0.17, 12, { turn: [Math.PI / 2, 0, 0], grain: 0 });
    f.box(0x707070, [0.21, 0.02, 0.16], { at: [0, 0.03, 0], grain: 0 });
  }
  return f.buildSmooth(0);
}

/** Shapes that every habitat shares. Each is made the first time something needs it. */
export class DressingShapes {
  private readonly made = new Map<string, BufferGeometry>();
  /** For the look of whatever is on show. */
  items: ReadonlyMap<string, ItemDefinition> = new Map();
  /** For the look of whatever is being tried. */
  experiments: ReadonlyMap<string, ExperimentDefinition> = new Map();
  get(name: string, make: () => BufferGeometry): BufferGeometry {
    let shape = this.made.get(name);
    if (!shape) this.made.set(name, (shape = make()));
    return shape;
  }
  dispose(): void {
    for (const shape of this.made.values()) shape.dispose();
    this.made.clear();
  }
}

export interface Paints {
  /** Lit by the sky and the sea. */
  readonly outside: Material;
  /** Baked, and dimmed with the rest of the room. */
  readonly inside: (shape: BufferGeometry) => Material;
  /** Shines by itself, and goes out with the power. */
  readonly lamp: Material;
  /** Adds light to what is behind it. */
  readonly shine: Material;
}

/** The part of a light switch that is pressed, on its plate. It tips about its middle. */
const rocker = (): BufferGeometry =>
  new Forge(0)
    .panel(0x7fe0d2, [0.018, 0.1, 0.07], { grain: 0 }, 0.004)
    .box(0x2a5a58, [0.003, 0.004, 0.05], { at: [-0.0095, 0, 0], grain: 0 })
    .buildSmooth(0);
const TIPS = 0.17;
const ROCKER = 0.013;

interface Thrown {
  readonly piece: Piece;
  readonly kind: 'dock' | 'pump';
  readonly base: Matrix4;
  /** As it lies now, in the home. */
  readonly now: Matrix4;
}

/** Whatever moves, grows or changes in a home, drawn apart from its merged walls. */
export class Dressing {
  private readonly batches: InstancedMesh[] = [];
  private rotors: InstancedMesh | null = null;
  private turbines: readonly Matrix4[] = [];
  private turned = 0;
  private chimes: readonly { readonly piece: Piece; readonly base: Matrix4 }[] = [];
  private pipes: readonly (InstancedMesh | null)[] = [];
  private discs: InstancedMesh | null = null;
  private beds: readonly { readonly piece: Piece; readonly base: Matrix4 }[] = [];
  private salad: InstancedMesh | null = null;
  private pools: InstancedMesh | null = null;
  private lenses: InstancedMesh | null = null;
  private chargers: { readonly pieces: readonly Piece[]; readonly display: ChargerDisplay } | null =
    null;
  /** Levers on a wall, each as far over as it is now, and the switches of the lights. */
  private throws: Thrown[] = [];
  private readonly over = new Map<string, number>();
  private readonly levers: Record<Thrown['kind'], InstancedMesh | null> = {
    dock: null,
    pump: null,
  };
  private plates: readonly Matrix4[] = [];
  private rockers: InstancedMesh | null = null;
  private tipped = 0;
  private flipped = NaN;
  private readonly shown: { readonly mesh: InstancedMesh; readonly base: Matrix4 }[] = [];
  private readonly trials: {
    readonly piece: Piece;
    readonly mesh: InstancedMesh;
    readonly light: InstancedMesh;
    readonly tint: Color;
    readonly base: Matrix4;
  }[] = [];

  constructor(
    private readonly root: Group,
    private readonly shapes: DressingShapes,
    private readonly paints: Paints,
    private readonly habitats: Habitats,
    private readonly home: Home,
  ) {}

  clear(): void {
    for (const batch of this.batches.splice(0)) {
      this.root.remove(batch);
      batch.dispose();
    }
    this.chargers?.display.dispose();
    this.chargers = null;
    this.rockers = this.levers.dock = this.levers.pump = null;
    this.rotors = this.salad = this.pools = this.lenses = this.discs = null;
    this.pipes = [];
    this.shown.length = this.trials.length = 0;
  }

  private many(
    name: string,
    geometry: BufferGeometry,
    material: Material | Paints['inside'],
    count: number,
  ): InstancedMesh | null {
    if (!count) return null;
    const paint = typeof material === 'function' ? material(geometry) : material;
    const mesh = new InstancedMesh(geometry, paint, count);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    this.batches.push(mesh);
    return mesh;
  }

  private stand(piece: Piece): Matrix4 {
    const { x, y, z, angle } = this.habitats.pose(this.home, piece);
    return new Matrix4().makeRotationY(angle).setPosition(x, y, z);
  }

  rebuild(pieces: readonly Piece[]): void {
    this.clear();
    const of = (shape: string) =>
      pieces.filter((piece) => this.habitats.module(piece.module).shape === shape);
    this.turbines = [
      ...of('turbine').map((piece) => this.stand(piece)),
      ...of('bell').map((piece) => this.stand(piece).multiply(upright)),
    ];
    this.rotors = this.many(
      'habitat-rotors',
      this.shapes.get('rotor', rotor),
      this.paints.outside,
      this.turbines.length,
    );
    this.spin(0);

    const { shapes, paints } = this;
    this.chimes = of('chime').map((piece) => ({ piece, base: this.stand(piece) }));
    this.pipes = pipes.map((_, i) =>
      this.many(
        'habitat-chime-pipe',
        shapes.get(`pipe-${String(i)}`, () => chimePipe(i)),
        paints.outside,
        this.chimes.length,
      ),
    );
    this.discs = this.many(
      'habitat-chime-disc',
      shapes.get('chime-disc', chimeDisc),
      paints.outside,
      this.chimes.length,
    );
    this.hang(() => null);
    this.beds = of('garden').map((piece) => ({ piece, base: this.stand(piece) }));
    this.salad = this.many(
      'habitat-salad',
      shapes.get('greens', greens),
      paints.inside,
      this.beds.length * greensAt.length,
    );
    this.settle('habitat-rugs', shapes.get('weave', weave), paints.inside, of('rug'), ({ id }) => [
      wools[id % wools.length] ?? wools[0],
      1,
    ]);
    const lamps = of('lamp');
    const colour = ({ style = 0 }: Piece) => lampColours[style] ?? lampColours[0];
    this.settle('habitat-shades', shapes.get('shade', lampShade), paints.lamp, lamps, (piece) => [
      // Unlit, it is still a paper shade.
      colour(piece) || 0x4a463c,
      1,
    ]);
    this.pools = this.settle(
      'habitat-lamplight',
      shapes.get('pool', lampPool),
      paints.shine,
      lamps.filter((piece) => colour(piece) !== 0),
      (piece) => [colour(piece), 1],
      0.024,
    );
    this.lenses = this.settle(
      'habitat-holo-light',
      shapes.get('holo', holoLight),
      paints.shine,
      of('holo'),
      () => [0x7ff5e6, 1],
      0.765,
    );
    const pots = of('pot');
    this.settle(
      'habitat-houseplants',
      shapes.get('houseplant', houseplant),
      paints.inside,
      pots,
      ({ style = 0 }) => [0xffffff, 0.5 + 0.12 * style],
      0.3,
    );
    this.settle(
      'habitat-blossom',
      shapes.get('blossom', blossom),
      paints.inside,
      pots.filter(({ style = 0 }) => style >= FLOWERS),
      () => [0xffffff, 1.05],
      0.3,
    );
    for (const piece of of('vitrine')) {
      const item = shapes.items.get(piece.shows ?? '');
      if (!item) continue;
      const mesh = this.many(
        'habitat-specimen',
        item.category === 'keepsake'
          ? shapes.get(`show-${item.icon}`, () => onShow(item.icon))
          : shapes.get(`show-${item.category}`, () => specimen(item.category)),
        paints.inside,
        1,
      );
      if (!mesh) continue;
      // A keepsake has its own colours.
      const tint = item.category === 'keepsake' ? 0xffffff : item.tint;
      mesh.setColorAt(0, this.tint.set(tint).multiplyScalar(1.5));
      this.shown.push({ mesh, base: this.stand(piece) });
    }
    for (const piece of of('lab')) {
      const trial = shapes.experiments.get(piece.trial ?? '');
      const item = shapes.items.get(trial?.needs[0]?.item ?? '');
      if (!item) continue;
      const { category } = item;
      const mesh = this.many(
        'habitat-trial',
        shapes.get(`show-${category}`, () => specimen(category)),
        paints.inside,
        1,
      );
      const light = this.many('habitat-trial-light', shapes.get('shaft', shaft), paints.shine, 1);
      if (!mesh || !light) continue;
      mesh.setColorAt(0, this.tint.set(item.tint).multiplyScalar(1.7));
      const base = this.stand(piece);
      this.local.makeTranslation(...dishAt);
      light.setMatrixAt(0, this.work.multiplyMatrices(base, this.local));
      this.trials.push({ piece, mesh, light, tint: new Color(item.tint), base });
    }
    const docks = of('dock');
    this.throws = [
      ...docks.map((piece) => this.worked(piece, leverAt, 'dock')),
      ...[...of('pod'), ...of('bell')].map((piece) => this.worked(piece, pumpAt, 'pump')),
    ];
    for (const [kind, name, make] of [
      ['dock', 'habitat-dock-levers', dockLever],
      ['pump', 'habitat-pump-levers', pumpLever],
    ] as const)
      this.levers[kind] = this.many(
        name,
        shapes.get(name, make),
        paints.inside,
        this.throws.filter((one) => one.kind === kind).length,
      );
    this.plates = pieces.flatMap((piece) =>
      solidsOf(this.habitats.module(piece.module).shape)
        .filter(({ lights }) => lights)
        .map(({ at, turn }) =>
          this.stand(piece).multiply(new Matrix4().makeRotationY(turn).setPosition(...at)),
        ),
    );
    this.rockers = this.many(
      'habitat-switches',
      shapes.get('rocker', rocker),
      paints.inside,
      this.plates.length,
    );
    this.flipped = NaN;
    this.settle(
      'habitat-dock-lamps',
      shapes.get('dock-lamp', dockLamp),
      paints.lamp,
      docks,
      ({ uncharged }) => [uncharged ? SWITCHED.off : SWITCHED.on, 1],
    );
    const chargers = of('charger');
    if (chargers.length) {
      const battery = shapes.get('battery', chargerShapes.battery);
      const display = new ChargerDisplay(
        {
          battery,
          segment: shapes.get('charge', chargerShapes.segment),
        },
        paints.inside(battery),
        paints.lamp,
        chargers.map((piece) => this.stand(piece)),
      );
      this.root.add(display.batteries, display.meters);
      this.chargers = { pieces: chargers, display };
    }
    this.present(0);
  }

  private readonly tint = new Color();
  /** Things that change when somebody changes them, and otherwise keep still. */
  private settle(
    name: string,
    geometry: BufferGeometry,
    material: Material | Paints['inside'],
    pieces: readonly Piece[],
    look: (piece: Piece) => readonly [colour: number, size: number],
    up = 0,
  ): InstancedMesh | null {
    const mesh = this.many(name, geometry, material, pieces.length);
    for (const [i, piece] of pieces.entries()) {
      const [colour, size] = look(piece);
      this.local.makeScale(size, size, size).setPosition(0, up, 0);
      mesh?.setMatrixAt(i, this.work.multiplyMatrices(this.stand(piece), this.local));
      mesh?.setColorAt(i, this.tint.set(colour));
    }
    return mesh;
  }

  private readonly work = new Matrix4();
  private readonly local = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3(1, 1, 1);
  private readonly face = new Quaternion();

  private worked(piece: Piece, [x, y, z]: readonly [number, number, number], kind: Thrown['kind']) {
    const base = this.stand(piece).multiply(new Matrix4().makeTranslation(x, y, z));
    return { piece, kind, base, now: base.clone() };
  }
  /** Everything that a hand has thrown is on its way over. */
  private throwOver(dt: number, still: boolean, wet: (piece: Piece) => boolean): void {
    const { rockers, plates, over, levers } = this;
    const seen = { dock: 0, pump: 0 };
    for (const { piece, kind, base, now } of this.throws) {
      const key = `${kind}${String(piece.id)}`;
      const goal = Number(kind === 'dock' ? !!piece.uncharged : wet(piece));
      const far = thrown(over.get(key) ?? goal, goal, dt * 0.5, still);
      over.set(key, far);
      now.makeRotationX(kind === 'dock' ? leverTurn(far) : pumpTurn(far)).premultiply(base);
      const mesh = levers[kind];
      mesh?.setMatrixAt(seen[kind]++, now);
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
    this.tipped = thrown(this.tipped, Number(!this.home.dim), dt, still);
    if (!rockers || this.flipped === this.tipped) return;
    this.flipped = this.tipped;
    for (const [i, plate] of plates.entries())
      rockers.setMatrixAt(i, this.rock(this.work).premultiply(plate));
    rockers.instanceMatrix.needsUpdate = true;
  }
  /** The upper half is in while the lights are up. */
  private rock(out: Matrix4): Matrix4 {
    return out.makeRotationZ(TIPS * (1 - 2 * this.tipped)).setPosition(-ROCKER, 0, 0);
  }

  /** The switch next to that place in the home, for a finger that turns the lights the other way. */
  switchBy({ x, y, z }: Vector3): Grasp | null {
    const far = (plate: Matrix4) => this.spot.setFromMatrixPosition(plate).distanceToSquared(where);
    const where = new Vector3(x, y, z);
    const [first] = this.plates;
    if (!first) return null;
    const plate = this.plates.reduce((best, one) => (far(one) < far(best) ? one : best), first);
    const half = this.home.dim ? 0.028 : -0.028;
    const side = facing([-0.01, half, 0], [-1, 0, 0]);
    return {
      way: 'press',
      at: (out) => this.live(this.rock(out).premultiply(plate).multiply(side)),
    };
  }
  /** The lever on a wall of that piece. */
  lever(piece: Piece, kind: Thrown['kind']): Grasp {
    const side =
      kind === 'dock'
        ? facing(leverTab, [0, 0.3, -1])
        : facing([0, -0.21, 0], [0, 0, -1], [0, 1, 0]);
    const at: Grasp['at'] = (out) => {
      const one = this.throws.find((each) => each.piece.id === piece.id && each.kind === kind);
      if (!one) return false;
      if (kind === 'pump') return this.live(out.multiplyMatrices(one.now, side));
      // Its tab is held from the front, whichever way it points.
      out.copy(side).setPosition(this.spot.set(...leverTab).applyMatrix4(one.now));
      this.work.extractRotation(one.base);
      const { x, y, z } = this.spot;
      return this.live(out.premultiply(this.work).setPosition(x, y, z));
    };
    return kind === 'dock'
      ? { way: 'pinch', at, holds: 0.4 }
      : { way: 'grip', at, thick: 0.026, holds: 0.5 };
  }
  /** From the home to the world. */
  private live(out: Matrix4): boolean {
    this.root.updateWorldMatrix(true, false);
    out.premultiply(this.root.matrixWorld);
    return true;
  }

  private spin(dt: number): void {
    const { rotors } = this;
    if (!rotors) return;
    this.turned = (this.turned + dt * 1.6) % (Math.PI * 2);
    for (const [i, base] of this.turbines.entries()) {
      this.local.compose(
        this.spot.set(...hub),
        // No two of them keep step.
        this.face.setFromAxisAngle(X, this.turned + i * 0.9),
        this.size.set(1, 1, 1),
      );
      rotors.setMatrixAt(i, this.work.multiplyMatrices(base, this.local));
    }
    rotors.instanceMatrix.needsUpdate = true;
  }

  private readonly down = new Vector3();
  /** Everything on a cord hangs where the water has swung it. */
  private hang(swing: (piece: Piece) => Swinging | null): void {
    const { discs } = this;
    if (!discs) return;
    const [hx, hy, hz] = HOOP.at;
    this.size.set(1, 1, 1);
    for (const [n, { piece, base }] of this.chimes.entries()) {
      const now = swing(piece);
      const place = (
        mesh: InstancedMesh | null,
        x: number,
        z: number,
        lean?: { x: number; z: number },
      ) => {
        this.down.set(lean?.x ?? 0, -1, lean?.z ?? 0).normalize();
        this.face.setFromUnitVectors(DOWN, this.down);
        this.local.compose(this.spot.set(hx + x, hy, hz + z), this.face, this.size);
        mesh?.setMatrixAt(n, this.work.multiplyMatrices(base, this.local));
      };
      place(discs, 0, 0, now?.disc);
      for (const [i, { turn }] of pipes.entries())
        place(
          this.pipes[i] ?? null,
          Math.cos(turn) * HOOP.out,
          Math.sin(turn) * HOOP.out,
          now?.hung[i],
        );
    }
    for (const mesh of [discs, ...this.pipes]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
  }

  private showing = 0;
  /** Whatever is under glass turns slowly, so that it can be seen from every side. */
  private present(dt: number): void {
    this.showing = (this.showing + dt * 0.4) % (Math.PI * 2);
    for (const { mesh, base } of this.shown) {
      this.local.compose(
        this.spot.set(...showAt),
        this.face.setFromAxisAngle(Y, this.showing),
        this.size.set(1, 1, 1),
      );
      mesh.setMatrixAt(0, this.work.multiplyMatrices(base, this.local));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private tried = 0;
  /** It hangs over the dish and turns. Once it is done, the light under it goes gold and beats. */
  private brew(dt: number, lit: boolean, growth: (piece: Piece) => number): void {
    if (!this.trials.length) return;
    if (lit) this.tried += dt;
    const time = this.tried;
    for (const { piece, mesh, light, tint, base } of this.trials) {
      const done = growth(piece) >= 1;
      this.local.compose(
        this.spot.set(
          trialAt[0],
          trialAt[1] + (lit ? 0.012 * uneven(time * 1.3) : -0.14),
          trialAt[2],
        ),
        this.face.setFromAxisAngle(Y, time * (done ? 0.5 : 1.6)),
        this.size.setScalar(0.62),
      );
      mesh.setMatrixAt(0, this.work.multiplyMatrices(base, this.local));
      mesh.instanceMatrix.needsUpdate = true;
      light.visible = lit;
      this.tint
        .copy(done ? gold : tint)
        .multiplyScalar(done ? 1.5 + 0.6 * Math.sin(time * 2.4) : 1.1 + 0.15 * Math.sin(time * 7));
      light.setColorAt(0, this.tint);
      if (light.instanceColor) light.instanceColor.needsUpdate = true;
    }
  }

  private sprout(growth: (piece: Piece) => number): void {
    const { salad } = this;
    if (!salad) return;
    let n = 0;
    for (const { piece, base } of this.beds) {
      const grown = 0.25 + 0.75 * growth(piece);
      for (const { at, turn, size } of greensAt) {
        this.local.compose(
          this.spot.set(...at),
          this.face.setFromAxisAngle(Y, turn),
          this.size.setScalar(size * grown),
        );
        salad.setMatrixAt(n++, this.work.multiplyMatrices(base, this.local));
      }
    }
    salad.instanceMatrix.needsUpdate = true;
  }

  update(
    dt: number,
    state: {
      readonly still: boolean;
      readonly glow: 'steady' | 'low' | 'out' | 'dead';
      readonly now: number;
      growth(piece: Piece): number;
      charging(piece: Piece): Charging;
      swing(piece: Piece): Swinging | null;
      /** The chamber with its pump on that wall is wet, or is about to be. */
      wet(piece: Piece): boolean;
    },
  ): void {
    this.throwOver(dt, state.still, (piece) => state.wet(piece));
    const { chargers } = this;
    chargers?.display.update(state.now, state.still, (i) => {
      const piece = chargers.pieces[i];
      return piece ? state.charging(piece) : { cells: [], fed: false };
    });
    this.sprout((piece) => state.growth(piece));
    if (this.pools) this.pools.visible = state.glow !== 'out' && state.glow !== 'dead';
    if (this.lenses) this.lenses.visible = state.glow === 'steady';
    this.brew(state.still ? 0 : dt, state.glow === 'steady', (piece) => state.growth(piece));
    if (state.still) return;
    this.spin(dt);
    this.hang((piece) => state.swing(piece));
    this.present(dt);
  }
}

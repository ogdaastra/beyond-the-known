import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Sphere,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import type { Grasp, Part, Vec3 } from '../contracts';
import type { Airlock } from './airlock';
import type { Charging } from './charger-model';
import { sprout } from './cabin-fittings';
import { finish } from './cabin-skin';
import type { Litter } from './sinking/litter';
import { Forge } from './forge';
import { fish, sprouts, tankWater } from './habitat-fittings';
import {
  Batch,
  fill,
  type Layer,
  modelOf,
  type ModelShop,
  passageLamps,
  passageRoom,
} from './habitat-models';
import { beamFrom } from './yard-machines';
import type { Swinging } from './chime-swing';
import { beneath, legsOf, type Leg } from './habitat-legs';
import { CEILING, DOOR_HALF, floorAt, indoors, spin, type Rect } from './habitat-shapes';
import { OVER, YARD, type Ground, type Habitats, type Home, type Piece } from './habitats';
import { Dressing, DressingShapes } from './home-dressing';
import { HomeFigures, type Menagerie } from './home-figures';
import { HomeSpaces } from './home-spaces';
import { RoomBatch } from './room-batch';
import { YOUNG } from './home-life';
import type { Glazing, Loose } from './window-self';
import { WHOLE } from './reef/age';
import { coatOf, weathered, wiped } from './reef/film';
import type { Panel } from './wall-shape';
import { doorLeaf } from './cabin-door';
import { hasShower, showerLoose, showerPlace } from './shower';

const Y = new Vector3(0, 1, 0);
const leafSide = Math.PI;

/** Metres of fog left out of an interior, so a warm room stays warm and still fades when far. */
const INDOORS = 16;
const OUTDOORS = 9;

export type Glow = 'steady' | 'low' | 'out' | 'dead';
/**
 * What is drawn of a home. One that is on its way down has left its legs, its cables and its yard
 * behind, and those are drawn by themselves.
 */
type Share = 'whole' | 'rooms' | 'ground';
const cabinLight: Record<Glow, Color> = {
  steady: new Color(1, 1, 1),
  low: new Color(0.68, 0.62, 0.58),
  // One emergency strip on its own cell.
  out: new Color(0.42, 0.13, 0.1),
  // Not even that.
  dead: new Color(0.004, 0.005, 0.008),
};
const lampLight: Record<Glow, Color> = {
  steady: new Color(1.3, 1.3, 1.3),
  low: new Color(0.72, 0.62, 0.5),
  out: new Color(0.5, 0.06, 0.04),
  dead: new Color(0.002, 0.002, 0.003),
};

/** The same rooms with the lights turned down, for looking out. */
const dimmed = { cabin: new Color(0.34, 0.28, 0.27), lamp: new Color(0.5, 0.34, 0.22) } as const;

/**
 * Unlit, baked colour with its own fog, because the sea outside does not fill the room.
 *
 * Doors `slide` into the wall: one that is scaled to a third along Z shows its last third, and the
 * rest of it is in the frame.
 */
export function interiorMaterial(
  clearance: { value: number },
  slide = false,
  /** Every shape that it paints says what it is made of (joinery.ts). */
  fine = false,
): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['clearance'] = clearance;
    if (fine) finish(shader);
    if (slide)
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float shut = max(length(instanceMatrix[2].xyz), 0.0001);
          transformed.z = min(transformed.z + ${DOOR_HALF.toFixed(3)} * (1.0 - shut), 0.0) / shut;
        #endif`,
      );
    shader.fragmentShader =
      'uniform float clearance;\n' +
      shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
          float haze = max(0.0, vFogDepth - clearance);
          #ifdef FOG_EXP2
            float fogFactor = 1.0 - exp(-fogDensity * fogDensity * haze * haze);
          #else
            float fogFactor = smoothstep(fogNear, fogFar, haze);
          #endif
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
        #endif`,
      );
  };
  material.customProgramCacheKey = () => [slide ? 'habitat-door' : 'habitat-interior', fine].join();
  return material;
}

/** Materials that every habitat shares. */
export class HabitatPaint {
  readonly hull = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.06,
  });
  readonly glass = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  readonly shade = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  /** The same under furniture, where there is no sea in between. */
  readonly contact = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    fog: false,
  });
  readonly beam = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  });
  readonly water = new MeshBasicMaterial({
    color: 0x3fa9b5,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
  readonly leaf = doorLeaf();
  readonly shower = showerLoose().bakeRoom(passageLamps(1.4), fill, passageRoom);
  readonly sprout = sprout();
  readonly fish = fish();
  /** The planet's hour, by which the hulls are grown over. */
  readonly hour = { value: 0 };
  readonly surface = new PlaneGeometry(2.6, 1.9).rotateX(-Math.PI / 2);
  readonly dressing = new DressingShapes();
  /** For hologram tables. Nobody has to have one. */
  menagerie: Menagerie | null = null;
  constructor() {
    weathered(this.hull, this.hour);
  }
  dispose(): void {
    this.dressing.dispose();
    for (const part of [this.hull, this.glass, this.shade, this.contact, this.beam, this.water])
      part.dispose();
    for (const shape of [this.leaf, this.shower, this.sprout, this.fish, this.surface])
      shape.dispose();
  }
}

type LitGround = Pick<Ground, 'heightAt'>;
type Spot = readonly [number, number, number];
type Beam = (a: Spot, b: Spot, size: readonly [number, number], tint: number) => void;

/** Legs longer than this are thicker, and tied together. */
const TALL = 2.6;
/** Rails and diagonals between two long legs. */
function lattice(a: Leg, b: Leg, beam: Beam): void {
  const bay = 2.2;
  const foot = Math.max(a.base, b.base) + 0.5;
  for (let top = Math.min(a.top, b.top) - 0.1; top - bay > foot - 0.6; top -= bay) {
    const low = Math.max(foot, top - bay);
    beam([a.x, low, a.z], [b.x, low, b.z], [0.06, 0.06], 0x5c625f);
    beam([a.x, low, a.z], [b.x, top, b.z], [0.04, 0.04], 0x5c625f);
  }
}

/** Fish in a tank that has been looked after. It starts with fewer. */
const SHOAL = 5 + YOUNG;
/** The first five are alike. The young ones each have a colour of their own. */
const scales = [0x7fe0ff, 0xffe27a, 0xd89aff, 0xff8aa0] as const;

const isBatch = (one: Object3D): one is InstancedMesh => one instanceof InstancedMesh;

/** Metres past which only what is large in a room is drawn. */
const AFAR = 30;
/** The layers that are always drawn whole. */
const merged = ['hull', 'glow', 'glass'] as const;

/** Everything drawn for one habitat. Modules are merged, and rooms that nobody sees are left out. */
export class HomeView {
  readonly root = new Group();
  private readonly clearance = { value: OUTDOORS };
  private readonly cabin = interiorMaterial(this.clearance);
  /** The same light, for shapes that say what they are made of. */
  private readonly fine = interiorMaterial(this.clearance, false, true);
  private readonly sliding = interiorMaterial(this.clearance, true, true);
  private readonly lamps = interiorMaterial(this.clearance);
  private readonly meshes: Mesh[] = [];
  private doors: InstancedMesh | null = null;
  private showers: InstancedMesh | null = null;
  private plants: InstancedMesh | null = null;
  private shoal: InstancedMesh | null = null;
  private beams: Mesh | null = null;
  /** Every mug in it, once they no longer stand where they were put. */
  litter: Litter | null = null;
  private readonly pools = new Map<number, Mesh>();
  private locks: readonly Piece[] = [];
  private baths: readonly Piece[] = [];
  /** The one whose shower is in somebody's hand. */
  private bathing: Piece | null = null;
  private beds: readonly Piece[] = [];
  private tanks: readonly Piece[] = [];
  private readonly light = new Color(1, 1, 1);
  private readonly lamp = new Color(1.3, 1.3, 1.3);
  /** The sea takes most of the light on its way to a swimmer, so the windows burn brighter. */
  private sunk = false;
  private startled = 0;
  private swum = 0;
  private readonly dressing: Dressing;
  private readonly figures: HomeFigures;
  private pieces: readonly Piece[] = [];

  constructor(
    private readonly render: { add(object: Group, layer: 'world'): void; remove(o: Group): void },
    private readonly shop: ModelShop,
    private readonly paint: HabitatPaint,
    private readonly habitats: Habitats,
    readonly home: Home,
  ) {
    this.root.name = `habitat-${String(home.id)}`;
    this.sliding.color = this.fine.color = this.cabin.color;
    this.root.position.set(...home.origin);
    this.root.rotation.y = home.heading;
    this.dressing = new Dressing(
      this.root,
      paint.dressing,
      {
        outside: paint.hull,
        inside: (shape) => this.inside(shape),
        lamp: this.lamps,
        shine: paint.beam,
      },
      habitats,
      home,
    );
    this.figures = new HomeFigures(render, habitats, home, () => paint.menagerie);
  }

  /** For whoever sees themselves in one of its windows. */
  get glazing(): Glazing {
    const mesh = (name: string) => this.meshes.find((each) => each.name === name) ?? null;
    return {
      root: this.root,
      cabin: mesh('habitat-cabin'),
      lamps: mesh('habitat-glow'),
      glass: mesh('habitat-glass'),
      loose: this.loose(),
      light: this.light,
      lamp: this.lamp,
    };
  }

  /** What a shape in its rooms is painted with. */
  private inside(shape: BufferGeometry): Material {
    return shape.hasAttribute('skin') ? this.fine : this.cabin;
  }

  /** Whatever stands or moves in its rooms, and is painted as they are. */
  private loose(): Loose[] {
    const found: Loose[] = [];
    for (const mesh of this.root.children) {
      if (!isBatch(mesh)) continue;
      if (mesh.material === this.cabin || mesh.material === this.fine)
        found.push({ mesh, paint: 'room' });
      else if (mesh.material === this.sliding) found.push({ mesh, paint: 'door' });
      else if (mesh.material === this.lamps) found.push({ mesh, paint: 'lamp' });
    }
    return found;
  }

  /** What its walls are painted with: the light in there, and how far the air is clear. */
  get room() {
    return { color: this.cabin.color, clearance: this.clearance };
  }
  /** Everything in there that something can hang on, as it is drawn, in the frame of the home. */
  panels(): Panel[] {
    const { root, cabin, fine } = this;
    root.updateWorldMatrix(true, true);
    const back = root.matrixWorld.clone().invert();
    const found: Panel[] = [];
    root.traverse((one) => {
      if (!(one instanceof Mesh) || one instanceof InstancedMesh) return;
      if (one.material !== cabin && one.material !== fine) return;
      const { geometry, matrixWorld } = one as Mesh;
      found.push({ geometry, matrix: back.clone().multiply(matrixWorld) });
    });
    return found;
  }

  /** Seen from `metres` away. Buttons and stitches are not worth drawing from across a valley. */
  from(metres: number): void {
    for (const { name, geometry } of this.meshes) {
      if (name === 'habitat-contact') geometry.setDrawRange(0, metres > AFAR ? 0 : Infinity);
    }
  }

  /** Too far away for anything small to be seen. */
  rest(): void {
    this.figures.rest();
  }

  /** Where one module stands, in the habitat's own frame. */
  matrix(piece: Omit<Piece, 'id'>): Matrix4 {
    const { x, y, z, angle } = this.habitats.pose(this.home, piece);
    return new Matrix4().makeRotationY(angle).setPosition(x, y, z);
  }

  private clear(): void {
    this.render.remove(this.root);
    this.dressing.clear();
    for (const mesh of this.meshes.splice(0)) mesh.geometry.dispose();
    for (const batch of [this.doors, this.showers, this.plants, this.shoal]) batch?.dispose();
    this.doors = this.showers = this.plants = this.shoal = null;
    this.beams = null;
    this.pools.clear();
    this.root.clear();
  }

  private place(name: string, geometry: BufferGeometry, material: Material): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.name = name;
    this.meshes.push(mesh);
    this.root.add(mesh);
    return mesh;
  }

  /** All of its rooms, of which only those are drawn that somebody can see from where they are. */
  private inSight(rooms: RoomBatch<number>, spaces: HomeSpaces): BufferGeometry {
    const { geometry, owners } = rooms.build();
    const parts = geometry.userData['parts'] as readonly Part[];
    const balls = parts.map(({ center, radius }) => new Sphere(new Vector3(...center), radius));
    geometry.userData['sight'] = spaces.over(owners, balls);
    return geometry;
  }

  /** `without` is still being put together, and is drawn by the builder until it is done. */
  rebuild(ground: LitGround, without: number | null = null, part: Share = 'whole'): void {
    this.clear();
    const { home, habitats, shop, paint, litter } = this;
    const all = home.pieces.filter(({ id }) => id !== without);
    const outside = (piece: Piece) => habitats.shape(piece).socket === 'yard';
    const pieces =
      part === 'whole' ? all : all.filter((piece) => outside(piece) === (part === 'ground'));
    const spaces = new HomeSpaces(
      habitats,
      home,
      pieces,
      (piece) => shop.get(piece ? modelOf(habitats.module(piece.module)) : 'cover').glass,
      (piece) => this.matrix(piece),
    );
    const rooms = new RoomBatch<number>();
    const batches: Record<Exclude<Layer, 'cabin'>, Batch> = {
      hull: new Batch(),
      glow: new Batch(),
      glass: new Batch(4),
    };
    const turn = new Matrix3();
    /** What each corner of the hull is grown over with, in the order in which they are added. */
    const coats: number[] = [];
    const coat = (hull: BufferGeometry | undefined, piece: Piece, late = 0) => {
      const points = hull?.getAttribute('position');
      const [r = 0, g = 0, b = 0, since = 0] = coatOf(home, piece);
      const top = wiped(habitats.shape(piece));
      for (let i = 0; i < (points?.count ?? 0); i++)
        if (points && points.getY(i) < top) coats.push(r, g, b, since + late);
        else coats.push(0, 0, 0, 0);
    };
    const add = (shape: string, matrix: Matrix4, piece: Piece) => {
      const parts = litter ? shop.without(shape).made : shop.get(shape);
      // A plate over an opening is the last to go.
      coat(parts.hull, piece, shape.startsWith('cover') ? WHOLE / 2 : 0);
      turn.getNormalMatrix(matrix);
      rooms.add(parts.cabin, matrix, spaces.of(piece));
      for (const layer of merged) batches[layer].add(parts[layer], matrix, turn);
    };
    for (const piece of pieces) {
      add(modelOf(habitats.module(piece.module)), this.matrix(piece), piece);
      for (const port of habitats.ports(piece))
        if (!habitats.beyond(home, port, piece.id))
          add(
            'cover',
            new Matrix4()
              .makeRotationY((port.side * Math.PI) / 2)
              .setPosition(port.x, port.y, port.z),
            piece,
          );
    }
    const held = part === 'rooms' ? [] : all;
    const { footing, ends } = this.footing(held, ground);
    turn.identity();
    batches.hull.add(footing, new Matrix4(), turn);
    // Whatever holds something up is as old as that is.
    const before = coats.length / 4;
    for (const [i, piece] of held.entries()) {
      const mark = coatOf(home, piece);
      while (coats.length / 4 < before + (ends[i] ?? 0)) coats.push(...mark);
    }
    footing.dispose();
    if (!rooms.empty) this.place('habitat-cabin', this.inSight(rooms, spaces), this.fine);
    for (const layer of merged) {
      if (batches[layer].empty) continue;
      const geometry = batches[layer].build();
      if (layer === 'hull') geometry.setAttribute('coat', new Float32BufferAttribute(coats, 4));
      const material = {
        hull: paint.hull,
        glow: this.lamps,
        glass: paint.glass,
      }[layer];
      const mesh = this.place(`habitat-${layer}`, geometry, material);
      if (layer === 'glass') mesh.renderOrder = 3;
    }
    if (part !== 'rooms') this.place('habitat-shade', this.shadow(pieces, ground), paint.shade);
    const contact = this.contact(pieces);
    if (contact) this.place('habitat-contact', contact, paint.contact).renderOrder = 1;

    this.locks = pieces.filter((piece) => habitats.shape(piece).door);
    this.baths = pieces.filter((piece) => hasShower(habitats.module(piece.module).shape));
    this.beds = pieces.filter((piece) => habitats.module(piece.module).shape === 'planter');
    this.tanks = pieces.filter((piece) => habitats.module(piece.module).shape === 'tank');
    const many = (
      name: string,
      geometry: BufferGeometry,
      count: number,
      material: Material = this.inside(geometry),
    ) => {
      if (!count) return null;
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.name = name;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    };
    this.doors = many('habitat-doors', paint.leaf, this.locks.length * 4, this.sliding);
    this.showers = many('habitat-showers', paint.shower, this.baths.length);
    this.bathing = null;
    this.hangUp();
    this.plants = many('habitat-plants', paint.sprout, this.beds.length * sprouts.length);
    this.shoal = many('habitat-shoal', paint.fish, this.tanks.length * SHOAL);
    for (let n = 0; n < this.tanks.length * SHOAL; n++)
      this.shoal?.setColorAt(n, new Color(scales[(n % SHOAL) - (SHOAL - YOUNG)] ?? 0xffffff));
    for (const lock of this.locks) {
      const surface = new Mesh(paint.surface, paint.water);
      surface.name = 'airlock-surface';
      const { inside, door } = habitats.shape(lock);
      const base = this.matrix(lock);
      // A pod is longer than an airlock, and its water has to reach the far wall.
      if (inside && door?.single)
        base
          .multiply(new Matrix4().makeTranslation((inside.x0 + inside.x1) / 2, 0, 0))
          .scale(new Vector3((inside.x1 - inside.x0 - 0.3) / 2.6, 1, 1));
      surface.applyMatrix4(base);
      surface.renderOrder = 2;
      surface.visible = false;
      this.pools.set(lock.id, surface);
      this.root.add(surface);
    }
    const lights = pieces.filter((piece) => habitats.module(piece.module).shape === 'floodlight');
    this.sunk = pieces.some(({ depth }) => depth > 0);
    if (part === 'whole' && (lights.length || this.sunk)) {
      this.beams = this.place('habitat-beams', this.throwLight(lights, pieces, ground), paint.beam);
      this.beams.renderOrder = 4;
    }
    this.pieces = pieces;
    this.figures.rebuild(pieces);
    this.dressing.rebuild(pieces);
    if (litter) {
      litter.paint(this.fine);
      this.root.add(litter.root);
    }
    this.render.add(this.root, 'world');
  }

  /** Every hand shower on its hook, except for one that is in use. */
  private hangUp(): void {
    const { showers, habitats, local, work } = this;
    if (!showers) return;
    for (const [n, piece] of this.baths.entries()) {
      showerPlace(habitats.module(piece.module).shape, local);
      if (piece === this.bathing) local.scale(this.size.setScalar(0));
      showers.setMatrixAt(n, work.multiplyMatrices(this.matrix(piece), local));
    }
    showers.instanceMatrix.needsUpdate = true;
  }

  /** What a hand goes to there: the switch closest to a place in the world, or a lever on a wall. */
  switchBy([x, y, z]: Vec3): Grasp | null {
    return this.dressing.switchBy(this.root.worldToLocal(new Vector3(x, y, z)));
  }
  lever(piece: Piece, kind: 'dock' | 'pump'): Grasp {
    return this.dressing.lever(piece, kind);
  }

  /** Something inside was changed by hand. The walls are as they were. */
  dress(): void {
    this.dressing.rebuild(this.pieces);
  }

  private under(ground: LitGround, x: number, z: number, fallback: number): number {
    const { home } = this;
    const [wx, , wz] = home.toWorld(x, 0, z);
    return (
      (ground.heightAt(wx, wz, home.origin[1] + fallback + OVER) ?? home.origin[1] + fallback) -
      home.origin[1]
    );
  }

  /**
   * Legs, ramps and cables. All of them are cut to the ground they stand on. `ends` has the number
   * of corners there are once each piece has got its own.
   */
  private footing(pieces: readonly Piece[], ground: LitGround) {
    const { habitats, home } = this;
    const f = new Forge();
    const ends: number[] = [];
    const beam = (a: Spot, b: Spot, size: readonly [number, number], tint: number, tip = tint) => {
      const from = new Vector3(...a);
      const along = new Vector3(...b).sub(from);
      const length = along.length();
      if (length < 0.02) return;
      const middle = from.clone().addScaledVector(along, 0.5);
      const yaw = Math.atan2(-along.z, along.x);
      const pitch = Math.asin(along.y / length);
      const spun = new Quaternion()
        .setFromAxisAngle(Y, yaw)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), pitch));
      const { x, y, z } = new Euler().setFromQuaternion(spun);
      f.box(tint, [length, size[0], size[1]], {
        at: [middle.x, middle.y, middle.z],
        turn: [x, y, z],
        tip,
        grain: 0.03,
      });
    };
    const wiring = habitats.wiring(home, pieces);
    for (const [n, piece] of pieces.entries()) {
      if (n) ends.push(f.corners);
      const shape = habitats.shape(piece);
      const pose = habitats.pose(home, piece);
      const at = (x: number, z: number): readonly [number, number] => {
        const [dx, dz] = spin(x, z, pose.angle);
        return [pose.x + dx, pose.z + dz];
      };
      const legs = legsOf(habitats, home, piece, ground, pieces);
      for (const [i, leg] of legs.entries()) {
        if (!leg) continue;
        const { x, z, top, base, onRoof } = leg;
        const height = top - base;
        const thick = height > TALL ? 0.13 : 0.09;
        f.tube(0x5c625f, thick, thick, height + 0.3, 8, {
          at: [x, top - height / 2 - (onRoof ? 0 : 0.1), z],
          grain: 0.02,
        });
        f.tube(0x7d8a92, thick + 0.03, thick + 0.03, Math.min(0.34, height), 8, {
          at: [x, top - Math.min(0.34, height) / 2, z],
          grain: 0,
        });
        f.tube(0x36424d, 0.2, 0.28, 0.12, 10, { at: [x, base + 0.03, z], grain: 0.04 });
        // Long legs are braced back to the floor, and very long ones to each other.
        const next = legs[(i + 1) % legs.length];
        if (height > TALL && next && next.top - next.base > TALL) lattice(leg, next, beam);
        else if (height > 1) {
          const middle = pose.y + floorAt(shape, (shape.foot.x0 + shape.foot.x1) / 2) - 0.24;
          beam(
            [x, base + height * 0.35, z],
            [pose.x + (x - pose.x) * 0.45, middle, pose.z + (z - pose.z) * 0.45],
            [0.05, 0.05],
            0x5c625f,
          );
        }
      }
      if (shape.door && piece.depth === 0) {
        const ramp = habitats.ramp(home, pose, ground);
        if (typeof ramp !== 'string') {
          const { run, drop } = ramp;
          const [ax, az] = at(1.46, 0);
          const [bx, bz] = at(1.5 + run + 0.12, 0);
          const { y } = pose;
          beam([ax, y - 0.05, az], [bx, y - drop - 0.02, bz], [0.08, 1.5], 0x7d8a92, 0x9aa5a8);
          for (const side of [-0.72, 0.72]) {
            const [cx, cz] = at(1.46, side);
            const [dx, dz] = at(1.5 + run + 0.1, side);
            beam([cx, y, cz], [dx, y - drop + 0.03, dz], [0.12, 0.06], 0xe8703a);
          }
          // A long one stands on posts of its own.
          if (drop > TALL)
            for (let s = 3; s < run - 1.5; s += 3)
              for (const side of [-0.66, 0.66]) {
                const [px, pz] = at(1.5 + s, side);
                const deck = y - (drop * s) / run - 0.08;
                const base = this.under(ground, px, pz, deck);
                const height = deck - base;
                if (height > 0.2)
                  f.tube(0x5c625f, 0.06, 0.06, height + 0.1, 8, {
                    at: [px, deck - height / 2 - 0.05, pz],
                    grain: 0.02,
                  });
              }
          for (let s = 0.25; s < run; s += 0.3) {
            const [ex, ez] = at(1.5 + s, -0.62);
            const [gx, gz] = at(1.5 + s, 0.62);
            const bar = y - 0.005 - (drop * s) / run;
            beam([ex, bar, ez], [gx, bar, gz], [0.03, 0.05], 0x4d5a62);
          }
        }
      }
      if (shape.socket === 'yard' && habitats.module(piece.module).shape !== 'chime') {
        // A cable, lying on the ground, to whatever it is wired to.
        const to = wiring.get(piece);
        if (!to) continue;
        const [along, across] = [to.x - pose.x, to.z - pose.z];
        const gap = Math.hypot(along, across);
        const steps = Math.max(2, Math.ceil(gap / (gap > YARD ? 1.1 : 0.7)));
        // It never lies quite straight.
        const bends = Math.max(3, Math.round(gap / 9));
        const loose = Math.min(0.16 + gap * 0.012, 1.4) / Math.max(gap, 0.1);
        // It follows the ground from one step to the next, so it finds its way up and down a shore.
        let land = pose.y;
        const points = [...Array(steps + 1).keys()].map((i): Spot => {
          const t = i / steps;
          const sway = Math.sin(t * Math.PI * bends + pose.x) * Math.sin(t * Math.PI) * loose;
          const x = pose.x + along * t - across * sway;
          const z = pose.z + across * t + along * sway;
          // Where that turns into a cliff, it goes up the face and on over the top.
          const [wx, , wz] = home.toWorld(x, 0, z);
          const next = ground.heightAt(wx, wz, home.origin[1] + land + OVER);
          land = (next ?? ground.heightAt(wx, wz) ?? home.origin[1] + land) - home.origin[1];
          return [x, land + 0.035, z];
        });
        for (const [i, point] of points.entries()) {
          const next = points[i + 1];
          if (next) beam(point, next, [0.05, 0.06], 0x22303a);
        }
        const end = points.at(-1);
        if (!end || !habitats.shape(to).inside) continue;
        // Where the room stands high, the last of it climbs to the floor.
        if (to.y - end[1] > 0.6) beam(end, [end[0], to.y - 0.2, end[2]], [0.05, 0.06], 0x22303a);
      }
    }
    ends.push(f.corners);
    return { footing: f.build(0.001), ends };
  }

  /** Soft darkness on the ground below, laid over whatever shape the ground has. */
  private shadow(pieces: readonly Piece[], ground: LitGround): BufferGeometry {
    const { habitats, home } = this;
    const positions: number[] = [];
    const colours: number[] = [];
    const cast = (rect: Rect, piece: Piece, margin: number, dark: number) => {
      const pose = habitats.pose(home, piece);
      const shape = habitats.shape(piece);
      const cells = Math.max(4, Math.min(10, Math.round((rect.x1 - rect.x0 + margin * 2) / 0.8)));
      const corner = (i: number, j: number) => {
        const x = rect.x0 - margin + ((rect.x1 - rect.x0 + margin * 2) * i) / cells;
        const z = rect.z0 - margin + ((rect.z1 - rect.z0 + margin * 2) * j) / cells;
        const out = Math.max(rect.x0 - x, x - rect.x1, rect.z0 - z, z - rect.z1);
        const fade = Math.max(0, Math.min(1, (margin * 0.98 - out) / (margin + 0.6)));
        const [dx, dz] = spin(x, z, pose.angle);
        const [lx, lz] = [pose.x + dx, pose.z + dz];
        const land = this.under(ground, lx, lz, pose.y);
        // It spreads and softens as the floor stands higher.
        const gap = pose.y + floorAt(shape, x) - land;
        const soft = Math.max(0.16, Math.min(1, 1 - (gap - 1) / 5));
        return { at: [lx, land + 0.035, lz] as const, alpha: dark * fade * soft };
      };
      for (let i = 0; i < cells; i++)
        for (let j = 0; j < cells; j++) {
          const [a, b, c, d] = [
            corner(i, j),
            corner(i, j + 1),
            corner(i + 1, j + 1),
            corner(i + 1, j),
          ];
          for (const { at, alpha } of [a, b, c, a, c, d]) {
            positions.push(...at);
            colours.push(0.03, 0.06, 0.09, alpha);
          }
        }
    };
    for (const piece of pieces) {
      const shape = habitats.shape(piece);
      if (indoors(shape.socket)) continue;
      // Whatever stands over another module only darkens its roof.
      if (beneath(habitats, home, [piece.x, piece.y, piece.z], pieces)) continue;
      cast(shape.foot, piece, shape.inside ? 1 : 0.5, shape.inside ? 0.62 : 0.42);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
    return geometry;
  }

  /** Soft and dark where a piece of furniture stands on the floor of a room. */
  private contact(pieces: readonly Piece[]): BufferGeometry | null {
    const { habitats, home } = this;
    const positions: number[] = [];
    const colours: number[] = [];
    const stand = (piece: Piece, { x0, x1, z0, z1 }: Rect) => {
      const pose = habitats.pose(home, piece);
      const cells = 8;
      const [margin, inset] = [0.17, 0.07];
      const corner = (i: number, j: number) => {
        const x = x0 - margin + ((x1 - x0 + margin * 2) * i) / cells;
        const z = z0 - margin + ((z1 - z0 + margin * 2) * j) / cells;
        const out = Math.hypot(
          Math.max(0, x0 + inset - x, x - x1 + inset),
          Math.max(0, z0 + inset - z, z - z1 + inset),
        );
        const fade = Math.max(0, 1 - out / (margin + inset)) ** 1.6;
        const [dx, dz] = spin(x, z, pose.angle);
        return { at: [pose.x + dx, pose.y + 0.007, pose.z + dz] as const, alpha: 0.5 * fade };
      };
      for (let i = 0; i < cells; i++)
        for (let j = 0; j < cells; j++)
          for (const [a, b] of [
            [0, 0],
            [0, 1],
            [1, 1],
            [0, 0],
            [1, 1],
            [1, 0],
          ] as const) {
            const { at, alpha } = corner(i + a, j + b);
            positions.push(...at);
            colours.push(0, 0, 0, alpha);
          }
    };
    for (const piece of pieces) {
      const { socket, foot } = habitats.shape(piece);
      if ((socket === 'bay' || socket === 'floor') && habitats.module(piece.module).shape !== 'rug')
        stand(piece, foot);
    }
    if (!positions.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 4));
    return geometry;
  }

  /** A shaft of light from each lamp and the pool it makes. No live lights, whatever is built. */
  private throwLight(
    floods: readonly Piece[],
    pieces: readonly Piece[],
    ground: LitGround,
  ): BufferGeometry {
    const { habitats, home } = this;
    const positions: number[] = [];
    const colours: number[] = [];
    const push = (at: readonly [number, number, number], level: number) => {
      positions.push(...at);
      colours.push(level, level * 0.86, level * 0.62);
    };
    const steps = 22;
    const rings = 5;
    const indoors = ([x, y, z]: Spot, heights: readonly number[]) =>
      heights.some((up) => habitats.roomAt(home.toWorld(x, y + up, z)) !== null);
    // A room stands a little above the ground it is on, and its roof is thicker than its ceiling.
    const overhead = [0.5, 1.3, 2.4];
    const ahead = [0, -0.6];
    /** Light lying on the ground: brightest in the middle, following every bump. */
    const pool = (
      piece: Piece,
      [x, along, across]: readonly [number, number, number],
      power: number,
    ) => {
      const pose = habitats.pose(home, piece);
      const spot = (i: number, r: number) => {
        const angle = (i / steps) * Math.PI * 2;
        const [dx, dz] = spin(
          x + Math.cos(angle) * r * along,
          Math.sin(angle) * r * across,
          pose.angle,
        );
        const [lx, lz] = [pose.x + dx, pose.z + dz];
        return [lx, this.under(ground, lx, lz, pose.y) + 0.05, lz] as const;
      };
      for (let ring = 0; ring < rings; ring++)
        for (let i = 0; i < steps; i++) {
          const [r0, r1] = [ring / rings, (ring + 1) / rings];
          const put = (index: number, r: number) => {
            const at = spot(index, r);
            // Rock that stands up out of the ground is lit from the side, not from above.
            const level = Math.max(0, 1.4 - Math.abs(at[1] - pose.y) / 1.4);
            push(at, indoors(at, overhead) ? 0 : power * Math.min(1, level) * (1 - r) ** 1.4);
          };
          put(i, r0);
          put(i + 1, r1);
          put(i, r1);
          put(i, r0);
          put(i + 1, r0);
          put(i + 1, r1);
        }
    };
    for (const piece of pieces) {
      if (piece.depth <= 0) continue;
      const { shape } = habitats.module(piece.module);
      if (shape === 'window') pool(piece, [1.9, 3.6, 3.4], 0.42);
      if (shape === 'dome') pool(piece, [0, 7.6, 7.6], 0.62);
      if (shape === 'daylight') pool(piece, [0, 4.4, 4.4], 0.5);
    }
    for (const piece of floods) {
      const pose = habitats.pose(home, piece);
      const place = (x: number, y: number, z: number): readonly [number, number, number] => {
        const [dx, dz] = spin(x, z, pose.angle);
        return [pose.x + dx, pose.y + y, pose.z + dz];
      };
      const reach = 11;
      const [fx, fy] = beamFrom;
      for (let i = 0; i < steps; i++) {
        const [a, b] = [i, i + 1].map((n) => (n / steps) * Math.PI * 2) as [number, number];
        const rim = (angle: number, t: number) =>
          place(
            fx + reach * t,
            fy - reach * 0.4 * t + Math.sin(angle) * (0.14 + 2 * t),
            beamFrom[2] + Math.cos(angle) * (0.3 + 3.2 * t),
          );
        // A wall in the way stops the light. Otherwise it would shine through the room behind.
        const [endA, endB] = [a, b].map((angle) => {
          for (let t = 0.04; t < 1; t += 0.02) if (indoors(rim(angle, t), ahead)) return t - 0.035;
          return 1;
        }) as [number, number];
        for (let s = 0; s < 3; s++) {
          const [t0, t1] = [s / 3, (s + 1) / 3];
          const put = (angle: number, end: number, t: number) => {
            push(rim(angle, t * end), 0.13 * (1 - t * end) ** 1.7);
          };
          put(a, endA, t0);
          put(b, endB, t0);
          put(b, endB, t1);
          put(a, endA, t0);
          put(b, endB, t1);
          put(a, endA, t1);
        }
      }
      pool(piece, [6.4, 4.6, 3], 0.34);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    return geometry;
  }

  /** Something tapped on the glass. */
  startle(): void {
    this.startled = 1;
  }

  private readonly work = new Matrix4();
  private readonly local = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly face = new Quaternion();
  update(
    dt: number,
    elapsed: number,
    state: {
      readonly glow: Glow;
      readonly dim: boolean;
      readonly inside: boolean;
      readonly still: boolean;
      readonly eye: Vec3;
      lock(piece: Piece): Airlock | undefined;
      /** The lock that they are in themselves, if what is in it is drawn round them already. */
      readonly filling?: Piece | undefined;
      growth(piece: Piece): number;
      charging(piece: Piece): Charging;
      swing(piece: Piece): Swinging | null;
      /** Whose shower is off its hook. */
      readonly bathing?: Piece | null;
    },
  ): void {
    this.clearance.value = state.inside ? INDOORS : OUTDOORS;
    const blend = 1 - Math.exp(-dt * (state.glow === 'dead' ? 24 : 5));
    const dim = state.dim && state.glow === 'steady';
    this.light.lerp(dim ? dimmed.cabin : cabinLight[state.glow], blend);
    this.lamp.lerp(dim ? dimmed.lamp : lampLight[state.glow], blend);
    this.cabin.color
      .copy(this.light)
      .multiplyScalar(this.sunk && !state.inside && state.glow === 'steady' ? 1.55 : 1);
    const pulse = state.glow === 'out' && !state.still ? 0.7 + 0.3 * Math.sin(elapsed * 2.2) : 1;
    this.lamps.color.copy(this.lamp).multiplyScalar(pulse);
    if (this.beams) this.beams.visible = state.glow === 'steady' && !dim;

    this.dressing.update(dt, {
      ...state,
      now: elapsed,
      wet: (piece) => state.lock(piece)?.shutting === 'inner',
    });
    this.figures.update(dt, elapsed, {
      lit: state.glow === 'steady',
      still: state.still,
      eye: state.eye,
    });
    const { doors, plants, shoal } = this;
    const { bathing = null } = state;
    if (bathing !== this.bathing) {
      this.bathing = bathing;
      this.hangUp();
    }
    if (doors) {
      for (const [n, piece] of this.locks.entries()) {
        const lock = state.lock(piece);
        const door = this.habitats.shape(piece).door;
        if (!lock || !door) continue;
        const base = this.matrix(piece);
        for (const [i, [x, open]] of (
          [
            [door.inner, lock.inner],
            [door.outer, lock.outer],
          ] as const
        ).entries())
          for (const side of [0, 1]) {
            // Leaves slide into the frame on either side. Only their edges stay out.
            const shown =
              door.single && x === door.inner ? 0 : 1 - 0.93 * open * open * (3 - 2 * open);
            this.local.compose(
              this.spot.set(x, 0, side ? -DOOR_HALF : DOOR_HALF),
              this.face.setFromAxisAngle(Y, side ? leafSide : 0),
              this.size.set(1, 1, shown),
            );
            doors.setMatrixAt(n * 4 + i * 2 + side, this.work.multiplyMatrices(base, this.local));
          }
        const surface = this.pools.get(piece.id);
        if (surface) {
          surface.visible = piece !== state.filling && lock.water > 0.01 && lock.water < 0.99;
          surface.position.y = piece.y + lock.water * (CEILING - 0.3);
        }
      }
      doors.instanceMatrix.needsUpdate = true;
    }
    if (plants) {
      let n = 0;
      for (const piece of this.beds) {
        const grown = 0.22 + 0.78 * state.growth(piece);
        const base = this.matrix(piece);
        for (const { at, turn, size } of sprouts) {
          const sway = state.still ? 0 : 0.05 * Math.sin(elapsed * 1.1 + turn);
          this.local.compose(
            this.spot.set(...at),
            this.face.setFromAxisAngle(Y, turn + sway),
            this.size.setScalar(size * grown),
          );
          plants.setMatrixAt(n++, this.work.multiplyMatrices(base, this.local));
        }
      }
      plants.instanceMatrix.needsUpdate = true;
    }
    if (shoal) {
      this.startled = Math.max(0, this.startled - dt * 0.6);
      // Kept as a distance, so a fright speeds them up without moving them.
      if (!state.still) this.swum += dt * (1 + this.startled * 2.4);
      const time = this.swum;
      const { at, half } = tankWater;
      let n = 0;
      for (const piece of this.tanks) {
        const base = this.matrix(piece);
        const fish = SHOAL - YOUNG + (piece.style ?? 0);
        for (let i = 0; i < SHOAL; i++) {
          const angle = time * (0.34 + i * 0.07) + i * 1.9;
          const across = Math.sin(angle) * (0.55 + 0.4 * Math.sin(i * 2.1));
          const heading = Math.cos(angle) > 0 ? -Math.PI / 2 : Math.PI / 2;
          this.local.compose(
            this.spot.set(
              at[0] + Math.sin(angle * 0.63 + i) * half[0] * 0.7,
              at[1] + Math.sin(angle * 0.41 + i * 1.3) * half[1] * 0.75,
              at[2] + across * half[2],
            ),
            this.face.setFromAxisAngle(Y, heading + 0.24 * Math.sin(time * 9 + i)),
            this.size.setScalar(i < fish ? 0.72 + (i % 3) * 0.2 : 0),
          );
          shoal.setMatrixAt(n++, this.work.multiplyMatrices(base, this.local));
        }
      }
      shoal.instanceMatrix.needsUpdate = true;
    }
  }

  /** Somebody has put them all back. */
  tidy(): void {
    this.litter?.dispose();
    this.litter = null;
  }

  dispose(): void {
    this.tidy();
    this.rest();
    this.clear();
    this.cabin.dispose();
    this.fine.dispose();
    this.sliding.dispose();
    this.lamps.dispose();
  }
}

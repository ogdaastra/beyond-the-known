import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Frustum,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  SkinnedMesh,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
  type Object3D,
  type ShaderMaterial,
  type Texture,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Likeness,
  type RenderService,
} from '../contracts';
import { HEAD, headMaterial, Lids, OwnFace, type OwnLook } from './own-face';
import { Cells } from './window-cells';
import {
  figureMaterial,
  paneMaterial,
  roomMaterial,
  sheenMaterial,
  type InPane,
} from './window-glass';
import { clarity, mirrorIn, panesOf, shows, type Pane } from './window-panes';

/** Furniture, doors, plants: whatever is drawn apart from the walls, and how. */
export interface Loose {
  readonly mesh: InstancedMesh;
  readonly paint: 'room' | 'door' | 'lamp';
}

/** What a home lends to its windows: the inside of its rooms, their lamps, and the glass. */
export interface Glazing {
  readonly root: Object3D;
  readonly cabin: Mesh | null;
  readonly lamps: Mesh | null;
  readonly glass: Mesh | null;
  readonly loose: readonly Loose[];
  readonly light: Color;
  readonly lamp: Color;
}

/** Whoever looks out, and what from. */
export interface Onlooker {
  /** The windows that are around them, and how far the light in there outshines the sea. */
  home(): { readonly glazing: Glazing; readonly shines: number } | null;
  /** Their mask is on, or a hand is still at it. */
  masked(): boolean;
}

/** How bright the room stands in the glass, of what it is. A real pane gives back a tenth or less. */
const SHOWS = 0.38;
/** How bright the room is beside them. They stand near the glass, where the lamps reach them. */
const ROOM = 0.6;
/** Seconds in which it comes and goes. */
const COMES = 0.4;

/** Panes that show something at once, at most. The rest of them are the least of what is seen. */
const PANES = 16;
/** Metres from their eyes past which a room is too far behind them to be seen in a pane. */
const DEEP = 14;
/** Metres under their eyes, and how far they reach round there: head, arms, legs and feet. */
const BODY = [
  [0, 0.2],
  [0.5, 0.6],
  [1, 0.4],
  [1.5, 0.45],
] as const;
/** Frames between two looks at how far the furniture reaches. Some of it grows, or swims. */
const LOOKS = 40;

/** What a home gives to be mirrored for as long as it is not built on. */
class Rooms {
  readonly panes: readonly Pane[];
  readonly cabin: Cells;
  readonly lamps: Cells | null;
  constructor(
    readonly root: Object3D,
    readonly glass: BufferGeometry,
    cabin: BufferGeometry,
    lamps: BufferGeometry | undefined,
  ) {
    this.panes = panesOf(glass);
    this.cabin = new Cells(cabin);
    this.lamps = lamps ? new Cells(lamps) : null;
  }
  private readonly cuts = new Map<Pane, BufferGeometry>();
  /** One pane by itself. */
  cut(pane: Pane): BufferGeometry {
    let shape = this.cuts.get(pane);
    if (!shape) {
      shape = new BufferGeometry();
      shape.setAttribute('position', new Float32BufferAttribute(pane.corners, 3));
      this.cuts.set(pane, shape);
    }
    return shape;
  }
  dispose(): void {
    this.cabin.dispose();
    this.lamps?.dispose();
    for (const shape of this.cuts.values()) shape.dispose();
  }
}

/** One pane at work, with all that is seen in it. */
class Mirror {
  readonly pane = { value: new Vector4() };
  readonly clear = { value: 0 };
  readonly glass: Mesh<BufferGeometry, ShaderMaterial>;
  readonly walls: Mesh<BufferGeometry, ShaderMaterial[]>;
  readonly lamps: Mesh<BufferGeometry, ShaderMaterial[]>;
  readonly figure: SkinnedMesh<BufferGeometry, ShaderMaterial>;
  readonly head: SkinnedMesh<BufferGeometry, ShaderMaterial>;
  private readonly loose: InstancedMesh[] = [];
  private readonly held: Mesh[] = [];
  private readonly heldPaint: ShaderMaterial;
  private readonly paints = new Map<string, ShaderMaterial>();
  private readonly within: InPane;

  constructor(
    private readonly root: Group,
    mark: number,
    figure: Likeness,
    private readonly lights: Record<'room' | 'lamp' | 'figure', { value: Color }>,
    own: OwnLook,
  ) {
    const within = (this.within = { mark, pane: this.pane, clear: this.clear });
    this.glass = new Mesh(undefined, paneMaterial(within));
    this.walls = new Mesh(undefined, [roomMaterial(within, lights.room)]);
    this.lamps = new Mesh(undefined, [roomMaterial(within, lights.lamp)]);
    this.figure = new SkinnedMesh(figure.mesh.geometry, figureMaterial(within, lights.figure));
    this.heldPaint = figureMaterial(within, lights.figure);
    this.head = new SkinnedMesh(undefined, headMaterial(within, lights.figure, own));
    // Its bones stand in the world, and not in the pane.
    for (const mesh of [this.figure, this.head]) mesh.bind(figure.mesh.skeleton, new Matrix4());
    for (const mesh of this.all) this.put(mesh);
  }

  private get all() {
    return [this.glass, this.walls, this.lamps, this.figure, this.head] as const;
  }
  private put(mesh: Mesh): void {
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.root.add(mesh);
  }

  /** They are in this pane, with what they have in their hand, or not. */
  person({ mesh, held }: Likeness, at: Matrix4 | null): void {
    this.figure.visible = !!at;
    this.figure.geometry = mesh.geometry;
    if (at) this.figure.matrixWorld.copy(at);
    for (const [n, one] of held.entries()) {
      let copy = this.held[n];
      if (!copy) {
        this.held.push((copy = new Mesh(one.mesh.geometry, this.heldPaint)));
        this.put(copy);
      }
      copy.geometry = one.mesh.geometry;
      copy.visible = !!at;
      if (at) copy.matrixWorld.multiplyMatrices(at, one.at);
    }
    for (const copy of this.held.slice(held.length)) copy.visible = false;
  }

  /** `n` counts what has been drawn of the furniture so far. */
  furnish(n: number, { mesh, paint }: Loose, at: Matrix4): void {
    let copy = this.loose[n];
    if (!copy) {
      this.loose.push((copy = new InstancedMesh(mesh.geometry, mesh.material, 0)));
      this.put(copy);
    }
    // One that is painted piece by piece is another program, so it has a material of its own.
    const key = `${paint}${String(!!mesh.instanceColor)}`;
    let material = this.paints.get(key);
    if (!material) {
      const { lamp, room } = this.lights;
      material = roomMaterial(this.within, paint === 'lamp' ? lamp : room, paint === 'door');
      this.paints.set(key, material);
    }
    copy.geometry = mesh.geometry;
    copy.material = material;
    copy.instanceMatrix = mesh.instanceMatrix;
    copy.instanceColor = mesh.instanceColor;
    copy.count = mesh.count;
    copy.matrixWorld.copy(at);
    copy.visible = true;
  }
  /** Nothing after the first `n` pieces of furniture is there. */
  clearFrom(n: number): void {
    for (let i = n; i < this.loose.length; i++) {
      const mesh = this.loose[i];
      if (mesh) mesh.visible = false;
    }
  }

  hide(): void {
    for (const mesh of [...this.all, ...this.held]) mesh.visible = false;
    this.clearFrom(0);
  }

  /** What the copies are made of belongs to the home. */
  dispose(): void {
    for (const { material } of this.all) for (const one of [material].flat()) one.dispose();
    this.heldPaint.dispose();
    for (const material of this.paints.values()) material.dispose();
  }
}

/**
 * Themselves, and the room behind them, in the windows of a home, while it is darker out there than
 * in here. Every pane is a mirror of its own, as flat glass is: what it shows depends on where they
 * stand and never on which way they look. All of it stands behind the glass, turned over, and is
 * drawn into one picture, each pane on its own part of it. Nothing of it is there otherwise.
 */
export class WindowSelf implements GameSystem {
  readonly id = 'window-self';
  /** After their eyes have gone down into a chair. */
  readonly order = SYSTEM_ORDER.render - 0.4;
  private render: RenderService | null = null;
  /** All that is behind the glass. Everything in it is put in its place here, and not by three. */
  private readonly root = new Group();
  private readonly lights = {
    room: { value: new Color() },
    lamp: { value: new Color() },
    figure: { value: new Color() },
  };
  private readonly look = {
    image: { value: null as Texture | null },
    size: { value: new Vector2(1, 1) },
    power: { value: 0 },
  };
  private readonly sheen = sheenMaterial(this.look);
  private readonly own = new OwnFace();
  private readonly lids = new Lids();
  private readonly glass = new Mesh<BufferGeometry, ShaderMaterial>(undefined, this.sheen);
  private rooms: Rooms | null = null;
  private readonly mirrors: Mirror[] = [];
  private readonly reaches = new WeakMap<InstancedMesh, { around: Sphere; age: number }>();
  private power = 0;
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly spot = new Vector3();
  private readonly way = new Vector3();
  private readonly back = new Matrix4();
  private readonly part = new Matrix4();
  private readonly size = new Vector3();
  private readonly image = new Vector3();
  private readonly over = new Matrix4();
  private readonly view = new Frustum();
  private readonly ball = new Sphere();
  private readonly one = new Sphere();
  private readonly held = new Matrix4();

  constructor(
    private readonly who: Onlooker,
    /** Themselves, as they are now. Everything that moves about them is up to that. */
    private readonly person: Likeness,
  ) {
    const { root } = this;
    root.name = 'window-self';
    root.matrixWorldAutoUpdate = false;
    this.glass.name = 'window-sheen';
    this.glass.renderOrder = 3.5;
    this.glass.visible = false;
  }

  /** Until their own face has been brought, the mask stays on. */
  private get bareheaded(): boolean {
    return !!this.own.geometry && !this.who.masked();
  }

  init({ render }: GameServices): void {
    this.render = render;
  }

  update(dt: number): void {
    const { render, glass, root, lights } = this;
    if (!render) return;
    const { glazing, shines } = this.who.home() ?? { glazing: null, shines: 0 };
    const rooms = this.enter(glazing, shines);
    const goal = shines > 0.02 ? shines : 0;
    const step = dt / COMES;
    this.power += Math.max(-step, Math.min(step, goal - this.power));
    if (!this.power || !glazing || !rooms) {
      // Something else may be mirrored by now.
      if (glass.visible) render.setReflection?.(null);
      glass.visible = false;
      return;
    }
    this.own.ask(render.assets);
    this.lids.update(dt);
    render.camera.updateMatrixWorld();
    render.camera.matrixWorld.decompose(this.eye, this.gaze, this.size);

    if (glass.parent !== glazing.root) glazing.root.add(glass);
    glass.geometry = rooms.glass;
    glass.visible = true;
    this.look.power.value = SHOWS * this.power;
    lights.room.value.copy(glazing.light).multiplyScalar(ROOM);
    lights.figure.value.copy(glazing.light);
    lights.lamp.value.copy(glazing.lamp);
    this.person.update(dt, this.bareheaded);
    this.reflect(glazing, rooms, render.camera);
    render.setReflection?.({ root, image: this.look.image, size: this.look.size.value });
  }

  /** The home that they are in now. It is another one as well once it has been built on. */
  private enter(glazing: Glazing | null, shines: number): Rooms | null {
    const { cabin, glass, lamps, root } = glazing ?? {};
    const { rooms } = this;
    if (rooms && rooms.root === root && rooms.glass === glass?.geometry) return rooms;
    // What was in the glass of another home is gone with it.
    if (rooms?.root !== root) this.power = 0;
    for (const mirror of this.mirrors) mirror.hide();
    rooms?.dispose();
    this.glass.removeFromParent();
    this.rooms = null;
    if (root && cabin && glass && shines > 0)
      this.rooms = new Rooms(root, glass.geometry, cabin.geometry, lamps?.geometry);
    return this.rooms;
  }

  /** Puts everything behind every pane in which it can be seen, and nothing behind the others. */
  private reflect(glazing: Glazing, rooms: Rooms, camera: Camera): void {
    const { panes, cabin, lamps } = rooms;
    const { eye, spot, image, back, over, part, view, ball } = this;
    const { matrixWorld: home } = glazing.root;
    glazing.root.updateWorldMatrix(true, false);
    back.copy(home).invert();
    spot.copy(eye).applyMatrix4(back);
    view.setFromProjectionMatrix(
      part.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(home),
    );
    const near = panes
      .map((pane) => ({ pane, clear: clarity(pane, spot) }))
      .filter(({ pane, clear }) => {
        ball.set(pane.middle, pane.reach);
        return clear > 0 && view.intersectsSphere(ball);
      })
      .sort((a, b) => a.pane.middle.distanceToSquared(spot) - b.pane.middle.distanceToSquared(spot))
      .slice(0, PANES);
    for (const [i, { pane, clear }] of near.entries()) {
      const mirror = (this.mirrors[i] ??= new Mirror(this.root, i + 1, this.person, this.lights, {
        map: this.own.map,
        shut: this.lids.shut,
      }));
      const seen = (around: Sphere) =>
        around.center.distanceTo(spot) - around.radius < DEEP && shows(pane, image, around);
      mirror.clear.value = clear;
      image.copy(spot).applyMatrix4(mirrorIn(pane, over));
      const normal = this.way.copy(pane.normal).transformDirection(home);
      const middle = this.size.copy(pane.middle).applyMatrix4(home);
      mirror.pane.value.set(normal.x, normal.y, normal.z, -normal.dot(middle));

      const { glass, walls } = mirror;
      glass.geometry = rooms.cut(pane);
      glass.matrixWorld.copy(home);
      // Where one is behind another, the nearer one is what is seen.
      glass.renderOrder = -1 - i;
      glass.visible = true;
      const placed = part.multiplyMatrices(home, over);
      this.fill(walls, cabin, seen, placed);
      this.fill(mirror.lamps, lamps, seen, placed);
      let n = 0;
      for (const loose of glazing.loose)
        if (loose.mesh.visible && loose.mesh.count && seen(this.reach(loose.mesh)))
          mirror.furnish(n++, loose, placed);
      mirror.clearFrom(n);

      const there = BODY.some(([down, wide]) => {
        ball.center.set(eye.x, eye.y - down, eye.z).applyMatrix4(back);
        ball.radius = wide;
        return shows(pane, image, ball);
      });
      const at = placed.multiply(back);
      mirror.person(this.person, there ? at : null);
      const { head } = mirror;
      ball.radius = HEAD.radius;
      ball.center.copy(HEAD.center).applyQuaternion(this.gaze).add(eye).applyMatrix4(back);
      if (this.own.geometry) head.geometry = this.own.geometry;
      head.visible = this.bareheaded && shows(pane, image, ball);
      head.matrixWorld.copy(at);
    }
    for (const mirror of this.mirrors.slice(near.length)) mirror.hide();
  }

  /** Lends a mirror as much of the rooms as its pane shows. */
  private fill(
    mesh: Mesh,
    cells: Cells | null,
    seen: (around: Sphere) => boolean,
    placed: Matrix4,
  ): void {
    if (cells && mesh.userData['cells'] !== cells) {
      mesh.geometry = cells.lend();
      mesh.userData['cells'] = cells;
    }
    mesh.visible = !!cells && cells.choose(mesh.geometry, seen);
    mesh.matrixWorld.copy(placed);
  }

  /** How far a batch of furniture reaches, in the frame of the home. */
  private reach(mesh: InstancedMesh): Sphere {
    let known = this.reaches.get(mesh);
    if (!known) this.reaches.set(mesh, (known = { around: new Sphere(), age: 0 }));
    if (known.age-- > 0) return known.around;
    known.age = LOOKS;
    const { around } = known;
    around.makeEmpty();
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    if (!mesh.geometry.boundingSphere) return around;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, this.held);
      around.union(this.one.copy(mesh.geometry.boundingSphere).applyMatrix4(this.held));
    }
    return around;
  }

  dispose(): void {
    this.render?.setReflection?.(null);
    this.glass.removeFromParent();
    this.rooms?.dispose();
    for (const mirror of this.mirrors) mirror.dispose();
    this.person.dispose();
    this.own.dispose();
    this.sheen.dispose();
  }
}

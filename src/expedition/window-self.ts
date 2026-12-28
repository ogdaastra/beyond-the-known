import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Frustum,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  SkinnedMesh,
  Sphere,
  Vector2,
  Vector3,
  Vector4,
  type Camera,
  type ShaderMaterial,
  type Texture,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Handles,
  type RenderService,
} from '../contracts';
import { HEAD, headMaterial, Lids, OwnFace, type OwnLook } from './own-face';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';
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
  wears(): string | undefined;
  masked(): boolean;
  sits(): boolean;
  /** Steps in pairs, a right foot landing at every whole turn, and how much of them to show. */
  walk(): { readonly gait: number; readonly pace: number };
  /** Where the middle of a rail in that hand would be, as their eyes see it. */
  hand(side: 0 | 1, out: Matrix4): boolean;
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
  private readonly paints = new Map<string, ShaderMaterial>();
  private readonly within: InPane;

  constructor(
    private readonly root: Group,
    mark: number,
    figure: Pilot,
    private readonly lights: Record<'room' | 'lamp' | 'figure', { value: Color }>,
    own: OwnLook,
  ) {
    const within = (this.within = { mark, pane: this.pane, clear: this.clear });
    this.glass = new Mesh(undefined, paneMaterial(within));
    this.walls = new Mesh(undefined, [roomMaterial(within, lights.room)]);
    this.lamps = new Mesh(undefined, [roomMaterial(within, lights.lamp)]);
    this.figure = new SkinnedMesh(figure.mesh.geometry, figureMaterial(within, lights.figure));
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
    for (const mesh of this.all) mesh.visible = false;
    this.clearFrom(0);
  }

  /** What the copies are made of belongs to the home. */
  dispose(): void {
    for (const { material } of this.all) for (const one of [material].flat()) one.dispose();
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
  /** Where they stand in the room. It is never drawn itself. */
  private readonly stage = new Group();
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
  private readonly shapes: readonly [masked: PilotShape, bare: PilotShape];
  private readonly person: Pilot;
  private readonly own = new OwnFace();
  private readonly lids = new Lids();
  private readonly glass = new Mesh<BufferGeometry, ShaderMaterial>(undefined, this.sheen);
  private readonly stand = {
    seat: new Object3D(),
    grips: [new Object3D(), new Object3D()],
    soles: [new Object3D(), new Object3D()],
  } satisfies Handles;
  private rooms: Rooms | null = null;
  private readonly mirrors: Mirror[] = [];
  private readonly reaches = new WeakMap<InstancedMesh, { around: Sphere; age: number }>();
  private power = 0;
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly spot = new Vector3();
  private readonly way = new Vector3();
  private readonly turn = new Quaternion();
  private readonly back = new Matrix4();
  private readonly part = new Matrix4();
  private readonly size = new Vector3();
  private readonly image = new Vector3();
  private readonly over = new Matrix4();
  private readonly view = new Frustum();
  private readonly ball = new Sphere();
  private readonly went = new Vector3();
  private readonly one = new Sphere();
  private readonly held = new Matrix4();

  constructor(private readonly who: Onlooker) {
    const { root, stand, stage } = this;
    const wears = () => who.wears();
    root.name = 'window-self';
    root.matrixWorldAutoUpdate = false;
    this.shapes = [new PilotShape(wears), new PilotShape(wears, true)];
    stage.add(stand.seat, ...stand.grips, ...stand.soles);
    const [masked, bare] = this.shapes;
    const bareheaded = () => this.bareheaded;
    this.person = new Pilot(stage, this.sheen, {
      get geometry() {
        return (bareheaded() ? bare : masked).geometry;
      },
    });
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
    this.pose(dt);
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
    const { mesh: figure } = this.person;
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

      mirror.figure.visible = BODY.some(([down, wide]) => {
        ball.center.set(eye.x, eye.y - down, eye.z).applyMatrix4(back);
        ball.radius = wide;
        return shows(pane, image, ball);
      });
      mirror.figure.geometry = figure.geometry;
      mirror.figure.matrixWorld.copy(placed).multiply(back);
      const { head } = mirror;
      ball.radius = HEAD.radius;
      ball.center.copy(HEAD.center).applyQuaternion(this.gaze).add(eye).applyMatrix4(back);
      if (this.own.geometry) head.geometry = this.own.geometry;
      head.visible = this.bareheaded && shows(pane, image, ball);
      head.matrixWorld.copy(mirror.figure.matrixWorld);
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

  /** Upright under their eyes, with their hands where they see them. */
  private pose(dt: number): void {
    const { stand, turn, way, spot, back, part, size, eye, gaze, who } = this;
    const sits = who.sits();
    const { seat, grips, soles } = stand;
    way.set(0, 0, -1).applyQuaternion(gaze);
    if (Math.hypot(way.x, way.z) > 0.05) turn.setFromAxisAngle(UP, Math.atan2(-way.x, -way.z));
    // The way that they go, which is not always the way that they look.
    way.subVectors(eye, seat.position).setY(0);
    seat.position.copy(eye);
    const gone = way.length();
    if (gone > 0.002 && gone < 0.5)
      this.went.lerp(way.divideScalar(gone), 1 - Math.exp(-dt / 0.08)).clampLength(0, 1);
    seat.quaternion.slerp(turn, 1 - Math.exp(-dt / 0.12));
    back.compose(eye, gaze, size.set(1, 1, 1));
    for (const [i, side] of ([-1, 1] as const).entries()) {
      const [grip, sole] = [grips[i], soles[i]];
      if (!grip || !sole) continue;
      if (who.hand(i ? 1 : 0, part)) {
        // Their own hands are seen through a wider lens than the rest. Here they hang closer to them.
        const { elements } = part;
        elements[12] *= 0.6;
        elements[13] -= 0.12;
        part.premultiply(back).decompose(grip.position, grip.quaternion, size);
        grip.scale.set(1, 1, 1);
        // An arm is only so long. What would be past that is a trick of the lens.
        spot
          .set(side * 0.19, -0.3, 0.1)
          .applyQuaternion(seat.quaternion)
          .add(eye);
        grip.position.sub(spot).clampLength(0, 0.6).add(spot);
      } else {
        grip.position
          .set(side * 0.25, -0.91, 0.07)
          .applyQuaternion(seat.quaternion)
          .add(eye);
        grip.quaternion.copy(seat.quaternion).multiply(HANGS);
      }
      sole.position
        .set(side * 0.1, 0, sits ? -0.42 : 0.1)
        .applyQuaternion(seat.quaternion)
        .add(eye)
        .setY(eye.y - (sits ? 1.12 : EYE));
      if (!sits) {
        // It lands ahead of them, stays where it is while they pass, and is lifted over again.
        const { gait, pace } = who.walk();
        const turn = (((gait + (i ? 0 : 0.5)) % 1) + 1) % 1;
        const back = Math.min(1, turn / DOWN);
        const over = Math.max(0, (turn - DOWN) / (1 - DOWN));
        const ahead = pace * STRIDE * (0.5 - back + over);
        sole.position.addScaledVector(this.went, ahead);
        sole.position.y += pace * 0.09 * Math.sin(Math.PI * over);
      }
      sole.quaternion.copy(seat.quaternion);
    }
    this.stage.updateMatrixWorld(true);
    this.person.sit(dt, stand, 0, 0, gaze);
    this.stage.updateMatrixWorld(true);
  }

  dispose(): void {
    this.render?.setReflection?.(null);
    this.glass.removeFromParent();
    this.rooms?.dispose();
    for (const mirror of this.mirrors) mirror.dispose();
    this.person.dispose();
    this.own.dispose();
    for (const shape of this.shapes) shape.dispose();
    this.sheen.dispose();
  }
}
const UP = new Vector3(0, 1, 0);
/** Metres from their eyes down to their soles. */
const EYE = 1.72;
/** Metres from one print of a foot to where it lands next, less what they have moved on. */
const STRIDE = 0.62;
/** The share of a step for which a foot is on the ground. */
const DOWN = 0.6;
/** A hand that hangs down, with the back of it outwards. */
const HANGS = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

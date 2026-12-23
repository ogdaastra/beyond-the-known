import {
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Quaternion,
} from 'three';
import type { GameServices } from '../contracts';
import { interiorMaterial } from './habitat-view';
import { skimmerModel } from './skimmer-model';
import { TRACK, type Hub } from './strider';
import {
  ARM,
  COLUMN,
  CRADLE,
  HINGE,
  LANTERN,
  LEVER,
  pivots,
  place,
  striderParts,
} from './strider-model';
import { StriderScreen, type RoverReadings } from './strider-screen';

type Render = Pick<GameServices['render'], 'add' | 'remove'>;

/** Materials shared by every rover. */
export class StriderPaint {
  readonly hull = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.06,
  });
  readonly glass = new MeshStandardMaterial({
    color: 0xbfe9ee,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.1,
    side: DoubleSide,
    depthWrite: false,
  });
  readonly lit = new MeshBasicMaterial({ vertexColors: true, fog: false });
  readonly dark = new MeshBasicMaterial({ vertexColors: true, color: 0x2b3336 });
  readonly blank = new MeshBasicMaterial({ color: 0x041217 });
  /** Fog is left out of the room itself, and comes in again further off. */
  readonly clearance = { value: 14 };
  readonly screen = new StriderScreen();
  readonly dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
  dispose(): void {
    const { hull, glass, lit, dark, blank, dash } = this;
    for (const material of [hull, glass, lit, dark, blank, dash]) material.dispose();
    this.screen.dispose();
  }
}

/** What the outside shows of its modules. */
const extras = {
  itm_roof_rack: ['rack'],
  itm_wading_pipe: ['snorkel'],
  itm_light_bar: ['bar', 'barGlow'],
  itm_sun_film: ['film'],
} as const;

/** What one rover looks like at the moment. */
export interface RoverFrame {
  readonly hubs: readonly Hub[];
  readonly steer: number;
  /** The cell has charge, and the lamps outside and in are on. */
  readonly live: boolean;
  readonly lights: boolean;
  readonly lit: boolean;
  /** 0 is shut and 1 is wide open. */
  readonly door: number;
  /** Somebody has hold of the columns, and the lever holds a course. */
  readonly driven: boolean;
  readonly kept: boolean;
  readonly forward: number;
  readonly daylight: number;
  /** Which way is down for something that hangs in the cabin, in the rover's own frame. */
  readonly plumb: Vector3;
  /** Metres from the eye. */
  readonly far: number;
  readonly still: boolean;
  /** Only the rover that somebody is in has a screen worth drawing. */
  readonly readings: RoverReadings | null;
}

const NIGHT = new Color(0.07, 0.085, 0.12);
const DAY = new Color(0.72, 0.74, 0.76);
const WARM = new Color(1, 0.97, 0.92);
const EMBER = new Color(0.36, 0.13, 0.1);
/** Metres at which nobody can see what is behind the windows. */
const INSIDE = 60;
const SWING = 5.3;

/** One Strider in the world, inside and out. */
export class StriderView {
  readonly root = new Group();
  private readonly room = new Group();
  private readonly cabin: MeshBasicMaterial;
  private readonly wheels: Mesh[] = [];
  private readonly arms: Mesh[] = [];
  private readonly doors: Mesh[];
  private readonly lamps: Mesh;
  private readonly glow: Mesh;
  private readonly bulb: Mesh;
  private readonly lantern = new Group();
  private readonly columns: { readonly held: Mesh; readonly bare: Mesh }[] = [];
  private readonly lever: Mesh;
  private readonly screen: Mesh;
  private readonly fitted = new Map<string, Mesh[]>();
  private craft: { readonly item: string; readonly model: ReturnType<typeof skimmerModel> } | null =
    null;
  private readonly swing = new Vector3();
  private readonly drift = new Vector3();

  constructor(
    private readonly render: Render,
    private readonly paint: StriderPaint,
  ) {
    const parts = striderParts();
    const { root, room } = this;
    root.name = 'strider';
    this.cabin = interiorMaterial(paint.clearance);
    const mesh = (
      shape: BufferGeometry,
      material: Material,
      at?: readonly [number, number, number],
      into = root,
    ) => {
      const made = new Mesh(shape, material);
      if (at) made.position.set(...at);
      into.add(made);
      return made;
    };
    mesh(parts.hull, paint.hull);
    this.lamps = mesh(parts.lamps, paint.dark);
    mesh(parts.glass, paint.glass).renderOrder = 2;
    this.doors = [
      mesh(parts.door, paint.hull, HINGE),
      mesh(parts.doorInside, this.cabin, HINGE, room),
    ];
    for (const [i, at] of pivots.entries()) {
      const arm = mesh(parts.arm, paint.hull, at);
      arm.rotation.order = 'YXZ';
      if (i < 2) arm.rotation.y = Math.PI;
      this.arms.push(arm);
      const wheel = mesh(parts.wheel, paint.hull);
      wheel.rotation.order = 'YXZ';
      this.wheels.push(wheel);
    }
    for (const [item, names] of Object.entries(extras))
      this.fitted.set(
        item,
        names.map((name) => {
          const extra = mesh(parts[name], name === 'barGlow' ? paint.dark : paint.hull);
          extra.visible = false;
          return extra;
        }),
      );

    mesh(parts.cabin, this.cabin, undefined, room);
    this.glow = mesh(parts.glow, paint.dark, undefined, room);
    this.lever = mesh(parts.lever, this.cabin, LEVER, room);
    this.lantern.position.set(...LANTERN);
    room.add(this.lantern);
    mesh(parts.lantern, this.cabin, undefined, this.lantern);
    this.bulb = mesh(parts.lanternGlow, paint.dark, undefined, this.lantern);
    for (const side of [1, -1]) {
      const at = place([COLUMN[0], COLUMN[1], COLUMN[2] * side]);
      this.columns.push({
        held: mesh(side > 0 ? parts.right : parts.left, this.cabin, at, room),
        bare: mesh(parts.column, this.cabin, at, room),
      });
    }
    this.screen = mesh(parts.screen, paint.blank, undefined, room);
    root.add(room);
    render.add(root, 'world');
  }

  /** Modules on the outside, and whatever is in the cradle. */
  fit(modules: { count(item: string): number }, cradle: string | null, long: boolean): void {
    const parts = striderParts();
    for (const [item, meshes] of this.fitted)
      for (const mesh of meshes) mesh.visible = modules.count(item) > 0;
    const tread = modules.count('itm_deep_treads') ? parts.treads : parts.wheel;
    for (const wheel of this.wheels) wheel.geometry = tread;
    if ((this.craft?.item ?? null) === cradle) return;
    this.craft?.model.dispose();
    this.craft = null;
    if (!cradle) return;
    const model = skimmerModel(long);
    model.root.position.set(CRADLE[0] + 0.06, CRADLE[1] + 0.14, CRADLE[2]);
    model.root.rotation.set(0, Math.PI / 2, 0);
    this.room.add(model.root);
    this.craft = { item: cradle, model };
  }
  charge(level: number): void {
    this.craft?.model.meter(level);
  }

  pose(position: Vector3, turn: Quaternion): void {
    this.root.position.copy(position);
    this.root.quaternion.copy(turn);
  }

  update(dt: number, frame: RoverFrame): void {
    const { paint, room } = this;
    const { live, hubs, still } = frame;
    for (const [i, hub] of hubs.entries()) {
      const wheel = this.wheels[i];
      const arm = this.arms[i];
      if (!wheel || !arm) continue;
      // The arm swings from the frame, and the wheel is wherever the end of it is.
      wheel.position.set(Math.sign(hub.x) * TRACK, hub.lift, hub.z);
      wheel.rotation.set(-hub.roll, -hub.steer, 0);
      arm.rotation.x = Math.asin(Math.max(-0.9, Math.min(0.9, hub.lift / ARM))) * -1;
    }
    const lights = live && frame.lights;
    this.lamps.material = lights ? paint.lit : paint.dark;
    const bar = this.fitted.get('itm_light_bar')?.[1];
    if (bar) bar.material = lights ? paint.lit : paint.dark;
    for (const door of this.doors) door.rotation.y = -1.75 * frame.door;

    room.visible = frame.far < INSIDE;
    if (!room.visible) return;
    const lit = live && frame.lit;
    this.glow.material = this.bulb.material = lit ? paint.lit : paint.dark;
    const { color } = this.cabin;
    color.lerpColors(NIGHT, DAY, frame.daylight);
    if (lit) color.lerp(WARM, 0.94);
    else if (!live) color.lerp(EMBER, 0.5 * (1 - frame.daylight));
    for (const [i, { held, bare }] of this.columns.entries()) {
      held.visible = frame.driven;
      bare.visible = !frame.driven;
      const side = i ? -1 : 1;
      const ease = still ? 1 : 1 - Math.exp(-9 * dt);
      const push = -0.22 * frame.forward - side * 0.16 * frame.steer;
      held.rotation.x += (push - held.rotation.x) * ease;
      held.rotation.z += (-0.2 * frame.steer - held.rotation.z) * ease;
      bare.rotation.copy(held.rotation);
    }
    const lean = frame.kept ? -0.42 : 0.3;
    this.lever.rotation.x += (lean - this.lever.rotation.x) * Math.min(1, dt * 8);

    // It hangs where its weight takes it, a moment behind everything that the rover does.
    const { swing, drift } = this;
    const [px, pz] = still
      ? [0, 0]
      : [
          Math.atan2(frame.plumb.x, Math.max(0.1, -frame.plumb.y)),
          Math.atan2(frame.plumb.z, Math.max(0.1, -frame.plumb.y)),
        ];
    const step = Math.min(dt, 0.05);
    drift.x += ((px - swing.x) * SWING ** 2 - drift.x * 0.9) * step;
    drift.z += ((pz - swing.z) * SWING ** 2 - drift.z * 0.9) * step;
    swing.addScaledVector(drift, step).clampLength(0, 0.9);
    this.lantern.rotation.set(-swing.z, 0, swing.x);

    const { readings } = frame;
    this.screen.material = readings && live ? paint.dash : paint.blank;
    if (readings && live) paint.screen.draw(dt, readings);
  }

  dispose(): void {
    this.craft?.model.dispose();
    this.render.remove(this.root);
    this.root.clear();
    this.cabin.dispose();
  }
}

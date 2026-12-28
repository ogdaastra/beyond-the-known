import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import {
  HAND_COMES,
  type Cast,
  type GameServices,
  type Grasp,
  type Handles,
  type Rider,
} from '../contracts';
import { facing, riding, tipOf } from '../core/grasps';
import { interiorMaterial } from './habitat-view';
import { fixture, footholds, handhold } from './handholds';
import { skimmerModel } from './skimmer-model';
import { Stalk, toggle } from './stalk';
import { TRACK, type Hub } from './strider';
import {
  ARM,
  COLUMN,
  CRADLE,
  DRAWER,
  EYE,
  HINGE,
  LANTERN,
  LEVER,
  MAST,
  MAST_TALL,
  pivots,
  place,
  ROCKER,
} from './strider-plan';
import { PEDAL, switchOn } from './strider-dash';
import { DrillView, type DrillFrame } from './strider-drill';
import { HAND_COUNT, StriderDials } from './strider-dials';
import { SPRUNG, TOP } from './strider-hull';
import { striderParts } from './strider-model';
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
  /** Whoever drives, seen from outside. */
  readonly cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  /** What sticks to the drill. */
  readonly gum = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
  readonly lit = new MeshBasicMaterial({ vertexColors: true, fog: false });
  readonly dark = new MeshBasicMaterial({ vertexColors: true, color: 0x2b3336 });
  readonly blank = new MeshBasicMaterial({ color: 0x041217 });
  readonly brake = new MeshBasicMaterial({ color: 0xff2a14, fog: false, toneMapped: false });
  /** Fog is left out of the room itself, and comes in again further off. */
  readonly clearance = { value: 14 };
  readonly screen = new StriderScreen();
  readonly dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
  /** Whoever is at the wheel. */
  constructor(readonly cast: Cast | null = null) {}
  dispose(): void {
    const { hull, glass, cloth, gum, lit, dark, blank, brake, dash } = this;
    for (const material of [hull, glass, cloth, gum, lit, dark, blank, brake, dash])
      material.dispose();
    this.screen.dispose();
  }
}

/** The middle of the handle on a column, from its pivot. */
const GRASP = [0, 0.142, 0.005] as const;
/** Metres that the drawer slides, and radians that the light switch tips. */
const SLIDES = 0.16;
const TIPS = 0.2;
/** Seconds that the drawer stays open. */
const OPEN = 1.1;
/** How far the driver's toes are up while they press nothing. */
const REST = 0.35;
/** From the plan, with the nose along +X, to the rover's own frame. */
const FACING = new Matrix4().makeRotationY(Math.PI / 2);
const UP = new Vector3(0, 1, 0);
const RIGHT = new Vector3(1, 0, 0);
/** Everything that a wheel reaches, from the middle of the rover. */
const REACH = new Sphere(new Vector3(0, 0.1, 0), 3.2);

/** Bends the mast like a fishing rod, and lets the pennant on it flutter. */
function supple(material: MeshStandardMaterial, own: Record<string, { value: unknown }>) {
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader =
      `uniform vec3 whip; // Metres to the side and back at its tip, and seconds of fluttering.
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (position.y > ${(MAST[1] + 0.02).toFixed(3)} && position.z > ${(MAST[2] - 0.06).toFixed(3)}) {
          float up = (position.y - ${MAST[1].toFixed(3)}) / ${MAST_TALL.toFixed(3)};
          transformed.xz += whip.xy * up * up;
          transformed.y -= 0.35 * dot(whip.xy, whip.xy) * up * up;
          float out_ = max(0.0, position.z - ${(MAST[2] + 0.02).toFixed(3)});
          transformed.x += 0.34 * out_ * sin(whip.z - out_ * 11.0);
          transformed.y += 0.12 * out_ * sin(whip.z * 0.7 - out_ * 8.0 + 1.0);
        }`,
      );
  };
  material.customProgramCacheKey = () => 'strider-mast';
  return material;
}

/** What is printed in the cabin. It takes the light of the room, and turns the hands of the dials. */
function printed({ sheet, turned }: StriderDials, tone: Color): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { sheet: { value: sheet }, turned: { value: turned }, tone: { value: tone } },
    defines: { HANDS: HAND_COUNT },
    transparent: true,
    vertexShader: `
      attribute float hand;
      uniform mat4 turned[HANDS];
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * turned[int(hand + 0.5)] * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D sheet;
      uniform vec3 tone;
      varying vec2 vUv;
      void main() {
        vec4 ink = texture2D(sheet, vUv);
        if (ink.a < 0.02) discard;
        gl_FragColor = vec4(ink.rgb * (0.1 + 0.72 * tone), ink.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** What the outside shows of its modules. */
const extras = {
  itm_roof_rack: ['rack'],
  itm_wading_pipe: ['snorkel'],
  itm_light_bar: ['bar', 'barGlow'],
  itm_sun_film: ['film'],
  itm_cell_rack: ['cells'],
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
  /** Metres a second ahead. */
  readonly pace: number;
  readonly braking: boolean;
  /** Somebody at the wheel is seen from outside. */
  readonly pilot: boolean;
  /** The way that they look, in the world. */
  readonly gaze?: Quaternion;
  /** Metres from the eye. */
  readonly far: number;
  readonly still: boolean;
  /** Only the rover that somebody is in has a screen worth drawing. */
  readonly readings: RoverReadings | null;
  readonly drill: DrillFrame;
}

const NIGHT = new Color(0.07, 0.085, 0.12);
const DAY = new Color(0.72, 0.74, 0.76);
const WARM = new Color(1, 0.97, 0.92);
const EMBER = new Color(0.36, 0.13, 0.1);
/** Metres at which nobody can see what is behind the windows. */
const INSIDE = 60;
const SWING = 5.3;
/** How stiff the mast is, in radians a second. */
const STIFF = 10.5;

/** One Strider in the world, inside and out. */
export class StriderView {
  readonly root = new Group();
  private readonly room = new Group();
  private readonly cabin: MeshBasicMaterial;
  /** Its hull, and what is left of that for whoever is inside. */
  private readonly hull: Mesh;
  private readonly within: Mesh;
  /** All six of each in one draw, as each of them stands somewhere else in every frame. */
  private readonly wheels: InstancedMesh;
  private readonly arms: InstancedMesh;
  private readonly struts: InstancedMesh;
  private readonly doors: readonly [outside: Mesh, inside: Mesh, glass: Mesh];
  private readonly lamps: Mesh;
  private readonly glow: Mesh;
  private readonly bulb: Mesh;
  private readonly lantern = new Group();
  private readonly columns: Mesh[] = [];
  /** What the driver has hold of. */
  readonly handles: Handles;
  private readonly lever: Mesh;
  private readonly screen: Mesh;
  /** What only somebody aboard sees: print, dials and pedals. */
  private readonly near: Mesh[] = [];
  private readonly dials = new StriderDials();
  private readonly ink: ShaderMaterial;
  private readonly fitted = new Map<string, Mesh[]>();
  private craft: { readonly item: string; readonly model: ReturnType<typeof skimmerModel> } | null =
    null;
  private readonly body: MeshStandardMaterial;
  private readonly brakes: Mesh;
  private readonly pilot: Rider | null;
  readonly drill: DrillView;
  private readonly toggles: readonly [lamps: Stalk, course: Stalk];
  private readonly stalk = toggle();
  private readonly drawer: Mesh;
  private readonly rocker: Mesh;
  private readonly grasps: Readonly<Record<string, Grasp>>;
  /** Seconds until the drawer is shut again, and how far it is open. */
  private opened = 0;
  private slid = 0;
  private readonly whip = { value: new Vector3() };
  private readonly flick = new Vector3();
  private readonly swing = new Vector3();
  private readonly drift = new Vector3();
  private readonly place_ = new Matrix4();
  private readonly spot = new Vector3();
  private readonly way = new Vector3();
  private readonly size = new Vector3(1, 1, 1);
  private readonly turn = new Quaternion();
  private readonly spin = new Quaternion();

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
    this.body = supple(paint.hull.clone(), { whip: this.whip });
    this.hull = mesh(parts.hull, this.body);
    this.within = mesh(parts.within, this.body);
    this.lamps = mesh(parts.lamps, paint.dark);
    this.brakes = mesh(parts.brakes, paint.brake);
    this.brakes.visible = false;
    this.pilot = paint.cast?.(root, paint.cloth) ?? null;
    this.drill = new DrillView(paint.hull, paint.gum);
    root.add(this.drill.root);
    mesh(parts.glass, paint.glass).renderOrder = 2;
    this.doors = [
      mesh(parts.door, paint.hull, HINGE),
      mesh(parts.doorInside, this.cabin, HINGE, room),
      mesh(parts.doorGlass, paint.glass, HINGE),
    ];
    this.doors[2].renderOrder = 2;
    const six = (shape: BufferGeometry) => {
      const made = new InstancedMesh(shape, paint.hull, pivots.length);
      made.instanceMatrix.setUsage(DynamicDrawUsage);
      made.boundingSphere = REACH.clone();
      root.add(made);
      return made;
    };
    this.wheels = six(parts.wheel);
    this.arms = six(parts.arm);
    this.struts = six(parts.strut);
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
      this.columns.push(mesh(parts.column, this.cabin, at, room));
    }
    const [right, left] = this.columns;
    const real = (side: 1 | -1) =>
      new Stalk(room, FACING.clone().multiply(switchOn(side)), new Mesh(this.stalk, this.cabin));
    this.toggles = [real(-1), real(1)];
    this.drawer = mesh(parts.drawer, this.cabin, place(DRAWER), room);
    this.rocker = mesh(parts.rocker, this.cabin, place(ROCKER), room);
    this.grasps = {
      lever: {
        ...{ way: 'grip', thick: 0.022, holds: 0.45 },
        at: tipOf(this.lever, new Vector3(0, 0.25, 0), facing([0, 0, 0], [0, 1, 0.3], [1, 0, 0])),
      },
      locker: {
        ...{ way: 'grip', thick: 0.013, holds: 0.5 },
        at: riding(this.drawer, facing([0.012, 0.05, 0], [1, 0, 0], [0, 0, 1])),
      },
      switch: { way: 'press', at: riding(this.rocker, facing([0, 0, -0.016], [0, 0, -1])) },
      door: {
        ...{ way: 'grip', thick: 0.025, holds: 0.5 },
        at: riding(this.doors[1], facing([0.74, 1.36, -0.08], [0, 0, -1], [1, 0, 0])),
      },
    };
    this.handles = {
      seat: fixture(room, EYE),
      grips: [handhold(left ?? room, -1, GRASP), handhold(right ?? room, 1, GRASP)],
      soles: footholds(room, place([PEDAL[0], PEDAL[1], PEDAL[2]]), REST),
      switches: [
        ['lamp', this.toggles[0].grasp],
        ['use_equipment', this.toggles[1].grasp],
      ],
    };
    this.screen = mesh(parts.screen, paint.blank, undefined, room);
    this.ink = printed(this.dials, this.cabin.color);
    const print = mesh(this.dials.geometry, this.ink, undefined, room);
    // Its words stand all over the room.
    print.frustumCulled = false;
    this.near.push(
      print,
      ...this.handles.soles.map((sole) => {
        const made = new Mesh(parts.pedal, this.cabin);
        sole.add(made);
        return made;
      }),
    );
    root.add(room);
    render.add(root, 'world');
  }

  grasp(part: string): Grasp | null {
    if (part === 'locker') this.opened = OPEN;
    return this.grasps[part] ?? null;
  }

  /** Modules on the outside, and whatever is in the cradle. */
  fit(modules: { count(item: string): number }, cradle: string | null, long: boolean): void {
    const parts = striderParts();
    for (const [item, meshes] of this.fitted)
      for (const mesh of meshes) mesh.visible = modules.count(item) > 0;
    this.wheels.geometry = modules.count('itm_deep_treads') ? parts.treads : parts.wheel;
    this.struts.geometry = modules.count('itm_sprung_arms') ? parts.sprung : parts.strut;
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
    // From inside, with the door shut, nobody sees them.
    const hidden = !!frame.readings && !frame.pilot && frame.door === 0;
    for (const six of [this.wheels, this.arms, this.struts]) six.visible = !hidden;
    this.hull.visible = !hidden;
    this.within.visible = hidden;
    if (!hidden) this.stand(hubs);
    this.drill.update(dt, frame.drill, hidden, still);
    const lights = live && frame.lights;
    this.lamps.material = lights ? paint.lit : paint.dark;
    const bar = this.fitted.get('itm_light_bar')?.[1];
    if (bar) bar.material = lights ? paint.lit : paint.dark;
    for (const door of this.doors) door.rotation.y = -1.75 * frame.door;
    this.brakes.visible = live && frame.braking;
    this.bend(dt, frame);

    room.visible = frame.far < INSIDE;
    if (!room.visible || !frame.pilot) this.pilot?.leave();
    if (!room.visible) return;
    const lit = live && frame.lit;
    this.glow.material = this.bulb.material = lit ? paint.lit : paint.dark;
    const { color } = this.cabin;
    color.lerpColors(NIGHT, DAY, frame.daylight);
    if (lit) color.lerp(WARM, 0.94);
    else if (!live) color.lerp(EMBER, 0.5 * (1 - frame.daylight));
    for (const [i, column] of this.columns.entries()) {
      const side = i ? -1 : 1;
      const ease = still ? 1 : 1 - Math.exp(-9 * dt);
      const push = -0.22 * frame.forward - side * 0.16 * frame.steer;
      column.rotation.x += (push - column.rotation.x) * ease;
      column.rotation.z += (-0.2 * frame.steer - column.rotation.z) * ease;
      // The right foot is for going, and the left one for slowing down.
      const sole = this.handles.soles[side > 0 ? 1 : 0];
      const down = side > 0 ? Math.abs(frame.forward) : Number(frame.braking);
      sole.rotation.x += (REST - 0.3 * down - sole.rotation.x) * ease;
    }
    const lean = frame.kept ? -0.42 : 0.3;
    this.lever.rotation.x += (lean - this.lever.rotation.x) * Math.min(1, dt * 8);

    this.toggles[0].update(frame.lights, dt, still);
    this.toggles[1].update(frame.kept, dt, still);
    this.rocker.rotation.x = frame.lit ? TIPS : -TIPS;
    this.opened = Math.max(0, this.opened - dt);
    // The hand gets there first.
    const out = this.opened > 0 && this.opened < OPEN - HAND_COMES ? 1 : 0;
    this.slid += (out - this.slid) * (still ? 1 : 1 - Math.exp(-11 * dt));
    this.drawer.position.x = place(DRAWER)[0] + SLIDES * this.slid;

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
    if (frame.pilot) {
      // They lean against the bend and are thrown about a little by the ground.
      const [aside, ahead] = still ? [0, 0] : [swing.x * -0.35, swing.z * -0.3];
      this.pilot?.sit(dt, this.handles, aside, ahead + 0.02, frame.gaze);
    }

    const { readings } = frame;
    this.screen.material = readings && live ? paint.dash : paint.blank;
    if (readings && live) paint.screen.draw(dt, readings);
    for (const thing of this.near) thing.visible = !!readings;
    if (readings) this.dials.update(dt, readings, SLIDES * this.slid, still);
  }

  /** Six wheels, each on its arm, with a spring between that and the frame. */
  private stand(hubs: readonly Hub[]): void {
    const { place_, spot, way, size, turn, spin } = this;
    for (const [i, hub] of hubs.entries()) {
      const pivot = pivots[i];
      if (!pivot) continue;
      const side = Math.sign(hub.x);
      spot.set(side * TRACK, hub.lift, hub.z);
      turn.setFromAxisAngle(UP, -hub.steer).multiply(spin.setFromAxisAngle(RIGHT, -hub.roll));
      // Its face looks out on either side.
      if (side < 0) turn.multiply(spin.setFromAxisAngle(UP, Math.PI));
      size.set(1, 1, 1);
      this.wheels.setMatrixAt(i, place_.compose(spot, turn, size));
      // The arm swings from the frame, and the wheel is wherever the end of it is.
      const ahead = i < 2;
      turn.setFromAxisAngle(UP, ahead ? Math.PI : 0);
      const swing = Math.asin(Math.max(-0.9, Math.min(0.9, hub.lift / ARM)));
      turn.multiply(spin.setFromAxisAngle(RIGHT, -swing));
      this.arms.setMatrixAt(i, place_.compose(spot.set(...pivot), turn, size));
      const back = ahead ? -1 : 1;
      const [, y, z] = pivot;
      const x = side * SPRUNG;
      spot.set(x, y + 0.09 + hub.lift * 0.6, z + back * ARM * 0.6);
      way.set(x, y + TOP, z + back * 0.16).sub(spot);
      size.y = way.length();
      turn.setFromUnitVectors(UP, way.normalize());
      this.struts.setMatrixAt(i, place_.compose(spot, turn, size));
    }
    for (const six of [this.wheels, this.arms, this.struts]) six.instanceMatrix.needsUpdate = true;
  }

  /** The mast is slower than whatever shakes it, and goes on nodding when that has stopped. */
  private bend(dt: number, { plumb, pace, still }: RoverFrame): void {
    const { flick } = this;
    const whip = this.whip.value;
    if (still) {
      whip.set(0, 0, 0);
      return;
    }
    const steps = Math.max(1, Math.ceil(dt * 60));
    const step = Math.min(dt, 0.1) / steps;
    for (let i = 0; i < steps; i++) {
      flick.x += ((plumb.x * 0.035 - whip.x) * STIFF ** 2 - flick.x * 1.7) * step;
      flick.y += ((plumb.z * 0.035 + pace * 0.014 - whip.y) * STIFF ** 2 - flick.y * 1.7) * step;
      whip.x += flick.x * step;
      whip.y += flick.y * step;
    }
    const far = Math.hypot(whip.x, whip.y);
    if (far > 0.75) {
      whip.x *= 0.75 / far;
      whip.y *= 0.75 / far;
      flick.multiplyScalar(0.5);
    }
    whip.z = (whip.z + dt * (5 + Math.min(14, Math.abs(pace) * 1.6))) % (Math.PI * 20);
  }

  dispose(): void {
    this.craft?.model.dispose();
    this.body.dispose();
    this.pilot?.dispose();
    this.drill.dispose();
    this.stalk.dispose();
    this.dials.dispose();
    this.ink.dispose();
    for (const six of [this.wheels, this.arms, this.struts]) six.dispose();
    this.render.remove(this.root);
    this.root.clear();
    this.cabin.dispose();
  }
}

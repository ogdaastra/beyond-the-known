import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Handles,
  type RenderService,
} from '../contracts';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';
import { facing, panesOf, windowBefore, type Pane } from './window-panes';

/** What a home lends to its windows: the inside of its rooms, their lamps, and the glass. */
export interface Glazing {
  readonly root: Object3D;
  readonly cabin: Mesh | null;
  readonly lamps: Mesh | null;
  readonly glass: Mesh | null;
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
  /** Where the middle of a rail in that hand would be, as their eyes see it. */
  hand(side: 0 | 1, out: Matrix4): boolean;
}

/** How bright the room stands in the glass, of what it is. A real pane gives back a tenth or less. */
const SHOWS = 0.38;
/** How bright the room is beside them. They stand near the glass, where the lamps reach them. */
const ROOM = 0.6;
/** Seconds in which it comes and goes. */
const COMES = 0.4;

const own = `
  uniform vec4 pane;
  varying vec3 at;
  // Only what is on this side of the glass can be seen in it, and that lies beyond it now.
  void beyond() { if (dot(vec4(at, 1.0), pane) > 0.0) discard; }
`;
const roomMaterial = (pane: { value: Vector4 }, light: { value: Color }) =>
  new ShaderMaterial({
    uniforms: { pane, light },
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      varying vec3 at, tint;
      void main() {
        tint = color;
        vec4 place = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        place = modelMatrix * place;
        at = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `${own}
      uniform vec3 light;
      varying vec3 tint;
      void main() { beyond(); gl_FragColor = vec4(sqrt(tint * light), 1.0); }`,
  });
/**
 * The lamps are over their head and to one side, and the room is behind them. So one half of a face
 * is in the shade, as in any window at night, and their outline is what stands out.
 */
const figureMaterial = (pane: { value: Vector4 }, light: { value: Color }) =>
  new ShaderMaterial({
    uniforms: { pane, light },
    vertexColors: true,
    toneMapped: false,
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 at, tint, out_;
      void main() {
        tint = color;
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        out_ = mat3(modelMatrix) * objectNormal;
        vec4 place = modelMatrix * vec4(transformed, 1.0);
        at = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `${own}
      uniform vec3 light;
      varying vec3 tint, out_;
      void main() {
        beyond();
        vec3 n = normalize(out_);
        vec3 from = normalize(vec3(0.0, 1.0, 0.0) + 0.75 * cross(pane.xyz, vec3(0.0, 1.0, 0.0)) + 0.5 * pane.xyz);
        float key = max(0.0, 0.25 + 0.75 * dot(n, from));
        float rim = pow(1.0 - abs(dot(n, pane.xyz)), 3.0) * (0.5 + 0.5 * n.y);
        vec3 lamp = light * vec3(1.0, 0.86, 0.68) * (0.4 + 2.6 * key * key + 1.3 * rim);
        gl_FragColor = vec4(sqrt(tint * lamp), 1.0);
      }`,
  });
const glassMaterial = (uniforms: {
  image: { value: Texture | null };
  size: { value: Vector2 };
  power: { value: number };
}) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
    vertexShader: `
      varying vec3 out_, way;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        out_ = mat3(modelMatrix) * normal;
        way = place.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    // Two faces of a thick pane, a little apart, so nothing in it is quite sharp.
    fragmentShader: `
      uniform sampler2D image;
      uniform vec2 size;
      uniform float power;
      varying vec3 out_, way;
      void main() {
        vec2 at = gl_FragCoord.xy / size;
        vec2 off = vec2(1.6) / vec2(textureSize(image, 0));
        vec3 one = 0.3 * texture2D(image, at).rgb
          + 0.2 * texture2D(image, at + off).rgb
          + 0.2 * texture2D(image, at + vec2(-off.x, off.y)).rgb
          + 0.3 * texture2D(image, at - off * vec2(0.4, 2.6)).rgb;
        float facing = abs(dot(normalize(out_), normalize(way)));
        float gives = 1.0 + 1.6 * pow(1.0 - facing, 4.0);
        gl_FragColor = vec4(one * power * gives, 1.0);
      }`,
  });

/**
 * Themselves, and the room behind them, in the window of a home, while it is darker out there than in
 * here. All of it stands a second time behind the glass, turned over, and is drawn apart from the
 * world, once, for the window that they look at. Nothing of it is there otherwise.
 */
export class WindowSelf implements GameSystem {
  readonly id = 'window-self';
  /** After their eyes have gone down into a chair. */
  readonly order = SYSTEM_ORDER.render - 0.4;
  private render: RenderService | null = null;
  /** Everything in here is turned over by the plane of the glass. */
  private readonly root = new Group();
  private readonly pane = { value: new Vector4() };
  private readonly light = { value: new Color() };
  private readonly lit = { value: new Color() };
  private readonly look = {
    image: { value: null as Texture | null },
    size: { value: new Vector2(1, 1) },
    power: { value: 0 },
  };
  private readonly room = roomMaterial(this.pane, this.light);
  private readonly cloth = figureMaterial(this.pane, this.lit);
  private readonly sheen = glassMaterial(this.look);
  private readonly walls = new Mesh(new BufferGeometry(), this.room);
  /** The night in the windows behind them, which would be holes round their head if it was black. */
  private readonly night = new Mesh(
    new SphereGeometry(30, 12, 8),
    new MeshBasicMaterial({
      color: new Color().setRGB(0.2, 0.29, 0.29),
      side: BackSide,
      toneMapped: false,
      fog: false,
    }),
  );
  private readonly shine = { value: new Color() };
  private readonly lamps = new Mesh(new BufferGeometry(), roomMaterial(this.pane, this.shine));
  private readonly shapes: readonly [masked: PilotShape, bare: PilotShape];
  private readonly people: readonly [masked: Pilot, bare: Pilot];
  private readonly glass = new Mesh(new BufferGeometry(), this.sheen);
  private readonly stand = {
    seat: new Object3D(),
    grips: [new Object3D(), new Object3D()],
    soles: [new Object3D(), new Object3D()],
  } satisfies Handles;
  private panes: Pane[] = [];
  private seen: BufferGeometry | null = null;
  private home: Object3D | null = null;
  private last: Pane | null = null;
  /** The window that is shown. The next one waits until this has gone, unless it is much like it. */
  private readonly middle = new Vector3();
  private readonly normal = new Vector3();
  private shown: Pane | null = null;
  private power = 0;
  private readonly eye = new Vector3();
  private readonly gaze = new Quaternion();
  private readonly spot = new Vector3();
  private readonly way = new Vector3();
  private readonly turn = new Quaternion();
  private readonly back = new Matrix4();
  private readonly part = new Matrix4();
  private readonly size = new Vector3();

  constructor(private readonly who: Onlooker) {
    const { root, stand } = this;
    const wears = () => who.wears();
    root.name = 'window-self';
    root.matrixAutoUpdate = false;
    this.shapes = [new PilotShape(wears), new PilotShape(wears, true)];
    this.night.frustumCulled = false;
    root.add(this.night, this.walls, this.lamps, stand.seat, ...stand.grips, ...stand.soles);
    this.people = [
      new Pilot(root, this.cloth, this.shapes[0]),
      new Pilot(root, this.cloth, this.shapes[1]),
    ];
    for (const { mesh } of this.people) mesh.frustumCulled = false;
    for (const mesh of [this.walls, this.lamps]) {
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
    }
    this.glass.name = 'window-sheen';
    this.glass.renderOrder = 3.5;
    this.glass.visible = false;
  }

  init({ render }: GameServices): void {
    this.render = render;
  }

  update(dt: number): void {
    const { render, root, glass, middle, normal, spot, way, eye, gaze } = this;
    if (!render) return;
    const { glazing, shines: darkness } = this.who.home() ?? { glazing: null, shines: 0 };
    render.camera.updateMatrixWorld();
    render.camera.matrixWorld.decompose(eye, gaze, this.size);
    const { cabin = null, lamps = null, glass: sheet = null } = glazing ?? {};
    if (sheet?.geometry !== this.seen || glazing?.root !== this.home) {
      // Another home, or this one was built on. What was in its glass is gone with it.
      this.seen = sheet?.geometry ?? null;
      this.home = glazing?.root ?? null;
      this.panes = sheet && darkness > 0 ? panesOf(sheet.geometry) : [];
      if (darkness <= 0) this.seen = null;
      this.last = this.shown = null;
      this.power = 0;
      glass.removeFromParent();
    }
    let wanted: Pane | null = null;
    if (glazing && sheet && darkness > 0.02) {
      glazing.root.updateWorldMatrix(true, false);
      this.back.copy(glazing.root.matrixWorld).invert();
      spot.copy(eye).applyMatrix4(this.back);
      way.set(0, 0, -1).applyQuaternion(gaze).transformDirection(this.back);
      wanted = windowBefore(this.panes, spot, way, this.last);
    }
    this.last = wanted;
    const near = !!wanted && !!this.shown && Math.abs(wanted.normal.dot(this.shown.normal)) > 0.6;
    if (wanted && (near || this.power < 0.01)) {
      const fresh = this.power < 0.01;
      // One pane of a bay to the next: they slide across, as from one side of a bent mirror.
      const k = fresh ? 1 : 1 - Math.exp(-dt / 0.18);
      this.shown = wanted;
      facing(wanted, spot, this.size);
      if (normal.dot(this.size) < 0) normal.negate();
      middle.lerp(wanted.middle, k);
      normal.lerp(this.size, k).normalize();
    }
    const goal = wanted && wanted === this.shown ? darkness : 0;
    const step = dt / COMES;
    this.power += Math.max(-step, Math.min(step, goal - this.power));
    if (!this.power || !glazing || !sheet || !cabin) {
      // Something else may be mirrored by now.
      if (glass.visible) render.setReflection?.(null);
      glass.visible = false;
      return;
    }

    if (glass.parent !== glazing.root) glazing.root.add(glass);
    glass.geometry = sheet.geometry;
    glass.visible = true;
    this.look.power.value = SHOWS * this.power;
    this.light.value.copy(glazing.light).multiplyScalar(ROOM);
    this.lit.value.copy(glazing.light);
    this.shine.value.copy(glazing.lamp);

    // They stand in the world as they are, and all of it is turned over at once afterwards.
    root.matrix.identity();
    root.updateMatrixWorld(true);
    this.pose(dt);
    this.walls.geometry = cabin.geometry;
    this.walls.matrix.copy(glazing.root.matrixWorld);
    this.lamps.visible = !!lamps;
    if (lamps) this.lamps.geometry = lamps.geometry;
    this.lamps.matrix.copy(glazing.root.matrixWorld);

    way.copy(normal).transformDirection(glazing.root.matrixWorld);
    spot.copy(middle).applyMatrix4(glazing.root.matrixWorld);
    if (this.size.subVectors(eye, spot).dot(way) < 0) way.negate();
    const far = way.dot(spot);
    this.pane.value.set(way.x, way.y, way.z, -far);
    const { x, y, z } = way;
    root.matrix.set(
      ...([1 - 2 * x * x, -2 * x * y, -2 * x * z, 2 * far * x] as const),
      ...([-2 * x * y, 1 - 2 * y * y, -2 * y * z, 2 * far * y] as const),
      ...([-2 * x * z, -2 * y * z, 1 - 2 * z * z, 2 * far * z] as const),
      ...([0, 0, 0, 1] as const),
    );
    root.updateMatrixWorld(true);
    render.setReflection?.({ root, image: this.look.image, size: this.look.size.value });
  }

  /** Upright under their eyes, with their hands where they see them. */
  private pose(dt: number): void {
    const { stand, turn, way, spot, back, part, size, eye, gaze, who } = this;
    const [sits, masked] = [who.sits(), who.masked()];
    const { seat, grips, soles } = stand;
    way.set(0, 0, -1).applyQuaternion(gaze);
    if (Math.hypot(way.x, way.z) > 0.05) turn.setFromAxisAngle(UP, Math.atan2(-way.x, -way.z));
    seat.position.copy(eye);
    this.night.position.copy(eye);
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
      sole.quaternion.copy(seat.quaternion);
    }
    this.root.updateMatrixWorld(true);
    const [worn, bare] = this.people;
    (masked ? bare : worn).leave();
    (masked ? worn : bare).sit(dt, stand, 0, 0, gaze);
  }

  dispose(): void {
    this.render?.setReflection?.(null);
    this.glass.removeFromParent();
    for (const one of this.people) one.dispose();
    for (const shape of this.shapes) shape.dispose();
    this.night.geometry.dispose();
    for (const material of [
      this.night.material,
      this.room,
      this.lamps.material,
      this.cloth,
      this.sheen,
    ])
      material.dispose();
  }
}
const UP = new Vector3(0, 1, 0);
/** Metres from their eyes down to their soles. */
const EYE = 1.72;
/** A hand that hangs down, with the back of it outwards. */
const HANGS = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  ShaderMaterial,
  Vector3,
  type Material,
} from 'three';
import type { GameServices } from '../contracts';
import { HelmScreen, type Readings } from './helm-screen';
import { cabinHalf, DUCTS, GRIP, mantaParts, type MantaParts } from './manta-model';

type Render = Pick<GameServices['render'], 'add' | 'remove'>;

/** Materials shared by every hull that is seen from outside. */
export class MantaPaint {
  readonly hull = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.5,
    metalness: 0.07,
  });
  readonly glass = new MeshStandardMaterial({
    color: 0xbfe9ee,
    transparent: true,
    opacity: 0.2,
    roughness: 0.08,
    metalness: 0.1,
    side: DoubleSide,
    depthWrite: false,
  });
  readonly lit = new MeshBasicMaterial({ vertexColors: true, fog: false });
  readonly dark = new MeshBasicMaterial({ vertexColors: true, color: 0x2b3336 });
  dispose(): void {
    for (const material of [this.hull, this.glass, this.lit, this.dark]) material.dispose();
  }
}

/** One Manta standing in the world, seen from outside. */
export class MantaView {
  readonly root = new Group();
  private readonly glow: Mesh;
  private readonly rotors: Mesh[] = [];
  private angle = 0;

  constructor(
    private readonly render: Render,
    private readonly paint: MantaPaint,
  ) {
    const parts = mantaParts();
    const { root } = this;
    root.name = 'manta';
    root.rotation.order = 'YXZ';
    this.glow = new Mesh(parts.glow, paint.dark);
    const glass = new Mesh(parts.glass, paint.glass);
    glass.renderOrder = 2;
    root.add(new Mesh(parts.hull, paint.hull), new Mesh(parts.tub, paint.hull), this.glow, glass);
    for (const at of DUCTS) {
      const rotor = new Mesh(parts.rotor, paint.hull);
      rotor.position.set(...at);
      this.rotors.push(rotor);
      root.add(rotor);
    }
    render.add(root, 'world');
  }

  update(dt: number, lit: boolean, load: number): void {
    this.glow.material = lit ? this.paint.lit : this.paint.dark;
    if (load <= 0) return;
    this.angle = (this.angle + dt * (3 + 40 * load)) % (Math.PI * 2);
    for (const [i, rotor] of this.rotors.entries()) rotor.rotation.z = i ? -this.angle : this.angle;
  }

  dispose(): void {
    this.render.remove(this.root);
    this.root.clear();
  }
}

/** What the cabin needs to know for one frame. */
export interface CabinFrame {
  /** Where the pilot looks and how the hull lies, in world axes. */
  readonly eye: Quaternion;
  readonly hull: Quaternion;
  /** The pilot's head, in the hull's own frame. */
  readonly seat: Vector3;
  readonly forward: number;
  readonly right: number;
  readonly rise: number;
  /** Metres of sea over the canopy. Negative in the open air. */
  readonly depth: number;
  readonly powered: boolean;
  readonly lights: boolean;
  /** Height of water inside, in the hull's frame, or null when it is dry. */
  readonly flood: number | null;
  readonly still: boolean;
  readonly elapsed: number;
}

const LIGHT = `
  uniform vec3 above;
  uniform vec3 below;
  uniform vec3 sun;
  uniform vec3 screen;
  uniform float ripple;
  uniform float time;
  varying vec3 vTint;
  varying vec3 vOut;
  varying vec3 vAt;
  vec3 lit(vec3 normal) {
    vec3 light = mix(below, above, 0.5 + 0.5 * normal.y);
    light += sun * max(0.0, dot(normal, normalize(vec3(-0.35, 0.85, 0.4))));
    // Bent sunlight wanders over whatever faces up, and fades out a few metres down.
    vec2 p = vAt.xz * 5.0;
    float web = sin(p.x * 1.7 + time * 1.3 + 1.9 * sin(p.y * 1.3 - time * 0.9));
    web += sin(p.y * 1.9 - time * 1.1 + 1.7 * sin(p.x * 1.1 + time * 0.7));
    light += above * ripple * pow(max(0.0, 1.0 - abs(web) * 0.75), 3.0) * max(0.0, normal.y);
    vec3 to = vec3(0.0, 0.3, -0.58) - vAt;
    float d = length(to);
    return light + screen * (0.2 + 0.8 * max(0.0, dot(normal, to / d))) * 0.085 / (0.05 + d * d);
  }`;
const vertexShader = `
  varying vec3 vTint;
  varying vec3 vOut;
  varying vec3 vAt;
  uniform mat3 place;
  uniform vec3 pivot;
  void main() {
    #ifdef USE_COLOR
      vTint = color;
    #else
      vTint = vec3(1.0);
    #endif
    vOut = place * normal;
    vAt = pivot + place * position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** The cabin round the pilot. It is lit by the water outside, and in the deep by its own screen. */
export class MantaCabin {
  private readonly root = new Group();
  private readonly shared = {
    above: { value: new Color(1, 1, 1) },
    below: { value: new Color(0.4, 0.4, 0.4) },
    sun: { value: new Color(0, 0, 0) },
    ripple: { value: 0 },
    time: { value: 0 },
    beads: { value: 0 },
  };
  private readonly glowing = { value: new Color(0, 0, 0) };
  private readonly materials: Material[] = [];
  private readonly lamps = new MeshBasicMaterial({ vertexColors: true, fog: false });
  private readonly grips: { readonly mesh: Mesh; readonly place: { value: unknown } }[] = [];
  private readonly water: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly screen = new HelmScreen();
  private shown = false;
  private submerged = false;

  constructor(
    private readonly render: Render & Pick<GameServices['render'], 'setCockpit'>,
    parts: MantaParts = mantaParts(),
  ) {
    const { root } = this;
    root.name = 'manta-cabin';
    const outside = this.paint({ value: new Color(0, 0, 0) });
    const inside = this.paint(this.glowing);
    const glass = this.canopy();
    root.add(new Mesh(parts.hull, outside), new Mesh(parts.tub, inside));
    root.add(new Mesh(parts.glow, this.lamps));
    for (const side of [1, -1]) {
      const material = this.paint(this.glowing);
      const pivot = new Vector3(GRIP[0] * side, GRIP[1], GRIP[2]);
      (material.uniforms['pivot'] ?? { value: null }).value = pivot;
      const mesh = new Mesh(side > 0 ? parts.right : parts.left, material);
      mesh.position.copy(pivot);
      this.grips.push({ mesh, place: material.uniforms['place'] ?? { value: null } });
      root.add(mesh);
    }
    const dash = new MeshBasicMaterial({ map: this.screen.texture, toneMapped: false });
    this.materials.push(dash, this.lamps);
    root.add(new Mesh(parts.screen, dash));
    this.water = new Mesh(waterline(), this.surface());
    this.water.renderOrder = 1;
    this.water.visible = false;
    const pane = new Mesh(parts.glass, glass);
    pane.renderOrder = 2;
    root.add(this.water, pane);
    for (const child of root.children) child.frustumCulled = false;
  }

  private paint(screen: { value: Color }): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: {
        ...this.shared,
        screen,
        place: { value: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]) },
        pivot: { value: new Vector3() },
      },
      vertexColors: true,
      vertexShader,
      fragmentShader: `${LIGHT}
        void main() {
          gl_FragColor = vec4(vTint * lit(normalize(vOut)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  /** Almost nothing at its middle, a bright edge, and running beads just after it leaves the sea. */
  private canopy(): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        varying vec3 vOut;
        varying vec3 vAt;
        varying vec3 vView;
        void main() {
          vec4 view = modelViewMatrix * vec4(position, 1.0);
          vOut = normalMatrix * normal;
          vAt = position;
          vView = view.xyz;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        uniform vec3 above;
        uniform vec3 sun;
        uniform float time;
        uniform float beads;
        varying vec3 vOut;
        varying vec3 vAt;
        varying vec3 vView;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main() {
          vec3 to = normalize(-vView);
          float rim = pow(1.0 - abs(dot(normalize(vOut), to)), 3.0);
          float alpha = 0.02 + 0.3 * rim;
          vec3 tint = above * (0.35 + 0.65 * rim) + sun * 0.1 * rim;
          if (beads > 0.0) {
            float turn = atan(vAt.y - 0.3, vAt.x);
            vec2 cell = vec2(vAt.z * 15.0, turn * 9.0);
            float column = floor(cell.y);
            cell.x -= time * (0.6 + 1.6 * hash(vec2(column, 3.0)));
            vec2 id = vec2(floor(cell.x), column);
            vec2 at = fract(cell) - 0.5 - 0.5 * (vec2(hash(id), hash(id + 7.0)) - 0.5);
            float size = 0.1 + 0.2 * hash(id + 13.0);
            float bead = smoothstep(size, size * 0.55, length(at * vec2(0.55, 1.0)));
            bead *= step(1.0 - beads, hash(id + 29.0));
            tint = mix(tint, above * (0.6 + 1.5 * smoothstep(0.0, size, -at.x + at.y)), bead);
            alpha = mix(alpha, 0.5, bead);
          }
          gl_FragColor = vec4(tint, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  private surface(): ShaderMaterial {
    const material = new ShaderMaterial({
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      vertexShader: `
        varying vec3 vAt;
        void main() {
          vAt = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 above;
        uniform float time;
        varying vec3 vAt;
        void main() {
          float wave = sin(vAt.x * 19.0 + time * 9.0) * sin(vAt.z * 15.0 - time * 11.0);
          gl_FragColor = vec4(above * vec3(0.35, 0.8, 0.85) * (0.8 + 0.5 * wave), 0.55 + 0.2 * wave);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.materials.push(material);
    return material;
  }

  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.render.setCockpit?.(on);
    if (on) this.render.add(this.root, 'viewmodel');
    else this.render.remove(this.root);
  }

  private readonly inverse = new Quaternion();
  private readonly turned = new Quaternion();
  private readonly axis = new Vector3();
  update(dt: number, frame: CabinFrame, readings: Readings): void {
    if (!this.shown) return;
    const { root, shared } = this;
    this.inverse.copy(frame.eye).invert();
    root.quaternion.copy(this.inverse).multiply(frame.hull);
    root.position.copy(frame.seat).negate().applyQuaternion(root.quaternion);

    // Red goes first and then the rest, as it does in the water outside.
    const deep = Math.max(0, frame.depth);
    const wet = frame.depth > 0;
    shared.above.value
      .setRGB(Math.exp(-deep * 0.13), Math.exp(-deep * 0.045), Math.exp(-deep * 0.04))
      .multiplyScalar(wet ? 1.2 : 1.05);
    shared.above.value.r += 0.02;
    shared.above.value.g += 0.045;
    shared.above.value.b += 0.055;
    shared.below.value.copy(shared.above.value).multiplyScalar(0.34);
    shared.sun.value.setRGB(1, 0.94, 0.8).multiplyScalar(wet ? 0.5 * Math.exp(-deep * 0.3) : 1.1);
    shared.ripple.value = wet && !frame.still ? 1.5 * Math.exp(-deep * 0.17) : 0;
    shared.time.value = frame.still ? 0 : frame.elapsed;
    const dim = frame.powered ? 1 : 0.06;
    this.glowing.value.setRGB(0.2, 0.92, 0.86).multiplyScalar(dim);
    this.lamps.color.setScalar(dim);

    if (this.submerged && !wet) shared.beads.value = 0.85;
    this.submerged = wet;
    if (shared.beads.value > 0)
      shared.beads.value = wet ? 0 : Math.max(0, shared.beads.value - dt * 0.16);

    for (const [i, { mesh, place }] of this.grips.entries()) {
      const side = i ? -1 : 1;
      this.axis.set(
        -0.24 * frame.forward + side * 0.05 * frame.right,
        0,
        -0.2 * frame.right - side * 0.12 * frame.rise,
      );
      const angle = this.axis.length();
      this.turned.setFromAxisAngle(angle ? this.axis.divideScalar(angle) : this.axis, angle);
      mesh.quaternion.slerp(this.turned, frame.still ? 1 : 1 - Math.exp(-9 * dt));
      mesh.updateMatrix();
      const m = mesh.matrix.elements;
      place.value = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
    }

    this.water.visible = frame.flood !== null;
    if (frame.flood !== null) level(this.water.geometry, frame.flood);
    this.screen.draw(dt, readings);
  }

  dispose(): void {
    this.show(false);
    this.root.clear();
    this.water.geometry.dispose();
    this.screen.dispose();
    for (const material of this.materials) material.dispose();
  }
}

const ROWS = 15;
/** A sheet across the cabin, cut to its shape at whatever height the water stands. */
function waterline(): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(ROWS * 2 * 3), 3));
  const index: number[] = [];
  for (let row = 0; row + 1 < ROWS; row++) {
    const a = row * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geometry.setIndex(index);
  return geometry;
}
function level(geometry: BufferGeometry, y: number): void {
  const position = geometry.getAttribute('position');
  for (let row = 0; row < ROWS; row++) {
    const along = 1.27 - (row / (ROWS - 1)) * 1.86;
    const half = cabinHalf(along, y);
    position.setXYZ(row * 2, -half, y, -along);
    position.setXYZ(row * 2 + 1, half, y, -along);
  }
  position.needsUpdate = true;
}

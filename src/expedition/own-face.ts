import {
  BufferAttribute,
  DoubleSide,
  EqualStencilFunc,
  MathUtils,
  Mesh,
  ShaderMaterial,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Color,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import headUrl from '../../assets/models/diver-head.glb?url';
import type { AssetLease, RenderAssets } from '../contracts';
import { boneOf } from './pilot-figure';
import type { InPane } from './window-glass';

/** Metres that a whole number in the file stands for: of a place, and of how far a lid moves. */
const REACH = 0.25;
const LID = 0.02;
/** The most light that its corners tell of. */
const LOOK = 1.6;
/** Metres under their eyes between which the neck goes over from the head to the body. */
const NECK = [0.12, 0.17] as const;
/** From between their eyes, with the hair. */
export const HEAD = new Sphere(new Vector3(0, -0.03, 0.08), 0.21);

/** Seconds from one blink to the next, that the lids take down, and up again. */
const EVERY = [1.8, 6.5] as const;
const [DOWN, UP] = [0.07, 0.16];
/** Now and then there are two in a row. */
const TWICE = 0.14;
/** How far the lids go up in fear, where 1 is all the way down. */
const STARE = 0.32;

/** The lids of somebody who is awake. */
export class Lids {
  /** 1 is shut, and less than nothing is wide open. */
  readonly shut = { value: 0 };
  private next = 2;
  private age = DOWN + UP;

  constructor(private readonly random: () => number = Math.random) {}

  /** `fear` goes from 0 to 1. Somebody who is afraid hardly blinks. */
  update(dt: number, fear = 0): void {
    this.age += dt;
    this.next -= dt * (1 - 0.6 * fear);
    if (this.next <= 0) {
      this.age = 0;
      this.next = this.random() < TWICE ? 0.32 : MathUtils.lerp(...EVERY, this.random());
    }
    const { age } = this;
    const down =
      age < DOWN ? MathUtils.smoothstep(age, 0, DOWN) : 1 - MathUtils.smoothstep(age - DOWN, 0, UP);
    this.shut.value = MathUtils.lerp(-STARE * fear, 1, down);
  }
}

/** The head hangs on its bone, and the neck goes over to the body on its way down to the collar. */
function hang(geometry: BufferGeometry): void {
  if (geometry.hasAttribute('skinIndex')) return;
  const place = geometry.getAttribute('position');
  const bones = new Uint16Array(place.count * 4);
  const shares = new Float32Array(place.count * 4);
  for (let i = 0; i < place.count; i++) {
    const body = MathUtils.smoothstep(-place.getY(i) * REACH, ...NECK);
    bones.set([boneOf('head'), boneOf('body')], i * 4);
    shares.set([1 - body, body], i * 4);
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(shares, 4));
}

/**
 * The explorer's own head, which is seen in glass and nowhere else. It is loaded when somebody asks
 * for it. How it is made: tools/diver-head.
 */
export class OwnFace {
  private asked = false;
  private closed = false;
  private lease: AssetLease<unknown> | null = null;
  /** Nothing until it is there. */
  geometry: BufferGeometry | null = null;
  readonly map = { value: null as Texture | null };

  /** Has it brought, once. */
  ask(assets: RenderAssets | undefined): void {
    if (this.asked || !assets) return;
    this.asked = true;
    assets.loadModel(headUrl).then(
      (lease) => {
        if (this.closed) {
          lease.release();
          return;
        }
        this.lease = lease;
        const mesh = lease.asset.scene.getObjectByProperty('isMesh', true);
        if (!(mesh instanceof Mesh)) return;
        const { geometry, material } = mesh as Mesh<BufferGeometry, MeshStandardMaterial>;
        if (!material.map) return;
        hang(geometry);
        this.geometry = geometry;
        this.map.value = material.map;
      },
      (error: unknown) => {
        if (!this.closed) console.warn('Own face unavailable', error);
      },
    );
  }
  dispose(): void {
    this.closed = true;
    this.geometry = null;
    this.lease?.release();
  }
}

/** What both shaders of a face need to know of a corner. */
export const faceCorner = `
  attribute vec2 _look;
  attribute vec3 _lid;
  uniform float shut;
  varying vec2 spot, look;
  vec3 corner() {
    spot = uv;
    look = vec2(_look.x * ${LOOK.toFixed(2)}, _look.y);
    return position * ${REACH.toFixed(3)} + _lid * ${LID.toFixed(3)} * shut;
  }`;

/**
 * Skin, hair and eyes under one lamp at a time. Light goes a little way into skin, and red the
 * furthest, so its shade has a soft warm edge. An eye has a hard bright point in it, or it is dead.
 */
export const faceLight = `
  uniform sampler2D map;
  varying vec2 spot, look;
  vec3 painted() {
    vec4 paint = texture2D(map, spot);
    if (paint.a < 0.45) discard;
    return paint.rgb * look.x;
  }
  vec3 under(vec3 paint, vec3 n, vec3 eye, vec3 lamp) {
    float wet = step(0.95, look.y);
    float d = dot(n, lamp);
    vec3 into = vec3(0.24, 0.15, 0.12) * (1.0 - wet);
    vec3 soft = max((d + into) / (1.0 + into), 0.0);
    float shine = pow(max(dot(n, normalize(lamp + eye)), 0.0), mix(18.0, 420.0, wet));
    return paint * soft + shine * mix(0.1, 3.0, wet) * look.y * look.x * step(0.0, d);
  }`;

/** How they look right now. */
export interface OwnLook {
  readonly map: { value: Texture | null };
  readonly shut: { value: number };
}

/** Their head in a pane, by the same lamps as the rest of them. */
export const headMaterial = (
  { mark, pane, clear }: InPane,
  light: { value: Color },
  { map, shut }: OwnLook,
) =>
  new ShaderMaterial({
    uniforms: { pane, clear, light, shut, map },
    // Locks of hair are thin, and are seen from both sides.
    side: DoubleSide,
    toneMapped: false,
    stencilWrite: true,
    stencilRef: mark,
    stencilFunc: EqualStencilFunc,
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      ${faceCorner}
      varying vec3 at, out_;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        vec3 transformed = corner();
        #include <skinning_vertex>
        out_ = mat3(modelMatrix) * objectNormal;
        vec4 place = modelMatrix * vec4(transformed, 1.0);
        at = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `
      uniform vec4 pane;
      uniform float clear;
      uniform vec3 light;
      varying vec3 at, out_;
      ${faceLight}
      void main() {
        if (dot(vec4(at, 1.0), pane) > 0.0) discard;
        vec3 paint = painted();
        vec3 n = normalize(out_) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 eye = normalize(cameraPosition - at);
        vec3 aside = cross(pane.xyz, vec3(0.0, 1.0, 0.0));
        vec3 key = normalize(vec3(0.0, 1.0, 0.0) + 0.75 * aside + 0.5 * pane.xyz);
        // What comes back from the glass itself, and the room behind them.
        vec3 back = normalize(pane.xyz + vec3(0.0, 0.3, 0.0));
        vec3 room = normalize(vec3(0.0, 0.9, 0.0) - 0.8 * aside - 0.9 * pane.xyz);
        vec3 lit = 0.3 * paint
          + 2.6 * under(paint, n, eye, key)
          + 0.6 * under(paint, n, eye, back)
          + 1.6 * under(paint, n, eye, room);
        gl_FragColor = vec4(clear * sqrt(lit * light * vec3(1.0, 0.9, 0.76)), 1.0);
      }`,
  });

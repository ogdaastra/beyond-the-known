import {
  AddEquation,
  Bone,
  BufferAttribute,
  CustomBlending,
  Euler,
  Group,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Uint8BufferAttribute,
  Vector3,
  type BufferGeometry,
  type MeshBasicMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ItemAmount } from '../contracts';
import { making, type Move, type Workbench } from './horizon-keepsakes';
import { Shade, halfAt, ports, type Slipway, type Triple } from './horizon-hull';
import { built, rooms, spots, type Stand } from './horizon-plan';
import { lightRoom, type Lamp, type Pane } from './horizon-rooms';
import { roomMaterial, type RoomLight } from './horizon-view';

type Pair = readonly [number, number];

/** Something that whoever lives aboard can put in one of the places left for it. */
export interface Piece {
  readonly key: string;
  readonly name: string;
  readonly stand: Stand;
  readonly ingredients: readonly ItemAmount[];
}
const piece = (
  stand: Stand,
  key: string,
  name: string,
  ...needs: readonly (readonly [item: string, count: number])[]
): Piece => ({
  ...{ key, name, stand },
  ingredients: needs.map(([item, count]) => ({ item: `itm_${item}`, count })),
});

export const pieces: readonly Piece[] = [
  piece('floor', 'plant', 'Broad-leaved plant', ['rust_clay', 2], ['cloud_moss', 2]),
  piece('floor', 'reading_lamp', 'Reading lamp', ['copper_wire', 2], ['spar_lens', 1]),
  piece('floor', 'armchair', 'Armchair', ['horn_fibre', 6], ['fan_silk', 2]),
  piece('floor', 'rug', 'Rug and pouffe', ['horn_fibre', 5], ['paper_lichen', 2]),
  piece('floor', 'telescope', 'Telescope', ['spar_lens', 2], ['alloy_plate', 1]),
  piece('floor', 'aquarium', 'Aquarium', ['fused_glass', 3], ['glow_gel', 2], ['ribbon_weed', 2]),
  piece('floor', 'helmet', 'Old diving helmet', ['copper_wire', 4], ['fused_glass', 1]),
  piece('top', 'garden', 'Little garden', ['rust_clay', 1], ['cloud_moss', 1]),
  piece('top', 'shells', 'Shells under glass', ['shell_chalk', 3], ['fused_glass', 1]),
  piece('top', 'manta', 'Model of the Mantis', ['horn_fibre', 1], ['shell_lacquer', 1]),
  piece('top', 'lantern', 'Storm lantern', ['copper_wire', 1], ['dusk_oil', 1]),
  piece('top', 'books', 'Stack of books', ['paper_lichen', 3]),
  piece('top', 'chess', 'Chess board', ['shell_chalk', 1], ['weightstone', 1]),
  piece('top', 'orrery', 'Orrery', ['copper_wire', 3], ['tide_pearl', 1]),
  piece('top', 'globe', 'Globe', ['paper_lichen', 1], ['copper_wire', 1]),
  piece('wall', 'chart', 'Framed chart', ['paper_lichen', 1], ['fused_glass', 1]),
  piece('wall', 'clock', 'Pendulum clock', ['copper_wire', 2], ['fused_glass', 1]),
  piece('wall', 'flags', 'String of flags', ['fan_silk', 2], ['horn_cord', 1]),
  piece('wall', 'weaving', 'Woven hanging', ['horn_fibre', 4]),
  piece('wall', 'jars', 'Shelf of jars', ['glass_sand', 3], ['horn_fibre', 1]),
  piece('wall', 'pressed', 'Pressed weeds', ['ribbon_weed', 2], ['paper_lichen', 1]),
  piece('wall', 'life_ring', 'Life ring', ['horn_fibre', 2], ['horn_cord', 1]),
];

// ---------------------------------------------------------------------------------- Its light

/** The lamps over the places that can be furnished, on the plan. */
const lamps: readonly Lamp[] = (
  [
    [10.05, 0, 1.25],
    [11, 1.95, 0.8],
    [8.4, -2.3, 0.6],
    [8.4, 2.3, 0.6],
    [7.87, 0, 0.75],
    [6.82, 0, 0.75],
    [5.77, 0, 0.75],
    [4.72, 0, 0.75],
    [4.25, -2.3, 0.6],
    [4.25, 2.3, 0.6],
    [2.2, -2, 0.75],
    [0.6, -2, 0.75],
    [0.4, 2.35, 0.85],
    [-1.2, 2.35, 0.85],
  ] as const
).map(([x, z, power]) => ({ at: [x, 1.42, z], power }));
const backups: readonly Lamp[] = (
  [
    [9.75, 1.75],
    [8.95, -1.85],
    [3.65, 0.95],
    [-2.1, -1.35],
    [-2.1, 1.4],
  ] as const
).map(([x, z]) => ({ at: [x, 1.36, z], power: 1.2 }));
const panes: readonly Pane[] = ports.map(({ side, x, y, wide, tall }) => ({
  at: [x, y, side * (halfAt(x, y) - 0.25)],
  into: [0, -0.35, -side * 0.94],
  size: wide * tall * 3.6,
}));

type Spot = (typeof spots)[number];

/** Walls that lamps do not shine through. */
const roomOf = ([x, , z]: readonly [number, number, number]) =>
  Object.values(rooms).find(
    ([x0, x1, , , z0, z1]) => x > x0 - 0.1 && x < x1 + 0.1 && z > z0 - 0.1 && z < z1 + 0.1,
  );

/** How a piece stands, and what of it is solid: its middle on the plan, and half its size there. */
interface Standing {
  readonly frame: Matrix4;
  readonly at: Triple;
  readonly half: Pair;
}
type Shape = Pick<Workbench, 'foot' | 'lump'>;

const furniture = Object.values(built);
/** How far something on her floor reaches into this, from each of the four sides: metres. */
const reach = (
  [x0, x1, , , z0, z1]: (typeof furniture)[number],
  x: number,
  z: number,
  half: Pair,
) => [x + half[0] - x0, x1 + half[0] - x, z + half[1] - z0, z1 + half[1] - z] as const;

/** A piece turned this way: moved off the walls and the furniture as far as it is wide. */
function settled({ at, stand }: Spot, { foot, lump }: Shape, turn: number): Standing {
  let [x, , z] = at;
  const room = roomOf(at);
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const wide = ([w, d]: Pair): Pair => [w * c + d * s, w * s + d * c];
  if (stand === 'floor' && room) {
    const half = wide(foot);
    const [x0, x1, , , z0, z1] = room;
    x = Math.max(x0 + half[0], Math.min(x1 - half[0], x));
    z = Math.max(z0 + half[1], Math.min(z1 - half[1], z));
    for (const block of furniture) {
      const over = reach(block, x, z, half);
      const least = Math.min(...over);
      if (least <= 0 || least > 0.5) continue;
      if (least === over[0]) x -= least;
      else if (least === over[1]) x += least;
      else if (least === over[2]) z -= least;
      else z += least;
    }
  }
  const frame = new Matrix4().makeRotationY(turn).setPosition(x, at[1], z);
  const [px, pz, w, d] = lump ?? [0, 0, ...foot];
  const middle = new Vector3(px, 0, pz).applyMatrix4(frame);
  return { frame, at: [middle.x, middle.y, middle.z], half: wide([w, d]) };
}

/** Metres of what is solid that would be inside a wall or the furniture. */
function stuck({ at: [x, , z], half }: Standing, spot: Spot): number {
  const room = roomOf(spot.at);
  if (!room) return 0;
  const [x0, x1, , , z0, z1] = room;
  const [a, b] = half;
  return Math.max(
    ...[0, x0 - x + a, x + a - x1, z0 - z + b, z + b - z1],
    ...furniture.map((block) => Math.min(...reach(block, x, z, half))),
  );
}

/** Less than this inside a wall is only the trim of it: metres. */
const TRIM = 0.03;
/**
 * Where a piece ends up. What is too wide to stand at the angle that suits the place is set square
 * to the walls, and what has no front may also be turned about.
 */
function standing(spot: Spot, shape: Shape): Standing {
  const asked = settled(spot, shape, spot.turn);
  if (spot.stand !== 'floor' || stuck(asked, spot) < TRIM) return asked;
  const square = Math.round(spot.turn / (Math.PI / 2)) * (Math.PI / 2);
  let [best, least] = [asked, stuck(asked, spot)];
  for (const more of shape.lump ? [0, 1, -1, 2] : [0]) {
    const turned = settled(spot, shape, square + (more * Math.PI) / 2);
    const inside = stuck(turned, spot);
    if (inside < least - 0.001) [best, least] = [turned, inside];
  }
  return best;
}

const shapes = new Map<string, Shape>();
/**
 * What of a piece on the floor cannot be walked through: its middle on the plan, and half its size
 * along her and across. It is not quite where the spot is, because a wide one is moved off the wall.
 */
export function lumpOf(spot: number, key: string): Pick<Standing, 'at' | 'half'> | null {
  const place = spots[spot];
  if (place?.stand !== 'floor') return null;
  let shape = shapes.get(key);
  if (!shape) {
    const made = making(key);
    if (!made) return null;
    shapes.set(key, (shape = { foot: made.foot, lump: made.lump }));
  }
  const { at, half } = standing(place, shape);
  return { at, half };
}

// ------------------------------------------------------------------------------------ Pieces

interface Joint {
  /** Where it turns, in her own frame. */
  readonly rest: Matrix4;
  readonly move: Move;
}
interface Baked {
  readonly solid: BufferGeometry;
  readonly air: BufferGeometry | null;
  readonly joints: readonly Joint[];
}
/** From the plan, where +X is forward, to her own frame, where -Z is. */
const aboard = new Matrix4().makeRotationY(Math.PI / 2);

/** Which joint each corner belongs to. 0 does not move. */
function jointed(geometry: BufferGeometry, joint: number): BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const [index, weight] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
  for (let i = 0; i < count; i++) {
    index[i * 4] = joint;
    weight[i * 4] = 255;
  }
  geometry.setAttribute('skinIndex', new Uint8BufferAttribute(index, 4));
  geometry.setAttribute('skinWeight', new Uint8BufferAttribute(weight, 4, true));
  return geometry;
}
const merged = (list: BufferGeometry[]): BufferGeometry | null => {
  if (!list.length) return null;
  const one = mergeGeometries(list);
  for (const geometry of list) geometry.dispose();
  return one;
};
/** Shadows, light and glass, told apart by a number of their own. */
function airOf(made: Workbench): BufferGeometry | null {
  const kinds: readonly (readonly [Slipway, number])[] = [
    [made.shadow, 0],
    [made.shine, 1],
    [made.glass, 2],
    [made.fire, 3],
  ];
  return merged(
    kinds.flatMap(([work, kind]) => {
      if (work.empty) return [];
      const geometry = work.finish();
      const { count } = geometry.getAttribute('position');
      geometry.setAttribute('kind', new BufferAttribute(new Float32Array(count).fill(kind), 1));
      return [geometry];
    }),
  );
}

function bake(key: string, spot: Spot): Baked | null {
  const made = making(key);
  if (!made) return null;
  const { solid, limbs, own } = made;
  const { frame: stand } = standing(spot, made);
  const parts = [solid.finish(), ...limbs.map(({ work }) => work.finish())];
  for (const [i, part] of parts.entries()) {
    const at = limbs[i - 1]?.at;
    if (at) part.translate(...at);
    part.applyMatrix4(stand);
    jointed(part, i);
  }
  const whole = merged(parts);
  if (!whole) return null;
  // What stands under it or behind it keeps the light off as well.
  const back = new PlaneGeometry(1.6, 1.6, 1, 1).toNonIndexed();
  if (spot.stand !== 'wall') back.rotateX(-Math.PI / 2);
  if (spot.stand === 'wall') back.translate(0, 0, -0.03);
  else back.translate(0, -0.03, 0);
  back.applyMatrix4(stand);
  whole.computeBoundingBox();
  const box = whole.boundingBox;
  if (!box) return null;
  const size = box.getSize(new Vector3());
  const cell = Math.max(0.016, Math.min(0.06, Math.max(size.x, size.y, size.z) / 26));
  box.expandByScalar(0.12);
  const shade = new Shade(
    [box.min.x, box.min.y, box.min.z],
    [box.max.x, box.max.y, box.max.z],
    cell,
  )
    .fill(whole)
    .fill(back);
  back.dispose();
  const room = roomOf(spot.at);
  const near = <T extends { readonly at: readonly [number, number, number] }>(from: readonly T[]) =>
    from.filter(({ at }) => roomOf(at) === room);
  const point = new Vector3();
  const mine = own.map(({ at, power }): Lamp => {
    point.set(...at).applyMatrix4(stand);
    return { at: [point.x, point.y, point.z], power };
  });
  lightRoom(whole, shade, {
    lamps: [...near(lamps), ...mine],
    backups: near(backups),
    panes: panes.filter(({ at: [x] }) => Math.abs(x - spot.at[0]) < 4),
  });
  whole.applyMatrix4(aboard);
  const lies = aboard.clone().multiply(stand);
  return {
    solid: whole,
    air: airOf(made)?.applyMatrix4(lies) ?? null,
    joints: limbs.map(({ at, move }) => ({
      rest: lies.clone().multiply(new Matrix4().makeTranslation(...at)),
      move,
    })),
  };
}

// ------------------------------------------------------------------------------------- Decor

/** Everything a room has in it that is not solid, drawn in one go: shadows, pools of light, glass. */
const airMaterial = (light: RoomLight) =>
  new ShaderMaterial({
    uniforms: { lampLight: light.lamps, dayLight: light.day, backupLight: light.backup },
    vertexShader: `
      attribute vec3 color;
      attribute float kind;
      varying vec3 vTint;
      varying float vKind;
      varying vec3 vFacing;
      varying vec3 vSeen;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vTint = color;
        vKind = kind;
        vFacing = normalMatrix * normal;
        vSeen = -view.xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 lampLight;
      uniform vec3 dayLight;
      uniform vec3 backupLight;
      varying vec3 vTint;
      varying float vKind;
      varying vec3 vFacing;
      varying vec3 vSeen;
      void main() {
        if (vKind < 0.5) gl_FragColor = vec4(0.0, 0.0, 0.0, vTint.r);
        else if (vKind < 1.5) gl_FragColor = vec4(vTint * lampLight, 0.0);
        else if (vKind > 2.5) gl_FragColor = vec4(vTint * 0.95, 0.0);
        else {
          vec3 facing = normalize(vFacing);
          vec3 seen = normalize(vSeen);
          vec3 over = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
          float edge = pow(1.0 - abs(dot(facing, seen)), 2.4);
          float spark = pow(max(0.0, dot(facing, normalize(seen + over))), 60.0);
          vec3 fall = lampLight * 0.6 + dayLight * 0.5 + backupLight * 0.3;
          gl_FragColor = vec4(
            fall * (vTint * (0.07 + 0.3 * edge) + 0.16 * edge + 0.7 * spark),
            0.05 + 0.3 * edge
          );
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });

const DOWN = new Vector3(0, -1, 0);
/**
 * The sea is kept out of her by something unseen across her rooms, and nothing that can be seen
 * through is drawn behind that once it is there. So these go first, before the water on her floors.
 */
const BEFORE_THE_SEA = -0.9;

/**
 * What has been put in her rooms by whoever lives there. All of it is one solid mesh and one of
 * glass and shadows, however much there is, and what moves in it hangs on the bones of the first.
 */
export class Decor {
  /** To be put into her rooms. It is drawn in her own frame. */
  readonly root = new Group();
  private readonly paint: MeshBasicMaterial;
  private readonly air: ShaderMaterial;
  private readonly baked = new Map<string, Baked | null>();
  private shown = '';
  private meshes: (Mesh | SkinnedMesh)[] = [];
  private joints: { readonly bone: Bone; readonly move: Move; readonly turned: Quaternion }[] = [];
  /** How far things that hang have swung, and how fast they go. */
  private readonly hang = DOWN.clone();
  private readonly pace = new Vector3();
  private readonly pull = new Vector3();
  private readonly swing = new Quaternion();
  private readonly own = new Quaternion();
  /** Seconds for whatever moves by itself, and for the clocks, which never stop. */
  private time = 0;
  private hours = 0;

  constructor(light: RoomLight) {
    this.root.name = 'horizon-decor';
    this.paint = roomMaterial(light);
    this.air = airMaterial(light);
  }

  /** One for each of her `spots`: a key, or null where there is nothing. */
  show(decor: readonly (string | null)[]): void {
    const wanted = spots.map((spot, i) => {
      const key = decor[i];
      const fits = pieces.some((one) => one.key === key && one.stand === spot.stand);
      return key && fits ? `${String(i)}:${key}` : '';
    });
    const all = wanted.join();
    if (all === this.shown) return;
    this.shown = all;
    this.clear();
    const [solid, air]: [BufferGeometry[], BufferGeometry[]] = [[], []];
    const bones = [new Bone()];
    const rests = [new Matrix4()];
    for (const [i, name] of wanted.entries()) {
      const spot = spots[i];
      if (!name || !spot) continue;
      let one = this.baked.get(name);
      if (one === undefined) this.baked.set(name, (one = bake(name.split(':')[1] ?? '', spot)));
      if (!one) continue;
      const copy = one.solid.clone();
      const index = copy.getAttribute('skinIndex').array;
      for (let k = 0; k < index.length; k += 4)
        if (index[k]) index[k] = (index[k] ?? 0) + bones.length - 1;
      solid.push(copy);
      if (one.air) air.push(one.air.clone());
      for (const { rest, move } of one.joints) {
        const bone = new Bone();
        rest.decompose(bone.position, bone.quaternion, bone.scale);
        // The joint moves inside a frame that stands as its piece does.
        const stand = new Bone();
        stand.position.copy(bone.position);
        stand.quaternion.copy(bone.quaternion);
        bone.position.set(0, 0, 0);
        bone.quaternion.identity();
        stand.add(bone);
        this.root.add(stand);
        this.joints.push({ bone, move, turned: stand.quaternion.clone().invert() });
        bones.push(bone);
        rests.push(rest);
      }
    }
    const [whole, clear] = [merged(solid), merged(air)];
    if (!whole) return;
    const mesh = new SkinnedMesh(whole, this.paint);
    this.root.add(...bones.slice(0, 1), mesh);
    mesh.bind(
      new Skeleton(
        bones,
        rests.map((rest) => rest.clone().invert()),
      ),
      new Matrix4(),
    );
    mesh.frustumCulled = false;
    this.meshes.push(mesh);
    if (clear) {
      const glass = new Mesh(clear, this.air);
      glass.renderOrder = BEFORE_THE_SEA;
      this.root.add(glass);
      this.meshes.push(glass);
    }
  }

  /** `plumb` is which way is down for things that hang, in her own frame. */
  update(dt: number, plumb: Vector3, still: boolean): void {
    if (!this.joints.length) return;
    this.hours += dt;
    if (still) this.hang.copy(DOWN);
    else {
      this.time += dt;
      // A little too much swing, that dies away over a few seconds.
      const step = Math.min(dt, 0.05);
      this.pull.subVectors(plumb, this.hang).multiplyScalar(14 * step);
      this.pace.add(this.pull).multiplyScalar(Math.exp(-1.1 * step));
      this.hang.addScaledVector(this.pace, step).normalize();
    }
    for (const { bone, move, turned } of this.joints) {
      this.pull.copy(this.hang).applyQuaternion(turned);
      this.swing.setFromUnitVectors(DOWN, this.pull);
      bone.position.set(0, 0, 0);
      bone.rotation.set(0, 0, 0);
      bone.scale.setScalar(1);
      if (move(bone, this.time, this.hours) === 'hangs') {
        this.own.copy(bone.quaternion);
        bone.quaternion.copy(this.swing).multiply(this.own);
      }
    }
  }

  private clear(): void {
    for (const mesh of this.meshes.splice(0)) {
      mesh.geometry.dispose();
      if (mesh instanceof SkinnedMesh) mesh.skeleton.dispose();
    }
    this.joints.length = 0;
    this.root.clear();
  }
  dispose(): void {
    this.clear();
    for (const one of this.baked.values()) {
      one?.solid.dispose();
      one?.air?.dispose();
    }
    this.baked.clear();
    this.paint.dispose();
    this.air.dispose();
    this.root.removeFromParent();
  }
}

// --------------------------------------------------------------------------------- Portraits

const drawn = new Map<string, ImageData>();
/** Dots across a portrait. The page shows it at about a third of that. */
const DOTS = 160;

/** A small picture of a piece, for the page it is chosen on. */
export function portrait(key: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'item-icon';
  canvas.width = canvas.height = DOTS;
  canvas.setAttribute('aria-hidden', 'true');
  const pen = canvas.getContext('2d');
  if (!pen) return canvas;
  let picture = drawn.get(key);
  if (!picture) {
    picture = pen.createImageData(DOTS, DOTS);
    draw(key, picture.data);
    drawn.set(key, picture);
  }
  pen.putImageData(picture, 0, 0);
  return canvas;
}
/** Fills in every face by hand, nearest first wherever two of them meet. */
function draw(key: string, dots: Uint8ClampedArray): void {
  const made = making(key);
  if (!made) return;
  const flat = pieces.find((one) => one.key === key)?.stand === 'wall';
  const view = new Matrix4().makeRotationFromEuler(
    new Euler(flat ? 0.12 : 0.42, flat ? -0.3 : -0.62, 0),
  );
  const parts = [made.solid, ...made.limbs.map(({ work }) => work)].map((work, i) => {
    const geometry = work.finish();
    const at = made.limbs[i - 1]?.at;
    if (at) geometry.translate(...at);
    return geometry.applyMatrix4(view);
  });
  const whole = merged(parts);
  if (!whole) return;
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox ?? { min: DOWN, max: DOWN };
  // Something tall and thin is shown from near by, for what is at the top of it.
  const [long, across] = [max.y - min.y, max.x - min.x];
  if (long > across * 2) min.y = max.y - Math.max(across * 1.15, long * 0.42);
  // And of something long and low, the middle.
  if (across > long * 2.4) {
    const middle = (min.x + max.x) / 2;
    min.x = middle - long * 1.1;
    max.x = middle + long * 1.1;
  }
  const scale = (DOTS - 8) / Math.max(max.x - min.x, max.y - min.y);
  const p = whole.getAttribute('position').array;
  const n = whole.getAttribute('normal').array;
  const c = whole.getAttribute('color').array;
  const near = new Float32Array(DOTS * DOTS).fill(-Infinity);
  const px = (i: number) => DOTS / 2 + ((p[i] ?? 0) - (min.x + max.x) / 2) * scale;
  const py = (i: number) => DOTS / 2 - ((p[i + 1] ?? 0) - (min.y + max.y) / 2) * scale;
  for (let i = 0; i < p.length; i += 9) {
    const [ax, ay, bx, by, cx, cy] = [px(i), py(i), px(i + 3), py(i + 3), px(i + 6), py(i + 6)];
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    // Turned away, or too thin to see.
    if (area > -1e-6) continue;
    const [nx = 0, ny = 0, nz = 0] = [n[i], n[i + 1], n[i + 2]];
    const bright = 0.34 + 0.85 * Math.max(0, nx * -0.35 + ny * 0.72 + nz * 0.6);
    const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const end = Math.min(DOTS - 1, Math.ceil(Math.max(ay, by, cy)));
    const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const right = Math.min(DOTS - 1, Math.ceil(Math.max(ax, bx, cx)));
    for (let y = top; y <= end; y++)
      for (let x = left; x <= right; x++) {
        const [sx, sy] = [x + 0.5, y + 0.5];
        const u = ((bx - sx) * (cy - sy) - (cx - sx) * (by - sy)) / area;
        const v = ((cx - sx) * (ay - sy) - (ax - sx) * (cy - sy)) / area;
        const w = 1 - u - v;
        if (u < -0.02 || v < -0.02 || w < -0.02) continue;
        const depth = u * (p[i + 2] ?? 0) + v * (p[i + 5] ?? 0) + w * (p[i + 8] ?? 0);
        const at = y * DOTS + x;
        if (depth <= (near[at] ?? 0)) continue;
        near[at] = depth;
        for (let k = 0; k < 3; k++)
          dots[at * 4 + k] = 255 * Math.min(1, (c[i + k] ?? 0) * bright * 1.25) ** (1 / 2.2);
        dots[at * 4 + 3] = 255;
      }
  }
  whole.dispose();
}

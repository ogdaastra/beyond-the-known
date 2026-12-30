import { Euler, Group, Mesh, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import type { Vec3 } from '../../contracts';
import { mug, onFloor } from '../cabin-bits';
import { spin, type Rect } from '../habitat-shapes';
import { solidsOf } from '../habitat-solids';
import type { ModelShop } from '../habitat-models';
import type { Habitats, Home } from '../habitats';
import { Joiner } from '../joinery';
import type { Pose } from './ride';

const { abs, atan2, exp, hypot, max, min, PI, sign, sin } = Math;

/** Metres that a mug is wide and high, from the middle. */
const [WIDE, HIGH] = [0.041, 0.044];
const GRAVITY = 9.8;
/** A slope is felt more by a mug than it is by whoever stands in the room, or none would ever go. */
const FELT = 1.7;
/** What holds a mug on its foot, and one that rolls, as a share of its weight. */
const [GRIPS, ROLLS] = [0.13, 0.035];
/** What is left of the speed at which it met the floor, or a wall. */
const [BOUNCE, OFF_WALL] = [0.3, 0.35];
/** Metres round the place where one stood within which it is still on the table. */
const LEDGE = 0.085;
/** Metres in a second at which it is heard to come down. */
const HEARD = 0.5;
/** Metres that a wall is thick, seen from the edge of a room. */
const WALL = 0.34;

/** A box on the floor of a room that nothing rolls through, in the frame of the home. */
interface Block {
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly half: readonly [number, number];
}
interface Room {
  readonly x: number;
  readonly z: number;
  readonly angle: number;
  readonly within: Rect;
  /** How far its cut corners are from the middle, along both axes together. */
  readonly corner: number;
  readonly floor: number;
  readonly blocks: readonly Block[];
}
interface Thing {
  readonly mesh: Mesh;
  readonly room: Room;
  readonly from: Vec3;
  readonly at: Vector3;
  readonly speed: Vector3;
  state: 'stands' | 'falls' | 'lies';
  /** From 0 upright to 1 on its side, and how far it has rolled, in radians. */
  over: number;
  rolled: number;
  way: number;
}

/** The mugs in a home that rocks. They slide off whatever they stood on, and roll about the floor. */
export class Litter {
  readonly root = new Group();
  private readonly things: Thing[] = [];
  private readonly shapes: BufferGeometry[] = [];

  constructor(habitats: Habitats, home: Home, shop: ModelShop) {
    this.root.name = 'home-litter';
    for (const room of habitats.rooms(home)) {
      const inside = habitats.shape(room).inside;
      if (!inside) continue;
      const pose = habitats.pose(home, room);
      const hosted = home.pieces.filter(({ host }) => host === room.id);
      const frame: Room = {
        ...{ x: pose.x, z: pose.z, angle: pose.angle, floor: pose.y },
        within: {
          x0: inside.x0 + WALL,
          x1: inside.x1 - WALL,
          z0: inside.z0 + WALL,
          z1: inside.z1 - WALL,
        },
        corner: habitats.shape(room).walls ? 3.9 : Infinity,
        blocks: hosted.flatMap((piece) => {
          const stands = habitats.pose(home, piece);
          return solidsOf(habitats.module(piece.module).shape)
            .filter(({ at, half }) => at[1] - half[1] < 0.1 && at[1] + half[1] > 0.05)
            .map(({ at, half, turn }): Block => {
              const [x, z] = spin(at[0], at[2], stands.angle);
              return {
                x: stands.x + x,
                z: stands.z + z,
                angle: stands.angle + turn,
                half: [half[0] + WIDE, half[2] + WIDE],
              };
            });
        }),
      };
      for (const piece of hosted) {
        const { mugs } = shop.without(habitats.module(piece.module).shape);
        const stands = habitats.pose(home, piece);
        for (const { look, at } of mugs) {
          const j = new Joiner();
          mug(j, look, { at: [0, -HIGH, 0] });
          const shape = onFloor(j);
          this.shapes.push(shape);
          const [x, z] = spin(at[0], at[2], stands.angle);
          const from: Vec3 = [stands.x + x, stands.y + at[1] + HIGH, stands.z + z];
          const mesh = new Mesh(shape);
          mesh.name = 'loose-mug';
          this.root.add(mesh);
          this.things.push({
            ...{ mesh, room: frame, from, at: new Vector3(...from), speed: new Vector3() },
            ...{ state: 'stands', over: 0, rolled: 0, way: stands.angle },
          });
        }
      }
    }
    this.show();
  }

  get count(): number {
    return this.things.length;
  }
  /** Where each of them is, in the frame of the home. */
  get places(): readonly Vec3[] {
    return this.things.map(({ at }) => at.toArray());
  }
  paint(material: Material): void {
    for (const { mesh } of this.things) mesh.material = material;
  }

  private readonly pull = new Vector3();
  private readonly back = new Quaternion();
  private readonly turn = new Euler();
  /**
   * `jolt` is how hard the floor is hit just now, from 0 to 1. `lands` is told where one of them
   * comes down and how hard, in the frame of the home.
   */
  step(dt: number, pose: Pose, jolt: number, lands: (at: Vec3, force: number) => void): void {
    this.turn.set(pose.pitch * FELT, 0, pose.roll * FELT);
    const { pull } = this;
    pull.set(0, -GRAVITY, 0).applyQuaternion(this.back.setFromEuler(this.turn).invert());
    for (let left = min(dt, 0.1); left > 1e-6; left -= 1 / 120)
      for (const thing of this.things) this.move(min(left, 1 / 120), thing, jolt, lands);
    this.show();
  }

  private move(
    dt: number,
    thing: Thing,
    jolt: number,
    lands: (at: Vec3, force: number) => void,
  ): void {
    const { at, speed, room, from } = thing;
    const { pull } = this;
    if (thing.state === 'falls') {
      speed.y += pull.y * dt;
      thing.over = min(1, thing.over + dt * 3.2);
    } else {
      const slope = hypot(pull.x, pull.z);
      const grips = (thing.state === 'lies' ? ROLLS : GRIPS * (1 - 0.8 * jolt)) * GRAVITY;
      const going = hypot(speed.x, speed.z);
      if (going > 0.004 || slope > grips) {
        speed.x += pull.x * dt;
        speed.z += pull.z * dt;
        const now = hypot(speed.x, speed.z);
        const kept = now ? max(0, now - grips * dt) / now : 0;
        speed.x *= kept;
        speed.z *= kept;
      } else speed.x = speed.z = 0;
    }
    at.addScaledVector(speed, dt);
    if (thing.state === 'stands') {
      if (hypot(at.x - from[0], at.z - from[2]) > LEDGE) {
        thing.state = 'falls';
        // It goes over the edge with a push, clear of whatever it stood on.
        const now = hypot(speed.x, speed.z) || 1;
        const push = max(0.55, now) / now;
        speed.x *= push;
        speed.z *= push;
        thing.way = atan2(-speed.z, speed.x);
      }
      return;
    }
    this.keep(thing, dt);
    const low = room.floor + HIGH + (WIDE - HIGH) * thing.over;
    if (at.y < low) {
      at.y = low;
      const force = -speed.y;
      if (force > HEARD) lands(at.toArray(), min(1, force / 4));
      if (thing.state === 'falls') {
        speed.y = force > HEARD ? force * BOUNCE : 0;
        speed.x *= 0.8;
        speed.z *= 0.8;
        if (!speed.y) thing.state = 'lies';
      }
    }
    if (thing.state === 'lies') {
      thing.over = min(1, thing.over + dt * 4);
      const going = hypot(speed.x, speed.z);
      thing.rolled += (going * dt) / WIDE;
      // A mug has a handle. It rolls a little to one side, and comes to rest on that.
      if (going > 0.02) {
        const aim = atan2(-speed.z, speed.x);
        const by = atan2(sin(aim - thing.way), Math.cos(aim - thing.way));
        thing.way += by * (1 - exp(-6 * dt));
      }
    }
  }

  /** Walls and furniture. */
  private keep({ at, speed, room, state }: Thing, dt: number): void {
    const push = (out: readonly [number, number], by: number) => {
      at.x += out[0] * by;
      at.z += out[1] * by;
      const into = speed.x * out[0] + speed.z * out[1];
      if (into >= 0) return;
      speed.x -= out[0] * into * (1 + OFF_WALL);
      speed.z -= out[1] * into * (1 + OFF_WALL);
    };
    const [x, z] = spin(at.x - room.x, at.z - room.z, -room.angle);
    const { x0, x1, z0, z1 } = room.within;
    const wall = (nx: number, nz: number, by: number) => {
      if (by > 0) push(spin(nx, nz, room.angle), by);
    };
    wall(1, 0, x0 - x);
    wall(-1, 0, x - x1);
    wall(0, 1, z0 - z);
    wall(0, -1, z - z1);
    const past = abs(x) + abs(z) - room.corner;
    wall(-sign(x) * Math.SQRT1_2, -sign(z) * Math.SQRT1_2, past * Math.SQRT1_2);
    if (at.y > room.floor + 0.35) return;
    for (const { angle, half, ...block } of room.blocks) {
      const [bx, bz] = spin(at.x - block.x, at.z - block.z, -angle);
      const [dx, dz] = [half[0] - abs(bx), half[1] - abs(bz)];
      if (dx <= 0 || dz <= 0) continue;
      const out = dx < dz ? spin(sign(bx) || 1, 0, angle) : spin(0, sign(bz) || 1, angle);
      // Something that came down behind the front of a thing slides out from it.
      push(out, state === 'falls' ? min(min(dx, dz), 1.6 * dt) : min(dx, dz));
    }
  }

  private readonly lies = new Quaternion();
  private readonly rolls = new Quaternion();
  private show(): void {
    for (const { mesh, at, over, rolled, way } of this.things) {
      mesh.position.copy(at);
      // On its side, it rolls the way that it goes.
      mesh.quaternion
        .setFromAxisAngle(UP, way)
        .multiply(this.lies.setFromAxisAngle(ACROSS, (over * PI) / 2))
        .multiply(this.rolls.setFromAxisAngle(UP, -rolled));
    }
  }

  dispose(): void {
    for (const shape of this.shapes) shape.dispose();
    this.root.removeFromParent();
  }
}
const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);

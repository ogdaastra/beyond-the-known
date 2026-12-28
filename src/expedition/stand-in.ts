import {
  BufferGeometry,
  Euler,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { Bubbles } from './bubbles';
import { Pilot } from './pilot';
import { PilotShape } from './pilot-figure';

const { cos, PI, sin } = Math;

/** How somebody hangs in the water. */
export interface Posture {
  /** Between their eyes. */
  readonly at: Vec3;
  /** Radians that they face, where 0 is along +Z. */
  readonly face: number;
  /** The way that their torch points. */
  readonly torch: Vec3;
  /** Radians of a stroke of their legs, and how hard they kick, from 0 to 1. */
  readonly kick: number;
  readonly kicking: number;
  /** 1 is nobody at all in there. */
  readonly limp: number;
  /** Both legs go together. */
  readonly stiff: boolean;
  /** In the suit that is worn now, and the other way round, as in a mirror. */
  readonly same: boolean;
  /** Bubbles that leave their mouth in this frame. */
  readonly bubbles: number;
}

/** A long blade that spreads from the foot on, bent a little by the water. */
function blade(): BufferGeometry {
  const [points, faces]: [number[], number[]] = [[], []];
  const rows = 7;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const wide = 0.052 + 0.062 * t - 0.03 * Math.max(0, t - 0.85) * 6;
    const z = -0.1 - 0.52 * t;
    for (const [x, y] of [
      [-wide, 0.014],
      [0, 0.004],
      [wide, 0.014],
    ] as const)
      points.push(x, y + 0.03 - 0.05 * t * t, z);
  }
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < 2; k++) {
      const a = i * 3 + k;
      faces.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
    }
  const made = new BufferGeometry();
  made.setAttribute('position', new Float32BufferAttribute(points, 3));
  made.setIndex(faces);
  made.computeVertexNormals();
  return made;
}

/** Somebody else in a suit out in the water: one figure, two fins, a torch, and what they breathe out. */
export class StandIn {
  private readonly root = new Group();
  private readonly seat = new Object3D();
  private readonly grips = [new Object3D(), new Object3D()] as const;
  private readonly soles = [new Object3D(), new Object3D()] as const;
  private readonly cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  private readonly rubber = new MeshStandardMaterial({ color: 0x11151a, roughness: 0.5, side: 2 });
  private readonly shapes: readonly [PilotShape, PilotShape];
  private readonly pilots: readonly [Pilot, Pilot];
  private readonly fin = blade();
  private readonly air: Bubbles;
  private readonly turn = new Quaternion();
  private readonly angles = new Euler(0, 0, 0, 'YXZ');
  private readonly way = new Vector3();
  private readonly spot = new Vector3();
  private readonly push = new Vector3();
  /** Where the light of their torch is. */
  readonly lamp: [number, number, number] = [0, 0, 0];

  constructor(
    private readonly render: GameServices['render'],
    wears: () => string | undefined,
  ) {
    this.root.name = 'stand-in';
    this.root.visible = false;
    this.root.add(this.seat);
    this.seat.add(...this.grips, ...this.soles);
    for (const sole of this.soles) {
      const mesh = new Mesh(this.fin, this.rubber);
      mesh.frustumCulled = false;
      sole.add(mesh);
    }
    this.shapes = [new PilotShape(), new PilotShape(wears)];
    this.pilots = [
      new Pilot(this.seat, this.cloth, this.shapes[0]),
      new Pilot(this.seat, this.cloth, this.shapes[1]),
    ];
    for (const { mesh } of this.pilots) mesh.frustumCulled = false;
    render.add(this.root, 'world');
    this.air = new Bubbles(render, 90, 'stand-in-air');
  }

  show(dt: number, how: Posture): void {
    const { root, seat, grips, soles, angles, turn, way, spot, lamp, pilots } = this;
    const { limp, kicking, kick, same } = how;
    root.visible = true;
    seat.position.set(...how.at);
    // They face the other way in their own frame.
    const lean = 0.42 + 0.3 * kicking - 0.36 * limp;
    seat.quaternion.setFromEuler(angles.set(-lean, how.face + PI, 0.1 * limp, 'YXZ'));
    seat.scale.set(same ? -1 : 1, 1, 1);
    seat.updateMatrixWorld(true);
    // The torch goes where it is pointed, out at the end of a bent arm.
    way
      .set(...how.torch)
      .applyQuaternion(turn.copy(seat.quaternion).invert())
      .multiply(seat.scale);
    for (const [i, side] of [-1, 1].entries()) {
      const [grip, sole] = [grips[i], soles[i]];
      if (!grip || !sole) continue;
      const light = side > 0;
      const wave = sin(kick * 0.5 + i) * 0.03;
      if (light && limp < 0.5) {
        grip.position.set(0.17, -0.3, -0.06).addScaledVector(way, 0.4);
        grip.quaternion.setFromUnitVectors(this.push.set(0, 1, 0), way);
        lamp[0] = grip.position.x + way.x * 0.12;
        lamp[1] = grip.position.y + way.y * 0.12;
        lamp[2] = grip.position.z + way.z * 0.12;
        seat.localToWorld(spot.set(...lamp)).toArray(lamp);
      } else {
        grip.position.set(
          side * (0.33 + 0.05 * limp),
          -0.72 - 0.02 * limp + wave,
          -0.12 - 0.14 * limp,
        );
        grip.quaternion.setFromEuler(angles.set(-1.1, side * 0.3, side * 0.2, 'YXZ'));
      }
      const beat = kick + (how.stiff ? 0 : i * PI);
      const swing = kicking * sin(beat);
      const late = kicking * cos(beat);
      const back = 0.46 - 0.3 * limp;
      sole.position.set(
        side * (0.12 + 0.03 * limp),
        -1.76 + 0.05 * Math.abs(swing),
        back + 0.24 * swing + 0.03 * i,
      );
      // Toes down, and the blade follows a little late.
      sole.quaternion.setFromEuler(
        angles.set(-1.0 - 0.35 * limp + 0.42 * late, side * -0.08, 0, 'YXZ'),
      );
    }
    const [other, own] = pilots;
    const [now, not] = same ? [own, other] : [other, own];
    not.leave();
    const handles = { seat, grips, soles };
    now.sit(dt, handles, 0.03, 0.05 + 0.12 * limp, null);
    if (how.bubbles) {
      seat.localToWorld(spot.set(0, -0.12, -0.13));
      for (let i = 0; i < how.bubbles; i++) {
        this.push.set(Math.random() - 0.5, 0.2, Math.random() - 0.5).multiplyScalar(0.35);
        this.air.add(spot, this.push, 0.008 + 0.02 * Math.random() ** 2, 5);
      }
    }
  }

  /** What has been breathed out goes on up. */
  update(dt: number): void {
    this.air.update(dt);
  }

  hide(): void {
    this.root.visible = false;
    for (const pilot of this.pilots) pilot.leave();
  }

  dispose(): void {
    this.render.remove(this.root);
    for (const pilot of this.pilots) pilot.dispose();
    for (const shape of this.shapes) shape.dispose();
    this.fin.dispose();
    this.cloth.dispose();
    this.rubber.dispose();
    this.air.dispose();
  }
}

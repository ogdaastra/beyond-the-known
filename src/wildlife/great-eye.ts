import {
  Color,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';

const { atan2, cos, hypot, max, min, PI, sin } = Math;
/** Half of its width in metres, and how far it can turn aside, in radians. */
const [SIZE, TURNS] = [0.36, 0.62];
/** How far each lid is tipped off the way that the eye looks: open, and shut. */
const LIDS = [
  [1.86, 0.72],
  [-1.98, -1.4],
] as const;
const UP = new Vector3(0, 1, 0);

/** Its top is the way that it looks: a wide pupil that lies on its side, and gold round that. */
function ball(): SphereGeometry {
  const round = new SphereGeometry(1, 128, 96);
  const at = round.getAttribute('position');
  const tints: number[] = [];
  const [tint, other] = [new Color(), new Color()];
  const soft = (value: number, from: number, to: number) => {
    const t = max(0, min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const off = atan2(hypot(x, z), y);
    const way = atan2(z, x);
    const streak = 0.5 + 0.5 * sin(way * 31 + 3 * sin(way * 7)) * cos(way * 13 + off * 6);
    tint.set(0x33200f).lerp(other.set(0x9a6a30), 0.2 + 0.5 * streak * soft(off, 0.22, 0.5));
    // A paler ring close round the pupil, and a dark one where the gold ends.
    tint.lerp(other.set(0xc79a55), 0.35 * (1 - soft(off, 0.3, 0.46)));
    tint.lerp(other.set(0x14100d), soft(off, 0.56, 0.76));
    tint.lerp(other.set(0x2c3334), soft(off, 0.86, 1.1));
    const slot = hypot(x / 0.42, z / 0.27);
    tint.lerp(other.set(0x020303), y > 0 ? 1 - soft(slot, 0.86, 1.06) : 0);
    tints.push(tint.r, tint.g, tint.b);
  }
  round.setAttribute('color', new Float32BufferAttribute(tints, 3));
  return round;
}

/**
 * An eye as wide as a dinner plate, for one of the largest when somebody stands right beside it. It
 * looks at them, and now and then it blinks, slowly.
 */
export class GreatEye {
  readonly group = new Group();
  private readonly ball = new Mesh(
    ball(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0 }),
  );
  private readonly lids = LIDS.map(
    () =>
      new Mesh(
        new SphereGeometry(1.1, 40, 24, 0, 2 * PI, 0, 1.36),
        new MeshStandardMaterial({ color: 0x4a5a57, roughness: 0.55 }),
      ),
  );
  /** The fold of skin that it lies in. */
  private readonly socket = new Mesh(
    new SphereGeometry(1.36, 48, 32),
    new MeshStandardMaterial({ color: 0x43534f, roughness: 0.62 }),
  );
  /** Seconds until it blinks. */
  private next = 3;
  private readonly to = new Vector3();
  private readonly looks = new Vector3(1, 0, 0);
  private readonly turn = new Quaternion();
  private readonly frame = new Matrix4();
  private readonly tip = new Vector3();
  private readonly aside = new Vector3();

  constructor() {
    this.group.name = 'great-eye';
    this.socket.scale.set(1, 0.4, 1);
    this.group.add(this.ball, this.socket, ...this.lids);
    this.group.scale.setScalar(SIZE);
    this.group.visible = false;
  }

  /**
   * It sits at `at` in the side of a head that points `ahead`, and looks out to `out`. `wide` is how
   * far it is open, from 0 to 1.
   */
  update(dt: number, at: Vector3, out: Vector3, ahead: Vector3, eye: Vector3, wide: number): void {
    const { group, ball, lids, to, looks, turn, frame, tip, aside } = this;
    group.position.copy(at);
    // No further aside than an eye can turn.
    to.copy(eye).sub(at).normalize();
    const off = to.angleTo(out);
    if (off > TURNS) to.lerp(out, 1 - TURNS / off).normalize();
    // It does not glide: it stays on one thing, and then goes over to the next.
    looks.lerp(to, 1 - Math.exp(-(looks.angleTo(to) > 0.09 ? 9 : 1.2) * dt)).normalize();
    // The slot of the pupil stays level.
    aside.crossVectors(UP, looks).normalize();
    tip.crossVectors(aside, looks);
    ball.quaternion.setFromRotationMatrix(frame.makeBasis(aside, looks, tip));
    this.socket.quaternion.setFromUnitVectors(UP, out);
    this.socket.position.copy(out).multiplyScalar(-0.02);
    this.next -= dt;
    if (this.next < -0.9) this.next = 4 + 5 * Math.random();
    const wink = this.next < 0 ? sin((-this.next / 0.9) * PI) ** 0.7 : 0;
    const shut = max(1 - wide, wink);
    lids.forEach((lid, i) => {
      const [open, closed] = LIDS[i] ?? [0, 0];
      // About the length of the head, so that one comes down and the other up.
      turn.setFromAxisAngle(
        ahead,
        (open + (closed - open) * shut) * (out.dot(aside.crossVectors(UP, ahead)) > 0 ? -1 : 1),
      );
      lid.quaternion.setFromUnitVectors(UP, tip.copy(out).applyQuaternion(turn));
    });
  }

  dispose(): void {
    for (const { geometry, material } of [this.ball, this.socket, ...this.lids]) {
      geometry.dispose();
      material.dispose();
    }
  }
}

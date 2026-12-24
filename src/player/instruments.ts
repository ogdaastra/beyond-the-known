import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type MeshLambertMaterial,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EntityId, Vec3 } from '../contracts';
import { scanBeam } from './scan-beam';
import { receiverScope, scannerScreen } from './tool-screens';

export function tint(shape: BufferGeometry, colour: number): BufferGeometry {
  const geometry = shape.index ? shape.toNonIndexed() : shape;
  if (geometry !== shape) shape.dispose();
  geometry.deleteAttribute('uv');
  const { count } = geometry.getAttribute('position');
  const rgb = new Float32Array(count * 3);
  const c = new Color(colour);
  for (let i = 0; i < count; i++) c.toArray(rgb, i * 3);
  geometry.setAttribute('color', new BufferAttribute(rgb, 3));
  return geometry;
}
export function weld(parts: BufferGeometry[]): BufferGeometry {
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

const dark = 0x202b31;
const cream = 0xe7dec3;
const orange = 0xf47736;
const cyan = 0x5fd0ff;

export const flask = () =>
  weld([
    tint(new CylinderGeometry(0.021, 0.021, 0.082, 14), cream),
    tint(new CylinderGeometry(0.0216, 0.0216, 0.012, 14).translate(0, 0.012, 0), orange),
    tint(new CylinderGeometry(0.012, 0.018, 0.012, 14).translate(0, 0.047, 0), dark),
    tint(new CylinderGeometry(0.008, 0.008, 0.016, 10).translate(0, 0.06, 0), 0x9fb1b8),
  ]);
export const cell = () =>
  weld([
    tint(new RoundedBoxGeometry(0.034, 0.078, 0.034, 2, 0.006), dark),
    tint(new RoundedBoxGeometry(0.036, 0.02, 0.036, 2, 0.004).translate(0, 0.012, 0), cyan),
    tint(new CylinderGeometry(0.009, 0.009, 0.01, 10).translate(0, 0.043, 0), 0xffd08a),
  ]);

/** Teeth round the barrel, which turn while something is being read. */
function collar(): BufferGeometry {
  const parts = [tint(new TorusGeometry(0.058, 0.0035, 6, 28), dark)];
  for (let i = 0; i < 12; i++)
    parts.push(
      tint(
        new BoxGeometry(0.009, 0.007, 0.012).translate(0, 0.061, 0).rotateZ((i / 12) * Math.PI * 2),
        i % 4 ? 0x7f929b : orange,
      ),
    );
  return weld(parts);
}

export function housing(): BufferGeometry {
  return weld([
    tint(new RoundedBoxGeometry(0.074, 0.056, 0.014, 2, 0.006), dark),
    tint(new RoundedBoxGeometry(0.08, 0.012, 0.01, 2, 0.004).translate(0, 0.026, -0.003), orange),
    tint(new RoundedBoxGeometry(0.012, 0.062, 0.018, 2, 0.004).translate(0.036, 0, -0.004), cream),
    tint(new RoundedBoxGeometry(0.012, 0.062, 0.018, 2, 0.004).translate(-0.036, 0, -0.004), cream),
  ]);
}

const LAMPS = 6;

/** What there is to show on the tools this frame. */
export interface Readings {
  readonly dt: number;
  readonly now: number;
  readonly still: boolean;
  /** How far a recording has got, from 0 to 1. */
  readonly progress: number;
  readonly focus: EntityId | null;
  /** The thing in view can be recorded. */
  readonly readable: boolean;
  readonly temperature: number | null;
  readonly hour: string | null;
  /** Metres to whatever is straight ahead. Only asked for when the display is due. */
  readonly range: () => number | null;
  readonly signal: () => { readonly strength: number; readonly direction: Vec3 } | null;
}

/** The working parts of the scanner and the receiver. */
export class Instruments {
  private readonly ring: Mesh;
  private readonly lamps: InstancedMesh<BoxGeometry, MeshBasicMaterial>;
  private readonly display = scannerScreen();
  private readonly scope = receiverScope();
  private readonly beam = scanBeam();
  private result: { target: EntityId; kind: 'recorded' | 'known'; until: number } | null = null;
  private range: number | null = null;
  private polled = -1;
  private beat = 0;
  private lit = -1;
  private readonly lens = new Vector3();

  constructor(
    private readonly scanner: Mesh,
    private readonly receiver: Mesh,
    hands: Object3D,
    material: MeshLambertMaterial,
  ) {
    this.ring = new Mesh(collar(), material);
    this.ring.name = 'scanner-collar';
    this.ring.position.set(0, 0.118, -0.176);
    this.lamps = new InstancedMesh(
      new BoxGeometry(0.0125, 0.0035, 0.004),
      new MeshBasicMaterial({ toneMapped: false }),
      LAMPS,
    );
    this.lamps.name = 'scanner-lamps';
    const place = new Matrix4();
    for (let i = 0; i < LAMPS; i++)
      this.lamps.setMatrixAt(
        i,
        place.makeTranslation((i - (LAMPS - 1) / 2) * 0.017, 0.1655, -0.0105),
      );
    this.lamps.frustumCulled = false;
    scanner.add(this.display.mesh, this.ring, this.lamps);
    receiver.add(this.scope.mesh);
    hands.add(this.beam.mesh);
  }

  scanned(target: EntityId, kind: 'recorded' | 'known', now: number): void {
    this.result = { target, kind, until: now + 2.6 };
  }
  forget(): void {
    this.result = null;
  }

  /** `inHand` is the tool that can be seen, and `point` puts a point of it where it is drawn. */
  update(seen: Readings, inHand: Object3D | null, point: (at: Vector3) => Vector3): void {
    const { dt, now, still, progress, focus } = seen;
    const { scanner, receiver, ring } = this;
    const reading = inHand === scanner && progress > 0 && progress < 1;
    if (this.result && (now > this.result.until || (reading && focus !== this.result.target)))
      this.result = null;

    // The face of a tool arrives with the tool.
    const built = (part: Mesh) => 'position' in part.geometry.attributes;
    this.display.mesh.visible = this.lamps.visible = ring.visible = built(scanner);
    this.scope.mesh.visible = built(receiver);

    if (reading && !still) ring.rotation.z -= dt * 5.5;
    if (this.result && !still && now > this.result.until - 0.3) ring.rotation.z += dt * 1.5;
    const lit = this.result ? LAMPS : reading ? Math.ceil(progress * LAMPS) : 0;
    if (lit !== this.lit) {
      this.lit = lit;
      const colour = new Color();
      for (let i = 0; i < LAMPS; i++)
        this.lamps.setColorAt(i, colour.set(i < lit ? 0x7dffe4 : 0x0e3238));
      if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
    }

    // The beam starts at the glass and goes where the eyes are looking.
    this.beam.update(dt, reading, point(this.lens.set(0, 0.118, -0.24)), still);

    // Ten pictures a second while something moves, and four of the rest.
    const quick = reading || inHand === receiver;
    const due = this.polled + (quick ? 0.1 : 0.25);
    if (now < due && this.polled <= now && this.polled >= 0) return;
    this.polled = now;
    if (!still) this.beat++;
    if (inHand === scanner) {
      if (!reading) this.range = seen.range();
      this.display.show({
        range: this.range,
        temperature: seen.temperature,
        hour: seen.hour,
        ready: focus !== null && seen.readable,
        progress,
        target: this.result?.target ?? focus,
        result: this.result?.kind ?? null,
        beat: reading ? this.beat : 0,
      });
    }
    if (inHand === receiver)
      this.scope.show({ strength: seen.signal()?.strength ?? null, beat: this.beat });
  }

  dispose(): void {
    for (const part of [this.ring, this.lamps]) {
      part.removeFromParent();
      part.geometry.dispose();
    }
    this.lamps.material.dispose();
    this.lamps.dispose();
    this.display.dispose();
    this.scope.dispose();
    this.beam.dispose();
  }
}

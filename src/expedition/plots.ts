import {
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Sphere,
} from 'three';
import {
  audioCueId,
  GROUNDWORK,
  type AudioCueId,
  type Beat,
  type BodyWork,
  type GameServices,
  type Groundwork,
} from '../contracts';
import { Grit, type Spill } from './grit';
import { levelOf, movedBy, workUp, type WorkedGround } from './worked-ground';

/** Worked places that keep their dents until they grow back. The oldest gives way to the newest. */
const MOST = 5;
/** So often can one place be started on afresh and be bent some more. After that it stays as it is. */
const TIMES = 3;
/** Milliseconds of a picture that may go into making a place ready. */
const SPARE = 4;
/** Seconds for which it waits for somebody who is on their way to it. */
const PATIENCE = 2.5;

/** Somewhere that can be worked with the body, as it stands there now. */
export interface Place {
  readonly key: string;
  readonly by: BodyWork;
  readonly shape: BufferGeometry;
  readonly material: Material;
  readonly pose: Matrix4;
  /** Metres that its foot is let into the ground. */
  readonly sunk: number;
  readonly wet: boolean;
}

interface Plot {
  readonly key: string;
  readonly mesh: InstancedMesh;
  readonly by: BodyWork;
  ground: WorkedGround | null;
  times: number;
}

/** One go at one place. */
class Attempt implements Groundwork {
  share = 0;
  waits = false;
  waited = 0;
  landed = 0;
  making: Generator<void, WorkedGround> | null = null;

  constructor(
    readonly key: string,
    readonly by: BodyWork,
    readonly site: Matrix4,
    readonly levels: readonly number[],
    readonly level: Groundwork['level'],
    readonly deep: number,
    readonly wet: boolean,
  ) {}
}

/** What flies up from under each beat, for one of full strength. */
const spills: Readonly<Record<BodyWork, Spill>> = {
  scoop: {
    ...{ colour: 0xdccb9c, grains: 34, size: 0.0026, wide: 0.075, up: 0.45, out: 0.4 },
    ...{ clouds: 5, thick: 0.34 },
  },
  smash: {
    ...{ colour: 0xf2f1ec, grains: 46, size: 0.0036, wide: 0.03, up: 1.7, out: 1.3 },
    ...{ clouds: 5, thick: 0.5 },
  },
  stomp: {
    ...{ colour: 0x9c4a30, grains: 26, size: 0.005, wide: 0.08, up: 1.2, out: 1.2 },
    ...{ clouds: 5, thick: 0.42 },
  },
};
export const beatCues: Readonly<Record<BodyWork, AudioCueId>> = {
  scoop: audioCueId('sand_scoop'),
  smash: audioCueId('salt_smash'),
  stomp: audioCueId('clay_stomp'),
};

/**
 * The sand, salt and clay that are taken with two hands, a fist and two boots. It gives way under
 * them where they land, and is found like that until it has grown back.
 */
export class Plots {
  private readonly plots = new Map<string, Plot>();
  private readonly grit: Grit;
  private attempt: Attempt | null = null;

  constructor(private readonly render: GameServices['render']) {
    this.grit = new Grit(render);
  }

  get now(): Groundwork | null {
    return this.attempt;
  }

  has(key: string): boolean {
    return this.plots.has(key);
  }

  /** What is drawn there, for somebody who wants to light it up. */
  shapeOf(key: string): BufferGeometry | null {
    return this.plots.get(key)?.mesh.geometry ?? null;
  }

  /** Somebody who looks out of `eye` begins. */
  begin({ key, by, shape, material, pose, sunk, wet }: Place, eye: Vector3, look: Vector3): void {
    const plot = this.plots.get(key);
    const whole = plot?.mesh.geometry ?? shape;
    const site = siteOf(pose, eye, look);
    const at = movedBy(whole, site.clone().invert().multiply(pose));
    const surface = { at, faces: whole.index?.array ?? [] };
    const top = levelOf(surface, 0, 0) ?? sunk;
    const levels = GROUNDWORK[by].beats.map(({ on }) => (levelOf(surface, ...on) ?? 0) - top);
    site.multiply(new Matrix4().makeTranslation(0, top, 0));
    const level = (right: number, near: number) =>
      Math.max(sunk, levelOf(surface, right, near) ?? sunk) - top;
    this.attempt = new Attempt(key, by, site, levels, level, Math.max(0.01, top - sunk), wet);
    if ((plot?.times ?? 0) >= TIMES) return;
    const into = site.clone().invert().multiply(pose);
    this.attempt.making = workUp(
      whole,
      into,
      by,
      levels,
      this.attempt.deep,
      Math.floor(1e6 * Math.random()),
    );
    this.held = { material, pose: pose.clone(), ball: shape.boundingSphere };
  }
  private held: { material: Material; pose: Matrix4; ball: Sphere | null } | null = null;

  /** It has got this far. Calls `land` for every beat that has landed since. */
  go(share: number, dt: number, land: (beat: Beat, at: Vector3) => void): void {
    const { attempt } = this;
    if (!attempt) return;
    attempt.waited = attempt.waits ? attempt.waited + dt : 0;
    if (attempt.waited > PATIENCE) attempt.waits = false;
    attempt.share = share;
    const { beats } = GROUNDWORK[attempt.by];
    for (; attempt.landed < beats.length; attempt.landed++) {
      const beat = beats[attempt.landed];
      if (!beat || share < beat.at) return;
      this.make(Infinity);
      const plot = this.plots.get(attempt.key);
      plot?.ground?.strike(attempt.landed);
      const at = this.at
        .set(beat.on[0], attempt.levels[attempt.landed] ?? 0, beat.on[1])
        .applyMatrix4(attempt.site);
      const spill = spills[attempt.by];
      const count = (n = 0) => Math.round(n * (0.35 + 0.65 * beat.hard));
      this.grit.spill(at, at.y - 0.02, attempt.wet, {
        ...spill,
        grains: count(spill.grains),
        clouds: count(spill.clouds),
      });
      land(beat, at);
    }
  }
  private readonly at = new Vector3();

  /** Sand that runs out of somebody's hands, or anything else that falls from there. */
  spill(at: Vector3, floor: number, wet: boolean, what: Spill): void {
    this.grit.spill(at, floor, wet, what);
  }

  leave(): void {
    this.attempt = null;
  }

  /** Go on making the place ready, for no longer than this. */
  private make(ms: number): void {
    const { attempt, held } = this;
    if (!attempt?.making || !held) return;
    const until = performance.now() + ms;
    for (;;) {
      const step = attempt.making.next();
      if (step.done) {
        attempt.making = null;
        this.show(attempt, step.value, held);
        return;
      }
      if (performance.now() > until) return;
    }
  }

  private show(
    { key, by }: Attempt,
    ground: WorkedGround,
    { material, pose, ball }: NonNullable<Plots['held']>,
  ): void {
    const times = (this.plots.get(key)?.times ?? 0) + 1;
    this.forget(key);
    const mesh = new InstancedMesh(ground.geometry, material, 1);
    mesh.name = `worked-${by}`;
    // Some of it is thrown out over the edge.
    if (ball) {
      ground.geometry.boundingSphere = ball.clone();
      ground.geometry.boundingSphere.radius *= 1.3;
    }
    mesh.setMatrixAt(0, pose);
    mesh.computeBoundingSphere();
    this.plots.set(key, { key, mesh, by, ground, times });
    this.render.add(mesh, 'world');
  }

  /** The key of one that nobody has room for any more, or null. */
  get spare(): string | null {
    if (this.plots.size <= MOST) return null;
    for (const key of this.plots.keys()) if (key !== this.attempt?.key) return key;
    return null;
  }

  /** It is drawn as one of many again. */
  forget(key: string): void {
    const plot = this.plots.get(key);
    if (!plot) return;
    this.plots.delete(key);
    this.render.remove(plot.mesh);
    plot.mesh.geometry.dispose();
    plot.mesh.dispose();
  }

  clear(): void {
    this.leave();
    for (const key of [...this.plots.keys()]) this.forget(key);
  }

  update(dt: number): void {
    this.make(SPARE);
    for (const { ground } of this.plots.values()) ground?.update(dt);
    this.grit.update(dt, this.render.heldLight?.sky);
  }

  dispose(): void {
    this.clear();
    this.grit.dispose();
  }
}

/** The frame that work goes on in: +Y out of the ground, and +Z towards whoever is at it. */
export function siteOf(pose: Matrix4, eye: Vector3, look: Vector3): Matrix4 {
  const [at, turn, size] = [new Vector3(), new Quaternion(), new Vector3()];
  pose.decompose(at, turn, size);
  const y = new Vector3(0, 1, 0).applyQuaternion(turn);
  const z = eye.clone().sub(at);
  z.addScaledVector(y, -z.dot(y));
  // From right above it, whatever they have before them is up.
  if (z.length() < 0.12) z.copy(look).negate().addScaledVector(y, look.dot(y));
  if (z.lengthSq() < 1e-6) z.set(0, 0, 1);
  z.normalize();
  const x = new Vector3().crossVectors(y, z);
  return new Matrix4().makeBasis(x, y, z).setPosition(at);
}

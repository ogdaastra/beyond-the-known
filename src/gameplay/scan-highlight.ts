import {
  SYSTEM_ORDER,
  type EntityId,
  type GameServices,
  type GameSystem,
  type ScanLight,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { InteractionSystem } from './interaction-system';

type Services = Pick<GameServices, 'bus' | 'render' | 'physics'>;
type Form = (id: EntityId) => ScanLight['form'];
type Mutable<T> = { -readonly [Key in keyof T]: T[Key] };

/** How brightly to show something that can be scanned, beside something that is being scanned. */
const READY = 0.5;
/** Seconds that it takes to come and to go. */
const COMES = 0.12;
const GOES = 0.3;
const FAR = 300;

/** Shows on the thing itself what the scanner is pointed at, and how much of it has been read. */
export class ScanHighlight implements GameSystem {
  readonly id = 'scan-highlight';
  // Once everything that moves is where this frame has it.
  readonly order = SYSTEM_ORDER.render - 1;
  private services: Services | null = null;
  private target: EntityId | null = null;
  /** What the light is on, also while it fades. */
  private lit: EntityId | null = null;
  /** The prompt offers a scan of it. */
  private offered = false;
  private done = false;
  private from: Vec3 | null = null;
  private readonly light: Mutable<ScanLight> = {
    ...{ shapes: [], form: null, ball: null },
    ...{ level: 0, from: [0, 0, 0], progress: 0 },
  };
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly interaction: Pick<InteractionSystem, 'bodyOf' | 'isPlain'>,
    /** How far a scan has got, from 0 to 1. */
    private readonly progress: () => number,
    /** What something looks like that has no shape for the scanner to find it by. */
    private readonly form: Form = () => null,
  ) {}

  init(services: Services): void {
    this.services = services;
    const finish = () => {
      this.done = true;
    };
    this.off.push(
      services.bus.on('interaction:focus-changed', ({ target, verb, scan }) => {
        // One thing never fades out in the shape of another.
        if (target && target !== this.target) {
          this.done = false;
          this.from = null;
          this.light.level = 0;
        }
        this.target = target;
        // Something that looks up to be petted is left as it is, until the scan begins.
        this.offered = verb === 'scan' || (!!scan && verb !== 'pet');
      }),
      services.bus.on('scanner:scan-completed', finish),
      services.bus.on('site:surveyed', finish),
    );
  }

  /** Where on it the look falls. The light spreads from there. */
  private aim({ physics, render: { camera } }: Services, fallback: Vec3 | undefined): Vec3 {
    const e = camera.matrixWorld.elements;
    const eye: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    const hit = physics.raycast(eye, [-e[8], -e[9], -e[10]], FAR, [
      ...(['terrain', 'static', 'creature', 'trigger'] as const),
    ]);
    return fallback ?? hit?.point ?? eye;
  }

  update(dt: number): void {
    const { services, light, target } = this;
    if (!services) return;
    const progress = target ? this.progress() : 0;
    // Once it has been read nothing is pointed at any more, and all of it stays lit while that goes.
    const reading = progress > 0 && !this.done;
    const ready = target && this.offered && !this.done;
    if (target) {
      this.lit = target;
      const shapes = services.physics.shapesOf?.(target) ?? [];
      // Rough lumps only say where a stone is solid. What is lit up is the stone as it is drawn.
      light.shapes = shapes[0]?.shape.kind === 'hull' ? [] : shapes;
      light.form = light.shapes.length ? null : this.form(target);
      light.ball = light.shapes.length || light.form ? null : this.interaction.bodyOf(target);
    }
    // On land there is nearly always a plant or a small flier in the look. The light needs a copy of
    // all distances in the middle of the frame, which built-in graphics cannot do in every one of
    // them. So those are lit up for the few seconds of a scan, and not by a look.
    const plain = target && (light.form?.sways || this.interaction.isPlain(target));
    const wanted = reading ? 1 : ready && !plain ? READY : 0;
    const step = dt / (wanted > light.level ? COMES : GOES);
    light.level += Math.max(-step, Math.min(step, wanted - light.level));
    // It is not there any more, and what lies behind it is nothing that was read.
    if (!target && this.lit && light.shapes.length && !services.physics.shapesOf?.(this.lit).length)
      light.level = 0;
    // An animal that is out of sight has no place at all.
    if (light.ball && !Number.isFinite(light.ball.at[0])) light.level = 0;
    if (reading) light.from = this.from ??= this.aim(services, light.ball?.at);
    else if (!this.done) this.from = null;
    light.progress = reading ? progress : this.done ? 1 : 0;
    const shown = light.level > 0 && (light.shapes.length || light.ball || light.form);
    services.render.setScanLight?.(shown ? light : null);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.services?.render.setScanLight?.(null);
    this.services = null;
    this.target = null;
  }
}

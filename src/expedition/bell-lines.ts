import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  MeshLambertMaterial,
  Points,
  PointsMaterial,
} from 'three';
import { z } from 'zod';
import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { haze } from './decoys';
import type { Expedition } from './expedition';
import { Forge } from './forge';
import { apart, BELLS, Reel, shine } from './reel';

/** How many lines can hang in the sea at once, and how many of their bells are drawn at once. */
const MOST = 6;
const DRAWN = 90;
/** Metres at which the last of their light is lost in the water. */
const SEEN = 75;
/** The line runs out at the hip, and not in front of the mask. */
const HIP = 0.75;

const saveSchema = z.object({
  lines: z
    .array(z.array(z.tuple([z.number(), z.number(), z.number()])).max(BELLS))
    .max(MOST)
    .default([]),
});
type LineSave = z.infer<typeof saveSchema>;

interface Registrar {
  register(
    id: ReturnType<typeof entityId>,
    verb: InteractionVerb,
    site?: { readonly position: Vec3; readonly radius: number; readonly aim?: number },
    label?: () => { readonly text: string; readonly blocked?: boolean },
  ): Unsubscribe;
}
interface Line {
  readonly item: string;
  readonly reel: Reel;
  readonly ids: Set<string>;
  readonly off: Unsubscribe[];
}

/** A bell from a lampline, on the ring that it is tied in by. The light is drawn apart from it. */
function bell(): BufferGeometry {
  const f = new Forge(0.2);
  f.tube(0x7d95a6, 0.022, 0.05, 0.05, 9, { at: [0, -0.045, 0], tip: 0xa9bcc8 });
  f.tube(0xe4c4d0, 0.05, 0.095, 0.06, 9, { at: [0, -0.1, 0], tip: 0x8aa2b2 });
  f.hoop(0xc9b48a, 0.022, 0.006, 8, { at: [0, 0, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    f.cone(0xf2dfe4, 0.006, 0.16, 3, {
      at: [0.05 * Math.cos(a), -0.2, 0.05 * Math.sin(a)],
      turn: [Math.PI, 0, 0],
    });
  }
  return f.build(0.15);
}

/**
 * Lines with bells on them, which pay out behind a swimmer. They stay in the sea until somebody reels
 * them in, and the light in them always runs towards the way back.
 */
export class BellLines implements GameSystem {
  readonly id = 'bell-lines';
  readonly order = SYSTEM_ORDER.gameplay - 6;
  readonly lines: Line[] = [];
  private services: GameServices | null = null;
  private body: InstancedMesh | null = null;
  private lights: Points<BufferGeometry, PointsMaterial> | null = null;
  private cord: LineSegments<BufferGeometry, LineBasicMaterial> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly matrix = new Matrix4();
  private readonly colour = new Color();
  private readonly at: [number, number, number] = [0, 0, 0];
  private lookIn = 0;
  private made = 0;

  constructor(
    private readonly kit: Expedition,
    private readonly interactions: Registrar,
    /** Why none can be started here: at the controls, or indoors. */
    private readonly refuses: () => string | null,
    private readonly still: () => boolean,
    /** The item that a line is wound up into again. */
    private readonly item = 'itm_bell_line',
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Bell lines already active');
    this.services = services;
    const { render, bus } = services;
    this.body = new InstancedMesh(bell(), new MeshLambertMaterial({ vertexColors: true }), DRAWN);
    this.body.instanceMatrix.setUsage(DynamicDrawUsage);
    const lights = new BufferGeometry();
    lights.setAttribute('position', new BufferAttribute(new Float32Array(DRAWN * 3), 3));
    lights.setAttribute('color', new BufferAttribute(new Float32Array(DRAWN * 3), 3));
    this.lights = new Points(
      lights,
      new PointsMaterial({
        ...{ map: haze(), size: 2.6, vertexColors: true, blending: AdditiveBlending },
        ...{ depthWrite: false, transparent: true, fog: false },
      }),
    );
    const cord = new BufferGeometry();
    cord.setAttribute('position', new BufferAttribute(new Float32Array(DRAWN * 6), 3));
    this.cord = new LineSegments(cord, new LineBasicMaterial({ color: 0xb9c6c2 }));
    for (const [each, name] of [
      [this.body, 'bells'],
      [this.lights, 'lights'],
      [this.cord, 'cord'],
    ] as const) {
      each.name = `bell-line-${name}`;
      each.frustumCulled = false;
      each.visible = false;
      render.add(each, 'world');
    }
    this.off.push(
      bus.on('interaction:performed', ({ target }) => {
        const line = this.lines.find(({ ids }) => ids.has(target));
        if (line) this.windIn(services, line);
      }),
    );
  }

  /** Start one here. Returns why not, if it cannot be done. */
  start(): string | null {
    const { services } = this;
    if (!services) return 'That cannot be used here.';
    const refusal = this.refuses();
    if (refusal) return refusal;
    if (this.lines.some(({ reel }) => reel.open))
      return 'A line is running out behind you already.';
    if (this.lines.length >= MOST) return 'All your lines are out. Reel one in first.';
    const { x, y, z } = services.render.camera.position;
    if (!services.world.sampleWater([x, y - HIP, z]).submerged) return 'It needs water to hang in.';
    const line = this.hang(new Reel([x, y - HIP, z]));
    this.tie(line, 0);
    services.bus.emit('audio:cue', { cue: audioCueId('line_start'), position: [x, y - HIP, z] });
    return null;
  }

  private hang(reel: Reel): Line {
    const line: Line = { item: this.item, reel, ids: new Set(), off: [] };
    this.lines.push(line);
    return line;
  }

  /** Every bell can be taken hold of, and the whole line comes with it. */
  private tie(line: Line, index: number): void {
    const position = line.reel.bells[index];
    if (!position) return;
    const id = entityId(`bell_line_${String(this.made++)}`);
    line.ids.add(id);
    line.off.push(
      this.interactions.register(id, 'use', { position, radius: 2.4, aim: 0.25 }, () => ({
        text: 'Reel the line in',
      })),
    );
  }

  private windIn(services: GameServices, line: Line): void {
    if (!this.kit.reclaim([{ item: line.item, count: 1 }])) {
      services.bus.emit('ui:notification', { kind: 'system', text: 'There is no room for it.' });
      return;
    }
    services.bus.emit('audio:cue', { cue: audioCueId('line_reel'), position: null });
    this.drop(line);
  }

  private drop(line: Line): void {
    for (const off of line.off.splice(0)) off();
    this.lines.splice(this.lines.indexOf(line), 1);
  }

  update(dt: number): void {
    const { services, body, lights, cord } = this;
    if (!services || !body || !lights || !cord || services.clock.paused) return;
    if (!this.lines.length) {
      body.visible = lights.visible = cord.visible = false;
      return;
    }
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.12;
      this.payOut(services);
    }
    this.draw(services, body, lights, cord);
  }

  private payOut({ render, world, physics, bus }: GameServices): void {
    const line = this.lines.find(({ reel }) => reel.open);
    if (!line) return;
    const { x, y, z } = render.camera.position;
    const { at } = this;
    [at[0], at[1], at[2]] = [x, y - HIP, z];
    // Out of the water, or at the controls, it waits. If they come back somewhere else it is over.
    if (this.refuses() || !world.sampleWater(at).submerged) return;
    const clear = (a: Vec3, b: Vec3) => {
      const far = apart(a, b);
      const way: Vec3 = [(b[0] - a[0]) / far, (b[1] - a[1]) / far, (b[2] - a[2]) / far];
      return !physics.raycast(a, way, far, ['terrain', 'static']);
    };
    if (!line.reel.follow(at, clear)) return;
    const index = line.reel.bells.length - 1;
    this.tie(line, index);
    bus.emit('audio:cue', { cue: audioCueId('line_bell'), position: line.reel.bells[index] ?? at });
    if (line.reel.bells.length >= BELLS)
      bus.emit('ui:notification', { kind: 'system', text: 'The line has run out.' });
  }

  private draw(
    { render, clock }: GameServices,
    body: InstancedMesh,
    lights: NonNullable<BellLines['lights']>,
    cord: NonNullable<BellLines['cord']>,
  ): void {
    const { x, y, z } = render.camera.position;
    const eye: Vec3 = [x, y, z];
    const spots = lights.geometry.getAttribute('position');
    const tints = lights.geometry.getAttribute('color');
    const threads = cord.geometry.getAttribute('position');
    const time = clock.elapsed * (this.still() ? 0.35 : 1);
    let [shown, ends] = [0, 0];
    for (const { reel } of this.lines) {
      const { bells } = reel;
      for (const [i, at] of bells.entries()) {
        const far = apart(at, eye);
        if (far > SEEN || shown >= DRAWN) continue;
        this.matrix.makeRotationY(i * 1.7).setPosition(at[0], at[1], at[2]);
        body.setMatrixAt(shown, this.matrix);
        spots.setXYZ(shown, at[0], at[1] - 0.12, at[2]);
        const fade = 1 - far / SEEN;
        this.colour.set(0xffe9c2).multiplyScalar(1.5 * shine(i, time) * fade);
        tints.setXYZ(shown++, this.colour.r, this.colour.g, this.colour.b);
        // The end that is still on the reel hangs from whoever has it.
        const next = bells[i + 1] ?? (reel.open ? ([x, y - HIP, z] as const) : undefined);
        if (!next) continue;
        threads.setXYZ(ends++, at[0], at[1], at[2]);
        threads.setXYZ(ends++, next[0], next[1], next[2]);
      }
    }
    body.count = shown;
    body.instanceMatrix.needsUpdate = true;
    lights.geometry.setDrawRange(0, shown);
    cord.geometry.setDrawRange(0, ends);
    for (const each of [spots, tints, threads]) each.needsUpdate = true;
    body.visible = lights.visible = shown > 0;
    cord.visible = ends > 0;
  }

  saveProvider(): SaveSectionProvider<LineSave> {
    const clear = () => {
      for (const line of [...this.lines]) this.drop(line);
    };
    return {
      key: 'lines',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        lines: this.lines.map(({ reel }) =>
          reel.bells.map(([x, y, z]): [number, number, number] => [x, y, z]),
        ),
      }),
      restore: ({ lines }) => {
        clear();
        for (const bells of lines) {
          if (!bells.length) continue;
          const line = this.hang(Reel.from(bells));
          bells.forEach((_, i) => {
            this.tie(line, i);
          });
        }
      },
      reset: clear,
    };
  }

  dispose(): void {
    const { services, body, lights, cord } = this;
    if (!services) return;
    for (const off of this.off.splice(0)) off();
    for (const line of [...this.lines]) this.drop(line);
    for (const each of [body, lights, cord]) {
      if (!each) continue;
      services.render.remove(each);
      each.geometry.dispose();
    }
    body?.dispose();
    (body?.material as MeshLambertMaterial | undefined)?.dispose();
    lights?.material.map?.dispose();
    lights?.material.dispose();
    cord?.material.dispose();
    this.services = null;
  }
}

import {
  InstancedBufferGeometry,
  InstancedMesh,
  type Mesh,
  Scene,
  type BufferGeometry,
  type Camera,
  type Light,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { picture } from './sea-view';
import type { Turns } from './turns';

type Drawn = Object3D & { material: Material | Material[]; geometry: BufferGeometry };
const isDrawn = (object: Object3D): object is Drawn => 'material' in object;

/** Three's own program of a material, as far as it matters here. Its types leave it out. */
interface Program {
  isReady(): boolean;
  getUniforms(): unknown;
  getAttributes(): unknown;
}
const programsOf = ({ properties }: WebGLRenderer, { material }: Drawn) =>
  [material]
    .flat()
    .map((each) => (properties.get(each) as { currentProgram?: Program }).currentProgram);

/**
 * Nobody of a crowd may be there yet, but its shader is needed all the same. This has one of them
 * join, and returns what sends it away again.
 */
export function joined(part: Object3D): (() => void) | undefined {
  if (part instanceof InstancedMesh) {
    if (part.count || !part.instanceMatrix.count) return undefined;
    part.count = 1;
    return () => {
      part.count = 0;
    };
  }
  const { geometry } = part as Partial<Mesh>;
  if (!(geometry instanceof InstancedBufferGeometry) || geometry.instanceCount) return undefined;
  geometry.instanceCount = 1;
  return () => {
    geometry.instanceCount = 0;
  };
}

/** One of each kind of thing in a scene whose shader is none of those, or that has none yet. */
export function strangers(
  renderer: WebGLRenderer,
  scene: Object3D,
  known: ReadonlySet<unknown>,
): Object3D[] {
  const met = new Set<unknown>();
  const found: Object3D[] = [];
  scene.traverse((part) => {
    if (!isDrawn(part)) return;
    const fresh = [part.material].flat().filter((material, i) => {
      const program = programsOf(renderer, part)[i];
      if (program ? known.has(program) || met.has(program) : met.has(material)) return false;
      met.add(program ?? material);
      return true;
    });
    if (fresh.length) found.push(part);
  });
  return found;
}

/**
 * Draws a few things of a scene by themselves where nobody sees it, with the lights and the air of
 * the whole scene, so that three has the same shaders for them.
 */
export function createSolo(renderer: WebGLRenderer, scene: Scene, camera: Camera) {
  const alone = new Scene();
  alone.matrixWorldAutoUpdate = false;
  let scrap: ReturnType<typeof picture> | undefined;
  return {
    /** Whether something that was drawn in this scene can be drawn here. */
    has: (one: unknown) => one === scene || one === alone,
    show(parts: readonly Object3D[]): void {
      const undo: (() => void)[] = [];
      const lights: Light[] = [];
      scene.traverseVisible((object) => {
        if ('isLight' in object) lights.push(object as Light);
      });
      for (const part of parts) {
        const { visible, frustumCulled, children } = part;
        const { mask } = part.layers;
        part.visible = true;
        part.frustumCulled = false;
        part.children = [];
        part.layers.mask = camera.layers.mask;
        undo.push(() => {
          Object.assign(part, { visible, frustumCulled, children });
          part.layers.mask = mask;
        });
        const leave = joined(part);
        if (leave) undo.push(leave);
      }
      alone.fog = scene.fog;
      alone.environment = scene.environment;
      // They stay where they belong, and are only listed here.
      alone.children = [...lights, ...parts];
      const target = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget((scrap ??= picture(false)));
        renderer.render(alone, camera);
      } finally {
        renderer.setRenderTarget(target);
        alone.children = [];
        for (const step of undo.reverse()) step();
      }
    },
    dispose(): void {
      scrap?.dispose();
      scrap = undefined;
    },
  };
}
export type Solo = ReturnType<typeof createSolo>;

/**
 * A driver finishes a shader only when something is first drawn with it. That is most of the time
 * that loading takes, and it does so one after the other, on a thread of its own. So everything is
 * drawn as soon as its shader is there, while the land is still being made, and not all at the end.
 *
 * `short` has the shorter shaders of what has been drawn built, and draws with those that are there,
 * with no more than it is told to.
 */
export function createFirstDraws(
  renderer: WebGLRenderer,
  solo: Solo,
  turns: Turns,
  short?: { begin(): void; exercise(most: number): number },
) {
  let owed: Drawn[] = [];
  /** Those whose shaders are there. Someone who looks on gets a picture after each. */
  const line: { readonly part: Drawn; readonly count: number }[] = [];
  const met = new WeakSet<Program>();
  /** Those shaders of it that nothing has been drawn with yet. */
  const fresh = (part: Drawn) =>
    programsOf(renderer, part).filter((program) => program && !met.has(program));
  /** Asking anything about a shader waits for the draws before that, so all questions come first. */
  function ask(): void {
    short?.begin();
    owed = owed.filter((part) => {
      const programs = fresh(part);
      if (!programs.every((program) => program?.isReady())) return true;
      for (const program of programs) {
        if (!program) continue;
        met.add(program);
        program.getUniforms();
        program.getAttributes();
      }
      if (programs.length) line.push({ part, count: programs.length });
      return false;
    });
  }
  /**
   * Call often. While the driver is busy it does nothing, because every question would wait for that.
   * Returns whether it has drawn anything.
   */
  function advance(): boolean {
    if (turns.busy()) return false;
    if (!line.length) ask();
    const now = turns.gentle ? line.splice(0, 1) : line.splice(0);
    let count = now.reduce((sum, one) => sum + one.count, 0);
    if (now.length) solo.show(now.map(({ part }) => part));
    if (!turns.gentle) count += short?.exercise(Infinity) ?? 0;
    else if (!count) count = short?.exercise(1) ?? 0;
    if (count) turns.sent(count);
    return count > 0;
  }
  turns.share(advance);
  return {
    /** Something that may need a shader which nothing before it needed. Its shader has been asked for. */
    owe(object: Object3D): void {
      if (isDrawn(object)) owed.push(object);
    },
    advance,
    /** Draw with all that are there by now, one after the other. */
    async finish(): Promise<void> {
      do await turns.through();
      while (advance());
    },
  };
}
export type FirstDraws = ReturnType<typeof createFirstDraws>;

import { Mesh, MeshLambertMaterial, type Object3D } from 'three';
import type { ToolNeed } from '../contracts';
import { arcCutter } from './arc-cutter';
import type { Deposits } from './deposits';
import type { Expedition } from './expedition';
import { Forge } from './forge';
import type { Salvage } from './salvage';
import type { LivingSamples } from './samples';
import { surveyPick } from './survey-pick';

type Special = Exclude<ToolNeed, 'cutting'>;
type HandTool = 'pick' | 'cutter' | 'builder' | Special;
/** A tool of its own, where a hand has one for it. */
const special = (need?: ToolNeed): Special | null =>
  need === undefined || need === 'cutting' ? null : need;

interface HandWork {
  readonly stroke: number | null;
  readonly tool: Object3D | null;
  /** Swung at the work, held steady against it, or a bare hand that pulls. */
  readonly style: 'swing' | 'steady' | 'pull';
  /** It is there between jobs as well. */
  readonly keep?: 'carried' | 'used';
}
interface Held {
  readonly mesh: Object3D;
  dispose(): void;
}

function held(f: Forge, name: string): Held {
  const mesh = new Mesh(
    f.buildSmooth(0),
    new MeshLambertMaterial({ vertexColors: true, emissive: 0x111824 }),
  );
  mesh.name = name;
  return {
    mesh,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}

/** A soft bulb, a clear chamber and a rounded tip that cannot pierce. Points along -Z. */
export function sampler(): Held {
  const f = new Forge(0);
  f.tube(0x2a353b, 0.021, 0.024, 0.085, 12, { at: [0, 0.03, 0.03], turn: [1.571, 0, 0], grain: 0 });
  f.rock(0xd9622f, 0.034, { at: [0, 0.03, 0.095], scale: [1, 1, 1.15], grain: 0.02 }, 2);
  f.hoop(0xe7dec3, 0.024, 0.006, 14, { at: [0, 0.03, -0.012], grain: 0 });
  // The chamber, with three vials standing in it.
  f.tube(0xbfe9e4, 0.026, 0.026, 0.1, 12, { at: [0, 0.03, -0.068], turn: [1.571, 0, 0], grain: 0 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.5;
    f.tube([0xb98cf0, 0x7fe0c4, 0xffc46b][i] ?? 0xffffff, 0.006, 0.006, 0.07, 6, {
      at: [Math.cos(a) * 0.024, 0.03 + Math.sin(a) * 0.024, -0.068],
      turn: [1.571, 0, 0],
      grain: 0,
    });
  }
  f.hoop(0xe7dec3, 0.026, 0.006, 14, { at: [0, 0.03, -0.12], grain: 0 });
  f.cone(0xe7dec3, 0.024, 0.07, 12, { at: [0, 0.03, -0.155], turn: [-1.571, 0, 0], grain: 0 });
  f.tube(0x9fb0b6, 0.005, 0.007, 0.07, 8, {
    at: [0, 0.03, -0.215],
    turn: [-1.571, 0, 0],
    grain: 0,
  });
  f.rock(0xf6efe0, 0.011, { at: [0, 0.03, -0.253], grain: 0 }, 1);
  return held(f, 'sample-kit');
}

/** Two long arms with tiled jaws and a guard in front of the glove. They reach along -Z. */
export function tongs(): Held {
  const f = new Forge(0);
  for (const side of [-1, 1]) {
    f.tube(0xb9682f, 0.011, 0.013, 0.13, 8, {
      at: [side * 0.022, 0.01, 0.03],
      turn: [1.571, 0, side * 0.12],
      grain: 0.05,
    });
    f.tube(0x7f929b, 0.007, 0.009, 0.3, 8, {
      at: [side * 0.024, 0.01, -0.19],
      turn: [1.571, 0, side * -0.05],
      grain: 0.02,
    });
    // Fired tile on the inside of each jaw.
    f.panel(0x2f3a40, [0.02, 0.05, 0.075], { at: [side * 0.032, 0.01, -0.365], grain: 0 }, 0.005);
    f.panel(
      0xd8a184,
      [0.012, 0.044, 0.068],
      { at: [side * 0.019, 0.01, -0.367], tip: 0xefc7ac, grain: 0.04 },
      0.003,
    );
  }
  f.tube(0x2f3a40, 0.012, 0.012, 0.03, 10, { at: [0, 0.01, -0.06], grain: 0 });
  f.panel(
    0xe7dec3,
    [0.13, 0.12, 0.01],
    { at: [0, 0.03, -0.085], tip: 0xf6efe0, grain: 0.02 },
    0.004,
  );
  f.panel(0xf47736, [0.13, 0.014, 0.014], { at: [0, 0.075, -0.085], grain: 0 }, 0.004);
  return held(f, 'long-tongs');
}

/** A stock with a reel of plate over it, and three lenses in front that lay it down. Along -Z. */
export function habitatBuilder(): Held {
  const f = new Forge(0);
  const [shell, dark, orange, light] = [0xe7dec3, 0x2a353b, 0xf47736, 0x7dfbe6];
  // The grip, bound where the glove closes on it.
  f.panel(dark, [0.036, 0.13, 0.05], { at: [0, -0.02, 0.02], turn: [0.22, 0, 0], grain: 0 }, 0.01);
  for (let i = 0; i < 4; i++)
    f.box(orange, [0.039, 0.006, 0.053], {
      at: [0, -0.06 + i * 0.022, 0.029 - i * 0.005],
      turn: [0.22, 0, 0],
      grain: 0,
    });
  f.panel(shell, [0.075, 0.07, 0.2], { at: [0, 0.075, -0.03], tip: 0xf6efe0, grain: 0.02 }, 0.014);
  f.panel(orange, [0.078, 0.016, 0.12], { at: [0, 0.075, -0.02], grain: 0 }, 0.004);
  // The reel, with the end of the plate drawn off it.
  f.tube(dark, 0.05, 0.05, 0.05, 18, { at: [0, 0.128, 0.025], turn: [0, 0, 1.571], grain: 0 });
  f.tube(0xb9c6c9, 0.042, 0.042, 0.058, 18, {
    at: [0, 0.128, 0.025],
    turn: [0, 0, 1.571],
    grain: 0.03,
  });
  f.panel(0xb9c6c9, [0.046, 0.004, 0.12], { at: [0, 0.118, -0.075], turn: [0.12, 0, 0] }, 0.001);
  // The head: a ring that holds three lenses round a middle one.
  f.tube(dark, 0.036, 0.044, 0.05, 14, { at: [0, 0.075, -0.15], turn: [1.571, 0, 0], grain: 0 });
  f.hoop(orange, 0.044, 0.006, 18, { at: [0, 0.075, -0.178], grain: 0 });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 1.571;
    const at = [Math.cos(a) * 0.042, 0.075 + Math.sin(a) * 0.042] as const;
    f.tube(shell, 0.009, 0.013, 0.08, 8, {
      at: [at[0], at[1], -0.205],
      turn: [1.571, 0, 0],
      grain: 0,
    });
    f.rock(light, 0.011, { at: [at[0], at[1], -0.247], grain: 0 }, 1);
  }
  f.rock(light, 0.021, { at: [0, 0.075, -0.18], grain: 0 }, 2);
  return held(f, 'habitat-builder');
}

const makers: Record<Exclude<HandTool, 'cutter'>, () => Held> = {
  pick: surveyPick,
  sampling: sampler,
  containment: tongs,
  builder: habitatBuilder,
};

/** Whatever the right hand is working with now. Each tool is modelled the first time it is used. */
export class HandTools {
  private readonly made = new Map<HandTool, Held>();
  private cutter: ReturnType<typeof arcCutter> | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly at: {
      readonly deposits: Deposits;
      readonly salvage: Salvage;
      readonly samples: LivingSamples;
      /** Something is being put up or taken down with the habitat builder. */
      readonly building: () => boolean;
    },
  ) {}

  private mesh(tool: HandTool): Object3D {
    let one = this.made.get(tool);
    if (!one) {
      one = tool === 'cutter' ? (this.cutter = arcCutter()) : makers[tool]();
      this.made.set(tool, one);
    }
    return one.mesh;
  }

  /** How far through a movement the hand is, and what is in it. Null when it is at rest. */
  view(now: number): HandWork {
    const work = this.hold(now);
    const { tool } = work;
    const style = !tool ? 'pull' : tool === this.made.get('pick')?.mesh ? 'swing' : 'steady';
    return { ...work, style };
  }

  private hold(now: number): Omit<HandWork, 'style'> {
    const { deposits, salvage, samples } = this.at;
    this.cutter?.run(now, salvage.pose.stroke !== null && salvage.pose.cutting);
    if (salvage.pose.stroke !== null) {
      const { stroke, cutting } = salvage.pose;
      const needs = special(salvage.pose.needs);
      return { stroke, tool: needs ? this.mesh(needs) : cutting ? this.mesh('cutter') : null };
    }
    if (samples.pose !== null) return { stroke: samples.pose, tool: this.mesh('sampling') };
    const { stroke, material, method } = deposits.pose;
    const needs = special(deposits.pose.needs);
    const tier = this.kit.loadout.toolTier;
    if (needs) return { stroke, tool: this.mesh(needs) };
    if (stroke === null && this.kit.buildReach)
      return { stroke, tool: this.mesh('builder'), keep: this.at.building() ? 'used' : 'carried' };
    if (material === 'plant' || method === 'harvest') return { stroke, tool: null };
    return { stroke, tool: tier > 1 ? this.mesh('cutter') : tier === 1 ? this.mesh('pick') : null };
  }

  dispose(): void {
    for (const one of this.made.values()) one.dispose();
    this.made.clear();
  }
}

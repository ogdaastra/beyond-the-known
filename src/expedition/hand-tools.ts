import type { Mesh, Object3D } from 'three';
import type { ToolNeed } from '../contracts';
import { cutterLights } from './arc-cutter';
import type { Deposits } from './deposits';
import type { Expedition } from './expedition';
import { HeldTools } from './held-tool';
import type { DrawnName, HeldName } from './printed/held';
import type { Salvage } from './salvage';
import type { LivingSamples } from './samples';
import type { ToolCell } from './tool-cell';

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
  /** Its battery is being changed. */
  readonly reloading?: boolean;
}
const names: Record<HandTool, HeldName> = {
  pick: 'survey-pick',
  cutter: 'arc-cutter',
  sampling: 'sample-kit',
  containment: 'long-tongs',
  builder: 'habitat-builder',
};

/** Whatever the right hand is working with now. */
export class HandTools {
  private readonly tools = new HeldTools();
  private cutter: ReturnType<typeof cutterLights> | null = null;
  /** One of the parts of something that is put down, drawn beside the game with the tools. */
  readonly part = (name: DrawnName): Mesh => this.tools.get(name);

  /** For the layer that the hands are drawn in. See `HeldTools`. */
  readonly sample = this.tools.sample;

  constructor(
    private readonly kit: Expedition,
    private readonly at: {
      readonly deposits: Deposits;
      readonly salvage: Salvage;
      readonly samples: LivingSamples;
      readonly cell: ToolCell;
      /** Something is being put up or taken down with the habitat builder. */
      readonly building: () => boolean;
    },
  ) {}

  private mesh(tool: HandTool): Object3D {
    const mesh = this.tools.get(names[tool]);
    if (tool === 'cutter') this.cutter ??= cutterLights(mesh);
    return mesh;
  }

  /** How far through a movement the hand is, and what is in it. Null when it is at rest. */
  view(now: number): HandWork {
    const work = this.hold(now);
    const { tool } = work;
    const style = !tool ? 'pull' : tool.name === names.pick ? 'swing' : 'steady';
    return { ...work, style };
  }

  private hold(now: number): Omit<HandWork, 'style'> {
    const { deposits, salvage, samples, cell } = this.at;
    const cutting =
      salvage.pose.stroke !== null
        ? salvage.pose.cutting
        : deposits.pose.stroke !== null && deposits.pose.arc;
    this.cutter?.run(now, cutting, cell.open ? 0 : cell.charge);
    if (cell.swapping)
      return { stroke: null, tool: this.mesh('cutter'), keep: 'used', reloading: true };
    if (salvage.pose.stroke !== null) {
      const { stroke, cutting } = salvage.pose;
      const needs = special(salvage.pose.needs);
      return { stroke, tool: needs ? this.mesh(needs) : cutting ? this.mesh('cutter') : null };
    }
    if (samples.pose !== null) return { stroke: samples.pose, tool: this.mesh('sampling') };
    const { stroke, material, method, arc } = deposits.pose;
    const needs = special(deposits.pose.needs);
    const tier = this.kit.loadout.toolTier;
    if (needs) return { stroke, tool: this.mesh(needs) };
    if (stroke !== null && arc) return { stroke, tool: this.mesh('cutter') };
    if (stroke === null && this.kit.buildReach)
      return { stroke, tool: this.mesh('builder'), keep: this.at.building() ? 'used' : 'carried' };
    if (material === 'plant' || method === 'harvest') return { stroke, tool: null };
    return { stroke, tool: tier > 1 ? this.mesh('cutter') : tier === 1 ? this.mesh('pick') : null };
  }

  dispose(): void {
    this.cutter?.dispose();
    this.tools.dispose();
  }
}

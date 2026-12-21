import { SpotLight } from 'three';
import {
  discoveryId,
  SYSTEM_ORDER,
  type EquipmentCapability,
  type GameSystem,
  type GameServices,
  type Unsubscribe,
} from '../contracts';

const headings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const readouts: Record<EquipmentCapability, string> = {
  dive_light: 'Lamp · 22 m',
  dive_depth: 'Air ×2',
  signal_range: 'RX · 60 m',
};

/** Physical field work reconfigures the kit. No puzzle or insight checks. */
export class SurveyGear implements GameSystem {
  readonly id = 'survey-gear';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private readonly heading = document.createElement('strong');
  private last = -1;
  private lamp = new SpotLight(0xb4fff0, 0, 22, 0.48, 0.76, 1.7);
  private camera: GameServices['render']['camera'] | undefined;
  private off: Unsubscribe[] = [];
  reserve = false;
  receiver = false;
  light = false;
  constructor(private readonly root: HTMLElement) {}
  init({ bus, discovery, render, content }: GameServices) {
    const grants = content.bundle.story?.[0]?.equipmentGrants ?? [];
    const panel = document.createElement('div');
    panel.className = 'survey-gear';
    panel.style.cssText =
      'position:fixed;pointer-events:none;right:1rem;top:4.5rem;white-space:pre-wrap;max-width:40vw;text-align:right;background:#061d26e8;border-right:2px solid #9befde;padding:.52em .82em;color:#b6fae4;font:600 clamp(11px,1.65vh,16px)/1.55 monospace';
    const kit = document.createElement('span');
    panel.append(this.heading, kit);
    panel.hidden = true;
    this.root.append(panel);
    const lamp = this.lamp;
    lamp.name = 'survey-lamp';
    lamp.visible = false;
    this.camera = render.camera;
    render.add(lamp);
    render.add(lamp.target);
    const refresh = (restored: boolean) => {
      const equipped = new Set(
        grants
          .filter((grant) => discovery.isRecorded(discoveryId(grant.discovery)))
          .map((grant) => grant.capability),
      );
      this.light = equipped.has('dive_light');
      this.receiver = equipped.has('signal_range');
      this.reserve = equipped.has('dive_depth');
      kit.textContent = [...equipped].map((capability) => readouts[capability]).join('   /   ');
      panel.hidden = !kit.textContent;
      bus.emit('equipment:changed', {
        reserve: this.reserve,
        receiver: this.receiver,
        light: this.light,
        restored,
      });
    };
    this.off.push(
      bus.on('engine:ready', () => {
        refresh(true);
      }),
      bus.on('save:loaded', () => {
        refresh(true);
      }),
      bus.on('discovery:recorded', ({ discovery: id }) => {
        const gained = grants.filter((grant) => grant.discovery === id);
        if (!gained.length) return;
        refresh(false);
        for (const grant of gained)
          bus.emit('ui:notification', { kind: 'system', text: grant.notification });
      }),
      () => {
        panel.remove();
        render.remove(lamp);
        render.remove(lamp.target);
        lamp.dispose();
      },
    );
  }
  update() {
    const camera = this.camera;
    if (!camera) return;
    const index = (Math.round((-camera.rotation.y * 4) / Math.PI) + 8) % 8;
    if (index !== this.last) {
      this.last = index;
      this.heading.textContent = (headings[index] ?? 'N') + '  |  ';
    }
    const lamp = this.lamp;
    lamp.visible = this.light && camera.position.y < -0.1;
    if (!lamp.visible) return;
    lamp.intensity = 95 * Math.min(1, -camera.position.y / 3);
    lamp.position.copy(camera.position);
    camera.getWorldDirection(lamp.target.position).add(lamp.position);
  }
  dispose() {
    for (const stop of this.off.splice(0)) stop();
    this.camera = undefined;
  }
}

import { SpotLight } from 'three';
import {
  discoveryId,
  SYSTEM_ORDER,
  type EquipmentCapability,
  type GameSystem,
  type GameServices,
  type Unsubscribe,
} from '../contracts';
import './gear.css';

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
  /** The fabricated lamp is switched by hand and works anywhere. */
  private lit = false;
  private input: GameServices['input'] | undefined;
  private clock: GameServices['clock'] | undefined;
  constructor(
    private readonly root: HTMLElement,
    private readonly fieldLamp: () => number = () => 0,
  ) {}
  init({ bus, discovery, render, content, input, clock }: GameServices) {
    this.input = input;
    this.clock = clock;
    const grants = content.bundle.story?.[0]?.equipmentGrants ?? [];
    const panel = document.createElement('div');
    panel.className = 'survey-gear';
    const tools = document.createElement('div');
    const kit = document.createElement('span');
    const compact = document.createElement('span');
    compact.className = 'gear-compact';
    tools.append(this.heading, kit, compact);
    const gauge = document.createElement('div');
    gauge.className = 'dive-reserve';
    const depthLabel = document.createElement('span');
    const state = document.createElement('strong');
    const bar = document.createElement('div');
    bar.className = 'air-track';
    bar.setAttribute('role', 'meter');
    bar.setAttribute('aria-label', 'Air remaining');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    const fill = document.createElement('i');
    bar.append(fill);
    gauge.append(depthLabel, state, bar);
    gauge.hidden = true;
    panel.append(tools, gauge);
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
      compact.textContent = [...equipped]
        .map((capability) => readouts[capability].split(' ')[0])
        .join(' · ');
      tools.hidden = !kit.textContent;
      panel.hidden = tools.hidden && gauge.hidden;
      bus.emit('equipment:changed', {
        reserve: this.reserve,
        receiver: this.receiver,
        light: this.light,
        restored,
      });
    };
    this.off.push(
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        gauge.hidden = phase === 'ready' && depth === 0;
        panel.hidden = tools.hidden && gauge.hidden;
        if (gauge.hidden) return;
        gauge.dataset['phase'] = phase;
        depthLabel.textContent = depth > 0 ? String(Math.floor(depth)) + ' m' : 'Surface';
        state.textContent =
          phase === 'ascending'
            ? 'Rising'
            : phase === 'low'
              ? 'Low air'
              : phase === 'recovering'
                ? 'Refilling'
                : phase === 'ready'
                  ? 'Full air'
                  : 'Air';
        bar.setAttribute('aria-valuenow', String(Math.round(breath * 100)));
        fill.style.transform = 'scaleX(' + String(breath) + ')';
      }),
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
    const metres = this.fieldLamp();
    if (metres && !this.clock?.paused && this.input?.wasPressed('lamp')) this.lit = !this.lit;
    const field = this.lit && metres > 0;
    lamp.visible = field || (this.light && camera.position.y < -0.1);
    if (!lamp.visible) return;
    lamp.distance = field ? metres : 22;
    lamp.intensity = field ? 150 : 95 * Math.min(1, -camera.position.y / 3);
    lamp.position.copy(camera.position);
    camera.getWorldDirection(lamp.target.position).add(lamp.position);
  }
  dispose() {
    for (const stop of this.off.splice(0)) stop();
    this.camera = undefined;
  }
}

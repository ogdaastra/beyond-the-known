import { SpotLight, type Vector3 } from 'three';
import {
  discoveryId,
  SYSTEM_ORDER,
  type EquipmentCapability,
  type GameSystem,
  type GameServices,
  type Unsubscribe,
} from '../contracts';
import './gear.css';

/** One label, one state and one bar. The state is written out, so colour is never the only cue. */
function gauge(
  root: HTMLElement,
  kind: 'dive-reserve' | 'drive-reserve' | 'hull-reserve' | 'cell-reserve',
  name: string,
) {
  const panel = document.createElement('div');
  panel.className = `suit-gauge ${kind}`;
  const label = document.createElement('span');
  const state = document.createElement('strong');
  const bar = document.createElement('div');
  bar.className = 'air-track';
  bar.setAttribute('role', 'meter');
  bar.setAttribute('aria-label', name);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = document.createElement('i');
  bar.append(fill);
  panel.append(label, state, bar);
  panel.hidden = true;
  root.append(panel);
  return {
    panel,
    show(text: string, status: string, level: number) {
      label.textContent = text;
      state.textContent = status;
      bar.setAttribute('aria-valuenow', String(Math.round(level * 100)));
      fill.style.transform = 'scaleX(' + String(level) + ')';
    },
  };
}

const headings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const readouts: Record<EquipmentCapability, string> = {
  dive_light: 'Lamp · 22 m',
  dive_depth: 'Air ×2',
  signal_range: 'RX · 60 m',
};

interface Beam {
  readonly on: boolean;
  readonly metres: number;
  readonly position: Vector3;
  readonly direction: Vector3;
}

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
    /** A vehicle's own lamps, while the player is aboard. They stand in for the one carried. */
    private readonly beam: () => Beam | null = () => null,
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
    panel.append(tools);
    const air = gauge(panel, 'dive-reserve', 'Air remaining');
    const drive = gauge(panel, 'drive-reserve', 'Drive charge');
    // Inside a habitat the depth outside means nothing to the suit.
    let indoors = false;
    let stale = false;
    const hull = gauge(panel, 'hull-reserve', 'Hull');
    const cell = gauge(panel, 'cell-reserve', 'Vehicle charge');
    // Aboard, the vessel's own instruments take the place of the suit's.
    let aboard = false;
    let breathing = false;
    let motor = false;
    const settle = () => {
      air.panel.hidden = aboard || !breathing;
      drive.panel.hidden = aboard || !motor;
      hull.panel.hidden = cell.panel.hidden = !aboard;
      panel.hidden = tools.hidden && !aboard && !breathing && !motor;
    };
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
      settle();
      bus.emit('equipment:changed', {
        reserve: this.reserve,
        receiver: this.receiver,
        light: this.light,
        restored,
      });
    };
    this.off.push(
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        breathing = phase !== 'ready' || depth > 0;
        settle();
        if (!breathing) return;
        air.panel.dataset['phase'] = phase;
        air.show(
          depth > 0 ? String(Math.floor(depth)) + ' m' : indoors ? 'Indoors' : 'Surface',
          phase === 'ascending'
            ? 'Rising'
            : phase === 'low'
              ? 'Low air'
              : phase === 'recovering'
                ? stale
                  ? 'Stale air'
                  : 'Refilling'
                : phase === 'ready'
                  ? 'Full air'
                  : 'Air',
          breath,
        );
      }),
      bus.on('shelter:changed', ({ inside, powered }) => {
        indoors = inside;
        stale = inside && !powered;
      }),
      bus.on('drive:changed', ({ charge, state }) => {
        motor = state !== 'stowed';
        settle();
        const low = charge < 0.2 && state !== 'charging';
        drive.panel.dataset['phase'] = low ? 'low' : 'ready';
        drive.show(
          'Drive',
          state === 'flat'
            ? 'Flat'
            : state === 'charging'
              ? 'Charging'
              : (low ? 'Low ' : '') + String(Math.ceil(charge * 100)) + '%',
          charge,
        );
      }),
      bus.on('vehicle:instruments', (now) => {
        aboard = now !== null;
        settle();
        if (!now) return;
        const { depth, rated, state } = now;
        const strained = state === 'pressure' || state === 'disabled';
        hull.panel.dataset['phase'] = strained || now.hull < 0.3 ? 'low' : 'ready';
        hull.show(
          `${String(depth)} / ${String(rated)} m`,
          state === 'disabled'
            ? 'Hull lost'
            : `${strained ? 'Limit · hull' : 'Hull'} ${String(Math.round(now.hull * 100))}%`,
          now.hull,
        );
        const low = now.charge < 0.2;
        cell.panel.dataset['phase'] = low ? 'low' : 'ready';
        cell.show(
          'Cell',
          state === 'flat'
            ? 'Flat'
            : (state === 'charging'
                ? 'Charging '
                : low
                  ? 'Low '
                  : state === 'quiet'
                    ? 'Quiet '
                    : '') +
                String(Math.round(now.charge * 100)) +
                '%',
          now.charge,
        );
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
    const beam = this.beam();
    if (beam) {
      lamp.visible = beam.on;
      if (!beam.on) return;
      lamp.distance = beam.metres;
      lamp.angle = 0.62;
      lamp.intensity = 420;
      lamp.position.copy(beam.position);
      lamp.target.position.copy(beam.position).add(beam.direction);
      return;
    }
    lamp.angle = 0.48;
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

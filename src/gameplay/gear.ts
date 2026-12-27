import { SpotLight, type Vector3 } from 'three';
import {
  discoveryId,
  SYSTEM_ORDER,
  type EquipmentCapability,
  type GameSystem,
  type GameServices,
  type Strain,
  type Unsubscribe,
} from '../contracts';
import './gear.css';

/** One label, one state and one bar. The state is written out, so colour is never the only cue. */
function gauge(
  root: HTMLElement,
  kind: `${'hull' | 'cell' | 'dive' | 'body' | 'warmth' | 'water' | 'food' | 'drive'}-reserve`,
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

const strains: Record<Strain, string> = {
  cold: 'Freezing',
  heat: 'Scalding',
  pressure: 'Crushing',
  air: 'No air',
  bends: 'Blacking out',
  hunger: 'Starving',
  thirst: 'Parched',
};
/** Gauges that fit in the smallest window. */
const ROOM = 2;
/** What carries furthest under water. */
const WATER_LAMP = 0xb4fff0;
/** Metres short of the suit's limit at which the depth reading starts to show it. */
const LIMIT_SHOWN = 6;

/** A bulb of the camera: a wide white light that is gone in the time of a blink. */
const FLASH = { tint: 0xfff3df, angle: 0.72, metres: 30, power: 900, fades: 0.07 } as const;

interface Beam {
  readonly on: boolean;
  /** 1 is a lamp in the dark of deep water. Leave it out for that. */
  readonly power?: number;
  /** Its colour, for a lamp that is meant for the open air. */
  readonly tint?: number;
  readonly metres: number;
  readonly position: Vector3;
  readonly direction: Vector3;
}

/** Physical field work reconfigures the kit. No puzzle or insight checks. */
export class SurveyGear implements GameSystem {
  readonly id = 'survey-gear';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  /** What the bracelet says, for a reader of the page, and for a view from outside a vehicle. */
  private readonly panel = document.createElement('div');
  private readonly heading = document.createElement('strong');
  private last = -1;
  private lamp = new SpotLight(WATER_LAMP, 0, 22, 0.48, 0.76, 1.7);
  private burning = false;
  private camera: GameServices['render']['camera'] | undefined;
  private off: Unsubscribe[] = [];
  /** What is left of a flash, from 1 down to 0. */
  private burst = 0;
  reserve = false;
  receiver = false;
  light = false;
  /** The fabricated lamp is switched by hand and works anywhere. */
  private lit = false;
  /** The one that comes on by itself under water has been put out by hand, until they are up again. */
  private doused = false;
  private input: GameServices['input'] | undefined;
  private render: GameServices['render'] | undefined;
  private clock: GameServices['clock'] | undefined;
  constructor(
    private readonly root: HTMLElement,
    private readonly fieldLamp: () => number = () => 0,
    /** A vehicle's own lamps, while the player is aboard. They stand in for the one carried. */
    private readonly beam: () => Beam | null = () => null,
    /** The gauges are wanted where there is no wrist to read them from. */
    private readonly shown: () => boolean = () => false,
  ) {}
  init({ bus, discovery, render, content, input, clock, survival }: GameServices) {
    this.input = input;
    this.clock = clock;
    this.render = render;
    const grants = content.bundle.story?.[0]?.equipmentGrants ?? [];
    const { panel } = this;
    panel.className = 'survey-gear';
    const tools = document.createElement('div');
    const kit = document.createElement('span');
    const compact = document.createElement('span');
    compact.className = 'gear-compact';
    tools.append(this.heading, kit, compact);
    panel.append(tools);
    // In order of need. The smallest windows only have room for a few: a vessel or the air
    // comes first, then whatever is running low.
    const hull = gauge(panel, 'hull-reserve', 'Hull');
    const cell = gauge(panel, 'cell-reserve', 'Vehicle charge');
    const air = gauge(panel, 'dive-reserve', 'Air remaining');
    const body = gauge(panel, 'body-reserve', 'Health');
    const heat = gauge(panel, 'warmth-reserve', 'Warmth');
    const water = gauge(panel, 'water-reserve', 'Water');
    const food = gauge(panel, 'food-reserve', 'Food');
    const drive = gauge(panel, 'drive-reserve', 'Drive charge');
    const wear = [body, heat, water, food];
    // Inside a habitat the depth outside means nothing to the suit.
    let indoors = false;
    let stale = false;
    // Aboard, the vessel's own instruments take the place of the suit's.
    let aboard = false;
    let breathing = false;
    let motor = false;
    const settle = () => {
      air.panel.hidden = aboard || !breathing;
      drive.panel.hidden = aboard || !motor;
      hull.panel.hidden = cell.panel.hidden = !aboard;
      const worn = wear.some((entry) => !entry.panel.hidden);
      panel.hidden = tools.hidden && !aboard && !breathing && !motor && !worn;
      rank();
    };
    const rank = () => {
      const low = ({ panel }: typeof body) => panel.dataset['phase'] === 'low';
      const rest = [...wear, drive].sort((a, b) => Number(low(b)) - Number(low(a)));
      let room = ROOM;
      for (const { panel } of [hull, cell, air, ...rest])
        if (!panel.hidden) panel.toggleAttribute('data-spare', room-- <= 0);
    };
    panel.hidden = true;
    this.root.append(panel);
    const lamp = this.lamp;
    lamp.name = 'survey-lamp';
    // Off is a lamp with no power, not a missing one. Everything is lit by a fixed number of lights,
    // and changing it would rebuild every shader the moment somebody dips below the surface.
    lamp.intensity = 0;
    this.camera = render.camera;
    render.add(lamp);
    render.add(lamp.target);
    const refresh = (restored: boolean) => {
      const equipped = new Set(
        grants
          .filter((grant) => grant.discoveries.some((id) => discovery.isRecorded(discoveryId(id))))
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
        const rated = survival?.rated ?? Infinity;
        const deep = depth > rated;
        air.panel.dataset['phase'] = deep && phase === 'submerged' ? 'low' : phase;
        const metres = String(Math.floor(depth));
        air.show(
          depth > rated - LIMIT_SHOWN
            ? `${metres} / ${String(Math.round(rated))} m`
            : depth > 0
              ? `${metres} m`
              : indoors
                ? 'Indoors'
                : 'Surface',
          deep && phase === 'submerged'
            ? 'Too deep'
            : phase === 'ascending'
              ? 'No air'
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
        rank();
      }),
      bus.on('survival:changed', (now) => {
        const { condition, warmth, strain } = now;
        const percent = (level: number) => `${String(Math.ceil(level * 100))}%`;
        // Quiet while all is well. Each comes up before it matters.
        body.panel.hidden = condition > 0.97 && !strain;
        body.panel.dataset['phase'] = strain || condition < 0.4 ? 'low' : 'ready';
        body.show(
          'Health',
          `${strain ? strains[strain] : 'Hurt'} ${percent(condition)}`,
          condition,
        );
        const degrees = `${String(now.temperature).replace('-', '−')}°`;
        heat.panel.hidden = warmth > 0.75;
        heat.panel.dataset['phase'] = warmth < 0.35 ? 'low' : 'ready';
        heat.show(
          degrees,
          `${warmth < 0.2 ? 'Freezing' : warmth < 0.5 ? 'Cold' : 'Cool'} ${percent(warmth)}`,
          warmth,
        );
        for (const [entry, name, level] of [
          [water, 'Water', now.water],
          [food, 'Food', now.food],
        ] as const) {
          entry.panel.hidden = level > 0.5;
          entry.panel.dataset['phase'] = level < 0.2 ? 'low' : 'ready';
          entry.show(name, `${level < 0.2 ? 'Low ' : ''}${percent(level)}`, level);
        }
        settle();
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
        rank();
      }),
      bus.on('vehicle:instruments', (now) => {
        aboard = now !== null;
        settle();
        if (!now) return;
        const { depth, rated, state, speed } = now;
        const strained = state === 'pressure' || state === 'disabled';
        const body = now.body ?? (speed === undefined ? 'Hull' : 'Frame');
        hull.panel.dataset['phase'] = strained || now.hull < 0.3 ? 'low' : 'ready';
        hull.show(
          speed === undefined ? `${String(depth)} / ${String(rated)} m` : `${String(speed)} m/s`,
          state === 'disabled'
            ? body === 'Hull'
              ? 'Hull lost'
              : 'Frame broken'
            : `${strained ? `Limit · ${body.toLowerCase()}` : body} ${String(Math.round(now.hull * 100))}%`,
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
        const gained = grants.filter(
          ({ discoveries }) =>
            discoveries.includes(id) &&
            // Whichever of them comes first grants it.
            !discoveries.some((other) => other !== id && discovery.isRecorded(discoveryId(other))),
        );
        if (!gained.length) return;
        refresh(false);
        for (const grant of gained)
          // Better gear with nothing said about it would go unnoticed, so it also shows in quiet play.
          bus.emit('ui:notification', { kind: 'note', text: grant.notification });
      }),
      () => {
        panel.remove();
        render.remove(lamp);
        render.remove(lamp.target);
        lamp.dispose();
      },
    );
  }
  /** Light up everything before them for an instant. It is there in the picture that is drawn next. */
  flash(strength = 1): void {
    this.burst = strength;
  }
  update(dt = 0) {
    this.panel.toggleAttribute('data-shown', this.shown());
    this.sweep();
    this.blaze(dt);
    this.render?.setSeaLamp?.(this.shining);
  }
  /** The one lamp does this as well, because a light that is added has every shader built again. */
  private blaze(dt: number) {
    const { burst, lamp, camera } = this;
    if (burst <= 0 || !camera) return;
    this.burst = burst < 0.02 ? 0 : burst * Math.exp(-dt / FLASH.fades);
    this.burning = true;
    lamp.color.setHex(FLASH.tint);
    lamp.angle = FLASH.angle;
    lamp.distance = FLASH.metres;
    lamp.intensity += FLASH.power * burst;
    lamp.position.copy(camera.position);
    camera.getWorldDirection(lamp.target.position).add(lamp.position);
  }
  private sweep() {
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
      this.burning = beam.on;
      if (!beam.on) {
        lamp.intensity = 0;
        return;
      }
      lamp.color.setHex(beam.tint ?? WATER_LAMP);
      lamp.distance = beam.metres;
      lamp.angle = 0.62;
      lamp.intensity = 420 * (beam.power ?? 1);
      lamp.position.copy(beam.position);
      lamp.target.position.copy(beam.position).add(beam.direction);
      return;
    }
    lamp.angle = 0.48;
    lamp.color.setHex(WATER_LAMP);
    const metres = this.fieldLamp();
    const under = this.light && camera.position.y < -0.1;
    if (!under) this.doused = false;
    if (!this.clock?.paused && this.input?.wasPressed('lamp')) {
      const on = (this.lit && metres > 0) || (under && !this.doused);
      this.doused = on && under;
      if (metres) this.lit = !on;
    }
    const field = this.lit && metres > 0;
    this.burning = field || (under && !this.doused);
    if (!this.burning) {
      lamp.intensity = 0;
      return;
    }
    lamp.distance = field ? metres : 22;
    lamp.intensity = field ? 150 : 95 * Math.min(1, -camera.position.y / 3);
    lamp.position.copy(camera.position);
    camera.getWorldDirection(lamp.target.position).add(lamp.position);
  }
  /** The lamp in use, whether worn or on the vehicle. Null while nothing is lit. */
  get shining() {
    const { lamp, beaming } = this;
    if (!this.burning) return null;
    const { x, y, z } = lamp.position;
    const to = lamp.target.position;
    const { position, direction } = beaming;
    beaming.metres = lamp.distance;
    beaming.angle = lamp.angle;
    beaming.power = lamp.intensity / 110;
    [position[0], position[1], position[2]] = [x, y, z];
    const far = Math.max(0.001, to.distanceTo(lamp.position));
    direction[0] = (to.x - x) / far;
    direction[1] = (to.y - y) / far;
    direction[2] = (to.z - z) / far;
    return beaming;
  }
  private readonly beaming = {
    metres: 0,
    angle: 0,
    power: 0,
    position: [0, 0, 0] as [number, number, number],
    direction: [0, 0, -1] as [number, number, number],
  };
  dispose() {
    for (const stop of this.off.splice(0)) stop();
    this.render?.setSeaLamp?.(null);
    this.render = undefined;
    this.camera = undefined;
  }
}

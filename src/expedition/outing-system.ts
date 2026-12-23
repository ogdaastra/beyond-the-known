import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import { aimOf, nextStep, type Lead, type Sight } from './aims';
import type { Expedition } from './expedition';
import {
  clockwork,
  distance,
  stageNames,
  tale,
  type Outing,
  type Trip,
  type TroubleKind,
} from './outing';
import { planPage } from './plan-page';
import { craftOrigin, inCabin } from './survey-craft';
import './outing.css';

/** Seconds between looks at the parts of the world that change slowly. */
const LOOK = 0.25;
const SHOWN = 11;
const CARD_MS = 12000;
/** Further than this in one frame was not travel. */
const LEAP = 6;
/** Seconds out before coming back is worth a word. */
const TRIP = 120;

const relief: Readonly<Partial<Record<TroubleKind, string>>> = {
  air: 'Air again. That was close.',
  cold: 'Warm again.',
  hurt: 'On the mend.',
  flat: 'The cell is taking charge again.',
  leak: 'The hull is holding.',
  breach: 'The hull is whole again.',
  drive: 'The skimmer has charge again.',
  dark: 'The lights are back.',
};

/** Watches the player live their expedition, and says where it stands without getting in the way. */
export class OutingSystem implements GameSystem {
  readonly id = 'outing';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly strip = document.createElement('aside');
  private readonly title = document.createElement('strong');
  private readonly line = document.createElement('p');
  private readonly way = document.createElement('small');
  private readonly arrow = document.createElement('i');
  private readonly spot = document.createElement('b');
  private readonly card = document.createElement('aside');
  private last: readonly [number, number, number] | null = null;
  private lookIn = 0;
  private walked = 0;
  private depth = 0;
  private skimming = false;
  private piloting = false;
  private inside = true;
  private shown = '';
  private showFor = 0;
  private note = '';
  private lead: Lead | null = null;
  private timer = 0;
  private live = false;
  /** Everything on the way they follow is done, but for the walk home. */
  private complete = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
    private readonly outing: Outing,
    private readonly options: {
      /** At the controls of a vehicle. */
      readonly aboard: () => boolean;
      /** The player wants directions on screen all the time. */
      readonly pinned: () => boolean;
    },
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { strip, card, outing, kit } = this;
    strip.className = 'outing-strip';
    strip.hidden = true;
    strip.setAttribute('aria-live', 'polite');
    this.arrow.setAttribute('aria-hidden', 'true');
    this.way.append(this.arrow, this.spot);
    strip.append(this.title, this.line, this.way);
    card.className = 'outing-card';
    card.hidden = true;
    card.setAttribute('role', 'status');
    this.root.append(strip, card);
    const { bus } = services;
    this.off.push(
      bus.on('engine:ready', () => {
        this.live = true;
        this.refresh(true);
      }),
      bus.on('save:loaded', () => {
        this.last = null;
        this.inside = true;
        this.skimming = this.piloting = false;
        this.depth = 0;
        this.shown = '';
        card.hidden = true;
      }),
      bus.on('inventory:changed', ({ delta, reason }) => {
        if (reason === 'gathered' && delta > 0) outing.trip.gathered += delta;
        this.lookIn = 0;
      }),
      bus.on('item:handled', () => {
        outing.trip.found++;
      }),
      bus.on('blueprint:recovered', () => {
        outing.trip.found++;
      }),
      bus.on('scanner:scan-completed', () => {
        outing.trip.found++;
      }),
      bus.on('item:crafted', ({ item, count }) => {
        outing.trip.made += count;
        // A machine that carries somebody is built, whatever bench it came off.
        if (kit.items.get(item)?.equipment?.slot === 'drive') outing.trip.built++;
      }),
      bus.on('habitat:changed', ({ change }) => {
        if (change === 'built') outing.trip.built++;
      }),
      bus.on('discovery:recorded', () => {
        outing.trip.discovered++;
      }),
      bus.on('insight:earned', () => {
        outing.trip.discovered++;
      }),
      bus.on('recipe:learned', ({ recipe }) => {
        // With everything on record, a whole set of data plates is still a find.
        if (kit.learned.has(recipe)) outing.trip.found++;
      }),
      bus.on('vehicle:changed', ({ change }) => {
        if (change === 'built') outing.trip.built++;
        if (change === 'leaking') outing.struck('leak');
        if (change === 'disabled') outing.struck('breach');
        if (change === 'sealed' || change === 'docked') this.ease('leak');
        if (change === 'repaired') {
          this.ease('leak');
          this.ease('breach');
        }
      }),
      bus.on('vehicle:instruments', (now) => {
        this.piloting = !!now;
        if (!now) return;
        this.depth = now.depth;
        if (now.state === 'flat') outing.struck('flat');
        else if (now.charge > 0.05) this.ease('flat');
      }),
      bus.on('drive:changed', ({ state, charge }) => {
        this.skimming = state === 'running';
        if (state === 'flat') outing.struck('drive');
        else if (charge > 0.2) this.ease('drive');
      }),
      bus.on('player:dive-changed', ({ depth, breath, phase }) => {
        if (!this.piloting) this.depth = depth;
        if (breath <= 0.12 && phase !== 'recovering' && phase !== 'ready') outing.struck('air');
        else if (breath > 0.5) this.ease('air');
      }),
      bus.on('survival:collapsed', () => {
        // The suit brought them back. Nothing that was going on was beaten.
        outing.forget();
        outing.struck('fall');
      }),
    );
  }

  private ease(kind: TroubleKind): void {
    if (!this.outing.eased(kind)) return;
    const words = relief[kind];
    if (words) this.say(words);
  }

  /** A few words on the strip in place of the next step, for a moment. */
  private say(words: string): void {
    this.note = words;
    this.showFor = 5;
    this.draw();
  }

  private sight(services: GameServices): Sight {
    const { x, y, z } = services.render.camera.position;
    return {
      kit: this.kit,
      outing: this.outing,
      content: services.content.bundle,
      at: [x, y, z],
      now: services.clock.elapsed,
    };
  }

  /** The page for the kit menu. */
  readonly page = (redraw: () => void): Node[] => {
    const { services } = this;
    return services
      ? planPage(this.sight(services), services.render.camera.rotation.y, () => {
          redraw();
          this.refresh(true);
        })
      : [];
  };

  /** Under a warm roof of their own: the craft, or a room that has power. */
  private sheltered(services: GameServices): boolean {
    if (this.options.aboard()) return false;
    const { x, y, z } = services.render.camera.position;
    if (inCabin([x, y, z])) return true;
    const home = this.kit.habitats.roomAt([x, y, z])?.home;
    return !!home && (home.power.charge > 0.01 || home.power.perSecond > 0);
  }

  /** Metres over the ground to the nearest place that counts as home. */
  private fromHome(x: number, z: number): number {
    let best = Math.hypot(x - craftOrigin[0], z - craftOrigin[2]);
    for (const { origin } of this.kit.habitats.homes)
      best = Math.min(best, Math.hypot(x - origin[0], z - origin[2]));
    return best;
  }

  update(dt: number): void {
    const { services, outing, kit } = this;
    if (!services || !this.live) return;
    // Settled behind the menu, so that nothing is left on screen when it closes.
    if (this.strip.hasAttribute('data-pinned') !== this.options.pinned()) this.draw();
    if (services.clock.paused) return;
    const { x, y, z } = services.render.camera.position;
    if (this.last) {
      const step = Math.hypot(x - this.last[0], y - this.last[1], z - this.last[2]);
      if (step < LEAP) this.walked += step;
    }
    this.last = [x, y, z];
    if (this.showFor > 0) {
      this.showFor -= dt;
      if (this.showFor <= 0) {
        if (this.note) {
          this.note = '';
          this.refresh();
        }
        this.draw();
      }
    }
    this.lookIn -= dt;
    this.since += dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK;
    outing.step(
      this.since,
      this.walked,
      this.fromHome(x, z),
      this.depth,
      this.piloting || this.skimming,
    );
    this.since = this.walked = 0;

    const { warmth, condition } = kit.survival;
    if (warmth < 0.2) outing.struck('cold');
    else if (warmth > 0.45) this.ease('cold');
    if (condition < 0.35) outing.struck('hurt');
    else if (condition > 0.6) this.ease('hurt');
    const room = kit.habitats.roomAt([x, y, z])?.home;
    if (room) {
      if (room.power.charge > 0.01 || room.power.perSecond > 0) this.ease('dark');
      else outing.struck('dark');
    }

    const inside = this.sheltered(services);
    if (inside && !this.inside) this.homecoming(services);
    this.inside = inside;
    this.refresh();
  }
  private since = 0;

  private homecoming(services: GameServices): void {
    const { outing } = this;
    const { away } = outing;
    const closed = outing.arrive(this.complete);
    if (closed) {
      this.debrief(services, closed);
      return;
    }
    if (away < TRIP || !outing.started) return;
    const left = outing.missing().map((stage) => stageNames[stage].toLowerCase());
    const last = left.pop();
    if (last)
      this.say(
        `Home after ${clockwork(away)}. Still to do: ${left.length ? `${left.join(', ')} and ` : ''}${last}.`,
      );
  }

  private debrief(services: GameServices, trip: Trip): void {
    const { card } = this;
    const line = (tag: 'small' | 'h2' | 'p', text: string) => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const total = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
    card.replaceChildren(
      line('small', aimOf(trip.aim).title),
      line('h2', `Expedition ${String(trip.number)} complete`),
      line(
        'p',
        [
          clockwork(trip.seconds),
          distance(trip.metres),
          `${distance(trip.piloted)} at the controls`,
          trip.deepest >= 1 ? `down to ${distance(trip.deepest)}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ),
      line(
        'p',
        `${total(trip.gathered, 'thing', 'things')} gathered, ${String(trip.made)} made, ${String(
          trip.built,
        )} built, ${total(trip.discovered, 'discovery', 'discoveries')}.`,
      ),
      line('p', tale(trip)),
    );
    card.hidden = false;
    services.audio.play(audioCueId('score_home'));
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      card.hidden = true;
      this.refresh(true);
    }, CARD_MS);
    services.bus.emit('save:requested', { reason: 'checkpoint' });
  }

  /** Look at the plan again, and speak up only when it has moved on. */
  private refresh(always = false): void {
    const { services, outing } = this;
    if (!services || !this.live) return;
    const sight = this.sight(services);
    const aim = aimOf(outing.trip.aim);
    const { step, done } = nextStep(aim, sight);
    const key = `${aim.id}:${String(outing.trip.number)}:${step.title}:${String(outing.missing().length === 0)}`;
    const [open = ''] = services.input.bindings().inventory;
    this.lead = step.lead?.(sight) ?? null;
    this.complete = done >= aim.steps.length - 1;
    // Enough has happened for one day, whether or not the way they follow is done with.
    const enough = !this.complete && outing.started && !outing.missing().length;
    this.words = [
      `Expedition ${String(outing.trip.number)} · ${enough ? 'Home, or further on' : step.title}`,
      (enough
        ? 'You have done enough for one expedition. Go home to close it, or carry on. '
        : '') +
        step.say(sight) +
        (outing.trip.number === 1 && done === 0 && !outing.started
          ? ` Press ${open.replace(/^Key/, '')} for other ways to go about it.`
          : ''),
    ];
    if (always || key !== this.shown) {
      this.shown = key;
      if (!this.note) this.showFor = SHOWN;
    }
    this.draw();
  }
  private words: readonly [string, string] = ['', ''];

  private draw(): void {
    const { services, strip, lead } = this;
    if (!services) return;
    const wanted = this.live && this.card.hidden && (this.showFor > 0 || this.options.pinned());
    if (strip.hidden === wanted) strip.hidden = !wanted;
    strip.toggleAttribute('data-pinned', this.options.pinned());
    if (!wanted) return;
    const [title, text] = this.words;
    const line = this.note || text;
    if (this.title.textContent !== title) this.title.textContent = title;
    if (this.line.textContent !== line) this.line.textContent = line;
    this.way.hidden = !lead || !!this.note;
    if (!lead || this.note) return;
    const { position, rotation } = services.render.camera;
    const [dx, dz] = [lead.at[0] - position.x, lead.at[1] - position.z];
    const metres = Math.round(Math.hypot(dx, dz) / 5) * 5;
    const words = metres < 10 ? `${lead.name}, close by` : `${lead.name}, ${String(metres)} m`;
    if (this.spot.textContent !== words) this.spot.textContent = words;
    this.arrow.style.rotate = `${(Math.atan2(dx, -dz) + rotation.y).toFixed(2)}rad`;
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    for (const off of this.off.splice(0)) off();
    this.strip.remove();
    this.card.remove();
    this.services = null;
  }
}

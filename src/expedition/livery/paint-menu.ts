import { MathUtils, Quaternion, Vector3 } from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../../contracts';
import { lying, MENU, padKeys, reach, shut } from '../../core';
import type { Outside, Pose } from '../chase-view';
import { el } from '../el';
import type { Vessel } from '../fleet';
import { button } from '../kit-parts';
import type { Beam } from '../vehicles';
import { stencils } from './coat';
import { paints, patterns, TITLE, type Coat, type Livery, type Paint } from './livery';
import { wingSign } from './wing-sign';
import './paint-menu.css';

const pages = ['Body', 'Trim', 'Wings', 'Name'] as const;
type Page = (typeof pages)[number];

/** From where each of them is looked at: round from its tail, over it, and metres away. */
const stands: Record<Page, readonly [round: number, over: number, back: number]> = {
  Body: [Math.PI - 0.8, 0.42, 5.4],
  Trim: [Math.PI + 0.55, 0.75, 5.4],
  Wings: [Math.PI, 1.02, 5.8],
  Name: [Math.PI / 2 + 0.16, 0.46, 3],
};
/** Metres that have to be in the picture, across and from top to bottom. */
const ROOM: Record<Page, readonly [number, number]> = {
  Body: [5, 2.4],
  Trim: [5, 2.8],
  Wings: [5, 3.6],
  Name: [2.3, 1.4],
};
/** Radians for each pixel that it is dragged by, and how far under and over it one can go. */
const DRAG = 0.007;
const [LOW, HIGH] = [-0.25, 1.25];
/** Radians a second at full stick, for the look of a controller comes in as it is. */
const STICK = 1.1;
const [NEAR, FAR] = [0.6, 1.5];
/** How fast the camera goes to where it is sent. */
const GLIDE = 5;
/** Metres that the wings reach from the middle, which rays have to get past. */
const BULK = 2.6;
/** Further off than this they are no longer at its hold. */
const LEFT = 14;
/** How strong the work lamp is from a metre away, with a craft's own lamps for 1. */
const LAMP = 0.0035;
/** Lungfuls a second from the hose in the hold. */
const HOSE = 0.25;

/** Every letter that there is a stencil for. */
const letters = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-.!?'");
const others: Readonly<Record<string, string>> = {
  '&': 'and',
  '-': 'hyphen',
  '.': 'full stop',
  '!': 'exclamation mark',
  '?': 'question mark',
  "'": 'apostrophe',
};

const smooth = (t: number) => t * t * (3 - 2 * t);
const css = (paint: Paint) =>
  `#${(paints.find(({ key }) => key === paint)?.tint ?? 0).toString(16).padStart(6, '0')}`;
/** Only the first letter of a word is a large one, as anybody would write it. */
export const typed = (before: string, letter: string): string =>
  before + (!before || /[\s\-.&]$/.test(before) ? letter : letter.toLowerCase());

/** What the paint has to know of the hull that it goes on. */
interface Yard {
  lieOf(
    vessel: Vessel,
  ): (Pick<Outside, 'position'> & { readonly quaternion: Outside['turn'] }) | null;
}

/**
 * Tins, tape and stencils from the hold of a craft. The real hull stands beside them, the camera
 * goes round it, and whatever is chosen goes on at once. The sea goes on meanwhile, so they
 * breathe from its hose.
 */
export class PaintMenu implements GameSystem {
  readonly id = 'paint-menu';
  readonly order = SYSTEM_ORDER.ui;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly dialog = el('dialog', 'paint-menu');
  private readonly panel = el('div', 'paint-sheet');
  private readonly heading = el('h2');
  private readonly body = el('div', 'paint-page');
  private readonly status = el('p', 'paint-status');
  private readonly bare = button('Back to how it came', () => {
    this.strip();
  });
  private readonly tabs = new Map<Page, HTMLButtonElement>();
  private readonly field = el('input');
  private page: Page = 'Body';
  private vessel: Vessel | null = null;
  private before = '';
  private relock = false;
  private releasing = false;
  private leaving = false;
  private tidy = () => {};

  // Where the camera is, and where it goes.
  private readonly now = { round: 0, over: 0, back: 1, right: 0, above: 0 };
  private readonly nudge = { round: 0, over: 0, near: 1 };
  /** The share of the window that the sheet takes, from the left and from below. */
  private taken: readonly [number, number] = [0, 0];
  private measured = 0;
  private arrived = false;
  private held: { readonly id: number; x: number; y: number } | null = null;
  private wet = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly yard: Yard,
    private readonly breathe: (fraction: number) => boolean,
    private readonly still: () => boolean,
    /** What the prompts call it is not what they did before. */
    private readonly renamed: () => void,
  ) {}

  get isOpen(): boolean {
    return this.dialog.open;
  }

  init(services: GameServices): void {
    this.services = services;
    const { dialog, heading, body, field } = this;
    heading.id = 'paint-title';
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.setAttribute('data-turns', '');
    const strip = el('div', 'paint-tabs');
    strip.setAttribute('role', 'tablist');
    strip.setAttribute('aria-label', 'What to paint');
    body.setAttribute('role', 'tabpanel');
    body.id = 'paint-page';
    for (const page of pages) {
      const tab = button(page, () => {
        this.show(page);
      });
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', body.id);
      tab.id = `paint-tab-${page.toLowerCase()}`;
      this.tabs.set(page, tab);
      strip.append(tab);
    }
    const close = button('Done', () => {
      this.close();
    });
    close.className = 'paint-close';
    this.status.setAttribute('role', 'status');
    field.type = 'text';
    field.maxLength = TITLE;
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.setAttribute('aria-label', 'Name on the hull');
    field.oninput = () => {
      this.call(field.value);
    };
    this.panel.append(
      el('header', '', heading, close),
      strip,
      body,
      el('footer', '', this.bare, this.status),
      padKeys(['A', 'Choose'], ['LB RB', 'Turn over'], ['RS', 'Look round it'], ['B', 'Done']),
    );
    dialog.append(this.panel);
    dialog.oncancel = (event) => {
      event.preventDefault();
      this.close();
    };
    dialog.onkeydown = (event) => {
      this.key(event);
    };
    this.turns(dialog);
    this.root.append(dialog);
    const shuts = () => {
      this.close();
    };
    this.off.push(
      services.bus.on('save:loaded', shuts),
      services.bus.on('survival:collapsed', shuts),
    );
  }

  /** The hull is turned with the mouse, a finger or the right stick, and the wheel comes closer. */
  private turns(dialog: HTMLDialogElement): void {
    const { nudge } = this;
    const by = (x: number, y: number) => {
      nudge.round = MathUtils.euclideanModulo(nudge.round - x + Math.PI, Math.PI * 2) - Math.PI;
      const from = stands[this.page][1];
      nudge.over = MathUtils.clamp(from + nudge.over + y, LOW, HIGH) - from;
    };
    dialog.onpointerdown = (event) => {
      if (event.target !== dialog || this.held) return;
      this.held = { id: event.pointerId, x: event.clientX, y: event.clientY };
      dialog.setPointerCapture(event.pointerId);
      dialog.toggleAttribute('data-held', true);
    };
    dialog.onpointermove = (event) => {
      const { held } = this;
      if (held?.id !== event.pointerId) return;
      by((event.clientX - held.x) * DRAG, (event.clientY - held.y) * DRAG);
      Object.assign(held, { x: event.clientX, y: event.clientY });
    };
    dialog.onpointerup = dialog.onpointercancel = (event) => {
      if (this.held?.id !== event.pointerId) return;
      this.held = null;
      dialog.removeAttribute('data-held');
    };
    dialog.addEventListener('pad:turn', (event) => {
      const [x, y] = (event as CustomEvent<readonly [number, number]>).detail;
      by(x * STICK * 0.004, y * STICK * 0.004);
    });
    dialog.addEventListener(
      'wheel',
      (event) => {
        if (event.target !== dialog) return;
        nudge.near = MathUtils.clamp(nudge.near * Math.exp(event.deltaY * 0.001), NEAR, FAR);
      },
      { passive: true },
    );
  }

  private get livery(): Livery | null {
    return this.vessel?.livery ?? null;
  }

  /** `relock` is whether the pointer belongs to the game again once this is shut. */
  open(vessel: Vessel, relock: boolean): void {
    const { services, dialog, root } = this;
    if (!services || !vessel.livery || services.clock.paused) return;
    if (dialog.open || root.querySelector(MENU) || !this.yard.lieOf(vessel)) return;
    this.tidy();
    void stencils(letters.join(''));
    this.vessel = vessel;
    this.before = JSON.stringify(vessel.livery.capture());
    this.relock = relock;
    this.leaving = false;
    dialog.showModal();
    if (document.pointerLockElement) {
      // Closing before the browser reports this would look like lost focus.
      this.releasing = true;
      const free = () => {
        this.releasing = false;
        if (this.leaving) this.close();
      };
      document.addEventListener('pointerlockchange', free, { once: true });
      document.exitPointerLock();
    }
    this.play('kit_open');
    this.arrived = false;
    this.wet = false;
    this.show('Body');
    this.body.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }

  close(): void {
    const { services, dialog, vessel } = this;
    if (!services || !dialog.open) return;
    if (this.releasing) {
      this.leaving = true;
      return;
    }
    this.play('kit_close');
    this.held = null;
    dialog.removeAttribute('data-held');
    this.tidy = shut(dialog, () => {
      this.body.replaceChildren();
    });
    if (vessel?.livery && JSON.stringify(vessel.livery.capture()) !== this.before) {
      this.renamed();
      services.bus.emit('save:requested', { reason: 'checkpoint' });
    }
    this.vessel = null;
    if (this.relock) services.input.requestPointerLock();
  }

  private play(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  // ------------------------------------------------------------------------------ The sheet

  private show(page: Page): void {
    const other = page !== this.page;
    this.page = page;
    for (const [name, tab] of this.tabs) {
      tab.setAttribute('aria-selected', String(name === page));
      tab.tabIndex = name === page ? 0 : -1;
    }
    this.body.setAttribute('aria-labelledby', this.tabs.get(page)?.id ?? '');
    // It is about paint, and leaves the name alone.
    this.bare.hidden = page === 'Name';
    this.body.replaceChildren(
      ...{
        Body: () => [this.tins('skin')],
        Trim: () => [this.tins('trim')],
        Wings: () => this.wings(),
        Name: () => this.tray(),
      }[page](),
    );
    this.body.scrollTop = 0;
    Object.assign(this.nudge, { round: 0, over: 0, near: 1 });
    if (other && this.dialog.open) this.play('kit_move');
    this.mark();
    this.measure();
    // Whoever has keys in front of them writes it with those.
    if (page === 'Name' && this.services?.input.device === 'keys' && other) this.field.focus();
  }

  private tins(part: 'skin' | 'trim' | 'ink', small = false): HTMLElement {
    const group = el('div', small ? 'paint-tins paint-small' : 'paint-tins');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', part === 'ink' ? 'Colour of the pattern' : 'Colour');
    for (const { key, name } of paints) {
      const tin = button('', () => {
        this.paint({ [part]: key });
      });
      const lid = el('i');
      lid.style.setProperty('--tin', css(key));
      tin.append(lid, el('span', '', name));
      tin.title = name;
      Object.assign(tin.dataset, { part, value: key });
      group.append(tin);
    }
    return group;
  }

  private wings(): Node[] {
    const group = el('div', 'paint-wings');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Pattern');
    for (const { key, name } of patterns) {
      const tile = button('', () => {
        const worn = this.livery?.worn;
        if (!worn) return;
        // In the colour of the wings themselves nobody would see it.
        const lost = key !== 'plain' && worn.ink === worn.skin;
        const ink: Paint = worn.trim !== worn.skin ? worn.trim : 'tarmac';
        this.paint({ pattern: key, ...(lost && { ink }) });
      });
      tile.append(wingSign(key), el('span', '', name));
      Object.assign(tile.dataset, { part: 'pattern', value: key });
      group.append(tile);
    }
    return [group, this.tins('ink', true)];
  }

  private tray(): Node[] {
    const { field } = this;
    field.value = this.livery?.title ?? '';
    field.placeholder = this.vessel?.definition.name ?? '';
    // There is nothing for a controller to do in it, so that goes straight to the stencils.
    field.tabIndex = this.services?.input.device === 'pad' ? -1 : 0;
    const tray = el('div', 'paint-letters');
    tray.setAttribute('role', 'group');
    tray.setAttribute('aria-label', 'Stencils');
    const put = (next: string) => {
      field.value = next.slice(0, TITLE);
      this.call(field.value);
      this.play('kit_move');
    };
    for (const letter of letters) {
      const tile = button(letter, () => {
        put(typed(field.value, letter));
      });
      const said = others[letter];
      if (said) tile.setAttribute('aria-label', said);
      tray.append(tile);
    }
    const space = button('Space', () => {
      if (field.value && !field.value.endsWith(' ')) put(`${field.value} `);
    });
    const back = button('Delete', () => {
      put(field.value.slice(0, -1));
    });
    space.className = back.className = 'paint-wide';
    tray.append(space, back);
    return [field, tray];
  }

  /** What is on the hull now has a gold rim. */
  private mark(): void {
    const { livery, vessel, body } = this;
    if (!livery || !vessel) return;
    const { worn } = livery;
    this.heading.textContent = vessel.name;
    for (const one of body.querySelectorAll<HTMLElement>('[data-part]')) {
      const { part, value } = one.dataset;
      one.setAttribute('aria-pressed', String(worn[part as keyof Coat] === value));
    }
    const { style } = this.panel;
    style.setProperty('--skin', css(worn.skin));
    style.setProperty('--trim', css(worn.trim));
    style.setProperty('--ink-tin', css(worn.ink));
    body.toggleAttribute('data-plain', worn.pattern === 'plain');
    this.bare.disabled =
      worn.skin === 'magnolia' && worn.trim === 'hi_vis' && worn.pattern === 'plain';
  }

  private paint(change: Partial<Coat>): void {
    const { livery } = this;
    if (!livery?.paint(change)) return;
    this.play('paint_on');
    this.mark();
  }
  private strip(): void {
    const { livery } = this;
    if (!livery) return;
    livery.strip();
    this.play('paint_on');
    this.mark();
    this.tabs.get(this.page)?.focus();
  }
  private call(title: string): void {
    this.livery?.call(title);
    this.mark();
  }

  private key(event: KeyboardEvent): void {
    const { key, target } = event;
    if (!(target instanceof HTMLElement) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (target === this.field) {
      if (key === 'Enter') this.close();
      else if (key === 'ArrowDown') {
        event.preventDefault();
        this.body.querySelector('button')?.focus();
      }
      return;
    }
    const way = (
      { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const
    )[key];
    if (!way) {
      // On the page with the stencils any letter goes into the name.
      if (this.page === 'Name' && key.length === 1 && key !== ' ') this.field.focus();
      return;
    }
    event.preventDefault();
    if (target.matches('[role="tab"]') && way[0]) {
      const next = pages[pages.indexOf(this.page) + way[0]];
      if (!next) return;
      this.show(next);
      if (document.activeElement !== this.field) this.tabs.get(next)?.focus();
      return;
    }
    lying(this.dialog, () => {
      const from = target.getBoundingClientRect();
      return [...this.panel.querySelectorAll<HTMLElement>('button:enabled, input')]
        .filter((one) => one !== target && one.tabIndex >= 0 && one.offsetWidth > 0)
        .map((one) => ({ one, far: reach(from, one.getBoundingClientRect(), way) ?? Infinity }))
        .filter(({ far }) => far < Infinity)
        .sort((a, b) => a.far - b.far)[0]?.one;
    })?.focus();
  }

  // ------------------------------------------------------------------------------- The hull

  /** How much of the window is left to see it in. */
  private measure(): void {
    this.measured = 0;
    const { innerWidth: wide, innerHeight: high } = window;
    const { right, top, width } = this.panel.getBoundingClientRect();
    // On a narrow window the sheet lies along the bottom.
    this.taken = width > wide * 0.7 ? [0, 1 - top / high] : [right / wide, 0];
  }

  private readonly pose = { round: 0, over: 0, right: 0, above: 0, bulk: BULK } satisfies Pose;
  private readonly seen: { -readonly [K in keyof Outside]: Outside[K] } = {
    position: new Vector3(),
    turn: new Quaternion(),
    back: 1,
    up: 0.1,
    look: 0.1,
    pose: this.pose,
  };

  /** What the camera goes round, for as long as this is open. */
  readonly subject = (): Outside | null => {
    const { vessel } = this;
    const lie = this.dialog.open && vessel && this.yard.lieOf(vessel);
    if (!lie) return null;
    const { seen, pose, now } = this;
    seen.position = lie.position;
    seen.turn = lie.quaternion;
    seen.back = now.back;
    Object.assign(pose, { round: now.round, over: now.over, right: now.right, above: now.above });
    return seen;
  };

  private readonly shine = {
    on: true,
    metres: 16,
    power: 0,
    tint: 0xffc48e,
    position: new Vector3(),
    direction: new Vector3(),
  };
  /**
   * A work lamp beside the camera. The sea takes the red out of everything, and by its light alone
   * nobody could tell one tin from another.
   */
  readonly beam = (): (Beam & { readonly power: number; readonly tint: number }) | null => {
    const { services, shine, now } = this;
    const subject = this.subject();
    if (!subject || !services) return null;
    const { position } = subject;
    const { x, y, z } = position;
    const water = services.world.sampleWater([x, y, z]);
    const deep = water.submerged ? water.depth : 0;
    const day = (services.sky?.daylight ?? 1) * Math.exp(-0.05 * deep);
    const dark = 1 - smooth(Math.min(1, day / 0.55));
    const power = Math.max(dark, smooth(Math.min(1, deep / 5)));
    if (power < 0.05) return null;
    const { heading } = this.vessel ?? { heading: 0 };
    const yaw = heading + now.round + 0.35;
    const over = Math.min(HIGH, now.over + 0.3);
    shine.direction.set(
      Math.sin(yaw) * Math.cos(over),
      Math.sin(over),
      Math.cos(yaw) * Math.cos(over),
    );
    shine.position.copy(position).addScaledVector(shine.direction, now.back);
    shine.direction.negate();
    shine.power = LAMP * power * now.back ** 2;
    return shine;
  };

  update(dt: number): void {
    const { services, vessel, now, nudge, page } = this;
    if (!services || !vessel || !this.dialog.open) return;
    const { camera } = services.render;
    const lie = this.yard.lieOf(vessel);
    if (!lie || lie.position.distanceTo(camera.position) > LEFT) {
      this.close();
      return;
    }
    if (services.clock.paused) return;
    this.air(services, dt);
    // The window can change, and so can the size of the letters.
    if ((this.measured += dt) > 0.2) this.measure();
    const [round, over, back] = stands[page];
    const [wide, high] = ROOM[page];
    const [left, below] = this.taken;
    const up = Math.tan(MathUtils.degToRad(camera.fov) / 2);
    const across = up * camera.aspect;
    const room = Math.max(back, wide / (2 * across * (1 - left)), high / (2 * up * (1 - below)));
    const to = {
      round: round + nudge.round,
      over: over + nudge.over,
      back: room * nudge.near,
      right: Math.atan(left * across),
      above: Math.atan(below * up),
    };
    const share = this.arrived && !this.still() ? 1 - Math.exp(-GLIDE * dt) : 1;
    this.arrived = true;
    // The short way round.
    const gap = to.round - now.round;
    now.round += Math.atan2(Math.sin(gap), Math.cos(gap)) * share;
    for (const key of ['over', 'back', 'right', 'above'] as const)
      now[key] += (to[key] - now[key]) * share;
  }

  private air({ world, render }: GameServices, dt: number): void {
    const { x, y, z } = render.camera.position;
    const wet = world.sampleWater([x, y, z]).submerged;
    if (wet) this.breathe(HOSE * dt);
    if (wet === this.wet) return;
    this.wet = wet;
    this.status.textContent = wet ? 'You are on the air hose from the hold.' : '';
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.tidy();
    this.dialog.remove();
    this.services = null;
  }
}

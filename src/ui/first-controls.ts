import { Vector3 } from 'three';
import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type InputAction,
  type InputService,
  type SaveSectionProvider,
  type Unsubscribe,
} from '../contracts';
import { BESIDE, FADE_MS, keyName, linger } from '../core';
import { moveKeys } from './control-hints';
import './first-controls.css';

type Hands = Pick<InputService, 'bindings' | 'device' | 'once' | 'pointerLocked'>;
type Reads = Pick<InputService, 'isDown'>;
type Use = InputAction | 'look';
type Row = readonly [keys: string, does: string, ...uses: Use[]];

/** Seconds that a list stays, unless everything on it has been tried before that. */
const STAYS = 45;
/** Seconds to see the view first, and to see the last line go dim. */
const SETTLES = 1.5;
/** The view has been turned on purpose once it has come this far round, in radians. */
const TURNED = 0.35;

const places = z.enum(['land', 'water']);
type Place = z.infer<typeof places>;
const section = z.object({ due: z.array(places) });

/**
 * What somebody needs in the first minutes, and what they need once they are in the sea. `points` is
 * while a hologram beside them has the mouse.
 */
export const lists: Readonly<Record<Place, (input: Hands, points?: boolean) => readonly Row[]>> = {
  land: (input, points) => {
    const { device } = input;
    const free = device !== 'keys';
    const [scan, listen, gauges] = input.once
      ? ['Scan', 'Listen', 'Gauges']
      : ['Hold to scan', 'Hold to listen', 'Hold for gauges'];
    return [
      [moveKeys(input), 'Move', 'move_forward', 'move_back', 'move_left', 'move_right'],
      [
        { pad: 'Right stick', touch: 'Right thumb', keys: 'Mouse' }[device],
        points && !free
          ? 'Point, and look around at the edges'
          : free || input.pointerLocked
            ? 'Look around'
            : 'Click the view, then look around',
        'look',
      ],
      [keyName(input, 'sprint'), 'Run', 'sprint'],
      [keyName(input, 'jump'), 'Jump or climb', 'jump'],
      [keyName(input, 'interact'), 'Use or take', 'interact'],
      [keyName(input, 'scan'), scan, 'scan'],
      [keyName(input, 'use_equipment'), listen, 'use_equipment'],
      [keyName(input, 'inventory'), 'Pack and findings', 'inventory'],
      device === 'touch'
        ? ['More', 'Lamp, wrist and the rest', 'lamp', 'glance', 'build', 'quick_use', 'recharge']
        : [keyName(input, 'glance'), gauges, 'glance'],
      [keyName(input, 'pause'), 'Pause, and all the controls', 'pause'],
    ];
  },
  water: (input) => [
    [keyName(input, 'swim_down'), 'Dive', 'swim_down'],
    [keyName(input, 'swim_up'), 'Rise', 'swim_up'],
    [keyName(input, 'sprint'), 'Front crawl', 'sprint'],
    [keyName(input, 'hold_breath'), 'Hold your breath', 'hold_breath'],
    [keyName(input, 'whistle'), 'Whistle', 'whistle'],
    [
      keyName(input, 'close_eyes'),
      input.once ? 'Close your eyes and listen' : 'Hold to close your eyes and listen',
      'close_eyes',
    ],
    [keyName(input, 'lamp'), input.device === 'touch' ? 'Light, under More' : 'Lamp', 'lamp'],
  ],
};

/**
 * The controls, shown once in every new game: most of them at the start, and those for the sea on
 * the first swim. A line goes dim once it has been tried. Saves from before this show nothing.
 */
export class FirstControls implements GameSystem {
  readonly id = 'first-controls';
  readonly order = SYSTEM_ORDER.ui;
  private readonly off: Unsubscribe[] = [];
  private services: Pick<GameServices, 'clock' | 'input' | 'render'> | null = null;
  private due: readonly Place[] = [];
  private wet = false;
  private list: { place: Place; card: HTMLElement; tried: Set<Use>; age: number } | null = null;
  /** Seconds until the next list may come, or until a finished one goes. */
  private wait = SETTLES;
  /** What the lines were written for. */
  private drawn = '';
  private readonly ahead = new Vector3();
  private readonly look = new Vector3();

  constructor(
    private readonly root: HTMLElement,
    /** The full list of hints is on, and says all of this already. */
    private readonly told: () => boolean,
  ) {}

  /** A new game has begun, by somebody who may never have played before. */
  begin(): void {
    this.set(['land', 'water']);
  }

  init(services: Pick<GameServices, 'bus' | 'clock' | 'input' | 'render'>): void {
    this.services = services;
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        this.wet = medium === 'water' && around === undefined;
      }),
    );
  }

  update(dt: number): void {
    const { services, list } = this;
    if (!services || !this.due.length) return;
    const { clock, input, render } = services;
    if (list) this.mark(list, input);
    if (clock.paused) return;
    if (this.told()) {
      this.finish(this.wet ? 'water' : 'land');
      return;
    }
    if (!list) {
      this.wait -= dt;
      const place = this.wet ? 'water' : 'land';
      if (this.wait > 0 || !this.due.includes(place)) return;
      const card = document.createElement('aside');
      card.className = 'first-controls';
      card.setAttribute('aria-label', 'Controls');
      card.append(document.createElement('dl'));
      this.root.append(card);
      this.list = { place, card, tried: new Set(), age: 0 };
      this.drawn = '';
      this.wait = SETTLES;
      render.camera.getWorldDirection(this.ahead);
      this.write(this.list, input);
      return;
    }
    this.write(list, input);
    if (render.camera.getWorldDirection(this.look).angleTo(this.ahead) > TURNED)
      list.tried.add('look');
    list.age += dt;
    const all = lists[list.place](input).every((row) => tried(row, list.tried));
    if (all) this.wait -= dt;
    // In the sea, what is needed there matters more.
    const swept = this.wet && list.place === 'land';
    if (swept || (all && this.wait <= 0) || list.age > STAYS * linger(list.card))
      this.finish(list.place);
  }

  private mark({ place, tried }: NonNullable<typeof this.list>, input: Hands & Reads): void {
    for (const [, , ...uses] of lists[place](input))
      for (const use of uses) if (use !== 'look' && input.isDown(use)) tried.add(use);
  }

  /** The keys can change under it, and so can what somebody plays with. */
  private write({ place, card, tried: done }: NonNullable<typeof this.list>, input: Hands): void {
    const rows = lists[place](input, !!this.root.querySelector(BESIDE)).filter(([keys]) => keys);
    const now = JSON.stringify(rows);
    const list = card.firstElementChild;
    if (now !== this.drawn) {
      this.drawn = now;
      list?.replaceChildren(
        ...rows.map(([keys, does]) => {
          const line = document.createElement('div');
          const key = document.createElement('dt');
          const cap = document.createElement('kbd');
          const words = document.createElement('dd');
          cap.textContent = keys;
          words.textContent = does;
          key.append(cap);
          line.append(key, words);
          return line;
        }),
      );
    }
    rows.forEach((row, i) => list?.children[i]?.toggleAttribute('data-tried', tried(row, done)));
  }

  private finish(place: Place): void {
    this.due = this.due.filter((each) => each !== place);
    this.wait = SETTLES;
    const card = this.list?.card;
    this.list = null;
    if (!card) return;
    card.toggleAttribute('data-leaving', true);
    window.setTimeout(() => {
      card.remove();
    }, FADE_MS);
  }

  private set(due: readonly Place[]): void {
    this.list?.card.remove();
    this.list = null;
    this.wait = SETTLES;
    this.due = due;
  }

  saveProvider(): SaveSectionProvider<z.infer<typeof section>> {
    return {
      key: 'first_controls',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({ due: [...this.due] }),
      restore: ({ due }) => {
        this.set(due);
      },
      reset: () => {
        this.set([]);
      },
    };
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.set([]);
  }
}

const tried = ([, , ...uses]: Row, done: ReadonlySet<Use>): boolean =>
  uses.some((use) => done.has(use));

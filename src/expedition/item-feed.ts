import { SYSTEM_ORDER, type GameServices, type GameSystem, type Unsubscribe } from '../contracts';
import { FADE_MS, linger, mayMove, MENU, takeOut } from '../core';
import type { Expedition } from './expedition';
import { icon } from './icons';
import './item-feed.css';

const SHOWN_MS = 4000;
const MAX_LINES = 5;

/** What went into the pack or had no room there, or anything else there is to say about the kit. */
type Kind = 'gain' | 'other';

interface Line {
  /** The same again shares one line. */
  readonly key: string;
  readonly kind: Kind;
  readonly title: string;
  readonly note: string;
  /** How many came or went. */
  readonly count?: number;
  readonly picture?: SVGElement | undefined;
}

interface Row {
  readonly line: HTMLElement;
  readonly kind: Kind;
  readonly note: HTMLElement;
  readonly tally: HTMLElement;
  count: number;
  timer: number;
  leaving: boolean;
}

/**
 * Small panes of glass for what went into the pack, and what that means for a tracked recipe.
 * More of the same counts up on the pane that is there. It fades after a while.
 */
export class ItemFeed implements GameSystem {
  readonly id = 'item-feed';
  readonly order = SYSTEM_ORDER.ui;
  private readonly panel = document.createElement('div');
  private readonly rows = new Map<string, Row>();
  private readonly off: Unsubscribe[] = [];
  private readonly learned: string[] = [];

  constructor(
    private readonly root: HTMLElement,
    private readonly kit: Expedition,
  ) {}

  init({ bus }: Pick<GameServices, 'bus'>): void {
    const { kit, panel } = this;
    panel.className = 'item-feed';
    panel.setAttribute('role', 'status');
    this.root.append(panel);
    this.off.push(
      bus.on('inventory:changed', ({ item, delta, total, hold, reason }) => {
        // Putting something down, or sorting through a locker, needs no telling.
        if (reason === 'discarded' || !delta) return;
        if (reason === 'charged' && delta < 0) return;
        if (reason === 'moved' && (delta < 0 || this.root.querySelector(MENU))) return;
        const definition = kit.items.get(item);
        this.show({
          key: [item, hold ? 'hold' : 'pack', delta > 0 ? 'in' : 'out'].join(' '),
          kind: delta > 0 ? 'gain' : 'other',
          title: kit.name(item),
          note: this.progress(item) ?? this.place(item, delta, total, hold),
          count: delta,
          picture: definition && icon(definition.icon, definition.tint),
        });
      }),
      bus.on('inventory:full', () => {
        this.say('Pack full', 'Store or discard something first.', 'gain');
      }),
      bus.on('recipe:learned', ({ recipe }) => {
        // A pill along the top says so of a blueprint that was pieced together.
        if (this.plan(recipe)?.unlock === 'blueprint') return;
        // One find can open several recipes. Announce them together.
        if (!this.learned.length)
          queueMicrotask(() => {
            const names = this.learned.splice(0);
            this.say(names.length > 1 ? 'New recipes' : 'New recipe', names.join(', '));
          });
        this.learned.push(kit.planName(recipe));
      }),
      bus.on('save:loaded', () => {
        this.clear();
      }),
    );
  }

  private place(item: string, delta: number, total: number, hold = false): string {
    // What was just made to be worn is on them already. The rest did not fit into the pack.
    if (delta > 0 && !total && !hold)
      return [...this.kit.worn.values()].includes(item) ? 'Put on' : 'Pack full, put in the locker';
    return `${String(total)} in ${hold ? 'the hold' : 'pack'}`;
  }

  private plan(id: string) {
    return this.kit.vehicles.get(id) ?? this.kit.recipes.get(id);
  }

  private progress(item: string): string | null {
    const { kit } = this;
    const recipe = kit.recipes.get(kit.tracked ?? '');
    const part = recipe?.ingredients.find((entry) => entry.item === item);
    if (!recipe || !part) return null;
    const state = kit.describe(recipe, kit.craft);
    const name = kit.name(recipe.result.item);
    if (state && state.blocked !== 'materials') return `Everything ready for ${name}`;
    const held = kit.pack.count(item) + kit.craft.storage.count(item);
    return `${String(held)} of ${String(part.count)} for ${name}`;
  }

  private say(title: string, note: string, kind: Kind = 'other'): void {
    this.show({ key: `${title} ${note}`, kind, title, note });
  }

  private show(line: Line): void {
    const row = this.rows.get(line.key) ?? this.add(line);
    row.count += line.count ?? 0;
    row.note.textContent = line.note;
    if (line.count) {
      const again = row.tally.textContent !== '';
      row.tally.textContent = `${row.count > 0 ? '+' : '−'}${String(Math.abs(row.count))}`;
      if (again && mayMove(row.tally))
        row.tally.animate({ scale: ['1.35', '1'] }, { duration: 280, easing: 'ease-out' });
    }
    // One that is fading already comes back.
    window.clearTimeout(row.timer);
    row.leaving = false;
    delete row.line.dataset['leaving'];
    row.timer = window.setTimeout(
      () => {
        this.fade(line.key, row);
      },
      SHOWN_MS * linger(this.panel),
    );
  }

  private add({ key, kind, title, picture }: Line): Row {
    const line = document.createElement('div');
    const words = document.createElement('span');
    const name = document.createElement('strong');
    const note = document.createElement('small');
    const tally = document.createElement('b');
    line.dataset['kind'] = kind;
    name.textContent = title;
    words.append(name, note);
    if (picture) line.append(picture);
    line.append(tally, words);
    this.panel.append(line);
    const row: Row = { line, kind, note, tally, count: 0, timer: 0, leaving: false };
    this.rows.set(key, row);
    // Settings can hide one kind, so each has its own room.
    const shown = [...this.rows].filter(([, other]) => other.kind === kind && !other.leaving);
    for (const [first, oldest] of shown.slice(0, -MAX_LINES)) this.fade(first, oldest);
    return row;
  }

  private fade(key: string, row: Row): void {
    window.clearTimeout(row.timer);
    row.leaving = true;
    row.line.dataset['leaving'] = '';
    row.timer = window.setTimeout(() => {
      this.rows.delete(key);
      takeOut(row.line);
    }, FADE_MS);
  }

  private clear(): void {
    for (const { line, timer } of this.rows.values()) {
      window.clearTimeout(timer);
      line.remove();
    }
    this.rows.clear();
    this.learned.length = 0;
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.clear();
    this.panel.remove();
  }
}
